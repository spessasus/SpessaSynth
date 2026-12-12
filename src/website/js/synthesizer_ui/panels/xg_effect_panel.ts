import {
    resolveXGEffectType,
    type XGBlockData,
    xgPanDisplay,
    type XGParameter
} from "../../effects/xg_effect_params.ts";
import { Meter } from "../widgets/meter.ts";
import { Ut } from "../../utils/other.ts";
import {
    type MIDIMessage,
    MIDIPatchTools,
    type XGVariationConnection
} from "spessasynth_core";
import { createRow } from "../widgets/dom.ts";
import { getEffectParamRange } from "../../effects/effect_param_meter.ts";
import { type PanelContext, PanelLock, SynthUIPanel } from "./panel.ts";
import { sendMessages } from "../sending.ts";
import { CHANNEL_COLOR_VARIABLES } from "../../renderer/base/channel_colors.ts";

type XGEffect = "xgReverb" | "xgChorus" | "xgVariation" | "xgInsertion";

/**
 * The name of the parameter that only applies to the insertion connection.
 */
const DRY_WET_NAME = "Dry/Wet";

/**
 * A single effect block in the panel: a type selector with its parameters.
 */
interface XGEffectSection {
    /**
     * Map<parameter number, Meter> for the currently selected type.
     */
    controllers: Map<number, Meter>;
    /**
     * Shows the parameters of the given type with their default values.
     */
    setType: (type: number) => unknown;
    /**
     * Sets the processed part, only used by the blocks with a part number.
     */
    setPart: (part: number) => unknown;
    /**
     * Updates the part selector and the Dry/Wet visibility to the current connection.
     */
    refresh: () => unknown;
}

/**
 * The panel of an XG effect block (reverb, chorus, variation or the insertions).
 */
export class XGEffectPanel extends SynthUIPanel {
    private readonly lock;
    private readonly sharedMeters = new Map<XGParameter, Meter>();
    private readonly sections = new Array<XGEffectSection>();
    private readonly partSelectors = new Array<HTMLSelectElement>();
    private readonly channelNames = new Array<HTMLElement[]>();
    private isSystemConnection = false;
    private readonly effect: XGEffect;
    /**
     * The number of the next channel to add.
     */
    private channelCount;

    /**
     * Creates the panel.
     * @param context what the synthesizer UI gives every panel.
     * @param effect the effect this panel edits.
     * @param data the block configuration.
     * @param getMessage creates the messages that set the given parameter.
     */
    public constructor(
        context: PanelContext,
        effect: XGEffect,
        data: XGBlockData,
        getMessage: (
            parameter: XGParameter | "connection",
            value: number | XGVariationConnection,
            insertionNumber: number
        ) => MIDIMessage[]
    ) {
        super(context, data.localePath);
        this.effect = effect;
        this.channelCount = this.synth.midiChannels.length;

        const send = (
            parameter: XGParameter | "connection",
            value: number | XGVariationConnection,
            insertionNumber = 0,
            port = 0
        ) =>
            this.lock.send(() =>
                sendMessages(
                    this.synth,
                    getMessage(parameter, value, insertionNumber),
                    port
                )
            );

        // Lock
        this.lock = new PanelLock(context, data.lockName);

        // Shared parameters
        if (data.shared.length > 0) {
            const sharedWrapper = createRow();
            sharedWrapper.classList.add("synthui_insertion_params");
            for (const parameter of data.shared) {
                const isPan = parameter === "pan";
                const meter = new Meter({
                    locale: this.locale,
                    localePath: data.localePath + parameter,
                    min: isPan ? 1 : 0,
                    max: 127,
                    def: parameter === "return" || isPan ? 64 : 0,
                    transform: isPan ? xgPanDisplay : undefined,
                    step: 1,
                    onEdit: (v) => send(parameter, v)
                });
                sharedWrapper.append(meter.div);
                this.sharedMeters.set(parameter, meter);
            }
            this.wrapper.append(sharedWrapper);
        }

        const typeWrapper = createRow();
        this.wrapper.append(typeWrapper);

        // Only one block is shown at a time
        const blockElements = new Array<HTMLElement[]>();
        if (data.blockCount > 1) {
            const blockSelector = document.createElement("select");
            blockSelector.classList.add("synthui_button");
            for (let i = 0; i < data.blockCount; i++) {
                const opt = document.createElement("option");
                opt.value = i.toString();
                this.locale.bindObjectProperty(
                    opt,
                    "textContent",
                    data.localePath + "block",
                    [i + 1]
                );
                blockSelector.append(opt);
            }
            blockSelector.addEventListener("change", () => {
                const selected = Number.parseInt(blockSelector.value);
                for (const [i, elements] of blockElements.entries()) {
                    for (const element of elements) {
                        Ut.toggle(element, i === selected);
                    }
                }
            });
            typeWrapper.append(blockSelector);
        }

        for (
            let insertionNumber = 0;
            insertionNumber < data.blockCount;
            insertionNumber++
        ) {
            // Effect selector
            const effectSelector = document.createElement("select");
            effectSelector.classList.add("synthui_button");
            for (const type of data.types) {
                const opt = document.createElement("option");
                opt.textContent = type.name;
                opt.value = type.type.toString();
                effectSelector.append(opt);
            }
            effectSelector.addEventListener("change", () =>
                send(
                    "type",
                    Number.parseInt(effectSelector.value),
                    insertionNumber
                )
            );
            typeWrapper.append(effectSelector);

            // Part number
            let partSelector: HTMLSelectElement | undefined;
            // The channel routed through the block, -1 for none
            let part = -1;
            if (data.hasPartNumber) {
                const selector = document.createElement("select");
                selector.classList.add("synthui_button");
                this.locale.bindTooltip(
                    selector,
                    data.localePath + "partNumber.description"
                );
                if (data.hasConnection) {
                    const system = document.createElement("option");
                    system.value = "system";
                    this.locale.bindObjectProperty(
                        system,
                        "textContent",
                        data.localePath + "partNumber.system"
                    );
                    selector.append(system);
                }
                const off = document.createElement("option");
                off.value = "off";
                this.locale.bindObjectProperty(
                    off,
                    "textContent",
                    data.localePath + "partNumber.off"
                );
                selector.append(off);
                for (let i = 0; i < this.synth.midiChannels.length; i++) {
                    this.addPartOption(selector, i);
                }
                selector.addEventListener("change", () => {
                    if (selector.value === "system") {
                        send("connection", "system");
                        return;
                    }
                    // Leaving the system connection switches back to insertion first
                    if (this.isSystemConnection) {
                        send("connection", "insertion");
                    }
                    if (selector.value === "off") {
                        send("partNumber", 127, insertionNumber);
                        return;
                    }
                    // XG part numbers count from the group of 4 ports the message arrives on.
                    // A channel above 63 is sent from the first port of its group
                    const channel = Number.parseInt(selector.value);
                    send(
                        "partNumber",
                        channel & 63,
                        insertionNumber,
                        (channel >> 6) * 4
                    );
                });
                typeWrapper.append(selector);
                this.partSelectors.push(selector);
                partSelector = selector;
            }

            // Parameters, created for the selected type only
            const paramWrapper = createRow();
            this.wrapper.append(paramWrapper);

            const elements = [effectSelector, paramWrapper];
            if (partSelector) {
                elements.push(partSelector);
            }
            for (const element of elements) {
                Ut.toggle(element, insertionNumber === 0);
            }
            blockElements.push(elements);

            const controllers = new Map<number, Meter>();
            let currentEffect: (typeof data.types)[number] | undefined;
            const refresh = () => {
                if (partSelector) {
                    partSelector.value = this.isSystemConnection
                        ? "system"
                        : part.toString();
                    // No part, or an unknown channel
                    if (partSelector.selectedIndex === -1) {
                        partSelector.value = "off";
                    }
                }
                // The Dry/Wet only applies to the insertion connection
                if (data.hasConnection) {
                    const dryWet = currentEffect?.params.find(
                        (p) => p.name === DRY_WET_NAME
                    );
                    if (dryWet) {
                        Ut.toggle(
                            controllers.get(dryWet.index)?.div,
                            !this.isSystemConnection
                        );
                    }
                }
            };
            const setType = (type: number) => {
                // Resolve like the synthesizer does
                const effect = resolveXGEffectType(data, type);
                if (!effect) {
                    return;
                }
                // Resets send the type again, rebuilding the same meters is slow!
                if (effect === currentEffect) {
                    for (const meter of controllers.values()) {
                        meter.reset();
                    }
                    refresh();
                    return;
                }
                currentEffect = effect;
                effectSelector.value = effect.type.toString();
                controllers.clear();
                paramWrapper.replaceChildren();
                for (const param of effect.params) {
                    const index = param.index;
                    const meter = new Meter({
                        ...getEffectParamRange(param),
                        rawText: param.name + ": ",
                        def: param.def,
                        step: 1,
                        onEdit: (v) => send(index, v, insertionNumber)
                    });
                    paramWrapper.append(meter.div);
                    controllers.set(index, meter);
                }
                refresh();
            };
            setType(data.defaultType);

            this.sections.push({
                controllers,
                setType,
                setPart: (value) => {
                    part = value;
                    refresh();
                },
                refresh
            });
        }

        typeWrapper.append(this.lock.button);

        this.synth.eventHandler.addEvent(
            "effectChange",
            `synthui-${effect}`,
            (e) => {
                if (e.effect !== effect) {
                    return;
                }
                this.update(
                    e.parameter,
                    e.value,
                    e.effect === "xgInsertion" ? e.insertionNumber : 0
                );
            }
        );
        if (!data.hasPartNumber) {
            return;
        }
        this.synth.eventHandler.addEvent(
            "programChange",
            `synthui-${effect}`,
            (e) => this.updateChannelName(e.channel)
        );
        this.synth.eventHandler.addEvent(
            "presetListChange",
            `synthui-${effect}`,
            () => {
                for (let i = 0; i < this.channelNames.length; i++) {
                    this.updateChannelName(i);
                }
            }
        );
        this.synth.eventHandler.addEvent(
            "channelAdded",
            `synthui-${effect}`,
            () => {
                for (const selector of this.partSelectors) {
                    this.addPartOption(selector, this.channelCount);
                }
                this.channelCount++;
            }
        );
    }

    private getChannelName(channel: number) {
        const patch = this.synth.midiChannels[channel]?.patch;
        if (!patch) {
            return "UNKNOWN";
        }
        // The channel's patch keeps the old name after a sound bank change until the next program change
        const preset =
            this.synth.presetList.find((p) =>
                MIDIPatchTools.matches(p, patch)
            ) ?? patch;
        // Remove those pesky "000:001"
        const name = preset.name.replace(/\d{3}:\d{3}/, "");
        return name ? (preset.isDrum ? "(D) " : "") + name : "UNKNOWN";
    }

    private addPartOption(selector: HTMLSelectElement, channel: number) {
        const opt = document.createElement("option");
        opt.value = channel.toString();
        const channelLabel = document.createElement("span");
        this.locale.bindObjectProperty(
            channelLabel,
            "textContent",
            "locale.settings.keyboardSettings.selectedChannel.channelOption",
            [channel + 1]
        );
        const nameDisplay = document.createElement("span");
        nameDisplay.textContent = ": " + this.getChannelName(channel);
        (this.channelNames[channel] ??= []).push(nameDisplay);
        opt.append(channelLabel, nameDisplay);
        opt.style.background = CHANNEL_COLOR_VARIABLES[channel % 16];
        opt.classList.add("synthui_part_option");
        selector.append(opt);
    }

    private updateChannelName(channel: number) {
        const text = ": " + this.getChannelName(channel);
        for (const display of this.channelNames[channel] ?? []) {
            if (display.textContent !== text) {
                display.textContent = text;
            }
        }
    }

    private update(
        parameter: XGParameter | "connection",
        value: number | XGVariationConnection,
        insertionNumber: number
    ) {
        if (parameter === "connection") {
            this.isSystemConnection = value === "system";
            for (const section of this.sections) {
                section.refresh();
            }
            return;
        }
        if (typeof value !== "number") {
            return;
        }
        const section = this.sections[insertionNumber];
        if (!section) {
            return;
        }
        switch (parameter) {
            case "type": {
                section.setType(value);
                return;
            }

            case "partNumber": {
                // The event has the part number as sent, which counts from the group of 4 ports it came from.
                // With 64 channels or fewer there is only the first group, so it is the channel
                if (value > 63) {
                    section.setPart(-1);
                } else if (this.synth.midiChannels.length <= 64) {
                    section.setPart(value);
                } else {
                    void this.synth
                        .getSnapshot()
                        .then((snapshot) =>
                            section.setPart(
                                this.effect === "xgVariation"
                                    ? snapshot.xgVariationPartChannel
                                    : (snapshot.xgInsertionPartChannels[
                                          insertionNumber
                                      ] ?? -1)
                            )
                        );
                }
                return;
            }

            default: {
                if (typeof parameter === "number") {
                    section.controllers.get(parameter)?.update(value);
                    return;
                }
                this.sharedMeters.get(parameter)?.update(value);
            }
        }
    }
}
