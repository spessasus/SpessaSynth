import { calculateRGB, RGBAOpacity } from "../../utils/calculate_rgb.js";
import { renderFullFrame } from "./render.js";
import { updateParticles } from "./update_particles.ts";
import { computeNotePositions } from "./compute_note_positions.js";
import {
    calculateGridDimensions,
    renderSingleWaveform,
    renderWaveforms,
    TRIGGER_WINDOW_SAMPLE_SIZE
} from "./render_waveforms.js";
import {
    BasicMIDI,
    type EffectChangeEvent,
    MIDI_DRUM_CHANNEL,
    type MIDIMessage,
    MIDIMessageTypes,
    type MIDISystem,
    type NoteTime,
    SpessaSynthCoreUtils
} from "spessasynth_core";
import { type RendererMode, rendererModes } from "./renderer_modes.ts";
import { DotMatrixDisplay } from "./dot_matrix_display.ts";
import { BaseKeyboard } from "../../canvas_keyboard/base/base_keyboard.ts";
import { OCTAVE } from "../../canvas_keyboard/base/key_style.ts";
import { ProgramTracker } from "./program_tracker.ts";
import { WaveformTrigger } from "./waveform_trigger.ts";
import { clamp } from "../../utils/other.ts";
import {
    createXGRouting,
    getXGInsertionLabels,
    updateXGRouting
} from "./xg_insertion_labels.ts";
import { gsInsertionEffectData } from "../../effects/gs_effect_params.ts";
import { NoteParticles } from "./note_particles.ts";
import { themeList } from "../../themes/theme_list.ts";

/**
 * BaseRenderer.js
 * purpose: renders midi file and channel waveforms to a canvas
 */

export interface NoteToRender {
    xPos: number;
    yPos: number;
    height: number;
    width: number;
    stroke: number;
    color: CanvasGradient;
    pressedProgress: number;
    velocity: number;
}

export interface RendererSnapshot {
    rendererMode: RendererMode;
    noteFallingTime: number;
    noteAfterTriggerTime: number;
    lineThickness: number;
    waveMultiplier: number;
    renderNotes: boolean;
    showPresetNames: boolean;
    drawActiveNotes: boolean;
    showVisualPitch: boolean;
    renderParticles: boolean;
    particleAmount: number;
    particleHeight: number;
    particleSize: number;
    particleBrightness: number;
    particleWidth: number;
    renderDotDisplay: boolean;
    renderOnlyUsed: boolean;
    stabilizeWaveforms: boolean;
    dynamicGain: boolean;
    exponentialGain: boolean;
    logarithmicFrequency: boolean;
    keyRange: { min: number; max: number };
    notesFall: boolean;
    sideways: boolean;
    timeOffset: number;
    parts: Omit<RendererPart, "waveform">[];
    texts: RendererTexts;
    highPerformanceMode: boolean;
    workerMode: boolean;
}

const EFX_SCALE_FACTOR = 0.3;

// Analysers
export const ANALYSER_SMOOTHING = 0.4;
const WAVE_MULTIPLIER = 2;
const ANALYSER_STROKE = 2;

// Note rendering
const DARKER_MULTIPLIER = 0.6;
const GRADIENT_DARKEN = 0.5;
export const STROKE_THICKNESS = 1;
export const NOTE_MARGIN = 1;
export const FONT_SIZE = 13;
export const PRESET_NAMES_FONT_SIZE = 16;
export const PRESSED_EFFECT_TIME = 0.6;

// Limits
export const MIN_NOTE_HEIGHT_PX = 2;
export const MAX_NOTES = 81_572;

interface RendererNoteTimes {
    notes: NoteTime[];
    renderStartIndex: number;
}

interface RendererColor {
    plain: string;
    primary: CanvasGradient;
    darker: CanvasGradient;
    gradient: CanvasGradient;
    sideways: CanvasGradient;
    sidewaysDarker: CanvasGradient;
}

interface RendererTexts {
    timeSignature: string;
    holdPedal: string;
    keyboardMode: string;
    efxName: string;
}

interface RendererPart {
    visualPitchTranspose: number;
    transpose: number;
    isDrum: boolean;
    efxAssign: boolean;
    /**
     * The XG insertion label, empty if none are routed to this part.
     */
    xgInsertion: string;
    waveform: Float32Array;
    waveformLength: number;
    render: boolean;
}

export interface RenderBounds {
    x: number;
    y: number;
    width: number;
    height: number;
}

/**
 * Abstracted for CLI usage
 */
export interface RendererLocaleBinder {
    bindObjectProperty<K>(
        object: K,
        propertyName: keyof K,
        localePath: string,
        formattingArguments?: (string | number)[]
    ): void;
}

/**
 * Abstracted for CLI usage
 */
export type RendererCanvasFactory = (
    width: number,
    height: number
) => HTMLCanvasElement | OffscreenCanvas;

export const browserCanvasFactory: RendererCanvasFactory = (width, height) =>
    new OffscreenCanvas(width, height);

/**
 * The base renderer, contains the shared rendering pipeline.
 */
export abstract class BaseRenderer<K extends BaseKeyboard = BaseKeyboard> {
    // Params
    /**
     * Milliseconds
     */
    public noteFallingTime = 1000;
    /**
     * Milliseconds
     */
    public noteAfterTriggerTime = 0;
    public lineThickness = ANALYSER_STROKE;
    public waveMultiplier = WAVE_MULTIPLIER;
    public rendererMode: RendererMode = rendererModes.waveformsMode;
    // Toggles
    public showHoldPedal = false;
    public showKeyboardMode = false;
    public renderNotes = true;
    public drawActiveNotes = true;
    public showVisualPitch = true;
    public renderParticles = false;
    public renderDotDisplay = true;
    public renderOnlyUsed = false;
    public showFps = true;
    public showEngineMode = true;
    public vertical = false;
    // Fft config
    public exponentialGain = true;
    public logarithmicFrequency = true;
    public dynamicGain = false;
    // Offsets
    public timeOffset = 0;
    public notesOnScreen = 0;
    public readonly renderChannels = new Array<boolean>(16).fill(true);
    public readonly texts: RendererTexts = {
        timeSignature: "4/4",
        holdPedal: "",
        keyboardMode: "",
        efxName: "EFX"
    };
    /**
     * The renderer's attached keyboard.
     */
    public readonly keyboard: K;
    public readonly noteParticles;
    public readonly canvas: HTMLCanvasElement | OffscreenCanvas;
    /**
     * Forces a single frame to be rendered
     */
    protected forceRenderOneFrame = false;
    protected version: string;
    /**
     * True = notes go down
     * False = notes go up
     */
    protected notesFall = true;
    protected readonly ctx:
        CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
    protected bounds: Readonly<RenderBounds> = {
        x: 0,
        y: 0,
        width: 0,
        height: 0
    };
    protected keyboardBounds = {
        x: 0,
        y: 0,
        width: 0,
        height: 0
    };
    /**
     * X offset relative to the note positions (so in vertical mode it's actually y offset)
     */
    protected xOffset = 0;
    /**
     * Extra width of the note's layout (in vertical mode it's the height),
     * letting animations stretch the axis along which the keys are spread
     */
    protected widthOffset = 0;
    /**
     * The maximum points in a single waveform stroke.
     * Splitting the stroke is faster for software canvases,
     * but slower for hardware accelerated ones.
     */
    protected waveformStrokeChunk = Infinity;
    /**
     * The number of samples to display for each waveform, before the drum multiplier.
     */
    protected waveformDisplayLength = 1024;
    /**
     * The minimum trigger search window, in samples of the waveform buffer.
     */
    protected waveformTriggerWindow = TRIGGER_WINDOW_SAMPLE_SIZE;

    protected readonly voicesPlaying = new Array<boolean>(16).fill(false);
    protected readonly colors = new Array<RendererColor>();
    protected readonly renderFullFrame = renderFullFrame.bind(this);
    protected readonly updateParticles = updateParticles.bind(this);
    protected readonly computeNotePositions = computeNotePositions.bind(this);
    protected readonly renderWaveforms = renderWaveforms.bind(this);
    protected readonly renderSingleWaveform = renderSingleWaveform.bind(this);
    protected readonly programTracker = new ProgramTracker();
    // Every block starts with its defaults, like a fresh synthesizer
    protected readonly xgRouting = createXGRouting();
    protected readonly dotMatrix;

    protected colorRenderWidth = -1;
    protected colorRenderHeight = -1;
    protected frameTimeStart = performance.now();
    protected noteTimes?: RendererNoteTimes[];
    protected workerMode;
    protected system: MIDISystem = "gs";
    protected convolverMode = false;
    protected currentTempo = 120;
    protected playbackRate = 1;
    protected transpose = 0;
    // Theme-controlled canvas colors, refreshed by updateCanvasColors
    protected hudColor = "#fff";
    protected canvasBackgroundStart = "#000";
    protected canvasBackgroundEnd = "#000";
    protected canvasOverlayColor = "rgba(0, 0, 0, 0.8)";
    protected readonly parts = Array.from(
        { length: 16 },
        // eslint-disable-next-line unicorn/consistent-function-scoping
        (_, i): RendererPart => ({
            visualPitchTranspose: 0,
            transpose: 0,
            isDrum: i % 16 === MIDI_DRUM_CHANNEL,
            efxAssign: false,
            xgInsertion: "",
            waveform: new Float32Array(32_768),
            waveformLength: 1024,
            render: true
        })
    );
    /**
     * The oscilloscope trigger of each part, which keeps the waveform history.
     */
    protected readonly waveformTriggers = Array.from(
        { length: 16 },
        // eslint-disable-next-line unicorn/consistent-function-scoping
        () => new WaveformTrigger()
    );
    private canvasColorTheme = "";
    private canvasColorTransitioning = false;

    /**
     * Creates a new midi renderer for rendering notes visually.
     */
    protected constructor(
        channelColors: string[],
        canvas: HTMLCanvasElement | OffscreenCanvas,
        ctx: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D,
        locale: RendererLocaleBinder,
        workletMode: boolean,
        version = "",
        keyboard: K,
        canvasFactory: RendererCanvasFactory = browserCanvasFactory
    ) {
        this.version = "v" + version;
        this.canvas = canvas;
        this.workerMode = workletMode;

        // Will be updated by locale manager
        locale.bindObjectProperty(
            this.texts,
            "holdPedal",
            "locale.synthesizerController.holdPedalDown"
        );
        locale.bindObjectProperty(
            this.texts,
            "keyboardMode",
            "locale.synthesizerController.keyboardMode"
        );

        this.ctx = ctx;
        this.keyboard = keyboard;

        this.dotMatrix = new DotMatrixDisplay(ctx, canvasFactory);
        this.noteParticles = new NoteParticles(canvasFactory);

        // Note colors
        this.computeColors(channelColors);
    }

    protected _keyRange = {
        min: 0,
        max: 127
    };

    /**
     * The range of displayed MIDI keys
     */
    public get keyRange() {
        return this._keyRange;
    }

    /**
     * The range of displayed MIDI keys
     */
    public set keyRange(value) {
        if (value.max === undefined || value.min === undefined) {
            throw new TypeError("No min or max property!");
        }
        value = this.normalizeRange(value);
        this._keyRange = value;
        this.keyboard.setKeyRange(value);
    }

    protected get width() {
        return this.bounds.width;
    }

    protected get height() {
        return this.bounds.height;
    }

    // To be set by inheriting renderers
    protected abstract get highPerformanceMode(): boolean;

    // Only the first 16 channels
    protected _showPresetNames = true;

    protected get showPresetNames() {
        return this._showPresetNames;
    }

    protected set showPresetNames(value: boolean) {
        this._showPresetNames = value;
    }

    protected _stabilizeWaveforms = true;

    protected get stabilizeWaveforms() {
        return this._stabilizeWaveforms;
    }

    protected set stabilizeWaveforms(v: boolean) {
        this._stabilizeWaveforms = v;
    }

    private get actualWidth() {
        return "clientWidth" in this.canvas
            ? this.canvas.clientWidth
            : this.canvas.width;
    }

    private get actualHeight() {
        return "clientHeight" in this.canvas
            ? this.canvas.clientHeight
            : this.canvas.height;
    }

    public clearRendererMatrix() {
        this.dotMatrix.clear();
    }

    public setRendererMode(mode: RendererMode) {
        this.rendererMode = mode;
    }

    public getWaveformGrid(): {
        channels: number[];
        columns: number;
        rows: number;
    } {
        const usedPartsSize = this.programTracker.usedParts.size;
        let channels: number[];
        if (
            (this.rendererMode === rendererModes.waveformsMode ||
                this.rendererMode === rendererModes.filledWaveformsMode ||
                this.rendererMode === rendererModes.spectrumSplitMode) &&
            this.renderOnlyUsed &&
            usedPartsSize > 0
        ) {
            channels = Array.from(this.programTracker.usedParts).sort(
                (a, b) => a - b
            );
            // Include channels that have EFX labels even if they have no notes
            for (let i = 0; i < this.parts.length; i++) {
                const part = this.parts[i];
                if (
                    (part.efxAssign || part.xgInsertion) &&
                    !channels.includes(i)
                ) {
                    channels.push(i);
                    channels.sort((a, b) => a - b);
                }
            }
        } else {
            channels = [];
            for (let i = 0; i < this.parts.length; i++) {
                channels.push(i);
            }
        }

        const dims = calculateGridDimensions(channels.length);
        const columns = dims[0];
        const rows = dims[1];

        // Ensure drums land in the last row when it's partial
        // So they are wide
        const channelCount = channels.length;
        const lastRowFull = channelCount % columns === 0;
        if (!lastRowFull) {
            const firstIndexInLastRow = (rows - 1) * columns;
            const drumIndex = channels.indexOf(MIDI_DRUM_CHANNEL);
            if (drumIndex !== -1 && drumIndex < firstIndexInLastRow) {
                const swapChannel = channels[firstIndexInLastRow];
                channels[firstIndexInLastRow] = 9;
                channels[drumIndex] = swapChannel;
            }
        }

        return { channels, columns, rows };
    }

    public calculateNoteTimes(mid: BasicMIDI) {
        const MIN_NOTE_TIME = 0.02;
        const times = mid.getNoteTimes(MIN_NOTE_TIME);
        // Special and cool case (triangle.mid)
        for (const t of times) {
            if (t.length === 1) {
                const n = t[0];
                if (n.length === -1) {
                    n.length = mid.duration;
                }
            }
        }
        this.noteTimes = times.map((t) => {
            return {
                notes: t,
                renderStartIndex: 0
            };
        });
        console.info(
            `%cFinished loading note times and ready to render the sequence!`,
            SpessaSynthCoreUtils.ConsoleColors.info
        );
    }

    public setRenderPart(part: number, render: boolean) {
        // The notes are only tracked for the first 16 channels
        if (part >= this.parts.length) {
            return;
        }
        this.parts[part].render = render;
        this.renderChannels[part] = render;
    }

    public getSnapshot(): RendererSnapshot {
        return {
            rendererMode: this.rendererMode,
            noteFallingTime: this.noteFallingTime,
            noteAfterTriggerTime: this.noteAfterTriggerTime,
            lineThickness: this.lineThickness,
            waveMultiplier: this.waveMultiplier,
            renderNotes: this.renderNotes,
            showPresetNames: this.showPresetNames,
            drawActiveNotes: this.drawActiveNotes,
            showVisualPitch: this.showVisualPitch,
            renderParticles: this.renderParticles,
            particleAmount: this.noteParticles.amount,
            particleHeight: this.noteParticles.height,
            particleSize: this.noteParticles.size,
            particleBrightness: this.noteParticles.brightness,
            particleWidth: this.noteParticles.width,
            renderDotDisplay: this.renderDotDisplay,
            renderOnlyUsed: this.renderOnlyUsed,
            stabilizeWaveforms: this.stabilizeWaveforms,
            dynamicGain: this.dynamicGain,
            exponentialGain: this.exponentialGain,
            logarithmicFrequency: this.logarithmicFrequency,
            keyRange: { ...this.keyRange },
            notesFall: this.notesFall,
            sideways: this.vertical,
            timeOffset: this.timeOffset,
            parts: this.parts.map((p) => {
                const { waveform, ...rest } = p;
                void waveform;
                return { ...rest };
            }),
            texts: { ...this.texts },
            highPerformanceMode: this.highPerformanceMode,
            workerMode: this.workerMode
        };
    }

    public applySnapshot(snapshot: RendererSnapshot) {
        this.rendererMode = snapshot.rendererMode;
        this.noteFallingTime = snapshot.noteFallingTime;
        this.noteAfterTriggerTime = snapshot.noteAfterTriggerTime;
        this.lineThickness = snapshot.lineThickness;
        this.waveMultiplier = snapshot.waveMultiplier;
        this.renderNotes = snapshot.renderNotes;
        this.showPresetNames = snapshot.showPresetNames;
        this.drawActiveNotes = snapshot.drawActiveNotes;
        this.showVisualPitch = snapshot.showVisualPitch;
        this.renderParticles = snapshot.renderParticles;
        this.noteParticles.amount = snapshot.particleAmount;
        this.noteParticles.height = snapshot.particleHeight;
        this.noteParticles.size = snapshot.particleSize;
        this.noteParticles.brightness = snapshot.particleBrightness;
        this.noteParticles.width = snapshot.particleWidth;
        this.renderDotDisplay = snapshot.renderDotDisplay;
        this.renderOnlyUsed = snapshot.renderOnlyUsed;
        this.stabilizeWaveforms = snapshot.stabilizeWaveforms;
        this.dynamicGain = snapshot.dynamicGain;
        this.exponentialGain = snapshot.exponentialGain;
        this.logarithmicFrequency = snapshot.logarithmicFrequency;
        this.keyRange = { ...snapshot.keyRange };
        this.notesFall = snapshot.notesFall;
        this.vertical = snapshot.sideways;
        this.timeOffset = snapshot.timeOffset;
        for (let i = 0; i < this.parts.length; i++) {
            const src = snapshot.parts[i];
            const dst = this.parts[i];
            dst.visualPitchTranspose = src.visualPitchTranspose;
            dst.transpose = src.transpose;
            dst.isDrum = src.isDrum;
            dst.efxAssign = src.efxAssign;
            dst.waveformLength = src.waveformLength;
            dst.render = src.render;
            this.renderChannels[i] = src.render;
        }
        Object.assign(this.texts, snapshot.texts);
        this.workerMode = snapshot.workerMode;
    }

    /**
     * Updates the GS insertion name and the XG insertion labels from an effect change.
     * @param e the effect change event.
     */
    protected effectChange(e: EffectChangeEvent) {
        if (e.effect === "gsInsertion") {
            if (e.parameter === "type") {
                this.texts.efxName =
                    gsInsertionEffectData.find((fx) => fx.type === e.value)
                        ?.name ?? "Thru";
            }
            return;
        }
        if (!updateXGRouting(this.xgRouting, e)) {
            return;
        }
        const labels = getXGInsertionLabels(this.xgRouting);
        for (const [channel, label] of labels.entries()) {
            if (channel < this.parts.length) {
                this.parts[channel].xgInsertion = label;
            }
        }
    }

    protected normalizeRange(range: { min: number; max: number }) {
        let min = clamp(Math.floor(Math.min(range.min, range.max)), 0, 127);
        let max = clamp(Math.floor(Math.max(range.min, range.max)), 0, 127);
        if (max - min + 1 < OCTAVE) {
            const center = (min + max) / 2;
            const rangeRadius = (OCTAVE - 1) / 2;
            const maximumRangeStart = 127 - OCTAVE + 1;
            min = clamp(Math.floor(center - rangeRadius), 0, maximumRangeStart);
            max = min + OCTAVE - 1;
        }
        return { min, max };
    }

    /**
     * Handles a sequencer meta event.
     * @param e The meta event.
     */
    protected handleMetaEvent(e: MIDIMessage) {
        if (
            e.statusByte === MIDIMessageTypes.timeSignature &&
            e.data.length >= 2
        ) {
            this.texts.timeSignature = `${e.data[0]}/${2 ** e.data[1]}`;
        }
        if (e.statusByte === MIDIMessageTypes.setTempo && e.data.length >= 3) {
            // Big endian
            const ticksPerBeat =
                (e.data[0] << 16) | (e.data[1] << 8) | e.data[2];
            if (ticksPerBeat > 0) {
                this.currentTempo =
                    (60_000_000 / ticksPerBeat) * this.playbackRate;
            }
        }
    }

    /**
     * Clears the frame before drawing.
     * Abstracted for offline to paint a background.
     */
    protected clearFrame() {
        this.ctx.clearRect(0, 0, this.actualWidth, this.actualHeight);
    }

    /**
     * Reads theme-controlled canvas and note colors from the CSS variables.
     * Re-reads only when the theme changes or during a theme color transition.
     */
    protected updateCanvasColors() {
        if (typeof document === "undefined") {
            return;
        }
        const root = document.documentElement;
        const isTransitioning = root.style.length > 0;
        const theme = root.dataset.theme ?? "";
        if (
            theme === this.canvasColorTheme &&
            isTransitioning === this.canvasColorTransitioning
        ) {
            return;
        }
        this.canvasColorTheme = theme;
        this.canvasColorTransitioning = isTransitioning;
        const style = getComputedStyle(root);
        const readValue = (name: string, fallback: string) =>
            style.getPropertyValue(name).trim() || fallback;
        this.hudColor = readValue("--canvas-hud-text-color", "#fff");
        this.canvasBackgroundStart = readValue(
            "--canvas-background-start",
            "#000"
        );
        this.canvasBackgroundEnd = readValue("--canvas-background-end", "#000");
        // Adding the light only works on a dark background
        this.noteParticles.additive =
            themeList[theme as keyof typeof themeList]?.type !== "light";
        this.canvasOverlayColor = readValue(
            "--background-image-overlay",
            "rgba(0, 0, 0, 0.8)"
        );
        // Note colors are excluded from the theme transition, so they switch instantly
        const noteColors = this.colors.map((color, i) =>
            readValue(`--note-color-${i}`, color.plain)
        );
        this.keyboard.setChannelColors(noteColors);
        this.computeColors(noteColors);
    }

    protected calculateRenderArea() {
        this.keyboard.vertical = this.vertical;
        const cssWidth = this.actualWidth;
        const cssHeight = this.actualHeight;

        if (!this.keyboard.shown) {
            // Keyboard is not there
            this.keyboardBounds = { x: 0, y: 0, width: 0, height: 0 };
            this.bounds = {
                x: 0,
                y: 0,
                width: cssWidth,
                height: cssHeight
            };
            return;
        }

        if (this.vertical) {
            const width = Math.min(
                cssWidth,
                this.keyboard.getCurrentHeight(cssHeight)
            );
            const keyboardOnLeft = !this.notesFall;
            this.keyboardBounds = {
                x: keyboardOnLeft ? 0 : cssWidth - width,
                y: 0,
                width,
                height: cssHeight
            };
            this.bounds = {
                x: keyboardOnLeft ? width : 0,
                y: 0,
                width: cssWidth - width,
                height: cssHeight
            };
            return;
        }

        const height = Math.min(
            cssHeight,
            this.keyboard.getCurrentHeight(cssWidth)
        );
        const keyboardOnTop = !this.notesFall;
        this.keyboardBounds = {
            x: 0,
            y: keyboardOnTop ? 0 : cssHeight - height,
            width: cssWidth,
            height
        };
        this.bounds = {
            x: 0,
            y: keyboardOnTop ? height : 0,
            width: cssWidth,
            height: cssHeight - height
        };
    }

    protected computeColors(colors: string[]) {
        this.colors.length = 0;
        this.noteParticles.setColors(colors);
        this.colorRenderWidth = this.width;
        this.colorRenderHeight = this.height;
        for (
            let channelNumber = 0;
            channelNumber < colors.length;
            channelNumber++
        ) {
            const color = colors[channelNumber];
            const primary = this.ctx.createLinearGradient(
                0,
                0,
                this.width / 128,
                0
            );

            primary.addColorStop(
                0,
                calculateRGB(color, (v) => v * GRADIENT_DARKEN)
            ); // Darker color
            primary.addColorStop(1, color); // Brighter color

            const darker = this.ctx.createLinearGradient(
                0,
                0,
                this.width / 128,
                0
            );

            darker.addColorStop(
                0,
                calculateRGB(
                    color,
                    (v) => v * GRADIENT_DARKEN * DARKER_MULTIPLIER
                )
            ); // Darker color
            darker.addColorStop(
                1,
                calculateRGB(color, (v) => v * DARKER_MULTIPLIER)
            ); // Brighter color

            const x = channelNumber % 4;
            const y = Math.floor(channelNumber / 4);
            const waveWidth = this.width / 4;
            const waveHeight = this.height / 4;
            const relativeX = waveWidth * x;
            const relativeY = waveHeight * y + waveHeight;
            const gradient = this.ctx.createLinearGradient(
                relativeX,
                relativeY - waveHeight,
                relativeX,
                relativeY + waveHeight * 0.5
            );
            gradient.addColorStop(0, color);
            gradient.addColorStop(1, RGBAOpacity(color, 0));

            const sideways = this.ctx.createLinearGradient(
                0,
                0,
                0,
                this.width / 128
            );
            sideways.addColorStop(
                0,
                calculateRGB(color, (v) => v * GRADIENT_DARKEN)
            ); // Darker color
            sideways.addColorStop(1, color); // Brighter color

            const sidewaysDarker = this.ctx.createLinearGradient(
                0,
                0,
                0,
                this.width / 128
            );

            sidewaysDarker.addColorStop(
                0,
                calculateRGB(
                    color,
                    (v) => v * GRADIENT_DARKEN * DARKER_MULTIPLIER
                )
            ); // Darker color
            sidewaysDarker.addColorStop(
                1,
                calculateRGB(color, (v) => v * DARKER_MULTIPLIER)
            ); // Brighter color

            this.colors.push({
                plain: color,
                primary,
                darker,
                gradient,
                sideways,
                sidewaysDarker
            });
        }
    }

    protected abstract renderSplitSpectrum(): void;
    protected abstract renderBigSpectrum(): void;

    protected drawEFX(
        channel: number,
        relativeX: number,
        relativeY: number,
        cellWidth: number,
        cellHeight: number
    ) {
        const ctx = this.ctx;
        ctx.fillStyle = this.colors[channel].darker;
        const waveWidth = cellWidth;
        const waveHeight = cellHeight;
        const right = relativeX + waveWidth;
        const top = relativeY;
        const part = this.parts[channel];
        const text = part.efxAssign ? this.texts.efxName : part.xgInsertion;

        // Measure at a reference size, the text width scales linearly with the font size
        const referenceSize = waveHeight;
        ctx.font = `${referenceSize}px monospace`;
        const maxWidth = waveWidth * EFX_SCALE_FACTOR;
        const maxHeight = waveHeight * EFX_SCALE_FACTOR;

        // XG labels join multiple effects with "+"
        // Stack them one per line if
        // That allows a larger font than a single line
        const singleLineSize = Math.min(
            (maxWidth / ctx.measureText(text).width) * referenceSize,
            maxHeight
        );
        const lines = text.split("+");
        let widestLine = 0;
        for (const line of lines) {
            widestLine = Math.max(widestLine, ctx.measureText(line).width);
        }
        const stackedSize = Math.min(
            (maxWidth / widestLine) * referenceSize,
            maxHeight / lines.length
        );

        ctx.textBaseline = "top";
        ctx.textAlign = "end";
        if (stackedSize > singleLineSize) {
            const fontSize = Math.floor(stackedSize);
            ctx.font = `${fontSize}px monospace`;
            for (let i = 0; i < lines.length; i++) {
                ctx.fillText(lines[i], right, top + i * fontSize);
            }
        } else {
            ctx.font = `${Math.floor(singleLineSize)}px monospace`;
            ctx.fillText(text, right, top);
        }
    }
}
