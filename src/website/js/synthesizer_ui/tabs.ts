import type { Synthesizer } from "../utils/synthesizer.ts";
import type { LocaleManager } from "../manager/locale_manager.ts";
import { LOCALE_PATH } from "./shared.ts";
import { Ut } from "../utils/other.ts";

/**
 * The synthesizer controller tabs, in display order.
 */
export const SYNTH_UI_TABS = [
    "channels",
    "gsReverb",
    "gsChorus",
    "gsDelay",
    "gsEqualizer",
    "gsInsertion",
    "xgReverb",
    "xgChorus",
    "xgVariation",
    "xgInsertion",
    "gsUserDrumSet",
    "configuration"
] as const;

export type SynthUITab = (typeof SYNTH_UI_TABS)[number];

/**
 * Effect tabs are shown only for their MIDI system, the others always.
 */
const TAB_SYSTEMS: Partial<Record<SynthUITab, "gs" | "xg">> = {
    gsReverb: "gs",
    gsChorus: "gs",
    gsDelay: "gs",
    gsEqualizer: "gs",
    gsInsertion: "gs",
    xgReverb: "xg",
    xgChorus: "xg",
    xgVariation: "xg",
    xgInsertion: "xg",
    gsUserDrumSet: "gs"
};

/**
 * The tab buttons of the synthesizer UI and the panels they show.
 */
export class SynthUITabs {
    private readonly buttons = new Map<SynthUITab, HTMLButtonElement>();
    private readonly panels;
    private readonly synth;
    private currentTab: SynthUITab = "channels";

    /**
     * Creates the tab buttons, puts the panels into the controller and opens the channels tab.
     * @param tabList the element the buttons go into.
     * @param root the synthesizer controller, the panels go into it.
     * It gets the compact_tabs class when the buttons do not fit in one row.
     * @param panels the element of every tab.
     * @param synth the synthesizer, its MIDI system picks the visible effect tabs.
     * @param locale the locale manager.
     */
    public constructor(
        tabList: HTMLElement,
        root: HTMLElement,
        panels: Record<SynthUITab, HTMLElement>,
        synth: Synthesizer,
        locale: LocaleManager
    ) {
        this.panels = panels;
        this.synth = synth;
        const tabContent = document.createElement("div");
        tabContent.classList.add("synthui_tab_content");
        for (const tab of SYNTH_UI_TABS) {
            const button = document.createElement("button");
            button.classList.add("synthui_tab_button");
            button.id = `synthui_tab_${tab}`;
            button.setAttribute("role", "tab");
            button.setAttribute("aria-controls", `synthui_panel_${tab}`);
            locale.bindObjectProperty(
                button,
                "textContent",
                LOCALE_PATH + "tabs." + tab
            );
            button.addEventListener("click", () => this.select(tab));
            this.buttons.set(tab, button);
            tabList.append(button);

            const panel = panels[tab];
            panel.id = `synthui_panel_${tab}`;
            panel.setAttribute("role", "tabpanel");
            panel.setAttribute("aria-labelledby", button.id);
            tabContent.append(panel);
        }
        root.append(tabContent);

        tabList.addEventListener("keydown", (e) => {
            // Leave shortcuts like Alt+Left (browser back) alone
            if (e.altKey || e.ctrlKey || e.metaKey) {
                return;
            }
            const visible = SYNTH_UI_TABS.filter(
                (t) => !this.buttons.get(t)?.classList.contains("hidden")
            );
            // Holding a key moves one tab only, as manager.ts drops repeated keydowns
            // Counted from the focused button, which is not always the open tab
            const focused = visible.find(
                (t) => this.buttons.get(t) === e.target
            );
            const index = visible.indexOf(focused ?? this.currentTab);
            let next: SynthUITab | undefined;
            switch (e.key) {
                case "ArrowRight": {
                    next = visible[(index + 1) % visible.length];
                    break;
                }
                case "ArrowLeft": {
                    next =
                        visible[(index - 1 + visible.length) % visible.length];
                    break;
                }
                case "Home": {
                    next = visible[0];
                    break;
                }
                case "End": {
                    next = visible[visible.length - 1];
                    break;
                }
                default: {
                    return;
                }
            }
            // The arrow keys also seek the song, which should not happen while moving between tabs
            e.preventDefault();
            e.stopPropagation();
            if (next) {
                this.select(next);
                this.buttons.get(next)?.focus();
            }
        });

        synth.eventHandler.addEvent(
            "globalParamChange",
            "synthui-system-change",
            (e) => {
                if (e.parameter === "system") {
                    this.updateButtons();
                }
            }
        );

        // The tabs wrap into rows when they do not fit in one, whatever the language or screen
        let measureQueued = false;
        const observer = new ResizeObserver(() => {
            if (measureQueued) {
                return;
            }
            measureQueued = true;
            // Measuring in the next frame keeps the class change from looping the observer
            requestAnimationFrame(() => {
                measureQueued = false;
                // A hidden controller measures as zero, which would read as "fits"
                if (root.getClientRects().length === 0) {
                    return;
                }
                // Removed and set again before the browser paints, so it does not flicker
                root.classList.remove("compact_tabs");
                const overflows = tabList.scrollWidth > tabList.clientWidth + 1;
                root.classList.toggle("compact_tabs", overflows);
            });
        });
        observer.observe(tabList);
        // Label changes (locale, system switch) resize the buttons but not always the list
        for (const button of this.buttons.values()) {
            observer.observe(button);
        }

        this.select("channels");
    }

    /**
     * Opens a tab.
     * @param tab the tab to open.
     */
    public select(tab: SynthUITab) {
        this.currentTab = tab;
        for (const [t, panel] of Object.entries(this.panels)) {
            Ut.toggle(panel, t === tab);
        }
        this.updateButtons();
    }

    /**
     * Shows the buttons of the current system's tabs and marks the open one.
     */
    private updateButtons() {
        const system = this.synth.midiParameters.system === "xg" ? "xg" : "gs";
        for (const [tab, button] of this.buttons) {
            const isActive = tab === this.currentTab;
            const tabSystem = TAB_SYSTEMS[tab];
            // An open tab keeps its button after a system change until another tab is picked
            Ut.toggle(
                button,
                isActive || tabSystem === undefined || tabSystem === system
            );
            button.classList.toggle("active", isActive);
            button.setAttribute("aria-selected", String(isActive));
            // Only the open tab is in the Tab key order, arrow keys move between the rest
            button.tabIndex = isActive ? 0 : -1;
        }
    }
}
