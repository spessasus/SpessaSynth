import type { LocaleManager } from "../../manager/locale_manager.ts";

/**
 * Appends a title (h2) and a description (h4) to the element.
 * @param parent the element to append to.
 * @param locale the locale manager.
 * @param localePath the locale path, "title" and "description" are added to it.
 */
export function appendHeader(
    parent: HTMLElement,
    locale: LocaleManager,
    localePath: string
) {
    const title = document.createElement("h2");
    locale.bindObjectProperty(title, "textContent", localePath + "title");
    const description = document.createElement("h4");
    locale.bindObjectProperty(
        description,
        "textContent",
        localePath + "description"
    );
    parent.append(title, description);
}

/**
 * Creates a button with a localized text and tooltip.
 * @param locale the locale manager.
 * @param localePath the locale path, ".title" and ".description" are added to it.
 * @param onClick called when the button is clicked.
 */
export function createLocalizedButton(
    locale: LocaleManager,
    localePath: string,
    onClick: () => unknown
) {
    const button = document.createElement("button");
    button.classList.add("synthui_button");
    locale.bindObjectProperty(button, "textContent", localePath + ".title");
    locale.bindTooltip(button, localePath + ".description");
    button.addEventListener("click", onClick);
    return button;
}

/**
 * Creates a row that wraps its children into more lines when they do not fit.
 * @param children the elements to put in the row.
 */
export function createRow(...children: HTMLElement[]) {
    const row = document.createElement("div");
    row.classList.add("synthui_row");
    row.append(...children);
    return row;
}
