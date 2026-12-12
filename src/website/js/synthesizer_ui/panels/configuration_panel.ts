import {
    closeNotification,
    showNotification
} from "../../notification/notification.ts";
import { Meter } from "../widgets/meter.ts";
import type { LocaleManager } from "../../manager/locale_manager.ts";
import { type InterpolationType, InterpolationTypes } from "spessasynth_core";
import { URLParamUtils } from "../../utils/url_params.ts";
import type { Sequencer } from "spessasynth_lib";
import { type PanelContext, SynthUIPanel } from "./panel.ts";
import { createRow } from "../widgets/dom.ts";
import { LOCALE_PATH as SYNTHUI_LOCALE_PATH } from "../shared.ts";

const LOCALE_PATH = "locale.synthesizerController.effectsConfig.misc.";

type ToggleName =
    | "drumEditing"
    | "customVibrato"
    | "msgsCutoff"
    | "msgsKeyShift"
    | "blackMidiMode";

/**
 * A yes/no meter. It keeps the value it shows, so a drag that ends on the same value sends nothing.
 */
class Toggle {
    public readonly meter;
    private value;

    /**
     * Creates the meter.
     * @param locale the locale manager.
     * @param path the locale path inside the panel's path.
     * @param def the value shown at the start.
     * @param yesNo the localized texts for the two values.
     * @param onChange called when a drag changes the value.
     */
    public constructor(
        locale: LocaleManager,
        path: string,
        def: boolean,
        yesNo: { yes: string; no: string },
        onChange: (enable: boolean) => unknown
    ) {
        this.value = def;
        this.meter = new Meter({
            localePath: LOCALE_PATH + path,
            locale: locale,
            def: def ? 1 : 0,
            min: 0,
            max: 1,
            transform: (v) => (v === 1 ? ": " + yesNo.yes : ": " + yesNo.no),
            onEdit: (v) => {
                const enable = Math.round(v) === 1;
                if (enable === this.value) {
                    return;
                }
                this.set(enable);
                onChange(enable);
            }
        });
    }

    /**
     * Shows a value without calling onChange.
     */
    public set(value: boolean) {
        this.value = value;
        this.meter.update(value ? 1 : 0);
    }
}

function input(
    locale: LocaleManager,
    pathTitle: string,
    callback: (v: number) => unknown,
    initial: number,
    min: number,
    max: number
) {
    const wrapperDiv = document.createElement("div");
    wrapperDiv.classList.add("synthui_button", "synthui_input");
    const label = document.createElement("label");
    wrapperDiv.append(label);
    locale.bindObjectProperty(
        label,
        "textContent",
        LOCALE_PATH + pathTitle + ".title"
    );
    locale.bindTooltip(wrapperDiv, LOCALE_PATH + pathTitle + ".description");
    const input = document.createElement("input");
    input.type = "number";
    input.min = min.toString();
    input.max = max.toString();
    input.value = initial.toString();
    input.addEventListener("keydown", (e) => e.stopPropagation());
    input.addEventListener("change", () => {
        let v = Number.parseInt(input.value);
        if (Number.isNaN(v)) {
            return;
        }
        v = Math.max(min, Math.min(max, v));
        input.value = v.toString();
        callback(v);
    });
    wrapperDiv.append(input);

    return wrapperDiv;
}

/**
 * The interpolation types in the order of the selector, with their locale keys.
 */
const INTERPOLATION_OPTIONS = [
    [InterpolationTypes.linear, "linear"],
    [InterpolationTypes.nearestNeighbor, "nearestNeighbor"],
    [InterpolationTypes.hermite, "cubic"],
    [InterpolationTypes.sinc32, "sinc32"],
    // Meant for offline rendering
    [InterpolationTypes.sinc128, "sinc128"]
] as const;

/**
 * Master pan, interpolation, sample rate, voice cap and the synth's yes/no options.
 */
export class ConfigurationPanel extends SynthUIPanel {
    private readonly toggles = new Map<ToggleName, Toggle>();

    /**
     * Creates the panel.
     * @param context what the synthesizer UI gives every panel.
     * @param sequencer the sequencer, moved back a bit when drum editing turns off.
     * @param voiceMeter the main voice meter, its maximum follows the voice cap.
     */
    public constructor(
        context: PanelContext,
        sequencer: Sequencer,
        voiceMeter: Meter
    ) {
        super(context, LOCALE_PATH);

        // Master pan, changed too rarely to sit next to the tabs
        const panMeter = new Meter({
            smooth: true,
            localePath: SYNTHUI_LOCALE_PATH + "mainPanMeter",
            locale: this.locale,
            min: -1,
            max: 1,
            def: 0,
            onEdit: (v) => {
                this.synth.setSystemParameter("pan", v);
                // System parameters send no events
                panMeter.update(v);
            }
        });
        const globalControls = document.createElement("div");
        globalControls.classList.add("synthui_global_controls");
        globalControls.append(panMeter.div);
        this.wrapper.append(globalControls);

        // Buttons, selects, inputs
        {
            const paramWrapper = createRow();
            this.wrapper.append(paramWrapper);

            // Interpolation
            const interpolation = document.createElement("select");
            interpolation.classList.add("synthui_button");
            const INTERP_PATH = LOCALE_PATH + "interpolation.";
            this.locale.bindTooltip(interpolation, INTERP_PATH + "description");
            for (const [type, name] of INTERPOLATION_OPTIONS) {
                const option = document.createElement("option");
                option.value = type.toString();
                // Cubic is the default
                option.selected = type === InterpolationTypes.hermite;
                this.locale.bindObjectProperty(
                    option,
                    "textContent",
                    INTERP_PATH + name
                );
                interpolation.append(option);
            }
            interpolation.addEventListener("change", () => {
                this.synth.setSystemParameter(
                    "interpolationType",
                    Number.parseInt(interpolation.value) as InterpolationType
                );
            });
            paramWrapper.append(interpolation);

            paramWrapper.append(
                input(
                    this.locale,
                    "sampleRate",
                    (rate) => {
                        const n = showNotification(
                            this.locale.getLocaleString(
                                "locale.warnings.warning"
                            ),
                            [
                                {
                                    type: "text",
                                    textContent: this.locale.getLocaleString(
                                        LOCALE_PATH + "sampleRate.warning"
                                    )
                                },
                                {
                                    type: "button",
                                    textContent:
                                        this.locale.getLocaleString(
                                            "locale.yes"
                                        ),
                                    listeners: {
                                        click: () => {
                                            URLParamUtils.setParam(
                                                URLParamUtils.SAMPLE_RATE,
                                                rate.toString()
                                            );
                                        }
                                    }
                                },
                                {
                                    type: "button",
                                    textContent:
                                        this.locale.getLocaleString(
                                            "locale.no"
                                        ),
                                    listeners: {
                                        click: () => {
                                            closeNotification(n.id);
                                        }
                                    }
                                }
                            ],
                            999_999,
                            true
                        );
                    },
                    this.synth.context.sampleRate,
                    8000,
                    384_000
                )
            );

            paramWrapper.append(
                input(
                    this.locale,
                    "voiceCap",
                    (cap) => {
                        this.synth.setSystemParameter("voiceCap", cap);
                        voiceMeter.max = cap;
                    },
                    this.synth.systemParameters.voiceCap,
                    1,
                    10_000
                )
            );
        }

        // Toggles
        const paramWrapper = createRow();
        this.wrapper.append(paramWrapper);

        // Allow dynamic updates that way
        const yesNo = {
            yes: "",
            no: ""
        };
        this.locale.bindObjectProperty(yesNo, "yes", "locale.yes");
        this.locale.bindObjectProperty(yesNo, "no", "locale.no");

        const toggles: [ToggleName, boolean, (enable: boolean) => unknown][] = [
            [
                "drumEditing",
                true,
                (enable) => {
                    if (enable) {
                        this.synth.setSystemParameter("drumLock", false);
                        return;
                    }
                    this.synth.reset();
                    this.synth.setSystemParameter("drumLock", true);
                    sequencer.currentTime -= 0.1;
                }
            ],
            [
                "customVibrato",
                false,
                (enable) =>
                    this.synth.setSystemParameter("customVibrato", enable)
            ],
            [
                "msgsCutoff",
                false,
                (enable) =>
                    this.synth.setSystemParameter("monophonicRetrigger", enable)
            ],
            [
                "msgsKeyShift",
                false,
                (enable) =>
                    this.synth.setSystemParameter("pitchBasedKeyShift", enable)
            ],
            [
                "blackMidiMode",
                false,
                (enable) =>
                    this.synth.setSystemParameter("blackMIDIMode", enable)
            ]
        ];
        for (const [name, def, onChange] of toggles) {
            const toggle = new Toggle(this.locale, name, def, yesNo, onChange);
            paramWrapper.append(toggle.meter.div);
            this.toggles.set(name, toggle);
        }

        context.addResetHandler(() => {
            this.synth.setSystemParameter("drumLock", false);
            this.refreshToggles();
        });
    }

    /**
     * Shows the synth's current drum editing and black MIDI mode.
     * Both can change without this panel (the reset button, the black MIDI key),
     * and system parameters send no events.
     */
    public refreshToggles() {
        this.toggles
            .get("drumEditing")
            ?.set(!this.synth.systemParameters.drumLock);
        this.toggles
            .get("blackMidiMode")
            ?.set(this.synth.systemParameters.blackMIDIMode);
    }
}
