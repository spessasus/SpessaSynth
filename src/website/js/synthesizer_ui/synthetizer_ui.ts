import { ANIMATION_REFLOW_TIME } from "../utils/animation_utils.js";
import {
    type AnalyzedMessage,
    DEFAULT_GLOBAL_SYSTEM_PARAMETERS,
    MIDIUtils
} from "spessasynth_core";
import type { Sequencer } from "spessasynth_lib";
import { LOCALE_PATH } from "./shared.ts";
import type { LocaleManager } from "../manager/locale_manager.ts";
import type { LiveKeyboard } from "../canvas_keyboard/live/live_keyboard.ts";
import { Meter } from "./widgets/meter.ts";
import { ConfigurationPanel } from "./panels/configuration_panel.ts";
import type { Synthesizer } from "../utils/synthesizer.ts";
import {
    gsChorusEffectData,
    gsDelayEffectData,
    gsReverbEffectData
} from "../effects/gs_effect_params.ts";
import { GSInsertionPanel } from "./panels/gs_insertion_panel.ts";
import { GSEffectPanel } from "./panels/gs_effect_panel.ts";
import { GSEqualizerPanel } from "./panels/gs_equalizer_panel.ts";
import {
    xgChorusData,
    xgInsertionData,
    xgReverbData,
    xgVariationData
} from "../effects/xg_effect_params.ts";
import { XGEffectPanel } from "./panels/xg_effect_panel.ts";
import { ChannelStripList } from "./channels/channel_strip_list.ts";
import { PresetListView } from "./widgets/preset_list_view.ts";
import { UserDrumSetPanel } from "./panels/user_drum_set_panel.ts";
import { SynthUITabs } from "./tabs.ts";
import { SynthUIEvents } from "./synthui_events.ts";
import { createLocalizedButton } from "./widgets/dom.ts";
import {
    ConvolverPanel,
    createConvolverModeToggle
} from "./panels/convolver_panel.ts";
import type { PanelContext } from "./panels/panel.ts";
import { PresetLists } from "./presets.ts";

export interface SynthesizerUIOptions {
    /**
     * The element to create the synthesizer UI in.
     */
    root: HTMLElement;
    locale: LocaleManager;
    keyboard: LiveKeyboard;
    synth: Synthesizer;
    sequencer: Sequencer;
}

/**
 * The synthesizer UI: the main controls, the tabs and their panels.
 */
export class SynthesizerUI {
    public readonly events = new SynthUIEvents();
    protected readonly synth: Synthesizer;
    protected readonly locale: LocaleManager;
    protected readonly sequencer: Sequencer;
    protected readonly voiceMeter: Meter;
    protected readonly volumeController: Meter;
    protected readonly transposeController: Meter;
    protected readonly mainControllerDiv: HTMLDivElement;
    protected readonly channelStrips;
    protected readonly configuration;
    protected readonly gsInsertion;
    /**
     * Called by the GS/XG reset button, the panels add their own.
     */
    protected readonly resetHandlers = new Array<() => unknown>();
    protected readonly uiDiv: HTMLDivElement;
    protected showOnlyUsedEnabled = false;
    protected animationId = -1;
    protected readonly presets;
    private peakVoices = 0;
    private shown = false;

    public constructor(options: SynthesizerUIOptions) {
        const { synth, sequencer: seq } = options;
        this.uiDiv = document.createElement("div");
        this.uiDiv.classList.add("synthui_root");
        options.root.append(this.uiDiv);
        this.uiDiv.style.visibility = "visible";

        this.locale = options.locale;
        this.synth = synth;
        this.presets = new PresetLists(synth);
        this.sequencer = seq;

        seq.eventHandler.addEvent("songChange", "synthui-song-change", () => {
            this.setOnlyUsedControllersVisible(this.showOnlyUsedEnabled);
        });

        this.presets.onChange(() => this.preparePresetListViews());

        const tabList = document.createElement("div");
        // Create main controller
        {
            /**
             * Voice meter
             */
            this.voiceMeter = new Meter({
                smooth: true,
                localePath: LOCALE_PATH + "mainVoiceMeter",
                markerLocalePath: LOCALE_PATH + "mainVoiceMeter.peak",
                locale: this.locale,
                min: 0,
                max: DEFAULT_GLOBAL_SYSTEM_PARAMETERS.voiceCap,
                def: 0
            });

            /**
             * Volume controller
             */
            this.volumeController = new Meter({
                smooth: true,
                localePath: LOCALE_PATH + "mainVolumeMeter",
                locale: this.locale,
                min: 0,
                max: 1000,
                def: 100,
                onEdit: (v) => {
                    this.synth.setSystemParameter("gain", Math.round(v) / 100);
                    this.volumeController.update(v);
                }
            });

            /**
             * Transpose controller
             */
            this.transposeController = new Meter({
                smooth: true,
                localePath: LOCALE_PATH + "mainTransposeMeter",
                locale: this.locale,
                min: -12,
                max: 12,
                def: 0,
                onEdit: (v) => {
                    const pitch = Math.round(v * 2) / 2;
                    const keyShift = Math.trunc(pitch);
                    // Limit to half semitone precision
                    this.synth.setSystemParameter("keyShift", keyShift);
                    this.synth.setSystemParameter(
                        "fineTune",
                        (pitch - keyShift) * 100
                    );
                    this.transposeController.update(pitch);
                    this.events.emit("transpose");
                },
                activeChangeCallback: (active) => {
                    this.channelStrips.setVisibleFrom(0, !active);
                }
            });

            // Note killer
            const midiPanicButton = createLocalizedButton(
                this.locale,
                LOCALE_PATH + "midiPanic",
                () => this.synth.stopAll(true)
            );
            midiPanicButton.classList.add("synthui_fit_button");

            // System reset buttons
            const resetSynth = (system: "gs" | "xg") => {
                // Unlock everything
                for (const handler of this.resetHandlers) {
                    handler();
                }
                // Reset transpose
                this.synth.setSystemParameter("keyShift", 0);
                this.synth.setSystemParameter("fineTune", 0);
                this.transposeController.update(0);
                const resetMessage = MIDIUtils.reset(0, system).data;
                this.synth.systemExclusive(resetMessage);
                this.events.emit("reset", resetMessage);
            };

            const resetButtons = document.createElement("div");
            resetButtons.classList.add("synthui_button_group");
            for (const system of ["gs", "xg"] as const) {
                const button = createLocalizedButton(
                    this.locale,
                    LOCALE_PATH + `${system}Reset`,
                    () => resetSynth(system)
                );
                button.classList.add("synthui_fit_button");
                resetButtons.append(button);
            }

            /**
             * Tab strip, the buttons are added with the tabs
             */
            const tabStrip = document.createElement("div");
            tabStrip.classList.add("synthui_tab_strip");
            tabList.classList.add("synthui_tab_list");
            tabList.setAttribute("role", "tablist");
            tabStrip.append(tabList);

            const stripFill = document.createElement("div");
            stripFill.classList.add("synthui_tab_strip_fill");
            tabStrip.append(stripFill);

            // Controls that must stay reachable from every tab
            const masterControls = document.createElement("div");
            masterControls.classList.add("synthui_master_controls");
            masterControls.append(
                this.volumeController.div,
                this.transposeController.div,
                midiPanicButton,
                resetButtons
            );
            tabStrip.append(masterControls);

            /**
             * Main controller
             */
            const controller = document.createElement("div");
            controller.classList.add("synthui_dropdown");
            this.uiDiv.append(controller);

            // Channel controller shower
            const showControllerButton = createLocalizedButton(
                this.locale,
                LOCALE_PATH + "toggleButton",
                () => this.toggleVisibility()
            );

            // Main synth div
            this.uiDiv.append(this.voiceMeter.div);
            this.uiDiv.append(showControllerButton);
            controller.append(tabStrip);
            this.mainControllerDiv = controller;
        }

        // Create tabs
        {
            const context: PanelContext = {
                synth: this.synth,
                locale: this.locale,
                snapshot: this.synth.getSnapshot(),
                addResetHandler: (handler) => this.resetHandlers.push(handler)
            };

            const reverb = new GSEffectPanel(
                context,
                "gsReverb",
                gsReverbEffectData,
                LOCALE_PATH + "effectsConfig.reverb.",
                (parameter, value) =>
                    MIDIUtils.fromAnalyzedMessage({
                        type: "GS Reverb Param",
                        parameter,
                        value
                    }),
                4
            );
            reverb.wrapper.append(
                createConvolverModeToggle(
                    this.locale,
                    this.synth.convolverNode !== undefined
                )
            );
            // Optional convolver, replaces standard reverb
            const convolver = this.synth.convolverNode
                ? new ConvolverPanel(context)
                : undefined;
            const chorus = new GSEffectPanel(
                context,
                "gsChorus",
                gsChorusEffectData,
                LOCALE_PATH + "effectsConfig.chorus.",
                (parameter, value) =>
                    MIDIUtils.fromAnalyzedMessage({
                        type: "GS Chorus Param",
                        parameter,
                        value
                    }),
                2
            );
            const delay = new GSEffectPanel(
                context,
                "gsDelay",
                gsDelayEffectData,
                LOCALE_PATH + "effectsConfig.delay.",
                (parameter, value) =>
                    MIDIUtils.fromAnalyzedMessage({
                        type: "GS Delay Param",
                        parameter,
                        value
                    }),
                0
            );
            const equalizer = new GSEqualizerPanel(context);
            this.gsInsertion = new GSInsertionPanel(context);

            const xgReverb = new XGEffectPanel(
                context,
                "xgReverb",
                xgReverbData,
                (parameter, value) =>
                    MIDIUtils.fromAnalyzedMessage({
                        type: "XG Reverb Param",
                        parameter,
                        value
                    } as AnalyzedMessage.XGReverbParam)
            );
            const xgChorus = new XGEffectPanel(
                context,
                "xgChorus",
                xgChorusData,
                (parameter, value) =>
                    MIDIUtils.fromAnalyzedMessage({
                        type: "XG Chorus Param",
                        parameter,
                        value
                    } as AnalyzedMessage.XGChorusParam)
            );
            const xgVariation = new XGEffectPanel(
                context,
                "xgVariation",
                xgVariationData,
                (parameter, value) =>
                    MIDIUtils.fromAnalyzedMessage({
                        type: "XG Variation Param",
                        parameter,
                        value
                    } as AnalyzedMessage.XGVariationParam)
            );
            const xgInsertion = new XGEffectPanel(
                context,
                "xgInsertion",
                xgInsertionData,
                (parameter, value, insertionNumber) =>
                    MIDIUtils.fromAnalyzedMessage({
                        type: "XG Insertion Param",
                        insertionNumber,
                        parameter,
                        value
                    } as AnalyzedMessage.XGInsertionParam)
            );
            this.channelStrips = new ChannelStripList({
                synth: this.synth,
                locale: this.locale,
                events: this.events,
                presets: this.presets,
                addResetHandler: (handler) => this.resetHandlers.push(handler)
            });
            // Show only used
            const showOnlyUsedButton = document.createElement("button");
            this.locale.bindObjectProperty(
                showOnlyUsedButton,
                "textContent",
                LOCALE_PATH + "showOnlyUsed.title"
            );
            this.locale.bindTooltip(
                showOnlyUsedButton,
                LOCALE_PATH + "showOnlyUsed.description"
            );
            showOnlyUsedButton.classList.add(
                "synthui_group_button",
                "synthui_group_toggle"
            );
            showOnlyUsedButton.setAttribute("aria-pressed", "false");
            showOnlyUsedButton.addEventListener("click", () => {
                this.showOnlyUsedEnabled = !this.showOnlyUsedEnabled;
                showOnlyUsedButton.classList.toggle(
                    "enabled",
                    this.showOnlyUsedEnabled
                );
                showOnlyUsedButton.setAttribute(
                    "aria-pressed",
                    String(this.showOnlyUsedEnabled)
                );
                this.setOnlyUsedControllersVisible(this.showOnlyUsedEnabled);
            });

            this.channelStrips.toolbar.append(showOnlyUsedButton);

            this.configuration = new ConfigurationPanel(
                context,
                this.sequencer,
                this.voiceMeter
            );

            // User drum set
            const userDrumSetPanel = new UserDrumSetPanel(
                context,
                this.presets,
                this.events,
                options.keyboard
            );

            // It lives on through its own listeners
            new SynthUITabs(
                tabList,
                this.mainControllerDiv,
                {
                    gsReverb: convolver?.wrapper ?? reverb.wrapper,
                    gsChorus: chorus.wrapper,
                    gsDelay: delay.wrapper,
                    gsEqualizer: equalizer.wrapper,
                    gsInsertion: this.gsInsertion.wrapper,
                    xgReverb: xgReverb.wrapper,
                    xgChorus: xgChorus.wrapper,
                    xgVariation: xgVariation.wrapper,
                    xgInsertion: xgInsertion.wrapper,
                    channels: this.channelStrips.element,
                    configuration: this.configuration.wrapper,
                    gsUserDrumSet: userDrumSetPanel.wrapper
                },
                this.synth,
                this.locale
            );
        }

        this.synth.eventHandler.addEvent("reset", "synthui-peak-voices", () => {
            this.peakVoices = 0;
            this.voiceMeter.setMarker(undefined);
        });

        window.setInterval(this.updateVoicesAmount.bind(this), 100);

        this.preparePresetListViews();
    }

    public toggleVisibility() {
        this.setVisibility(!this.shown);
    }

    public setVisibility(shown: boolean) {
        if (shown === this.shown) {
            return;
        }
        this.shown = shown;
        window.clearTimeout(this.animationId);
        const controller = this.mainControllerDiv;
        if (shown) {
            controller.style.display = "block";
            this.animationId = window.setTimeout(() => {
                controller.classList.add("shown");
            }, ANIMATION_REFLOW_TIME);
        } else {
            controller.classList.remove("shown");
            this.animationId = window.setTimeout(() => {
                controller.style.display = "none";
            }, 200);
        }
        this.events.emit("visibilityChange", shown);
    }

    /**
     * Redraws the configuration toggles after something outside changed their parameters.
     */
    public refreshConfiguration() {
        this.configuration.refreshToggles();
    }

    protected preparePresetListViews() {
        for (const list of [this.presets.melodic, this.presets.drums]) {
            setTimeout(() => {
                PresetListView.for(list, this.locale).prepare();
            }, 100);
        }
    }

    protected updateVoicesAmount() {
        const voices = this.synth.voiceCount;
        this.voiceMeter.update(voices);
        if (voices > this.peakVoices) {
            this.peakVoices = voices;
            this.voiceMeter.setMarker(voices);
        }

        this.channelStrips.updateVoices();
    }

    private setOnlyUsedControllersVisible(enabled: boolean) {
        this.showOnlyUsedEnabled = enabled;
        if (!this.sequencer.midiData) {
            return;
        }
        if (!enabled) {
            this.channelStrips.setUsedChannels(undefined);
            // Remember about insertion buttons
            this.gsInsertion.setUsedChannels(undefined);
            return;
        }
        const usedChannels = new Set<number>();
        const mid = this.sequencer.midiData;
        for (const t of mid.tracks) {
            const used = t.channels;
            const port = t.port;
            const offset = mid.portChannelOffsetMap[port];
            for (const v of used) {
                usedChannels.add(v + offset);
            }
        }
        this.channelStrips.setUsedChannels(usedChannels);
        this.gsInsertion.setUsedChannels(usedChannels);
    }
}
