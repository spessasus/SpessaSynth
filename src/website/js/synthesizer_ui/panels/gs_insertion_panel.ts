import { gsInsertionEffectData } from "../../effects/gs_effect_params.ts";
import { Meter } from "../widgets/meter.ts";
import { LOCALE_PATH } from "../shared.ts";
import { Ut } from "../../utils/other.ts";
import {
    type EffectChangeEvent,
    type AnalyzedMessage,
    MIDIUtils
} from "spessasynth_core";
import {
    appendHeader,
    createLocalizedButton,
    createRow
} from "../widgets/dom.ts";
import { ChannelSwitchRows } from "../widgets/channel_switch_rows.ts";
import { getEffectParamRange } from "../../effects/effect_param_meter.ts";
import { type PanelContext, PanelLock, SynthUIPanel } from "./panel.ts";
import { sendMessages } from "../sending.ts";

const PATH = LOCALE_PATH + "effectsConfig.insertion.";

/**
 * The meters of one insertion effect type.
 */
interface InsertionEffectMeters {
    /**
     * The rows of meters, shown only for the current type.
     */
    groups: HTMLElement[];
    /**
     * The meters by parameter number (the address minus 3).
     */
    meters: Map<number, Meter>;
}

/**
 * The GS insertion panel: the type, the sends, the type's parameters and the EFX assign switches.
 */
export class GSInsertionPanel extends SynthUIPanel {
    // The lock and the switches refer to each other, so their types are written out
    private readonly lock: PanelLock;
    private readonly effectSelector = document.createElement("select");
    private readonly effectDescription = document.createElement("p");
    private readonly sendEQSwitch;
    private readonly sends;
    private readonly effects = new Map<number, InsertionEffectMeters>();
    private currentEffect;
    private readonly efxAssign: ChannelSwitchRows;

    /**
     * Creates the panel.
     * @param context what the synthesizer UI gives every panel.
     */
    public constructor(context: PanelContext) {
        super(context, PATH);

        const send = (
            parameter: AnalyzedMessage.GSInsertionParam["parameter"],
            value: number | boolean
        ) =>
            this.lock.send(() =>
                sendMessages(
                    this.synth,
                    MIDIUtils.fromAnalyzedMessage({
                        type: "GS Insertion Param",
                        parameter,
                        value
                    } as AnalyzedMessage.GSInsertionParam)
                )
            );

        // Effect selector
        this.effectSelector.classList.add("synthui_button");
        for (const insertionEffect of gsInsertionEffectData) {
            const opt = document.createElement("option");
            opt.textContent = insertionEffect.name;
            opt.value = insertionEffect.type.toString();
            this.effectSelector.append(opt);
        }
        // The description follows the synth's type event, like the other controls
        this.effectSelector.addEventListener("change", () => {
            send("type", Number.parseInt(this.effectSelector.value));
        });

        // Lock
        // Lock the buttons as well
        this.lock = new PanelLock(context, "gsInsertionLock", (locked) =>
            this.efxAssign.setLocked(locked)
        );

        // Send EQ switch, on by default
        this.sendEQSwitch = createLocalizedButton(
            this.locale,
            PATH + "sendEQSwitch",
            () =>
                send(
                    "sendEQSwitch",
                    !this.sendEQSwitch.classList.contains("enabled")
                )
        );
        this.sendEQSwitch.classList.add("enabled");
        this.wrapper.append(
            createRow(this.effectSelector, this.lock.button, this.sendEQSwitch)
        );

        // Effect description
        this.effectDescription.classList.add("synthui_panel_description");
        this.wrapper.append(this.effectDescription);

        // Effect sends
        const effectSendsWrapper = createRow();
        effectSendsWrapper.classList.add("synthui_insertion_params");
        const createSend = (
            parameter:
                "sendLevelToReverb" | "sendLevelToChorus" | "sendLevelToDelay",
            def: number
        ) => {
            const meter = new Meter({
                locale: this.locale,
                localePath: PATH + parameter,
                min: 0,
                max: 127,
                def,
                step: 1,
                onEdit: (v) => {
                    send(parameter, v);
                }
            });
            effectSendsWrapper.append(meter.div);
            return meter;
        };
        this.sends = {
            sendLevelToReverb: createSend("sendLevelToReverb", 40),
            sendLevelToChorus: createSend("sendLevelToChorus", 0),
            sendLevelToDelay: createSend("sendLevelToDelay", 0)
        };
        this.wrapper.append(effectSendsWrapper);

        // Parameters
        for (const insertionEffect of gsInsertionEffectData) {
            const meters = new Map<number, Meter>();
            const groups = new Array<HTMLElement>();
            for (const paramGroup of insertionEffect.params) {
                const group = createRow();
                Ut.hide(group);
                this.wrapper.append(group);
                groups.push(group);

                for (const param of paramGroup) {
                    const meter = new Meter({
                        ...getEffectParamRange(param),
                        rawText: param.p + ": ",
                        def: param.d,
                        step: 1,
                        onEdit: (v) => {
                            // Effect parameter 0 is at address 3
                            send(param.a - 3, v);
                        }
                    });
                    group.append(meter.div);
                    meters.set(param.a - 3, meter);
                }
            }
            this.effects.set(insertionEffect.type, { meters, groups });
        }
        this.currentEffect = this.effects.get(0)!;
        this.showEffectDescription(0);

        // EFX assign
        appendHeader(this.wrapper, this.locale, PATH + "activeChannels.");
        this.efxAssign = new ChannelSwitchRows({
            parent: this.wrapper,
            synth: this.synth,
            locale: this.locale,
            tooltipPath:
                LOCALE_PATH +
                "channelController.insertionEffectButton.description",
            parameter: "efxAssign",
            isLocked: () => this.lock.isLocked,
            eventId: "synthui-gs-insertion"
        });

        this.synth.eventHandler.addEvent(
            "effectChange",
            "synthui-gs-insertion",
            (e) => {
                if (e.effect === "gsInsertion") {
                    this.update(e);
                }
            }
        );
    }

    /**
     * Shows only the EFX assign switches of the used channels.
     * @param used the used channels, or undefined to show all.
     */
    public setUsedChannels(used: Set<number> | undefined) {
        for (let i = 0; i < this.synth.midiChannels.length; i++) {
            this.efxAssign.setVisible(i, used?.has(i) ?? true);
        }
    }

    private showEffectDescription(type: number) {
        const effect = gsInsertionEffectData.find((fx) => fx.type === type);
        this.effectDescription.textContent = effect?.desc ?? "";
    }

    private update(e: Extract<EffectChangeEvent, { effect: "gsInsertion" }>) {
        switch (e.parameter) {
            default: {
                if (typeof e.parameter === "number") {
                    this.currentEffect.meters.get(e.parameter)?.update(e.value);
                }
                break;
            }

            case "sendLevelToReverb":
            case "sendLevelToChorus":
            case "sendLevelToDelay": {
                this.sends[e.parameter].update(e.value);
                break;
            }

            case "sendEQSwitch": {
                this.sendEQSwitch.classList.toggle("enabled", e.value);
                break;
            }

            case "type": {
                // Unknown types are shown as Thru
                const type = this.effects.has(e.value) ? e.value : 0;
                this.currentEffect = this.effects.get(type)!;

                // Hide all except the one we want
                for (const [key, effect] of this.effects) {
                    for (const group of effect.groups) {
                        Ut.toggle(group, type === key);
                    }
                }
                this.effectSelector.value = type.toString();
                this.showEffectDescription(type);

                // The synth resets the parameters with the type
                for (const meter of this.currentEffect.meters.values()) {
                    meter.reset();
                }
                for (const meter of Object.values(this.sends)) {
                    meter.reset();
                }
                // The type change turns the send EQ switch back on
                this.sendEQSwitch.classList.add("enabled");
                break;
            }
        }
    }
}
