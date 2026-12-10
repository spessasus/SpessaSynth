import type { LocaleManager } from "../../manager/locale_manager.ts";
import { LOCALE_PATH } from "../shared.ts";
import { createLocalizedButton } from "./dom.ts";

/**
 * The Toggle Lock button of an effect tab.
 */
export class LockButton {
    public readonly button;
    private locked = false;
    private readonly onToggle;

    /**
     * Creates a new lock button.
     * @param locale the locale manager.
     * @param onToggle called with the new lock state when the button is clicked.
     */
    public constructor(
        locale: LocaleManager,
        onToggle: (locked: boolean) => unknown
    ) {
        this.onToggle = onToggle;
        this.button = createLocalizedButton(
            locale,
            LOCALE_PATH + "effectsConfig.toggleLock",
            () => {
                this.setLocked(!this.locked);
                this.onToggle(this.locked);
            }
        );
    }

    public get isLocked() {
        return this.locked;
    }

    /**
     * Unlocks the button and calls onToggle, like a click on a locked button.
     */
    public unlock() {
        this.setLocked(false);
        this.onToggle(false);
    }

    /**
     * Redraws the button with the given state, without calling onToggle.
     */
    private setLocked(locked: boolean) {
        this.locked = locked;
        this.button.classList.toggle("locked", locked);
    }
}
