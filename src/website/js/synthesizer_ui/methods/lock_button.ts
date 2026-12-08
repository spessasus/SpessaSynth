import type { LocaleManager } from "../../manager/locale_manager.ts";
import { LOCALE_PATH } from "../synthetizer_ui.ts";

/**
 * Creates the Toggle Lock button of an effect tab
 * @param locale
 * @param onToggle called with the new lock state
 * @returns the button and a function that toggles it, also used by the keyboard shortcuts
 */
export function createLockButton(
    locale: LocaleManager,
    onToggle: (isLocked: boolean) => unknown
) {
    const button = document.createElement("button");
    button.classList.add("synthui_button");
    locale.bindObjectProperty(
        button,
        "textContent",
        LOCALE_PATH + "effectsConfig.toggleLock.title"
    );
    locale.bindTooltip(
        button,
        LOCALE_PATH + "effectsConfig.toggleLock.description"
    );
    let isLocked = false;
    const toggle = () => {
        isLocked = !isLocked;
        // Red is the locked color across the whole app, the same in every theme
        button.style.color = isLocked ? "red" : "";
        onToggle(isLocked);
    };
    button.addEventListener("click", toggle);
    return { button, toggle };
}
