import { ChannelStrip } from "./channel_strip.ts";
import { type ControllerGroup, controllerGroups } from "./controller_groups.ts";
import { LOCALE_PATH } from "../shared.ts";
import { Ut } from "../../utils/other.ts";
import { ANIMATION_REFLOW_TIME } from "../../utils/animation_utils.ts";
import type { Synthesizer } from "../../utils/synthesizer.ts";
import type { LocaleManager } from "../../manager/locale_manager.ts";
import type { SynthUIEvents } from "../synthui_events.ts";
import type { PresetLists } from "../presets.ts";

export interface ChannelStripListOptions {
    synth: Synthesizer;
    locale: LocaleManager;
    events: SynthUIEvents;
    presets: PresetLists;
    /**
     * Adds a function the GS/XG reset button calls.
     */
    addResetHandler: (handler: () => unknown) => unknown;
}

/**
 * The channels tab: the controller group buttons and a strip for every channel, grouped by MIDI port.
 * It keeps mute and solo and follows the synth's channel events.
 */
export class ChannelStripList {
    public readonly element;
    /**
     * The row above the strips. The group buttons are in it, others can be added after them.
     */
    public readonly toolbar;
    private readonly options;
    private readonly strips = new Array<ChannelStrip>();
    private readonly ports = new Array<HTMLDivElement>();
    private readonly portDescriptors = new Array<HTMLDivElement>();
    private readonly groupButtons = new Map<
        ControllerGroup,
        HTMLButtonElement
    >();
    private readonly userMuted = new Set<number>();
    private readonly soloed = new Set<number>();
    /**
     * The channels "show only used" keeps, undefined when it is off.
     * Their strips are the only ones the transpose and fine tune drags hide.
     */
    private used?: Set<number>;
    private group: ControllerGroup = "effects";
    // The synthesizer UI starts hidden
    private metersShown = false;

    public constructor(options: ChannelStripListOptions) {
        this.options = options;
        this.element = document.createElement("div");
        this.element.classList.add("synthui_channel_list");

        this.toolbar = document.createElement("div");
        this.toolbar.classList.add("synthui_channel_toolbar");
        for (const group of Object.keys(
            controllerGroups
        ) as ControllerGroup[]) {
            const button = document.createElement("button");
            button.classList.add("synthui_group_button");
            options.locale.bindObjectProperty(
                button,
                "textContent",
                LOCALE_PATH + "channelController.groupSelector." + group
            );
            button.addEventListener("click", () => this.showGroup(group));
            this.groupButtons.set(group, button);
            this.toolbar.append(button);
        }
        this.element.append(this.toolbar);

        // No strips yet, this only sets the buttons, addChannel applies the group to each strip
        this.showGroup(this.group);
        while (this.strips.length < options.synth.midiChannels.length) {
            this.addChannel();
        }

        const { synth, presets, events } = options;
        const handler = synth.eventHandler;
        handler.addEvent("programChange", "synthui-program-change", (e) =>
            this.strips[e.channel]?.handleProgramChange(
                e,
                presets.forChannel(e.channel)
            )
        );
        handler.addEvent("reset", "synthui-reset", () => {
            for (const strip of this.strips) {
                strip.resetControllerMeters();
            }
        });
        handler.addEvent("controllerChange", "synthui-controller-change", (e) =>
            this.strips[e.channel]?.setController(e.controller, e.value)
        );
        handler.addEvent(
            "channelParamChange",
            "synthui-midi-channel-change",
            (e) => this.strips[e.channel]?.handleChannelParamChange(e)
        );
        handler.addEvent("channelAdded", "synthui-new-channel", () =>
            this.addChannel()
        );
        presets.onChange(() => {
            for (const [i, strip] of this.strips.entries()) {
                strip.reloadPresets(presets.forChannel(i));
            }
        });
        events.on("visibilityChange", (shown) => {
            this.metersShown = shown;
            for (const strip of this.strips) {
                strip.setMetersShown(shown);
            }
        });
        // The GS/XG reset button's part: clears mute and solo and resets every strip
        options.addResetHandler(() => {
            this.userMuted.clear();
            this.soloed.clear();
            this.applyMute("all");
            for (const strip of this.strips) {
                strip.resetLocal();
            }
        });
    }

    /**
     * Shows only the strips of the used channels, or every strip when no set is given.
     */
    public setUsedChannels(used: Set<number> | undefined) {
        this.used = used;
        for (const [i, strip] of this.strips.entries()) {
            Ut.toggle(strip.element, used?.has(i) ?? true);
        }
    }

    /**
     * Hides the strips from the given channel on while a transpose or fine tune meter is dragged,
     * or shows them all again. Strips hidden by "show only used" stay hidden.
     */
    public setVisibleFrom(start: number, visible: boolean) {
        for (const [i, strip] of this.strips.entries()) {
            if ((visible || i >= start) && (this.used?.has(i) ?? true)) {
                Ut.toggle(strip.element, visible);
            }
        }
        for (const descriptor of this.portDescriptors) {
            Ut.toggle(descriptor, visible);
        }
    }

    public updateVoices() {
        const synthHasVoices = this.options.synth.voiceCount > 0;
        for (const [i, strip] of this.strips.entries()) {
            const voices = this.options.synth.midiChannels[i]?.voiceCount;
            if (voices !== undefined) {
                strip.setVoiceCount(voices, synthHasVoices);
            }
        }
    }

    private showGroup(group: ControllerGroup) {
        this.group = group;
        for (const [g, button] of this.groupButtons) {
            button.classList.toggle("active", g === group);
            button.setAttribute("aria-pressed", String(g === group));
        }
        for (const strip of this.strips) {
            strip.showKeys(controllerGroups[group]);
        }
    }

    /**
     * Adds a strip for the synth's next channel, starting a new port group every 16 channels.
     */
    private addChannel() {
        const channel = this.strips.length;
        if (channel % 16 === 0) {
            const port = channel / 16;
            // The first port has no descriptor
            if (port > 0) {
                const descriptor = document.createElement("div");
                descriptor.classList.add("synthui_port_descriptor");
                this.options.locale.bindObjectProperty(
                    descriptor,
                    "textContent",
                    "locale.synthesizerController.port",
                    [port]
                );
                let timeout = 0;
                descriptor.addEventListener("click", () => {
                    const group = this.ports[port];
                    clearTimeout(timeout);
                    if (group.classList.contains("collapsed")) {
                        Ut.show(group);
                        timeout = window.setTimeout(() => {
                            group.classList.remove("collapsed");
                        }, ANIMATION_REFLOW_TIME);
                    } else {
                        group.classList.add("collapsed");
                        timeout = window.setTimeout(() => {
                            Ut.hide(group);
                        }, 350);
                    }
                });
                // This gets added to the main div, not the port group, to allow closing
                this.element.append(descriptor);
                this.portDescriptors.push(descriptor);
            }
            const portGroup = document.createElement("div");
            portGroup.classList.add("synthui_port_group");
            this.ports.push(portGroup);
            this.element.append(portGroup);
        }

        const { synth, locale, events, presets } = this.options;
        const strip = new ChannelStrip({
            channel,
            synth,
            locale,
            events,
            onMuteClick: this.toggleMute,
            onSoloClick: this.toggleSolo,
            onFineTuneActive: (active) => {
                // Only the first port hides the strips after the one being tuned
                if (channel < 16) {
                    this.setVisibleFrom(channel + 1, !active);
                }
            }
        });
        strip.showKeys(controllerGroups[this.group]);
        strip.setMetersShown(this.metersShown);
        strip.reloadPresets(presets.forChannel(channel));
        this.strips.push(strip);
        this.ports[this.ports.length - 1].append(strip.element);
        // A channel added during a solo is muted like the other channels that are not soloed
        if (this.soloed.size > 0) {
            this.applyMute();
        }
    }

    private readonly toggleMute = (channel: number) => {
        if (!this.userMuted.delete(channel)) {
            this.userMuted.add(channel);
        }
        this.applyMute(channel);
    };

    private readonly toggleSolo = (channel: number) => {
        if (!this.soloed.delete(channel)) {
            this.soloed.add(channel);
        }
        if (this.soloed.size >= this.strips.length) {
            // All channels are soloed, return to normal
            this.soloed.clear();
        }
        this.applyMute("all");
    };

    /**
     * Sets every channel's mute from the mute and solo buttons and redraws their icons.
     * The mute event goes out for every channel that changed, and also for the given channel or all of them.
     * Solo and reset send it for all, so the keyboard moves off a muted channel.
     */
    private applyMute(emitFor?: number | "all") {
        const { synth, events } = this.options;
        const toEmit = new Array<[number, boolean]>();
        for (const [i, strip] of this.strips.entries()) {
            const isMuted =
                this.userMuted.has(i) ||
                (this.soloed.size > 0 && !this.soloed.has(i));
            const channel = synth.midiChannels[i];
            if (channel.systemParameters.isMuted !== isMuted) {
                channel.setSystemParameter("isMuted", isMuted);
                toEmit.push([i, isMuted]);
            } else if (emitFor === "all" || i === emitFor) {
                toEmit.push([i, isMuted]);
            }
            strip.setMuteIcons(this.userMuted.has(i), this.soloed.has(i));
        }
        // The listeners look at the other channels, so every channel is set first
        for (const [i, isMuted] of toEmit) {
            events.emit("mute", i, isMuted);
        }
    }
}
