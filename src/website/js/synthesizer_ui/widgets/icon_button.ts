import type { LocaleManager } from "../../manager/locale_manager.ts";

/**
 * A square button that shows an icon, like the solo and mute buttons of a channel.
 * It keeps no state, the owner sets the icon.
 */
export class IconButton {
    public readonly element;

    /**
     * Creates a new icon button.
     * @param locale the locale manager.
     * @param tooltipPath the locale path of the tooltip.
     * @param tooltipArgs the arguments of the tooltip.
     * @param onClick called when the button is clicked.
     */
    public constructor(
        locale: LocaleManager,
        tooltipPath: string,
        tooltipArgs: (string | number)[],
        onClick: () => unknown
    ) {
        this.element = document.createElement("div");
        this.element.classList.add("synthui_control", "synthui_icon_button");
        locale.bindTooltip(this.element, tooltipPath, tooltipArgs);
        this.element.addEventListener("click", onClick);
    }

    /**
     * Shows the given icon.
     * @param html the icon's HTML.
     */
    public setIcon(html: string) {
        this.element.innerHTML = html;
    }
}
