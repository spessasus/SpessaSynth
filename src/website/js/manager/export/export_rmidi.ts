import { consoleColors } from "../../utils/console_colors.js";
import {
    closeNotification,
    showNotification
} from "../../notification/notification.js";
import { ANIMATION_REFLOW_TIME } from "../../utils/animation_utils.js";
import type { Manager } from "../manager.ts";
import { WorkerSynthesizer } from "spessasynth_lib";
import { writeSF2 } from "./export_soundfont.ts";
import { writeSFe } from "./export_sfe.ts";
import { showOutOfMemoryWarning } from "./utils/show_out_of_memory_warning.ts";

type writeRMIDIOptions =
    NonNullable<
        Parameters<typeof WorkerSynthesizer.prototype.writeRMIDI>[0]
    > extends Partial<infer T>
        ? T
        : never;

async function writeRMIDI(
    this: Manager,
    opts: writeRMIDIOptions
): Promise<ArrayBuffer> {
    if (!this.synth || !this.seq) {
        throw new Error("Unexpected error.");
    }
    if (this.synth instanceof WorkerSynthesizer) {
        return this.synth.writeRMIDI(opts);
    }

    if (!this.seq.midiData) {
        throw new Error("No MIDI is loaded!");
    }
    if (opts.format === "dls") {
        throw new Error("DLS RMIDI write is not implemented here.");
    }
    const snapshot = await this.synth.getSnapshot();
    const mid = await this.seq.getMIDI();
    mid.applySnapshot(snapshot);
    const sfBin =
        opts.format === "sfe"
            ? await writeSFe.call(this, { ...opts, rf64: false }, mid)
            : await writeSF2.call(this, mid, opts);
    if (!sfBin.sf) {
        throw new Error("Unexpected error.");
    }

    return mid.writeRMIDI(sfBin.binary, {
        ...opts,
        soundBank: sfBin.sf
    });
}

export function _exportRMIDI(this: Manager) {
    if (!this.seq || !this.synth) {
        return;
    }
    const mid = this.seq.midiData!;

    const startAlbum = mid.getRMIDInfo("album") ?? "";
    const startArtist = mid.getRMIDInfo("artist") ?? "";
    const startGenre = mid.getRMIDInfo("genre") ?? "";
    const startComment =
        mid.getRMIDInfo("comment") ??
        "Created using SpessaSynth: https://spessasus.github.io/SpessaSynth";

    let pictureFile: File | undefined = undefined;
    if (mid.rmidiInfo.picture) {
        // The type must start with "image/" or the confirm handler drops the picture
        pictureFile = new File([mid.rmidiInfo.picture], "cover.png", {
            type: "image/png"
        });
    }

    // A converted tracker module embeds an SFe bank.
    // Its resonance boost needs the SFe-only gain generator, so default to SFe for it
    const embeddedIsSFe = mid.embeddedSoundBankIsSFe;

    const path = "locale.exportFile.formats.formats.rmidi.options.";
    const metadataPath = "locale.exportFile.formats.metadata.";
    const n = showNotification(
        this.localeManager.getLocaleString(path + "title"),
        [
            {
                type: "text",
                textContent: this.localeManager.getLocaleString(
                    path + "description"
                ),
                attributes: {
                    class: "notification_description"
                }
            },
            {
                type: "select",
                translatePathTitle: path + "bankFormat",
                selectOptions: {
                    sf2: "SF2",
                    sfe: "SFe"
                },
                attributes: {
                    "bank-format": "1"
                }
            },
            {
                type: "text",
                textContent: this.localeManager.getLocaleString(
                    path + "sfeHint"
                ),
                attributes: {
                    class: "notification_description",
                    "sfe-hint": "1"
                }
            },
            {
                type: "toggle",
                translatePathTitle: path + "compress",
                attributes: {
                    "compress-toggle": "1",
                    checked: "checked"
                }
            },
            {
                type: "range",
                translatePathTitle: path + "quality",
                attributes: {
                    min: "0",
                    max: "10",
                    value: "5"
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
                type: "input",
                translatePathTitle: metadataPath + "comment",
                attributes: {
                    value: startComment,
                    name: "comment",
                    type: "text"
                }
            },
            {
                type: "file",
                translatePathTitle: metadataPath + "albumCover",
                attributes: {
                    name: "cover",
                    accept: "image/*"
                }
            },
            {
                type: "input",
                translatePathTitle: path + "bankOffset",
                attributes: {
                    value:
                        this.extraBank?.offset?.toString?.() ??
                        mid.bankOffset.toString(),
                    name: "bank_offset",
                    type: "number"
                }
            },
            {
                type: "toggle",
                translatePathTitle: path + "adjust",
                attributes: {
                    name: "adjust",
                    checked: "checked"
                }
            },
            {
                type: "button",
                textContent: this.localeManager.getLocaleString(
                    path + "confirm"
                ),
                onClick: async (n) => {
                    if (!this.synth) {
                        return;
                    }
                    const getEl = (q: string) => {
                        const e = n.div.querySelector(q);
                        return e as HTMLInputElement;
                    };
                    const bankFormat = getEl("select[bank-format]").value as
                        "sf2" | "sfe";
                    const compressed = getEl(
                        "input[compress-toggle='1']"
                    ).checked;
                    const quality =
                        Number.parseInt(getEl("input[type='range']").value) /
                        10;
                    const album = getEl("input[name='album']").value;
                    const artist = getEl("input[name='artist']").value;
                    const songTitle = getEl("input[name='song_title']").value;
                    const comment = getEl("input[name='comment']").value;
                    const genre = getEl("input[name='genre']").value;
                    const bankOffset = Number.parseInt(
                        getEl("input[name='bank_offset']").value
                    );
                    const adjust = getEl("input[name='adjust']").checked;

                    const picture =
                        getEl("input[type='file']")?.files?.[0] ?? pictureFile;
                    closeNotification(n.id);

                    console.groupCollapsed(
                        "%cExporting RMIDI...",
                        consoleColors.info
                    );
                    const localePath =
                        "locale.exportFile.formats.formats.rmidi.progress.";
                    const notification = showNotification(
                        this.localeManager.getLocaleString(
                            localePath + "title"
                        ),
                        [
                            {
                                type: "text",
                                textContent: this.localeManager.getLocaleString(
                                    localePath + "loading"
                                ),
                                attributes: {
                                    class: "export_rmidi_message"
                                }
                            },
                            {
                                type: "progress"
                            }
                        ],
                        9_999_999,
                        false
                    );
                    // Allow the notification to show
                    await new Promise((r) => setTimeout(r, 500));
                    const message = notification.div.querySelectorAll(
                        ".export_rmidi_message"
                    )[0] as HTMLDivElement;
                    const progressDiv = notification.div.querySelectorAll(
                        ".notification_progress"
                    )[0] as HTMLDivElement;
                    message.textContent = this.localeManager.getLocaleString(
                        localePath + "modifyingMIDI"
                    );
                    await new Promise((r) =>
                        setTimeout(r, ANIMATION_REFLOW_TIME)
                    );

                    let pictureBuffer = undefined;
                    if (picture?.type?.split("/")[0] === "image") {
                        pictureBuffer = await picture.arrayBuffer();
                    }

                    const modifyingSoundFont =
                        this.localeManager.getLocaleString(
                            localePath + "modifyingSoundfont"
                        );

                    let copy = mid.getRMIDInfo("copyright");

                    if (!copy) {
                        const enc = this.seqUI!.encoding;
                        const dec = new TextDecoder(enc);
                        copy = mid.extraMetadata
                            .map((m) => dec.decode(m.data))
                            .join("\n");
                    }

                    // Export
                    let exported;
                    try {
                        const common = {
                            bankID: this.soundBankID,
                            metadata: {
                                name: songTitle,
                                artist,
                                album,
                                picture: pictureBuffer,
                                midiEncoding: this.seqUI!.encoding,
                                comment,
                                genre,
                                copyright: copy
                            },
                            trim: true,
                            writeEmbeddedSoundBank: true,
                            sequencerID: 0,
                            applySnapshot: true,
                            software: "SpessaSynth",
                            bankOffset,
                            correctBankOffset: adjust,
                            progressFunction: (p: number) => {
                                message.textContent = modifyingSoundFont;
                                progressDiv.style.width = `${p * 100}%`;
                            }
                        };
                        exported = await writeRMIDI.call(
                            this,
                            bankFormat === "sfe"
                                ? {
                                      ...common,
                                      format: "sfe",
                                      compressionQuality: quality,
                                      compressionAction: compressed
                                          ? "compress"
                                          : "keep"
                                  }
                                : {
                                      ...common,
                                      format: "sf2",
                                      compressionQuality: quality,
                                      compressionAction: compressed
                                          ? "compress"
                                          : "keep",
                                      writeDefaultModulators: true,
                                      writeExtendedLimits: true
                                  }
                        );
                    } catch (error) {
                        closeNotification(notification.id);
                        console.groupEnd();
                        showOutOfMemoryWarning(this.localeManager, error);
                        return;
                    }

                    this.saveBlob(new Blob([exported]), `${songTitle}.rmi`);
                    message.textContent = this.localeManager.getLocaleString(
                        localePath + "done"
                    );
                    closeNotification(notification.id);
                    console.groupEnd();
                }
            }
        ],
        9_999_999,
        true,
        this.localeManager
    );

    const getEl = (q: string) => {
        const e = n.div.querySelector(q);
        return e as HTMLInputElement;
    };

    // Adjust for the normal bank only
    getEl("input[name='adjust']").checked =
        mid.embeddedSoundBankSize === undefined;

    // Compression only applies to SF2, hide it and show the hint for SFe
    const formatSelect = n.div.querySelector<HTMLSelectElement>(
        "select[bank-format]"
    )!;
    const sfeOnlyHint = getEl("p[sfe-hint]");
    const sf2Only = [
        getEl("input[compress-toggle='1']").closest<HTMLElement>(
            ".notification_switch_wrapper"
        )!,
        getEl("input[type='range']").closest<HTMLElement>(
            ".notification_slider_wrapper"
        )!
    ];
    const updateFormat = () => {
        const sfe = formatSelect.value === "sfe";
        sfeOnlyHint.style.display = sfe ? "" : "none";
        for (const el of sf2Only) {
            el.style.display = sfe ? "none" : "";
        }
    };
    formatSelect.value = embeddedIsSFe ? "sfe" : "sf2";
    formatSelect.addEventListener("change", updateFormat);
    updateFormat();

    const input = getEl("input[type='file']");
    input.addEventListener("input", () => {
        if (input.files?.[0]) {
            input.parentElement!.firstChild!.textContent = input.files[0].name;
        }
    });
}
