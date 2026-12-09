import { LOCALE_PATH, type SynthesizerUI } from "../synthetizer_ui.ts";
import { Ut } from "../../utils/other.ts";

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
 * Shows the buttons of the current system's tabs and marks the open one.
 */
export function updateTabButtons(this: SynthesizerUI) {
    const system = this.synth.midiParameters.system === "xg" ? "xg" : "gs";
    for (const [tab, button] of this.tabButtons) {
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

/**
 * Creates the tab buttons, puts the panels into the controller and opens the channels tab.
 */
export function createTabs(this: SynthesizerUI) {
    const tabContent = document.createElement("div");
    tabContent.classList.add("synthui_tab_content");
    for (const tab of SYNTH_UI_TABS) {
        const button = document.createElement("button");
        button.classList.add("synthui_tab_button");
        button.id = `synthui_tab_${tab}`;
        button.setAttribute("role", "tab");
        button.setAttribute("aria-controls", `synthui_panel_${tab}`);
        this.locale.bindObjectProperty(
            button,
            "textContent",
            LOCALE_PATH + "tabs." + tab
        );
        button.addEventListener("click", () => this.selectTab(tab));
        this.tabButtons.set(tab, button);
        this.tabList.append(button);

        const panel = this.tabs[tab];
        panel.id = `synthui_panel_${tab}`;
        panel.setAttribute("role", "tabpanel");
        panel.setAttribute("aria-labelledby", button.id);
        tabContent.append(panel);
    }
    this.mainControllerDiv.append(tabContent);

    this.tabList.addEventListener("keydown", (e) => {
        // Leave shortcuts like Alt+Left (browser back) alone
        if (e.altKey || e.ctrlKey || e.metaKey) {
            return;
        }
        const visible = SYNTH_UI_TABS.filter(
            (t) => !this.tabButtons.get(t)?.classList.contains("hidden")
        );
        // Holding a key moves one tab only, as manager.ts drops repeated keydowns
        // Counted from the focused button, which is not always the open tab
        const focused = visible.find(
            (t) => this.tabButtons.get(t) === e.target
        );
        const index = visible.indexOf(focused ?? this.currentTab);
        let next: SynthUITab | undefined;
        switch (e.key) {
            case "ArrowRight": {
                next = visible[(index + 1) % visible.length];
                break;
            }
            case "ArrowLeft": {
                next = visible[(index - 1 + visible.length) % visible.length];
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
            this.selectTab(next);
            this.tabButtons.get(next)?.focus();
        }
    });

    this.synth.eventHandler.addEvent(
        "globalParamChange",
        "synthui-system-change",
        (e) => {
            if (e.parameter === "system") {
                updateTabButtons.call(this);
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
            if (this.mainControllerDiv.getClientRects().length === 0) {
                return;
            }
            // Removed and set again before the browser paints, so it does not flicker
            this.mainControllerDiv.classList.remove("compact_tabs");
            const overflows =
                this.tabList.scrollWidth > this.tabList.clientWidth + 1;
            this.mainControllerDiv.classList.toggle("compact_tabs", overflows);
        });
    });
    observer.observe(this.tabList);
    // Label changes (locale, system switch) resize the buttons but not always the list
    for (const button of this.tabButtons.values()) {
        observer.observe(button);
    }

    this.selectTab("channels");
}
