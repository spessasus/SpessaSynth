import { consoleColors } from "../../utils/console_colors.js";
import {
    closeNotification,
    showNotification
} from "../../notification/notification.js";
import type { Manager } from "../manager.ts";
import { WorkerSynthesizer } from "spessasynth_lib";
import {
    AudioFiles,
    type BasicMIDI,
    type BasicSoundBank,
    SoundBankLoader
} from "spessasynth_core";
import { applySampleAction } from "./utils/apply_sample_action.ts";
import { showOutOfMemoryWarning } from "./utils/show_out_of_memory_warning.ts";

type writeSF2Options =
    NonNullable<
        Parameters<typeof WorkerSynthesizer.prototype.writeSF2>[0]
    > extends Partial<infer T>
        ? T
        : never;

export async function writeSF2(
    this: Manager,
    mid: BasicMIDI | undefined,
    options: writeSF2Options
): Promise<{ binary: ArrayBuffer; fileName: string; sf?: BasicSoundBank }> {
    if (!this.synth || !this.seq) {
        throw new Error("Unexpected error.");
    }
    if (this.synth instanceof WorkerSynthesizer) {
        return this.synth.writeSF2(options);
    }

    const sfBin = mid?.embeddedSoundBank ?? this.sBankBuffer;

    const sf = SoundBankLoader.fromArrayBuffer(sfBin);

    if (options.trim) {
        if (!mid) {
            throw new Error(
                "Sound bank MIDI trimming is enabled but no MIDI is loaded!"
            );
        }
        sf.trim(mid.getUsedProgramsAndKeys(sf));
    }

    // Only compressing changes the samples, writeSF2 decodes them itself
    const compress = options.compressionAction === "compress";
    if (compress)
        await applySampleAction(
            sf,
            "compress",
            options.compressionQuality,
            options.progressFunction
        );

    // SF3 keeps compressed samples as they are, SF2 decodes every sample to 16-bit
    const isSF3 =
        compress ||
        (options.compressionAction === "keep" &&
            sf.samples.some((s) => AudioFiles.isCompressed(s.getRawData())));
    const writeOptions = {
        ...options,
        progressFunction: options.progressFunction
    };
    const b = isSF3 ? sf.writeSF3(writeOptions) : sf.writeSF2(writeOptions);
    return {
        binary: b,
        sf,
        fileName: sf.soundBankInfo.name + (isSF3 ? ".sf3" : ".sf2")
    };
}

export function exportAndSaveSF2(this: Manager) {
    const path = "locale.exportFile.formats.formats.soundfont.options.";
    showNotification(
        this.localeManager.getLocaleString(path + "title"),
        [
            {
                type: "toggle",
                translatePathTitle: path + "trim",
                attributes: {
                    "trim-toggle": "1",
                    checked: "checked"
                }
            },
            {
                type: "toggle",
                translatePathTitle: path + "compress",
                attributes: {
                    "compress-toggle": "1"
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
                    const trimmed = getEl("input[trim-toggle='1']").checked;
                    const compressed = getEl(
                        "input[compress-toggle='1']"
                    ).checked;
                    const quality =
                        Number.parseInt(getEl("input[type='range']").value) /
                        10;
                    closeNotification(n.id);
                    console.group(
                        "%cExporting soundfont...",
                        consoleColors.info
                    );
                    const exportingMessage = this.localeManager.getLocaleString(
                        `locale.exportFile.formats.formats.soundfont.exportMessage.message`
                    );
                    const notification = showNotification(
                        exportingMessage,
                        [
                            { type: "text", textContent: exportingMessage },
                            { type: "progress" }
                        ],
                        9_999_999,
                        false
                    );
                    const progressDiv = notification.div.querySelectorAll(
                        ".notification_progress"
                    )[0] as HTMLDivElement;
                    const detailMessage =
                        notification.div.querySelectorAll("p")[0];
                    let exported;
                    try {
                        exported = await writeSF2.call(
                            this,
                            await this.seq!.getMIDI(),
                            {
                                bankID: this.soundBankID,
                                trim: trimmed,
                                compressionAction: compressed
                                    ? "compress"
                                    : "keep",
                                writeDefaultModulators: true,
                                writeExtendedLimits: true,
                                writeEmbeddedSoundBank: true,
                                software: "SpessaSynth",
                                compressionQuality: quality,
                                progressFunction: (p) => {
                                    progressDiv.style.width = `${p * 100}%`;
                                    detailMessage.textContent = `${exportingMessage} ${Math.floor(p * 100)}%`;
                                },
                                sequencerID: 0
                            }
                        );
                    } catch (error) {
                        closeNotification(notification.id);
                        console.groupEnd();
                        showOutOfMemoryWarning(this.localeManager, error);
                        return;
                    }
                    this.seq?.play();
                    this.saveBlob(
                        new Blob([exported.binary]),
                        exported.fileName
                    );
                    console.groupEnd();
                    closeNotification(notification.id);
                }
            }
        ],
        99_999_999,
        true,
        this.localeManager
    );
}
