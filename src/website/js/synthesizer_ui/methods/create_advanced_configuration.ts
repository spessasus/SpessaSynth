import {
    closeNotification,
    showNotification
} from "../../notification/notification.js";
import { SynthesizerUI } from "../synthetizer_ui.js";
import { Meter } from "./synthui_meter.ts";
import { Ut } from "../../utils/other.js";
import type { LocaleManager } from "../../manager/locale_manager.ts";
import { type InterpolationType, InterpolationTypes } from "spessasynth_core";
import { URLParamUtils } from "../../utils/url_params.ts";

const LOCALE_PATH = "locale.synthesizerController.effectsConfig.misc.";

function toggleMeter(
    locale: LocaleManager,
    path: string,
    callback: (v: boolean) => unknown,
    def: boolean,
    yesNo: { yes: string; no: string }
) {
    let value = def;
    const meter = new Meter({
        color: "",
        localePath: LOCALE_PATH + path,
        locale: locale,
        def: def ? 1 : 0,
        min: 0,
        max: 1,
        transform: (v) => (v === 1 ? ": " + yesNo.yes : ": " + yesNo.no),
        onEdit: (v) => {
            v = Math.round(v);
            if ((v === 1) === value) {
                return;
            }
            value = v === 1;
            meter.update(v);
            callback(value);
        }
    });
    return meter;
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

export function createAdvancedConfiguration(
    this: SynthesizerUI
): HTMLDivElement {
    const wrapper = document.createElement("div");
    wrapper.classList.add("effect_wrapper", "synthui_tab");
    Ut.hide(wrapper);

    // Title
    const title = document.createElement("h2");
    this.locale.bindObjectProperty(title, "textContent", LOCALE_PATH + "title");
    wrapper.append(title);

    // Subtitle
    const effectSubtitle = document.createElement("h4");
    this.locale.bindObjectProperty(
        effectSubtitle,
        "textContent",
        LOCALE_PATH + "description"
    );
    wrapper.append(effectSubtitle);

    // Master pan, changed too rarely to sit next to the tabs
    const globalControls = document.createElement("div");
    globalControls.classList.add("synthui_global_controls");
    globalControls.append(this.panController.div);
    wrapper.append(globalControls);

    // Buttons, selects, inputs
    {
        const paramWrapper = document.createElement("div");
        paramWrapper.classList.add("effect_wrapper_params");
        wrapper.append(paramWrapper);

        // Interpolation
        {
            const interpolation = document.createElement("select");
            interpolation.classList.add("synthui_button");
            const INTERP_PATH = LOCALE_PATH + "interpolation.";
            this.locale.bindTooltip(interpolation, INTERP_PATH + "description");
            /**
             * Linear
             */
            const linear = document.createElement("option");
            linear.value = InterpolationTypes.linear.toString();
            this.locale.bindObjectProperty(
                linear,
                "textContent",
                INTERP_PATH + "linear"
            );
            interpolation.append(linear);

            /**
             * Nearest neighbor
             */
            const nearest = document.createElement("option");
            nearest.value = InterpolationTypes.nearestNeighbor.toString();
            this.locale.bindObjectProperty(
                nearest,
                "textContent",
                INTERP_PATH + "nearestNeighbor"
            );
            interpolation.append(nearest);

            /**
             * Cubic (default)
             */
            const cubic = document.createElement("option");
            cubic.value = InterpolationTypes.hermite.toString();
            cubic.selected = true;
            this.locale.bindObjectProperty(
                cubic,
                "textContent",
                INTERP_PATH + "cubic"
            );
            interpolation.append(cubic);

            /**
             * Sinc 32-point
             */
            const sinc32 = document.createElement("option");
            sinc32.value = InterpolationTypes.sinc32.toString();
            this.locale.bindObjectProperty(
                sinc32,
                "textContent",
                INTERP_PATH + "sinc32"
            );
            interpolation.append(sinc32);

            /**
             * Sinc 128-point (meant for offline rendering)
             */
            const sinc128 = document.createElement("option");
            sinc128.value = InterpolationTypes.sinc128.toString();
            this.locale.bindObjectProperty(
                sinc128,
                "textContent",
                INTERP_PATH + "sinc128"
            );
            interpolation.append(sinc128);

            interpolation.addEventListener("change", () => {
                this.synth.setSystemParameter(
                    "interpolationType",
                    Number.parseInt(interpolation.value) as InterpolationType
                );
            });

            paramWrapper.append(interpolation);
        }

        paramWrapper.append(
            input(
                this.locale,
                "sampleRate",
                (rate) => {
                    const n = showNotification(
                        this.locale.getLocaleString("locale.warnings.warning"),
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
                                    this.locale.getLocaleString("locale.yes"),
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
                                    this.locale.getLocaleString("locale.no"),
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
                    this.voiceMeter.max = cap;
                },
                this.synth.systemParameters.voiceCap,
                1,
                10_000
            )
        );
    }

    // Toggles
    {
        const paramWrapper = document.createElement("div");
        paramWrapper.classList.add("effect_wrapper_params");
        wrapper.append(paramWrapper);

        // Allow dynamic updates that way
        const yesNo = {
            yes: "",
            no: ""
        };
        this.locale.bindObjectProperty(yesNo, "yes", "locale.yes");
        this.locale.bindObjectProperty(yesNo, "no", "locale.no");

        paramWrapper.append(
            toggleMeter(
                this.locale,
                "drumEditing",
                (enable) => {
                    if (enable) {
                        this.synth.setSystemParameter("drumLock", false);
                    } else {
                        this.synth.reset();
                        this.synth.setSystemParameter("drumLock", true);
                        if (this.sequencer) {
                            this.sequencer.currentTime -= 0.1;
                        }
                    }
                },
                true,
                yesNo
            ).div
        );
        paramWrapper.append(
            toggleMeter(
                this.locale,
                "customVibrato",
                (enable) => {
                    this.synth.setSystemParameter("customVibrato", enable);
                },
                false,
                yesNo
            ).div
        );
        paramWrapper.append(
            toggleMeter(
                this.locale,
                "msgsCutoff",
                (enable) => {
                    this.synth.setSystemParameter(
                        "monophonicRetrigger",
                        enable
                    );
                },
                false,
                yesNo
            ).div
        );

        paramWrapper.append(
            toggleMeter(
                this.locale,
                "msgsKeyShift",
                (enable) => {
                    this.synth.setSystemParameter("pitchBasedKeyShift", enable);
                },
                false,
                yesNo
            ).div
        );

        paramWrapper.append(
            toggleMeter(
                this.locale,
                "blackMidiMode",
                (enable) => {
                    this.synth.setSystemParameter("blackMIDIMode", enable);
                },
                false,
                yesNo
            ).div
        );
    }

    return wrapper;
}
