import { LOCALE_PATH } from "../shared.ts";
import { showNotification } from "../../notification/notification.ts";
import { URLParamUtils } from "../../utils/url_params.ts";
import type { LocaleManager } from "../../manager/locale_manager.ts";
import { type PanelContext, SynthUIPanel } from "./panel.ts";

/**
 * Creates the link that reloads the page with or without the convolver reverb.
 * @param locale the locale manager.
 * @param isConvolverMode whether the page uses the convolver reverb now.
 */
export function createConvolverModeToggle(
    locale: LocaleManager,
    isConvolverMode: boolean
) {
    const toggle = document.createElement("a");
    toggle.classList.add("synthui_button");

    const url = new URL(window.location.href);
    if (isConvolverMode) {
        locale.bindObjectProperty(
            toggle,
            "textContent",
            LOCALE_PATH + "effectsConfig.convolver.reloadNormal"
        );
        url.searchParams.delete(URLParamUtils.CONVOLVER);
    } else {
        locale.bindObjectProperty(
            toggle,
            "textContent",
            LOCALE_PATH + "effectsConfig.convolver.reloadConvolver"
        );
        url.searchParams.set(URLParamUtils.CONVOLVER, "1");
    }
    toggle.href = url.toString();
    return toggle;
}

/**
 * The convolver replacement for the standard reverb panel.
 */
export class ConvolverPanel extends SynthUIPanel {
    /**
     * Creates the panel. Only used in convolver mode.
     * @param context what the synthesizer UI gives every panel.
     */
    public constructor(context: PanelContext) {
        super(context, LOCALE_PATH + "effectsConfig.convolver.");
        const convolver = this.synth.convolverNode;
        if (!convolver) {
            throw new Error("Convolver editor created without convolver mode!");
        }
        const wrapper = this.wrapper;

        this.appendGainMeter(
            LOCALE_PATH + "effectsConfig.reverb.gain",
            "reverbGain"
        );

        const input = document.createElement("input");
        input.type = "file";
        input.accept = "audio/*";
        input.id = "convolver_impulse_response_upload";
        input.addEventListener("change", async () => {
            const file = input.files?.[0];
            if (!file) {
                return;
            }

            try {
                convolver.buffer = await this.synth.context.decodeAudioData(
                    await file.arrayBuffer()
                );
            } catch (error) {
                console.error(
                    "Could not decode convolver impulse response!",
                    error
                );
                const errorPath =
                    LOCALE_PATH +
                    "effectsConfig.convolver.impulseResponse.decodeError";
                showNotification(
                    this.locale.getLocaleString(errorPath + ".title"),
                    [
                        {
                            type: "text",
                            textContent: this.locale.getLocaleString(
                                errorPath + ".description"
                            )
                        }
                    ]
                );
            }
        });
        wrapper.append(input);

        const impulseLabel = document.createElement("label");
        impulseLabel.htmlFor = input.id;
        impulseLabel.classList.add("synthui_button");
        this.locale.bindObjectProperty(
            impulseLabel,
            "textContent",
            LOCALE_PATH + "effectsConfig.convolver.impulseResponse.title"
        );
        this.locale.bindTooltip(
            impulseLabel,
            LOCALE_PATH + "effectsConfig.convolver.impulseResponse.description"
        );
        wrapper.append(impulseLabel);

        wrapper.append(createConvolverModeToggle(this.locale, true));
    }
}
