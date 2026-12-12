import {
    gsEqualizerEffectData,
    type GSEqualizerParams
} from "../../effects/gs_effect_params.ts";
import { Meter } from "../widgets/meter.ts";
import { LOCALE_PATH } from "../shared.ts";
import { MIDIUtils } from "spessasynth_core";
import { appendHeader, createRow } from "../widgets/dom.ts";
import { ChannelSwitchRows } from "../widgets/channel_switch_rows.ts";
import { getEffectParamRange } from "../../effects/effect_param_meter.ts";
import { type PanelContext, PanelLock, SynthUIPanel } from "./panel.ts";
import { sendMessages } from "../sending.ts";

const PATH = LOCALE_PATH + "effectsConfig.equalizer.";

/**
 * The GS equalizer panel: the lock, the parameters and the per-channel switches.
 */
export class GSEqualizerPanel extends SynthUIPanel {
    private readonly meters = new Map<GSEqualizerParams, Meter>();
    // The lock and the switches refer to each other, so their types are written out
    private readonly lock: PanelLock;
    private readonly eqEnabled: ChannelSwitchRows;

    /**
     * Creates the panel.
     * @param context what the synthesizer UI gives every panel.
     */
    public constructor(context: PanelContext) {
        super(context, PATH);

        // Lock
        // The equalizer lock does not cover the channel switches, they get their own
        this.lock = new PanelLock(context, "gsEqualizerLock", (locked) =>
            this.eqEnabled.setLocked(locked)
        );
        this.wrapper.append(createRow(this.lock.button));

        // Parameters
        const paramWrapper = createRow();
        this.wrapper.append(paramWrapper);
        for (const param of gsEqualizerEffectData) {
            const meter = new Meter({
                ...getEffectParamRange(param),
                localePath: PATH + param.p,
                locale: this.locale,
                def: param.d,
                onEdit: (v) =>
                    this.lock.send(() =>
                        sendMessages(
                            this.synth,
                            MIDIUtils.fromAnalyzedMessage({
                                type: "GS Equalizer Param",
                                parameter: param.p,
                                value: Math.round(v)
                            })
                        )
                    )
            });
            paramWrapper.append(meter.div);
            this.meters.set(param.p, meter);
        }

        // Active channels
        appendHeader(this.wrapper, this.locale, PATH + "activeChannels.");
        this.eqEnabled = new ChannelSwitchRows({
            parent: this.wrapper,
            synth: this.synth,
            locale: this.locale,
            tooltipPath: PATH + "activeChannels.channelButton",
            parameter: "eqEnabled",
            isLocked: () => this.lock.isLocked,
            eventId: "synthui-gs-equalizer"
        });

        this.synth.eventHandler.addEvent(
            "effectChange",
            "synthui-gs-equalizer",
            (e) => {
                if (e.effect === "gsEqualizer") {
                    this.meters.get(e.parameter)?.update(e.value);
                }
            }
        );
        // The reset events came before the UI existed, read the current values instead
        void context.snapshot.then((snapshot) => {
            for (const [p, meter] of this.meters) {
                meter.update(snapshot.gsEqualizerProcessor[p]);
            }
        });
    }
}
