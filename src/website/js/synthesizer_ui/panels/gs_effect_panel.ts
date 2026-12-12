import type { GSParamType } from "../../effects/gs_effect_params.ts";
import { Meter } from "../widgets/meter.ts";
import type { EffectChangeEvent, MIDIMessage } from "spessasynth_core";
import { sendMessages } from "../sending.ts";
import { createRow } from "../widgets/dom.ts";
import { getEffectParamRange } from "../../effects/effect_param_meter.ts";
import { type PanelContext, PanelLock, SynthUIPanel } from "./panel.ts";

type GSEffect = "gsReverb" | "gsChorus" | "gsDelay";
type GSEffectEvent = Extract<EffectChangeEvent, { effect: GSEffect }>;
type GSEffectParams<E extends GSEffect> = Exclude<
    Extract<EffectChangeEvent, { effect: E }>["parameter"],
    "macro"
>;

/**
 * The GS reverb, chorus or delay panel: gain, macro, lock and the parameters.
 */
export class GSEffectPanel<E extends GSEffect> extends SynthUIPanel {
    private readonly meters = new Map<GSEffectParams<E>, Meter>();
    private readonly macro = document.createElement("select");
    private readonly lock;

    /**
     * Creates the panel.
     * @param context what the synthesizer UI gives every panel.
     * @param effect the effect this panel edits.
     * @param data the effect's parameters.
     * @param localePath the locale path of the panel.
     * @param getMessage creates the messages that set the given parameter.
     * @param defaultMacro the macro shown before the synth reports one.
     */
    public constructor(
        context: PanelContext,
        effect: E,
        data: GSParamType<GSEffectParams<E>>,
        localePath: string,
        getMessage: (
            parameter: GSEffectParams<E> | "macro",
            value: number
        ) => MIDIMessage[],
        defaultMacro: number
    ) {
        super(context, localePath);

        this.appendGainMeter(localePath + "gain", data.gainName);

        const send = (parameter: GSEffectParams<E> | "macro", value: number) =>
            this.lock.send(() =>
                sendMessages(this.synth, getMessage(parameter, value))
            );

        // Macro
        this.macro.classList.add("synthui_button");
        for (const [i, name] of data.macros.entries()) {
            const opt = document.createElement("option");
            opt.textContent = name;
            opt.value = i.toString();
            this.macro.append(opt);
        }
        this.macro.value = defaultMacro.toString();
        this.macro.addEventListener("change", () => {
            send("macro", Number.parseInt(this.macro.value));
        });

        // Lock
        this.lock = new PanelLock(context, data.lockName);
        this.wrapper.append(createRow(this.macro, this.lock.button));

        // Parameters
        const paramWrapper = createRow();
        this.wrapper.append(paramWrapper);
        for (const param of data.params) {
            const meter = new Meter({
                ...getEffectParamRange(param),
                localePath: localePath + param.p,
                locale: this.locale,
                def: 0,
                step: 1,
                onEdit: (v) => {
                    send(param.p, v);
                }
            });
            paramWrapper.append(meter.div);
            this.meters.set(param.p, meter);
        }

        this.synth.eventHandler.addEvent(
            "effectChange",
            `synthui-${effect}`,
            (e) => {
                if (e.effect === effect) {
                    this.update(e);
                }
            }
        );
        // The reset events came before the UI existed, read the current values instead
        void context.snapshot.then((snapshot) => {
            const values = snapshot[`${effect}Processor`] as Record<
                GSEffectParams<E>,
                number
            >;
            for (const [p, meter] of this.meters) {
                meter.update(values[p]);
            }
        });
    }

    private update(e: GSEffectEvent) {
        if (e.parameter === "macro") {
            this.macro.value = e.value.toString();
            return;
        }
        this.meters.get(e.parameter as GSEffectParams<E>)?.update(e.value);
    }
}
