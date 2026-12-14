import type { LiveKeyboard } from "../canvas_keyboard/live/live_keyboard.ts";
import {
    Sequencer,
    WebMIDILinkHandler,
    WorkerSynthesizer,
    WorkletSynthesizer
} from "spessasynth_lib";

import { SequencerUI } from "../sequencer_ui/sequencer_ui.js";
import { SynthesizerUI } from "../synthesizer_ui/synthetizer_ui.js";
import { SpessaSynthSettings } from "../settings_ui/settings.js";
import { MusicModeUI } from "../music_mode_ui/music_mode_ui.js";
import { LocaleManager } from "./locale_manager.js";
import { Tooltip } from "../tooltip/tooltip.js";
import { keybinds } from "../utils/keybinds.js";
import { showAudioExportMenu } from "./export/export_audio.js";
import { showVideoExportMenu } from "./export/video/export_video.js";
import { showExportMenu } from "./export/export_file.js";
import {
    closeNotification,
    showNotification
} from "../notification/notification.js";
import { DropFileHandler, type MIDIFile } from "../utils/drop_file_handler.js";
import {
    IndexedByteArray,
    SpessaSynthCoreUtils as util
} from "spessasynth_core";
import { prepareExtraBankUpload } from "./extra_bank_handling.js";

import { EXTRA_BANK_ID, SOUND_BANK_ID } from "./bank_id.ts";
import type { Synthesizer } from "../utils/synthesizer.ts";
import { writeSF2 } from "./export/export_soundfont.ts";
import { URLParamUtils } from "../utils/url_params.ts";
import { decodeDefaultImpulseResponse } from "../reverb/compressed_reverb_decoder.ts";
import { LiveRenderer } from "../renderer/live/live_renderer.ts"; // This enables transitions on the body because if we enable them during loading time, it flash-bangs us with white
import { CHANNEL_COLORS } from "../renderer/base/channel_colors.ts";

// This enables transitions on the body because if we enable them during loading time, it flash-bangs us with white
document.body.classList.add("load");

/**
 * The inputs that take no typed text. They keep focus after a click, and the keys still work there.
 */
const NON_TEXT_INPUT_TYPES = new Set([
    "file",
    "range",
    "checkbox",
    "radio",
    "color",
    "button",
    "submit",
    "reset",
    "image"
]);

/**
 * Manager.js
 * purpose: connects every element of spessasynth
 */

const ENABLE_DEBUG = false;

// Replaced by esbuild with the worklet file hash, see src/build/build_script.ts
declare const SPESSASYNTH_WORKLET_HASH: string;

export class Manager {
    public sfError?: (err: string) => unknown;
    public enableDebug;
    public readonly ready;
    public readonly localeManager;
    public synth?: Synthesizer;
    public seq?: Sequencer;
    public readonly showExportMenu = showExportMenu.bind(this);
    public seqUI?: SequencerUI;
    public sBankBuffer: ArrayBuffer;
    protected isExporting;
    protected keyboardMode = false;
    protected readonly showAudioExportMenu = showAudioExportMenu.bind(this);
    protected readonly showVideoExportMenu = showVideoExportMenu.bind(this);
    /**
     * Extra sound bank upload tracking (for rendering audio and file name)
     * @protected
     */
    protected extraBank?: {
        name: string;
        offset: number;
        buffer: ArrayBuffer;
    };
    protected readonly convolverMode: boolean;
    protected renderer?: LiveRenderer;
    private keyboard?: LiveKeyboard;
    private readonly workerMode: boolean;
    private audioWorker?: Worker;
    private soundBankCopyWaiter?: {
        resolve: (buffer: ArrayBuffer) => void;
        reject: (error: Error) => void;
    };
    private synthUI?: SynthesizerUI;
    private musicModeUI?: MusicModeUI;
    private settingsUI?: SpessaSynthSettings;
    private readonly context;
    private readonly audioDelay;

    /**
     * Creates a new midi user interface.
     */
    public constructor(
        context: AudioContext,
        sfBuffer: ArrayBuffer,
        locale: LocaleManager,
        enableDebug = ENABLE_DEBUG
    ) {
        this.localeManager = locale;
        this.context = context;
        this.enableDebug = enableDebug;
        this.isExporting = false;
        this.sBankBuffer = sfBuffer;

        const backend = URLParamUtils.getParam(URLParamUtils.BACKEND);
        this.workerMode = backend ? backend === "worker" : "chrome" in window;
        // Anything set that's not an empty string means convolver
        this.convolverMode = !!URLParamUtils.getParam(URLParamUtils.CONVOLVER);
        this.audioDelay = new DelayNode(context, {
            delayTime: 0
        });
        this.audioDelay.connect(context.destination);

        this.ready = this.initializeContext(context, sfBuffer);
    }

    protected get soundBankID() {
        if (this.extraBank) {
            return EXTRA_BANK_ID;
        }
        return SOUND_BANK_ID;
    }

    protected get isLocalEdition() {
        return "isLocalEdition" in window && window.isLocalEdition;
    }

    public getDLS() {
        showNotification(
            this.localeManager.getLocaleString("locale.convertDls.title"),
            [
                {
                    type: "text",
                    textContent: this.localeManager.getLocaleString(
                        "locale.convertDls.message"
                    )
                },
                {
                    type: "button",
                    textContent:
                        this.localeManager.getLocaleString("locale.yes"),
                    onClick: (n) => {
                        closeNotification(n.id);
                        void this.downloadDesfont();
                    }
                },
                {
                    type: "button",
                    textContent:
                        this.localeManager.getLocaleString("locale.no"),
                    onClick: (n) => {
                        closeNotification(n.id);
                    }
                }
            ],
            99_999_999
        );
    }

    public async reloadSf(sf: ArrayBuffer) {
        if (sf === this.sBankBuffer) {
            return;
        }
        const wasPlaying = this.seq?.paused === false;
        this.seq?.pause();
        const text = sf.slice(8, 12);
        const header = util.readBinaryStringIndexed(
            new IndexedByteArray(text),
            4
        );
        const isDLS = header.toLowerCase() === "dls " && !this.isLocalEdition;
        await this.setSF(sf);
        if (isDLS) {
            setTimeout(() => {
                this.getDLS();
            }, 3000);
        }

        // Resets controllers and resume (only if the song was playing)
        if (wasPlaying && this.seq?.midiData) {
            this.seq.currentTime -= 0.1;
            this.seqUI?.seqPlay();
        }
    }

    /**
     * Starts playing and rendering the midi file
     */
    public play(parsedMidi: MIDIFile[]) {
        if (!this.synth || !this.seq) {
            return;
        }

        this.seq.loadNewSongList(parsedMidi);
        this.seqUI?.seqPlay();
    }

    public async downloadDesfont() {
        // No MIDI is passed, the conversion also has to work when none is loaded
        const sf = await writeSF2.call(this, undefined, {
            trim: false,
            bankID: "main",
            compressionAction: "keep",
            compressionQuality: 0.5,
            writeDefaultModulators: true,
            writeExtendedLimits: true,
            writeEmbeddedSoundBank: false,
            sequencerID: 0,
            software: "SpessaSynth"
        });
        this.saveBlob(new Blob([sf.binary]), sf.fileName);
    }

    public async exportMidi() {
        const mid = await this.seq!.getMIDI();
        const snapshot = await this.synth!.getSnapshot();
        mid.applySnapshot(snapshot);
        const written = mid.writeMIDI();
        this.saveBlob(
            new Blob([written], { type: "audio/midi" }),
            `${this.seqUI!.currentSongTitle || mid.fileName}.mid`
        );
    }

    /**
     * Copies a sound bank's binary buffer back from the audio worker (in chrome mode).
     * Uploading a bank detaches the main thread's copy (making it unusable), so this restores
     * usable buffer on demand without keeping a second copy around.
     * @param bankID
     */
    public async getWorkerSoundBankCopy(bankID: string): Promise<ArrayBuffer> {
        const worker = this.audioWorker;
        if (!worker) {
            throw new Error("Unexpected request without worker!");
        }
        if (this.soundBankCopyWaiter) {
            throw new Error("A sound bank copy is already in progress.");
        }
        console.info("Copying the sound bank back from the worker...");
        return await new Promise<ArrayBuffer>((resolve, reject) => {
            this.soundBankCopyWaiter = {
                resolve: (buffer) => {
                    this.soundBankCopyWaiter = undefined;
                    resolve(buffer);
                },
                reject: (error) => {
                    this.soundBankCopyWaiter = undefined;
                    reject(error);
                }
            };
            worker.postMessage({
                type: "getSoundBankCopy",
                data: bankID,
                channelNumber: -1
            });
        });
    }

    protected saveBlob(blob: Blob, name: string) {
        const url = URL.createObjectURL(blob);
        this.saveUrl(url, name);
    }

    private async setSF(sf: ArrayBuffer) {
        if (!this.synth) {
            throw new Error("Unexpected lack of synth!");
        }
        this.sBankBuffer = sf;
        if (this.synth instanceof WorkletSynthesizer) {
            console.info("Copying array buffer for reuse...");
            const copy = sf.slice();
            console.info("Copy created, transferring to worklet...");
            await this.synth.soundBankManager.addSoundBank(copy, SOUND_BANK_ID);
        } else {
            console.info("Transferring to worker directly...");
            await this.synth.soundBankManager.addSoundBank(sf, SOUND_BANK_ID);
        }
        console.info("Sound bank reloaded successfully.");
    }

    private saveUrl(url: string, name: string) {
        const a = document.createElement("a");
        a.href = url;
        a.download = name;
        a.click();
        console.info(a);
    }

    /**
     * Here are the two synths:
     * Worker is used on Chromium-based browsers to reduce memory usage and to work around the WebAudio bug.
     * Firefox suffers greatly from worker but works great on worklet so it uses worklet.
     * @param context
     * @private
     */
    private async initializeSynth(context: AudioContext) {
        if (this.workerMode) {
            await WorkerSynthesizer.registerPlaybackWorklet(context);
            const worker = new Worker(new URL("worker.ts", import.meta.url), {
                type: "module"
            });

            const synth = new WorkerSynthesizer(
                context,
                worker.postMessage.bind(worker),
                {
                    convolverMode: this.convolverMode
                }
            );
            // Custom handling for worker sound bank copy
            // eslint-disable-next-line unicorn/prefer-add-event-listener
            worker.onmessage = (e) => {
                const data = e.data as {
                    type?: string;
                    data?: {
                        bankID: string;
                        buffer: ArrayBuffer | null;
                    };
                };
                if (data?.type === "soundBankCopyResult") {
                    const waiter = this.soundBankCopyWaiter;
                    if (!waiter) {
                        return;
                    }
                    if (!data.data?.buffer) {
                        waiter.reject(
                            new Error(
                                `No sound bank with ID "${data?.data?.bankID}" is stored in the worker.`
                            )
                        );
                        return;
                    }
                    waiter.resolve(data.data.buffer);
                    return;
                }
                synth.handleWorkerMessage(
                    e.data as Parameters<typeof synth.handleWorkerMessage>[0]
                );
            };
            this.audioWorker = worker;
            return synth;
        } else {
            await context.audioWorklet.addModule(
                `spessasynth_processor.min.js?hash=${SPESSASYNTH_WORKLET_HASH}`
            );
            return new WorkletSynthesizer(context, {
                convolverMode: this.convolverMode
            });
        }
    }

    private async initializeContext(
        context: AudioContext,
        soundBank: ArrayBuffer
    ): Promise<void> {
        if (!context.audioWorklet) {
            alert("Audio worklet is not supported on your browser. Sorry!");
            throw new Error("Audio worklet is not supported");
        }

        // Bind every element with translate-path to translation
        for (const element of document.querySelectorAll("*[translate-path]")) {
            this.localeManager.bindObjectProperty(
                element,
                "textContent",
                element.getAttribute("translate-path") ?? ""
            );
        }

        // Bind every element with translate-path to translation
        for (const element of document.querySelectorAll<HTMLElement>(
            "*[translate-path-description]"
        )) {
            this.localeManager.bindTooltip(
                element,
                element.getAttribute("translate-path-description") ?? ""
            );
        }

        // Ensure that the context is running
        if (context.state !== "running") {
            document.addEventListener("mousedown", () => {
                if (context.state !== "running") {
                    void context.resume();
                }
            });
        }

        // Set the extra bank upload
        prepareExtraBankUpload.call(this);

        // Same with title
        for (const e of document.querySelectorAll("*[translate-path-title]")) {
            const element = e as HTMLElement;
            this.localeManager.bindObjectProperty(
                element,
                "textContent",
                element.getAttribute("translate-path-title") + ".title"
            );
            this.localeManager.bindTooltip(
                element,
                element.getAttribute("translate-path-title") + ".description"
            );
        }

        // Show the descriptions as styled tooltips
        new Tooltip();

        if (this.enableDebug) {
            console.warn("DEBUG ENABLED! DEBUGGING ENABLED!!");
        }

        // Create synth
        const synth = await this.initializeSynth(context);
        this.synth = synth;
        if (this.synth.convolverNode) {
            try {
                this.synth.convolverNode.buffer =
                    await decodeDefaultImpulseResponse(context);
            } catch (error) {
                console.warn(
                    "Could not decode the default convolver impulse response!",
                    error
                );
            }
        }

        synth.connect(this.audioDelay);
        await synth.isReady;

        // Added before the saved bank loads, as core can refuse it
        synth.eventHandler.addEvent(
            "soundBankError",
            "manager-sf-error",
            (e) => {
                if (this.sfError) {
                    this.sfError(e.message);
                }
            }
        );

        await this.setSF(soundBank);

        // Create seq
        this.seq = new Sequencer(synth);

        // Set up web midi link
        // noinspection JSCheckFunctionSignatures
        new WebMIDILinkHandler(this.synth);

        /**
         * Set up renderer
         */
        const canvas: HTMLCanvasElement =
            document.querySelector("#note_canvas")!;

        canvas.width = window.innerWidth * window.devicePixelRatio;
        canvas.height = window.innerHeight * window.devicePixelRatio;

        // The new canvas keyboard is created by the renderer
        this.renderer = new LiveRenderer(
            CHANNEL_COLORS,
            this.synth,
            this.seq,
            this.audioDelay,
            canvas,
            this.localeManager,
            this.workerMode,
            window.SPESSASYNTH_VERSION
        );
        this.keyboard = this.renderer.keyboard;
        this.renderer.startRendering();

        const checkResize = () => {
            this?.renderer?.updateSize();
            this.renderer?.renderOneFrame();
            const h = window.location.hostname;
            // Domain correction
            if (
                h !== "spessasus.github.io" &&
                h !== "localhost" &&
                h !== "127.0.0.1"
            ) {
                window.location.href =
                    "https://spessasus.github.io/SpessaSynth";
            }
        };
        checkResize();
        window.addEventListener("resize", checkResize.bind(this));
        window.addEventListener("orientationchange", checkResize.bind(this));

        // Set up synth UI
        this.synthUI = new SynthesizerUI({
            root: document.querySelector("#synthesizer_controls")!,
            locale: this.localeManager,
            keyboard: this.keyboard,
            synth: this.synth,
            sequencer: this.seq
        });

        // Connect muting to renderer
        this.synthUI.events.on("mute", (channel, isMuted) => {
            this.renderer?.setRenderPart(channel, !isMuted);
            this.keyboard?.onMute(channel, isMuted);
        });
        this.synthUI.events.on("visibilityChange", (shown) =>
            document
                .querySelector(".top_part")
                ?.classList.toggle("synthui_shown", shown)
        );

        // Create a UI for music player mode
        this.musicModeUI = new MusicModeUI(
            document.querySelector("#player_info")!,
            this.localeManager,
            this.seq
        );

        // Create a UI for sequencer
        this.seqUI = new SequencerUI(
            document.querySelector("#sequencer_controls")!,
            this.localeManager,
            this.musicModeUI,
            this.renderer,
            this.synth,
            this.seq
        );

        // Set up settings UI
        this.settingsUI = new SpessaSynthSettings(
            document.querySelector("#settings_div")!,
            this.synth,
            this.seq,
            this.synthUI,
            this.seqUI,
            this.renderer,
            this.keyboard,
            this.musicModeUI,
            this.localeManager,
            this.audioDelay
        );
        this.synthUI.events.on("programChange", (channel) => {
            // QoL: change the keyboard channel to the changed one when user changed it: adjust selector here
            this.keyboard?.selectChannel(channel);

            this.settingsUI!.htmlControls.keyboard.selectedChannel.value =
                channel.toString();
        });

        // Transpose should also preview in pause mode #182
        this.synthUI.events.on("transpose", () =>
            this.renderer?.renderOneFrame()
        );

        // Set up drop file handler
        new DropFileHandler(async (data) => {
            if (data.length === 0) {
                return;
            }
            await this.context.resume();
            this.play(data);
            let firstName = data[0].fileName;
            if (firstName.length > 20) {
                firstName = firstName.slice(0, 20) + "...";
            }
            // Set file name
            document.querySelector("#file_upload")!.textContent = firstName;
            // Show export button (the click listener is added by the main script)
            document.querySelector<HTMLLabelElement>(
                "#export_button"
            )!.style.display = "flex";
            // If demo website, hide demo songs button
            if (!this.isLocalEdition) {
                document.querySelector<HTMLLabelElement>(
                    "#demo_song"
                )!.style.display = "none";
            }
        }, this.reloadSf.bind(this));

        // Add key presses
        // Notes played with the computer keyboard, by key, so they can be released
        // Even after the keyboard mode is turned off or the channel changes
        const heldKeyNotes = new Map<
            string,
            { channel: number; note: number }
        >();
        document.addEventListener(
            "keydown",
            (e) => {
                // Check for control
                if (e.ctrlKey || e.repeat) {
                    // Do not interrupt control shortcuts
                    e.stopImmediatePropagation();
                    return;
                }
                // Let text fields receive their keys (this listener runs in the capture phase)
                const target = e.target;
                if (
                    target instanceof HTMLTextAreaElement ||
                    (target instanceof HTMLInputElement &&
                        !NON_TEXT_INPUT_TYPES.has(target.type)) ||
                    (target instanceof HTMLElement && target.isContentEditable)
                ) {
                    return;
                }
                const key = e.key.toLowerCase();
                if (this.keyboardMode && key !== keybinds.keyboardMode) {
                    e.stopImmediatePropagation();

                    const note = keybinds.keyboardKeys[key];
                    if (note) {
                        const channel = this.keyboard!.channel;
                        this.synth?.noteOn(channel, note, 120);
                        heldKeyNotes.set(key, { channel, note });
                    }
                    return;
                }
                switch (key) {
                    case keybinds.sustainPedal: {
                        this.renderer!.showHoldPedal = true;
                        this.renderer!.renderOneFrame();
                        this.keyboard!.setHoldPedal(true);
                        break;
                    }

                    case keybinds.keyboardMode: {
                        this.keyboardMode = !this.keyboardMode;
                        this.renderer!.showKeyboardMode = this.keyboardMode;
                        this.renderer!.renderOneFrame();
                        break;
                    }

                    case keybinds.synthesizerUIShow: {
                        e.preventDefault();
                        this.synthUI?.toggleVisibility();
                        break;
                    }

                    // The settings key closes the synthesizer UI, the settings close themselves on its key
                    case keybinds.settingsShow: {
                        this.synthUI?.setVisibility(false);
                        break;
                    }

                    case keybinds.blackMidiMode: {
                        e.preventDefault();
                        this.synth?.setSystemParameter(
                            "blackMIDIMode",
                            !this.synth.systemParameters.blackMIDIMode
                        );
                        this.synthUI?.refreshConfiguration();
                        this.renderer?.renderOneFrame();
                        break;
                    }

                    case keybinds.midiPanic: {
                        e.preventDefault();
                        this.synth?.stopAll(true);
                        break;
                    }
                }
            },
            true
        );

        document.addEventListener("keyup", (e) => {
            const key = e.key.toLowerCase();
            // Always release held notes, so they do not get stuck
            const held = heldKeyNotes.get(key);
            if (held) {
                heldKeyNotes.delete(key);
                this.synth?.noteOff(held.channel, held.note);
            }
            // Check for control
            if (e.ctrlKey) {
                // Do not interrupt control shortcuts
                return;
            }
            if (this.keyboardMode) {
                return;
            }
            switch (key) {
                case keybinds.sustainPedal: {
                    this.renderer!.showHoldPedal = false;
                    this.renderer!.renderOneFrame();
                    this.keyboard!.setHoldPedal(false);
                    break;
                }

                default: {
                    break;
                }
            }
        });

        this.renderer.renderOneFrame();
        // This will resume the context on first user interaction
        void context.resume();
        // ANY TEST CODE FOR THE SYNTHESIZER GOES HERE
    }
}
