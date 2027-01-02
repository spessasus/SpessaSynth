import {
    closeNotification,
    type NotificationContent,
    showNotification
} from "../../notification/notification.js";
import { audioBufferToWav, type LibWaveWriteOptions } from "spessasynth_lib";
import { Ut } from "../../utils/other.js";

import { ANIMATION_REFLOW_TIME } from "../../utils/animation_utils.js";
import {
    ConsoleColors,
    type WaveMetadata,
    type WaveWriteFormat
} from "spessasynth_core";
import JSZip from "jszip";
import {
    BufferSource,
    BufferTarget,
    Conversion,
    Input,
    type MetadataTags,
    MP3,
    Mp3OutputFormat,
    OGG,
    OggOutputFormat,
    Output
} from "mediabunny";
import type { Manager } from "../manager.ts";
import { renderAudioData } from "./render_audio_data.ts";
import { showOutOfMemoryWarning } from "./utils/show_out_of_memory_warning.ts";
import {
    BITRATE_VORBIS_QUALITY,
    type CompressedBitrate,
    encodeCompressedAudio
} from "./utils/encode_compressed_audio.ts";

const RENDER_AUDIO_TIME_INTERVAL = 250;

const FORMATS = {
    wav: "WAV",
    ogg: "Ogg Vorbis",
    mp3: "MP3"
};

const BITRATES = Object.fromEntries(
    Object.keys(BITRATE_VORBIS_QUALITY).map((b) => [b, `${b} kbps`])
);
const DEFAULT_BITRATE: CompressedBitrate = 192;
const BIT_DEPTHS = {
    s16le: "16-bit",
    s24le: "24-bit",
    f32le: "32-bit float"
};
const DEFAULT_BIT_DEPTH: WaveWriteFormat = "s16le";
// -1 dBFS
const COMPRESSED_NORMALIZE_PEAK = 10 ** (-1 / 20);

type AudioExportFormat = keyof typeof FORMATS;

/**
 * Encodes the audio buffer in the given format.
 * Metadata is written to all formats, loop points only to WAV and Ogg Vorbis.
 */
async function encodeAudio(
    buffer: AudioBuffer,
    format: AudioExportFormat,
    bitrate: CompressedBitrate,
    wavOptions: Partial<LibWaveWriteOptions>,
    progressCallback?: (progress: number) => unknown
) {
    if (format === "wav") {
        // Use lib's function
        return audioBufferToWav(buffer, wavOptions);
    }
    const channels = new Array<Float32Array>();
    for (let i = 0; i < Math.min(2, buffer.numberOfChannels); i++) {
        channels.push(buffer.getChannelData(i));
    }
    let gain = 1;
    if (wavOptions.normalizeAudio) {
        let peak = 0;
        for (const channel of channels) {
            for (const sample of channel) {
                const abs = Math.abs(sample);
                if (abs > peak) {
                    peak = abs;
                }
            }
        }
        // Lossy codecs overshoot the original normalization,
        // We need to leave headroom to avoid clipping on decode
        gain = peak > 0 ? COMPRESSED_NORMALIZE_PEAK / peak : 1;
    }
    const encoded = await encodeCompressedAudio(
        format,
        channels,
        buffer.sampleRate,
        { bitrate },
        gain,
        progressCallback
    );

    // The encoders don't write tags, so copy the encoded packets into a new file with them
    // Use media bunny library to put the tags in
    const { metadata, loopStart, loopEnd } = wavOptions;
    const tags: MetadataTags = { ...metadata };
    if (
        format === "ogg" &&
        loopStart !== undefined &&
        loopEnd !== undefined &&
        loopEnd > loopStart
    ) {
        // De facto standard loop comments
        // (RPG Maker, vgmstream...), in samples
        tags.raw = {
            LOOPSTART: loopStart.toString(),
            LOOPLENGTH: (loopEnd - loopStart).toString()
        };
    }
    const output = new Output({
        format:
            format === "ogg" ? new OggOutputFormat() : new Mp3OutputFormat(),
        target: new BufferTarget()
    });
    const conversion = await Conversion.init({
        input: new Input({
            source: new BufferSource(encoded),
            formats: [OGG, MP3]
        }),
        output,
        tags,
        showWarnings: false
    });
    if (!conversion.isValid) {
        throw new Error(
            `Could not write the ${format} file: ${conversion.discardedTracks.map((t) => t.reason).join(", ")}`
        );
    }
    await conversion.execute();
    return new Blob([output.target.buffer!], {
        type: format === "ogg" ? "audio/ogg" : "audio/mpeg"
    });
}

export async function renderAndExportAudioData(
    this: Manager,
    normalizeAudio = true,
    sampleRate = 44_100,
    additionalTime = 2,
    separateChannels = false,
    meta: Partial<WaveMetadata>,
    loopCount = 0,
    format: AudioExportFormat = "wav",
    bitrate = DEFAULT_BITRATE,
    bitDepth = DEFAULT_BIT_DEPTH
): Promise<void> {
    if (!this.seq?.midiData) {
        throw new Error("No sequencer active");
    }
    if (!this.synth) {
        return;
    }
    this.isExporting = true;

    // Get locales
    const exportingMessage = this.localeManager.getLocaleString(
        `locale.exportFile.formats.formats.wav.exportMessage.message`
    );
    const estimatedMessage = this.localeManager.getLocaleString(
        `locale.exportFile.formats.formats.wav.exportMessage.estimated`
    );
    const addingEffects = this.localeManager.getLocaleString(
        "locale.exportFile.formats.formats.wav.exportMessage.addingEffects"
    );
    const loadingMessage = this.localeManager.getLocaleString(
        `locale.synthInit.genericLoading`
    );
    const notification = showNotification(
        exportingMessage,
        [{ type: "text", textContent: loadingMessage }, { type: "progress" }],
        9_999_999,
        false
    );

    const parsedMid = this.seq.midiData;
    // Calculate times
    const playbackRate = this.seq.playbackRate;
    const loopStartAbsolute =
        parsedMid.midiTicksToSeconds(parsedMid.loop.start) / playbackRate;
    const loopEndAbsolute =
        parsedMid.midiTicksToSeconds(parsedMid.loop.end) / playbackRate;
    const loopDuration = loopEndAbsolute - loopStartAbsolute;
    const duration =
        parsedMid.duration / playbackRate +
        additionalTime +
        loopDuration * loopCount;

    // Progress tracking
    const detailMessage = notification.div.querySelectorAll("p")[0];
    const progressDiv = notification.div.querySelectorAll(
        ".notification_progress"
    )[0] as HTMLDivElement;
    const RATI_SECONDS = RENDER_AUDIO_TIME_INTERVAL / 1000;
    let estimatedTime = duration * playbackRate;
    const smoothingFactor = 0.1; // For smoothing estimated time

    let lastProgress = 0;
    const showProgress = (prog: number, str: string, time = true) => {
        progressDiv.style.width = `${prog * 100}%`;
        if (time) {
            // Calculate estimated time
            const hasRendered = (prog - lastProgress) * duration;
            lastProgress = prog;
            const speed = hasRendered / RATI_SECONDS;
            const estimated = ((1 - prog) / speed) * duration;
            if (estimated === Infinity) {
                return;
            }
            // Smooth out estimated using exponential moving average
            estimatedTime =
                smoothingFactor * estimated +
                (1 - smoothingFactor) * estimatedTime;
            detailMessage.textContent = `${str} ${Ut.formatTime(estimatedTime).time}`;
        } else {
            detailMessage.textContent = `${str} ${Math.floor(prog * 1000) / 10}%`;
        }
    };

    // Rendering time!
    let renderedData;
    try {
        // noinspection JSUnusedGlobalSymbols
        renderedData = await renderAudioData.call(this, sampleRate, {
            extraTime: additionalTime,
            separateChannels,
            loopCount,
            preserveSynthParams: true,
            sequencerID: 0,
            enableEffects: true,
            progressCallback: (progress, stage) => {
                if (stage === 0) {
                    showProgress(progress, estimatedMessage);
                } else {
                    showProgress(progress, addingEffects);
                }
            }
        });
    } catch (error) {
        closeNotification(notification.id);
        this.isExporting = false;
        showOutOfMemoryWarning(this.localeManager, error);
        return;
    }

    if (separateChannels) {
        const snapshot = await this.synth.getSnapshot();
        const { output, visual } = renderedData;
        const separatePath = `locale.exportFile.formats.formats.wav.options.separateChannels.saving.`;
        const outputName = `${this.seqUI?.currentSongTitle ?? "unnamed_song"}.${format}`;
        const content: NotificationContent[] = [];
        // The render has 16 outputs, every port's channel n goes to output n
        const usedChannels = new Set(
            [...parsedMid.usedParts].map((c) => c % 16)
        );
        for (let i = 0; i < 16; i++) {
            // Check if all channels are muted
            let muted = true;
            for (let j = i; j < snapshot.midiChannels.length; j += 16) {
                if (!snapshot.midiChannels[j].systemParameters.isMuted) {
                    muted = false;
                    break;
                }
            }
            if (!usedChannels.has(i) || muted) {
                continue;
            }
            const channel = i;
            const ct: NotificationContent = {
                type: "button",
                textContent: this.localeManager.getLocaleString(
                    separatePath + "save",
                    [i + 1]
                ),
                onClick: async (_n, target) => {
                    const text = target.textContent;
                    target.textContent = this.localeManager.getLocaleString(
                        "locale.exportFile.formats.formats.wav.exportMessage.convertWav"
                    );
                    await new Promise((r) =>
                        setTimeout(r, ANIMATION_REFLOW_TIME)
                    );

                    // Stereo
                    const audioOut = await encodeAudio(
                        visual[channel],
                        format,
                        bitrate,
                        { normalizeAudio: false, format: bitDepth }
                    );
                    const fileName = `${channel + 1} - ${snapshot.midiChannels[i]?.patch?.name ?? `Channel ${i + 1}`}.${format}`;
                    this.saveBlob(audioOut, fileName);
                    target.classList.add("green_button");
                    target.textContent = text;
                }
            };
            content.push(ct);
        }
        content.push(
            {
                type: "button",
                textContent: this.localeManager.getLocaleString(
                    separatePath + "saveFullMix"
                ),
                onClick: async (_n, target) => {
                    const text = target.textContent;
                    target.textContent = this.localeManager.getLocaleString(
                        "locale.exportFile.formats.formats.wav.exportMessage.convertWav"
                    );
                    await new Promise((r) =>
                        setTimeout(r, ANIMATION_REFLOW_TIME)
                    );

                    // Stereo
                    const audioOut = await encodeAudio(
                        output,
                        format,
                        bitrate,
                        { normalizeAudio: false, format: bitDepth }
                    );
                    this.saveBlob(audioOut, outputName);
                    target.classList.add("green_button");
                    target.textContent = text;
                }
            },
            {
                type: "button",
                textContent: this.localeManager.getLocaleString(
                    separatePath + "saveAll"
                ),
                onClick: async (_n, target) => {
                    const text = target.textContent;
                    target.textContent = this.localeManager.getLocaleString(
                        "locale.exportFile.formats.formats.wav.exportMessage.convertWav"
                    );
                    await new Promise((r) =>
                        setTimeout(r, ANIMATION_REFLOW_TIME)
                    );

                    const zipped = new JSZip();
                    for (const [i, channel] of visual.entries()) {
                        // Check if all channels are muted
                        let muted = true;
                        for (
                            let j = i;
                            j < snapshot.midiChannels.length;
                            j += 16
                        ) {
                            if (
                                !snapshot.midiChannels[j].systemParameters
                                    .isMuted
                            ) {
                                muted = false;
                                break;
                            }
                        }
                        if (!usedChannels.has(i) || muted) {
                            continue;
                        }
                        // Stereo
                        const audioOut = await encodeAudio(
                            channel,
                            format,
                            bitrate,
                            { normalizeAudio: false, format: bitDepth }
                        );
                        const fileName = `${i + 1} - ${snapshot.midiChannels[i]?.patch?.name ?? `Channel ${i + 1}`}.${format}`;
                        zipped.file(fileName, audioOut);
                        console.info(
                            `%cAdding file %c${fileName}%c to zip...`,
                            ConsoleColors.info,
                            ConsoleColors.recognized,
                            ConsoleColors.info
                        );
                    }
                    // Add the full mix to the zip
                    const outputFile = await encodeAudio(
                        output,
                        format,
                        bitrate,
                        { normalizeAudio: false, format: bitDepth }
                    );
                    zipped.file(outputName, outputFile);
                    const zipFile = await zipped.generateAsync({
                        type: "blob"
                    });
                    this.saveBlob(
                        zipFile,
                        `${this.seqUI?.currentSongTitle ?? "unnamed"}.zip`
                    );
                    target.classList.add("green_button");
                    target.textContent = text;
                }
            }
        );
        const n = showNotification(
            this.localeManager.getLocaleString(separatePath + "title"),
            content,
            99_999_999,
            true,
            undefined,
            {
                display: "flex",
                flexWrap: "wrap",
                flexDirection: "row",
                justifyContent: "center"
            }
        );
        n.div.style.width = "30rem";
    } else {
        const convertMessage = this.localeManager.getLocaleString(
            "locale.exportFile.formats.formats.wav.exportMessage.convertWav"
        );
        detailMessage.textContent = convertMessage;
        // Let the browser show
        await new Promise((r) => setTimeout(r, ANIMATION_REFLOW_TIME));

        const startOffset =
            parsedMid.midiTicksToSeconds(parsedMid.firstNoteOn) / playbackRate;
        // In sample points
        const { sampleRate: outputRate } = renderedData.output;
        const loopStart = Math.max(
            0,
            Math.round((loopStartAbsolute - startOffset) * outputRate)
        );
        const loopEnd = Math.round(
            (loopEndAbsolute - startOffset) * outputRate
        );
        console.info(
            `%cWriting loop points: start %c${loopStart}%c, end:%c${loopEnd}`,
            ConsoleColors.info,
            ConsoleColors.recognized,
            ConsoleColors.info,
            ConsoleColors.recognized
        );
        const encoded = await encodeAudio(
            renderedData.output,
            format,
            bitrate,
            {
                normalizeAudio,
                format: bitDepth,
                metadata: meta,
                loopStart,
                loopEnd
            },
            (progress) => showProgress(progress, convertMessage, false)
        );
        this.saveBlob(
            encoded,
            `${this.seqUI!.currentSongTitle || "unnamed_song"}.${format}`
        );
    }
    closeNotification(notification.id);
    this.isExporting = false;
}

export function showAudioExportMenu(this: Manager) {
    if (this.isExporting) {
        return;
    }
    const wavPath = `locale.exportFile.formats.formats.wav.options.`;
    const metadataPath = "locale.exportFile.formats.metadata.";
    const mid = this.seq!.midiData!;
    const startAlbum = mid.getRMIDInfo("album") ?? "";
    const startArtist = mid.getRMIDInfo("artist") ?? "";
    const startGenre = mid.getRMIDInfo("genre") ?? "";
    const WAV_OPTIONS: NotificationContent[] = [
        {
            type: "text",
            textContent: this.localeManager.getLocaleString(
                wavPath + "description"
            ),
            attributes: {
                class: "notification_description"
            }
        },
        {
            type: "select",
            translatePathTitle: wavPath + "format",
            selectOptions: FORMATS,
            attributes: {
                "audio-format": "1"
            }
        },
        {
            type: "select",
            translatePathTitle: wavPath + "bitrate",
            selectOptions: BITRATES,
            attributes: {
                "audio-bitrate": "1"
            }
        },
        {
            type: "select",
            translatePathTitle: wavPath + "bitDepth",
            selectOptions: BIT_DEPTHS,
            attributes: {
                "audio-bit-depth": "1"
            }
        },
        {
            type: "toggle",
            translatePathTitle: wavPath + "normalizeVolume",
            attributes: {
                "normalize-volume-toggle": "1",
                checked: "checked"
            }
        },
        {
            type: "input",
            translatePathTitle: wavPath + "additionalTime",
            attributes: {
                value: "2",
                type: "number",
                "additional-time": "1"
            }
        },
        {
            type: "input",
            translatePathTitle: wavPath + "sampleRate",
            attributes: {
                value: this.synth!.context.sampleRate.toString(),
                type: "number",
                "sample-rate": "1"
            }
        },
        {
            type: "input",
            translatePathTitle: wavPath + "loopCount",
            attributes: {
                value: "0",
                type: "number",
                "loop-count": "1"
            }
        },
        {
            type: "toggle",
            translatePathTitle: wavPath + "separateChannels",
            attributes: {
                "separate-channels-toggle": "1"
            }
        },
        {
            type: "input",
            translatePathTitle: metadataPath + "songTitle",
            attributes: {
                name: "song_title",
                type: "text",
                value: this.seqUI!.currentSongTitle
            }
        },
        {
            type: "input",
            translatePathTitle: metadataPath + "album",
            attributes: {
                value: startAlbum,
                name: "album",
                type: "text"
            }
        },
        {
            type: "input",
            translatePathTitle: metadataPath + "artist",
            attributes: {
                value: startArtist,
                name: "artist",
                type: "text"
            }
        },
        {
            type: "input",
            translatePathTitle: metadataPath + "genre",
            attributes: {
                value: startGenre,
                name: "genre",
                type: "text"
            }
        },
        {
            type: "button",
            textContent: this.localeManager.getLocaleString(
                wavPath + "confirm"
            ),
            onClick: (n) => {
                closeNotification(n.id);

                const getEl = (q: string) => {
                    const e = n.div.querySelector(q);
                    return e as HTMLInputElement;
                };

                const normalizeVolume = getEl(
                    "input[normalize-volume-toggle]"
                ).checked;
                const additionalTime = getEl("input[additional-time]").value;
                const sampleRate = getEl("input[sample-rate]").value;
                const loopCount = getEl("input[loop-count]").value;
                const separateChannels = getEl(
                    "input[separate-channels-toggle]"
                ).checked;
                const artist = getEl("input[name='artist']").value;
                const album = getEl("input[name='album']").value;
                const title = getEl("input[name='song_title']").value;
                const genre = getEl("input[name='genre']").value;
                const format = n.div.querySelector<HTMLSelectElement>(
                    "select[audio-format]"
                )!.value as AudioExportFormat;
                const bitrate = Number.parseInt(
                    n.div.querySelector<HTMLSelectElement>(
                        "select[audio-bitrate]"
                    )!.value
                ) as CompressedBitrate;
                const bitDepth = n.div.querySelector<HTMLSelectElement>(
                    "select[audio-bit-depth]"
                )!.value as WaveWriteFormat;
                const metadata: Partial<WaveMetadata> = {
                    artist: artist.length > 0 ? artist : undefined,
                    album: album.length > 0 ? album : undefined,
                    title: title.length > 0 ? title : undefined,
                    genre: genre.length > 0 ? genre : undefined
                };

                void renderAndExportAudioData.call(
                    this,
                    normalizeVolume,
                    Number.parseInt(sampleRate),
                    Number.parseFloat(additionalTime),
                    separateChannels,
                    metadata,
                    Number.parseInt(loopCount),
                    format,
                    bitrate,
                    bitDepth
                );
            }
        }
    ];

    const notification = showNotification(
        this.localeManager.getLocaleString(wavPath + "title"),
        WAV_OPTIONS,
        9_999_999,
        true,
        this.localeManager
    );
    // Bitrate only applies to compressed formats and bit depth only to WAV,
    // Hide the one that doesn't apply
    const formatSelect = notification.div.querySelector<HTMLSelectElement>(
        "select[audio-format]"
    )!;
    const bitrateSelect = notification.div.querySelector<HTMLSelectElement>(
        "select[audio-bitrate]"
    )!;
    bitrateSelect.value = DEFAULT_BITRATE.toString();
    const bitrateWrapper = bitrateSelect.closest<HTMLElement>(
        ".notification_input_wrapper"
    )!;
    const bitDepthSelect = notification.div.querySelector<HTMLSelectElement>(
        "select[audio-bit-depth]"
    )!;
    bitDepthSelect.value = DEFAULT_BIT_DEPTH;
    const bitDepthWrapper = bitDepthSelect.closest<HTMLElement>(
        ".notification_input_wrapper"
    )!;
    const updateVisibility = () => {
        const isWav = formatSelect.value === "wav";
        bitrateWrapper.style.display = isWav ? "none" : "";
        bitDepthWrapper.style.display = isWav ? "" : "none";
    };
    formatSelect.addEventListener("change", updateVisibility);
    updateVisibility();
}
