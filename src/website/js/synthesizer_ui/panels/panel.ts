import type {
    GlobalSystemParameter,
    SynthesizerSnapshot
} from "spessasynth_core";
import type { Synthesizer } from "../../utils/synthesizer.ts";
import type { LocaleManager } from "../../manager/locale_manager.ts";
import { appendHeader } from "../widgets/dom.ts";
import { Ut } from "../../utils/other.ts";
import { Meter } from "../widgets/meter.ts";
import { LockButton } from "../widgets/lock_button.ts";
import { sendUnlocked } from "../sending.ts";

/**
 * What the synthesizer UI gives every panel.
 */
export interface PanelContext {
    synth: Synthesizer;
    locale: LocaleManager;
    /**
     * Fetched once by the synthesizer UI. The synth's events from before the UI existed are lost,
     * so panels read their starting values from it.
     */
    snapshot: Promise<SynthesizerSnapshot>;
    /**
     * Adds a function that the GS/XG reset button calls before it resets the channels and sends the reset.
     */
    addResetHandler(handler: () => unknown): void;
}

/**
 * A tab of the synthesizer UI with a title and a description.
 * Each panel listens to its own synth events.
 */
export abstract class SynthUIPanel {
    public readonly wrapper;
    protected readonly synth;
    protected readonly locale;

    /**
     * Creates the hidden wrapper with the header.
     * @param context what the synthesizer UI gives every panel.
     * @param localePath the locale path, "title" and "description" are added to it.
     */
    protected constructor(context: PanelContext, localePath: string) {
        this.synth = context.synth;
        this.locale = context.locale;
        this.wrapper = document.createElement("div");
        this.wrapper.classList.add("synthui_panel");
        Ut.hide(this.wrapper);
        appendHeader(this.wrapper, this.locale, localePath);
    }

    /**
     * Adds a meter for one of the synth's effect gain parameters (0 to 1000%), in its own row.
     * @param localePath the meter's locale path.
     * @param parameter the system parameter it sets.
     */
    protected appendGainMeter(
        localePath: string,
        parameter: keyof GlobalSystemParameter
    ) {
        const gain = new Meter({
            locale: this.locale,
            localePath,
            def: 1,
            min: 0,
            max: 10,
            transform: (value) => `${Math.floor(value * 100)}%`,
            onEdit: (value) => {
                const rounded = Math.round(value * 100) / 100;
                this.synth.setSystemParameter(parameter, rounded);
                // System parameters send no events
                gain.update(rounded);
            }
        });
        const gainWrapper = document.createElement("div");
        gainWrapper.append(gain.div);
        this.wrapper.append(gainWrapper);
    }
}

/**
 * The lock button of a panel, tied to one of the synth's lock parameters.
 * The GS/XG reset button releases it.
 */
export class PanelLock {
    private readonly lock;
    private readonly setLock;

    /**
     * Creates the button and registers its release with the reset button.
     * @param context what the synthesizer UI gives every panel.
     * @param lockName the synth's system parameter that locks the panel's effect.
     * @param onToggle also called when the lock changes, for locks that cover more than the parameter.
     */
    public constructor(
        context: PanelContext,
        lockName: keyof GlobalSystemParameter,
        onToggle?: (locked: boolean) => unknown
    ) {
        const synth = context.synth;
        this.setLock = (locked: boolean) =>
            synth.setSystemParameter(lockName, locked);
        this.lock = new LockButton(context.locale, (locked) => {
            this.setLock(locked);
            onToggle?.(locked);
        });
        context.addResetHandler(() => {
            if (synth.systemParameters[lockName]) {
                this.lock.unlock();
            }
        });
    }

    /**
     * The lock button.
     */
    public get button() {
        return this.lock.button;
    }

    /**
     * Whether the panel's lock button is on.
     */
    public get isLocked() {
        return this.lock.isLocked;
    }

    /**
     * Sends a change with the lock released for the moment, so an edit made in the panel goes through.
     * @param send sends the change.
     */
    public send(send: () => unknown) {
        sendUnlocked(this.lock.isLocked, this.setLock, send);
    }
}
