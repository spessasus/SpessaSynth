import {
    type ChannelMIDIParameter,
    type ChannelMIDIParameterChangeEvent,
    DEFAULT_MIDI_CONTROLLERS,
    type MIDIController,
    MIDIControllers,
    MIDIPatchTools,
    type ProgramChangeEvent
} from "spessasynth_core";
import type { LocaleManager } from "../../manager/locale_manager.ts";
import type { Synthesizer } from "../../utils/synthesizer.ts";
import type { SynthUIEvents } from "../synthui_events.ts";
import {
    type ChannelControllerKey,
    ICON_SIZE,
    LOCALE_PATH,
    type PresetListElement
} from "../shared.ts";
import { Meter, type MeterOptions } from "../widgets/meter.ts";
import { PresetSelector } from "../widgets/preset_selector.ts";
import { IconButton } from "../widgets/icon_button.ts";
import { sendChannelParameter, sendUnlocked } from "../sending.ts";
import {
    getDrumsSvg,
    getEmptyMicSvg,
    getMicSvg,
    getMuteSvg,
    getNoteSvg,
    getVolumeSvg
} from "../../utils/icons.ts";
import { Ut } from "../../utils/other.ts";
import { CHANNEL_COLOR_VARIABLES } from "../../renderer/base/channel_colors.ts";
import { controllerGroups } from "./controller_groups.ts";

const MONO_ON = "<pre>M</pre>";
const POLY_ON = "<pre>P</pre>";

/**
 * The plain controller meters, in the order they are shown.
 */
const CONTROLLER_METERS: [MIDIController, string][] = [
    [MIDIControllers.pan, "panMeter"],
    [MIDIControllers.expression, "expressionMeter"],
    [MIDIControllers.mainVolume, "volumeMeter"],
    [MIDIControllers.modulationWheel, "modulationWheelMeter"],
    [MIDIControllers.reverbDepth, "reverbMeter"],
    [MIDIControllers.chorusDepth, "chorusMeter"],
    [MIDIControllers.variationDepth, "variationMeter"],
    [MIDIControllers.brightness, "filterMeter"],
    [MIDIControllers.filterResonance, "resonanceMeter"],
    [MIDIControllers.attackTime, "attackMeter"],
    [MIDIControllers.releaseTime, "releaseMeter"],
    [MIDIControllers.decayTime, "decayMeter"],
    [MIDIControllers.vibratoRate, "vibratoRateMeter"],
    [MIDIControllers.vibratoDepth, "vibratoDepthMeter"],
    [MIDIControllers.vibratoDelay, "vibratoDelayMeter"]
];

export interface ChannelStripOptions {
    channel: number;
    synth: Synthesizer;
    locale: LocaleManager;
    events: SynthUIEvents;
    onMuteClick: (channel: number) => unknown;
    onSoloClick: (channel: number) => unknown;
    /**
     * Called when dragging the fine tune meter starts and ends.
     */
    onFineTuneActive: (active: boolean) => unknown;
}

/**
 * One channel's meters, preset selector and buttons in the channels tab.
 * Mute and solo are kept by the list, the strip only draws their icons.
 */
export class ChannelStrip {
    public readonly element;
    private readonly channel;
    private readonly synth;
    private readonly midiChannel;
    private readonly locale;
    private readonly color;
    private readonly voiceMeter;
    private readonly meters = new Map<ChannelControllerKey, Meter>();
    private readonly preset;
    private readonly soloButton;
    private readonly muteButton;
    private readonly drumsToggle;
    private readonly polyMonoButton;
    private isDrum;
    private isPoly;
    // The icons setMuteIcons last drew, undefined before the first call
    private mutedIcon?: boolean;
    private soloedIcon?: boolean;

    public constructor(options: ChannelStripOptions) {
        const { channel, synth, locale, events } = options;
        this.channel = channel;
        this.synth = synth;
        this.locale = locale;
        this.color =
            CHANNEL_COLOR_VARIABLES[channel % CHANNEL_COLOR_VARIABLES.length];
        const ch = synth.midiChannels[channel];
        this.midiChannel = ch;

        this.element = document.createElement("div");
        this.element.classList.add("synthui_channel_strip");

        this.voiceMeter = this.createMeter("voiceMeter", {
            smooth: true,
            min: 0,
            max: 100,
            def: 0
        });

        this.addParameterMeter(
            "pitchWheel",
            "pitchBendMeter",
            {
                def: 8192,
                max: 16_383,
                transform: (value) => (value - 8192).toString()
            },
            (value) => synth.pitchWheel(channel, value)
        );

        for (const [cc, name] of CONTROLLER_METERS) {
            this.addControllerMeter(cc, name);
        }

        // Portamento time
        // Custom control to set portamento on off as well
        const lockPortamento = (locked: boolean) => {
            ch.lockController(MIDIControllers.portamentoTime, locked);
            ch.lockController(MIDIControllers.portamentoOnOff, locked);
        };
        this.meters.set(
            MIDIControllers.portamentoTime,
            this.createMeter("portamentoTimeMeter", {
                min: 0,
                max: 127,
                def: 0,
                onEdit: (value, meter) =>
                    sendUnlocked(meter.isLocked, lockPortamento, () => {
                        synth.controllerChange(
                            channel,
                            MIDIControllers.portamentoTime,
                            Math.round(value)
                        );
                        synth.controllerChange(
                            channel,
                            MIDIControllers.portamentoOnOff,
                            value > 0 ? 127 : 0
                        );
                    }),
                onLock: lockPortamento
            })
        );

        // Don't allow locking portamento control
        this.addControllerMeter(
            MIDIControllers.portamentoControl,
            "portamentoControlMeter",
            false
        );

        // These parameters can only be set via GS system exclusive
        for (const [parameter, name] of [
            ["velocitySenseDepth", "velocitySenseDepthMeter"],
            ["velocitySenseOffset", "velocitySenseOffsetMeter"]
        ] as const) {
            this.addParameterMeter(parameter, name, { def: 64 }, (value) =>
                sendChannelParameter(synth, channel, parameter, value)
            );
        }

        // System parameters send no events, so their meters are redrawn here
        this.meters.set(
            "systemKeyShift",
            this.createMeter("transposeMeter", {
                smooth: true,
                min: -36,
                max: 36,
                def: 0,
                onEdit: (value, meter) => {
                    value = Math.trunc(value);
                    ch.setSystemParameter("keyShift", value);
                    meter.update(value);
                    events.emit("transpose");
                }
            })
        );
        this.meters.set(
            "systemFineTune",
            this.createMeter("fineTuneMeter", {
                smooth: true,
                min: -100,
                max: 100,
                def: 0,
                onEdit: (value, meter) => {
                    value = Math.round(value);
                    ch.setSystemParameter("fineTune", value);
                    meter.update(value);
                },
                activeChangeCallback: options.onFineTuneActive
            })
        );
        this.meters.set(
            "gain",
            this.createMeter("gainMeter", {
                smooth: true,
                min: 0,
                max: 5,
                def: 1,
                onEdit: (value, meter) => {
                    value = Math.round(value * 100) / 100;
                    ch.setSystemParameter("gain", value);
                    meter.update(value);
                }
            })
        );

        this.preset = new PresetSelector(
            [], // Empty for now
            locale,
            LOCALE_PATH + "channelController.presetSelector",
            [channel + 1],
            (patch) => {
                ch.setSystemParameter("presetLock", false);
                // GS drum kits are told apart by the bank too,
                // But outside GS the MSB is the drum flag, so only the LSB is sent there
                if (!patch.isGMGSDrum || synth.midiParameters.system === "gs") {
                    synth.controllerChange(
                        channel,
                        MIDIControllers.bankSelect,
                        patch.bankMSB
                    );
                }
                synth.controllerChange(
                    channel,
                    MIDIControllers.bankSelectLSB,
                    patch.bankLSB
                );
                synth.programChange(channel, patch.program);
                events.emit("programChange", channel);
                // The selector locks the preset after this
            },
            (locked) => ch.setSystemParameter("presetLock", locked)
        );
        this.element.append(this.preset.mainButton);

        this.soloButton = this.addButton("soloButton", () =>
            options.onSoloClick(channel)
        );
        this.muteButton = this.addButton("muteButton", () =>
            options.onMuteClick(channel)
        );
        this.setMuteIcons(false, false);

        this.drumsToggle = this.addButton("drumToggleButton", () => {
            if (this.preset.isLocked) {
                ch.setSystemParameter("presetLock", false);
            }
            ch.setDrums(!ch.patch.isDrum);
            // Lock selector, this locks the preset lock automatically
            this.preset.setLocked(true);
        });
        this.isDrum = ch.patch.isDrum;
        this.drumsToggle.setIcon(
            this.isDrum ? getDrumsSvg(ICON_SIZE) : getNoteSvg(ICON_SIZE)
        );

        // The click only sends, the polyMode event redraws the button.
        // A second click before that event comes back sends the same mode again.
        // That only repeats the first click, so the button still waits for the event
        this.polyMonoButton = this.addButton("polyMonoButton", () =>
            synth.controllerChange(
                channel,
                this.isPoly
                    ? MIDIControllers.monoModeOn
                    : MIDIControllers.polyModeOn,
                0
            )
        );
        this.isPoly = ch.midiParameters.polyMode;
        this.showPolyMode();
    }

    public setController(cc: MIDIController, value: number) {
        this.meters.get(cc)?.update(value);
    }

    public handleChannelParamChange(e: ChannelMIDIParameterChangeEvent) {
        if (e.parameter === "polyMode") {
            this.isPoly = e.value;
            this.showPolyMode();
            return;
        }
        if (typeof e.value === "number") {
            this.meters.get(e.parameter)?.update(e.value);
        }
    }

    public handleProgramChange(
        e: ProgramChangeEvent,
        list: PresetListElement[]
    ) {
        if (this.isDrum !== e.isDrum) {
            this.isDrum = e.isDrum;
            this.drumsToggle.setIcon(
                e.isDrum ? getDrumsSvg(ICON_SIZE) : getNoteSvg(ICON_SIZE)
            );
        }
        this.preset.reload(list);
        this.preset.set(e);
    }

    /**
     * Loads a new preset list and shows the channel's preset from it.
     */
    public reloadPresets(list: PresetListElement[]) {
        // Core sends no program change when the bank changes without a reset, so show the channel's preset
        this.preset.reload(list);
        const patch = this.midiChannel.patch;
        if (list.some((p) => MIDIPatchTools.matches(p, patch))) {
            this.preset.set(patch);
        } else if (list.length > 0) {
            this.preset.set(list[0], true);
        }
    }

    public setVoiceCount(voices: number, synthHasVoices: boolean) {
        this.voiceMeter.update(voices);
        this.element.classList.toggle(
            "no_voices",
            voices < 1 && synthHasVoices
        );
    }

    public setMuteIcons(userMuted: boolean, soloed: boolean) {
        if (userMuted !== this.mutedIcon) {
            this.mutedIcon = userMuted;
            this.muteButton.setIcon(
                userMuted ? getMuteSvg(ICON_SIZE) : getVolumeSvg(ICON_SIZE)
            );
        }
        if (soloed !== this.soloedIcon) {
            this.soloedIcon = soloed;
            this.soloButton.setIcon(
                soloed ? getMicSvg(ICON_SIZE) : getEmptyMicSvg(ICON_SIZE)
            );
        }
    }

    /**
     * The GS/XG reset button's part for this channel: unlocks everything and resets the system parameters.
     * Mute and solo are reset by the list.
     */
    public resetLocal() {
        for (const meter of this.meters.values()) {
            if (meter.isLocked) {
                meter.toggleLock();
            }
        }
        if (this.preset.isLocked) {
            this.preset.setLocked(false);
        }
        const ch = this.midiChannel;
        // System parameters send no events, so their meters are redrawn here
        // Transpose (only key shift)
        ch.setSystemParameter("keyShift", 0);
        this.meters.get("systemKeyShift")?.update(0);
        ch.setSystemParameter("fineTune", 0);
        this.meters.get("systemFineTune")?.reset();
        ch.setSystemParameter("gain", 1);
        this.meters.get("gain")?.reset();

        ch.lockMIDIParameter("efxAssign", false);
        // The reset message sends a polyMode event for every channel, which redraws the button
        ch.lockMIDIParameter("polyMode", false);
    }

    /**
     * Called on the synth's reset event: the controller meters go back to their defaults.
     */
    public resetControllerMeters() {
        for (const [key, meter] of this.meters) {
            // Only the CC meters, the MIDI parameter meters follow their channelParamChange events
            if (typeof key === "number") {
                meter.reset();
            }
        }
    }

    /**
     * Shows the given meters of the controller groups and hides the other grouped ones.
     */
    public showKeys(keys: readonly ChannelControllerKey[]) {
        for (const group of Object.values(controllerGroups)) {
            for (const key of group) {
                Ut.hide(this.meters.get(key)?.div);
            }
        }
        for (const key of keys) {
            Ut.show(this.meters.get(key)?.div);
        }
    }

    /**
     * Stops or starts drawing the meters, while the synthesizer UI is hidden or shown.
     */
    public setMetersShown(shown: boolean) {
        for (const meter of [this.voiceMeter, ...this.meters.values()]) {
            if (shown) {
                meter.show();
            } else {
                meter.hide();
            }
        }
    }

    private showPolyMode() {
        this.polyMonoButton.setIcon(this.isPoly ? POLY_ON : MONO_ON);
        // The M is red, like an enabled EFX button
        this.polyMonoButton.element.classList.toggle("enabled", !this.isPoly);
    }

    private createMeter(
        name: string,
        options: Omit<MeterOptions, "color" | "localePath" | "locale">
    ) {
        const meter = new Meter({
            ...options,
            color: this.color,
            localePath: LOCALE_PATH + "channelController." + name,
            locale: this.locale,
            localeArgs: [this.channel + 1]
        });
        this.element.append(meter.div);
        return meter;
    }

    private addControllerMeter(
        cc: MIDIController,
        name: string,
        allowLocking = true
    ) {
        const lock = (locked: boolean) =>
            this.midiChannel.lockController(cc, locked);
        this.meters.set(
            cc,
            this.createMeter(name, {
                min: 0,
                max: 127,
                def: DEFAULT_MIDI_CONTROLLERS[cc] >> 7,
                onEdit: (value, meter) =>
                    sendUnlocked(meter.isLocked, lock, () =>
                        this.synth.controllerChange(
                            this.channel,
                            cc,
                            Math.round(value)
                        )
                    ),
                onLock: allowLocking ? lock : undefined
            })
        );
    }

    private addParameterMeter(
        parameter: keyof ChannelMIDIParameter,
        name: string,
        options: Pick<MeterOptions, "def" | "max" | "transform">,
        send: (value: number) => unknown
    ) {
        const lock = (locked: boolean) =>
            this.midiChannel.lockMIDIParameter(parameter, locked);
        this.meters.set(
            parameter,
            this.createMeter(name, {
                min: 0,
                max: 127,
                ...options,
                onEdit: (value, meter) =>
                    sendUnlocked(meter.isLocked, lock, () =>
                        send(Math.round(value))
                    ),
                onLock: lock
            })
        );
    }

    private addButton(name: string, onClick: () => unknown) {
        const button = new IconButton(
            this.locale,
            LOCALE_PATH + `channelController.${name}.description`,
            [this.channel + 1],
            onClick
        );
        this.element.append(button.element);
        return button;
    }
}
