import type { LocaleManager } from "../../manager/locale_manager.ts";
import type { Synthesizer } from "../../utils/synthesizer.ts";
import { Ut } from "../../utils/other.ts";
import { CHANNEL_COLOR_VARIABLES } from "../../renderer/base/channel_colors.ts";
import { createRow } from "./dom.ts";
import { sendChannelParameter, sendUnlocked } from "../sending.ts";

/**
 * A channel parameter that a panel shows as one on/off switch per channel.
 */
type ChannelSwitchParameter = "eqEnabled" | "efxAssign";

interface ChannelSwitchRowsOptions {
    /**
     * The element the rows go into.
     * The rows go straight into it, as the panel's spacing applies to its own children.
     */
    parent: HTMLElement;
    synth: Synthesizer;
    locale: LocaleManager;
    /**
     * The locale path of the button tooltip, gets the channel number.
     */
    tooltipPath: string;
    parameter: ChannelSwitchParameter;
    /**
     * Whether the panel is locked. A click unlocks the channel's parameter for the moment.
     */
    isLocked: () => boolean;
    /**
     * The id of the synth event listeners.
     */
    eventId: string;
}

/**
 * One numbered on/off button per channel for a channel parameter, 16 to a row (one row per port).
 * Follows the synth's channels and the parameter's changes.
 */
export class ChannelSwitchRows {
    private readonly buttons = new Array<HTMLDivElement>();
    private readonly enabled = new Array<boolean>();
    private readonly options: ChannelSwitchRowsOptions;
    private row?: HTMLDivElement;

    /**
     * Creates the rows with a button for every channel of the synth.
     */
    public constructor(options: ChannelSwitchRowsOptions) {
        this.options = options;
        const { synth, parameter, eventId } = options;
        while (this.buttons.length < synth.midiChannels.length) {
            this.addChannel();
        }
        synth.eventHandler.addEvent("channelParamChange", eventId, (e) => {
            if (e.parameter === parameter) {
                this.setEnabled(e.channel, e.value);
            }
        });
        synth.eventHandler.addEvent("channelAdded", eventId, () => {
            const channel = this.addChannel();
            if (options.isLocked()) {
                synth.midiChannels[channel]?.lockMIDIParameter(parameter, true);
            }
        });
    }

    /**
     * Locks or unlocks the parameter on every channel, along with the panel's lock.
     */
    public setLocked(locked: boolean) {
        for (const channel of this.options.synth.midiChannels) {
            channel.lockMIDIParameter(this.options.parameter, locked);
        }
    }

    public setVisible(channel: number, visible: boolean) {
        Ut.toggle(this.buttons[channel], visible);
    }

    /**
     * Adds a button for the next channel, starting a new row for every port.
     * @returns the number of the added channel.
     */
    private addChannel() {
        const { synth, locale, tooltipPath, parameter } = this.options;
        const channel = this.buttons.length;
        if (channel % 16 === 0 || !this.row) {
            this.row = createRow();
            this.row.classList.add("synthui_efx_assign");
            this.options.parent.append(this.row);
        }
        const button = document.createElement("div");
        button.innerHTML = `<pre>${channel + 1}</pre>`;
        locale.bindTooltip(button, tooltipPath, [channel + 1]);
        button.classList.add("synthui_control", "synthui_icon_button");
        button.style.setProperty(
            "--synthui-icon-border-color",
            CHANNEL_COLOR_VARIABLES[channel % 16]
        );
        button.addEventListener("click", () =>
            sendUnlocked(
                this.options.isLocked(),
                (locked) =>
                    synth.midiChannels[channel].lockMIDIParameter(
                        parameter,
                        locked
                    ),
                () =>
                    sendChannelParameter(
                        synth,
                        channel,
                        parameter,
                        !this.enabled[channel]
                    )
            )
        );
        this.row.append(button);
        this.buttons.push(button);
        this.enabled.push(false);
        this.setEnabled(
            channel,
            synth.midiChannels[channel]?.midiParameters[parameter] ?? false
        );
        return channel;
    }

    /**
     * Shows the channel's button as on or off.
     */
    private setEnabled(channel: number, enabled: boolean) {
        const button = this.buttons[channel];
        if (!button) {
            return;
        }
        this.enabled[channel] = enabled;
        button.classList.toggle("enabled", enabled);
    }
}
