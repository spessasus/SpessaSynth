import { LOCALE_PATH, type PresetListElement } from "../synthetizer_ui.ts";
import { Ut } from "../../utils/other.ts";
import type { Synthesizer } from "../../utils/synthesizer.ts";
import type { LocaleManager } from "../../manager/locale_manager.ts";
import {
    DrumParameterUtils,
    type MIDIPatch,
    MIDIUtils,
    type UserDrumSetParameter
} from "spessasynth_core";
import { Selector } from "./synthui_selector.ts";

const DRUM_SET_COUNT = 2;
const FIRST_USER_DRUM = 64;

const GS_DRUM_NAMES: Readonly<Record<number, string>> = {
    27: "High Q",
    28: "Slap",
    29: "Scratch Push",
    30: "Scratch Pull",
    31: "Sticks",
    32: "Square Click",
    33: "Metronome Click",
    34: "Metronome Bell",
    35: "Kick 2",
    36: "Kick 1",
    37: "Side Stick",
    38: "Snare 1",
    39: "Hand Clap",
    40: "Snare 2",
    41: "Low Tom 2",
    42: "Closed Hi-Hat 1",
    43: "Low Tom 1",
    44: "Pedal Hi-Hat",
    45: "Mid Tom 2",
    46: "Open Hi-Hat 1",
    47: "Mid Tom 1",
    48: "High Tom 2",
    49: "Crash Cymbal 1",
    50: "High Tom 1",
    51: "Ride Cymbal 1",
    52: "Chinese Cymbal",
    53: "Ride Bell",
    54: "Tambourine",
    55: "Splash Cymbal",
    56: "Cowbell",
    57: "Crash Cymbal 2",
    58: "Vibraslap",
    59: "Ride Cymbal 2",
    60: "Hi Bongo",
    61: "Low Bongo",
    62: "Mute Hi Conga",
    63: "Open Hi Conga",
    64: "Low Conga",
    65: "High Timbale",
    66: "Low Timbale",
    67: "High Agogo",
    68: "Low Agogo",
    69: "Cabasa",
    70: "Maracas",
    71: "Short Whistle",
    72: "Long Whistle",
    73: "Short Guiro",
    74: "Long Guiro",
    75: "Claves",
    76: "Hi Wood Block",
    77: "Low Wood Block",
    78: "Mute Cuica",
    79: "Open Cuica",
    80: "Mute Triangle",
    81: "Open Triangle",
    82: "Shaker",
    83: "Jingle Bell",
    84: "Belltree",
    85: "Castanets",
    86: "Mute Surdo",
    87: "Open Surdo"
};
const TABLE_CELLS = [
    "key",
    "preset",
    "sourceNoteNumber",
    "pitchCoarse",
    "level",
    "assignGroup",
    "pan",
    "reverbSend",
    "chorusSend",
    "variationSend",
    "rxNoteOn",
    "rxNoteOff"
];

type BooleanKeys<T> = {
    [K in keyof T]: T[K] extends boolean ? K : never;
}[keyof T];

type NumericKeys<T> = {
    [K in keyof T]: T[K] extends number ? K : never;
}[keyof T];

type NumericUserDrumParams = NumericKeys<UserDrumSetParameter>;
type BooleanUserInputParams = BooleanKeys<UserDrumSetParameter>;

interface UserDrumSetKey {
    param: UserDrumSetParameter;
    selector: Selector;
    changed: boolean;
    row: HTMLTableRowElement;
    inputs: Partial<Record<NumericUserDrumParams, HTMLInputElement>>;
    toggles: Partial<Record<BooleanUserInputParams, HTMLButtonElement>>;
}

interface UserDrumSet {
    table: HTMLTableElement;
    keys: UserDrumSetKey[];
}

export class UserDrumSetEditor {
    public readonly wrapper;
    public readonly toggleLock;
    private readonly synth;
    private readonly locale;
    private readonly path;
    private isLocked = false;
    private showOnlyChanged = false;
    private showAdditionalValues = false;
    /**
     * UserDrumdata[drumSet][midiNote]
     * @private
     */
    private readonly drumSets = new Array<UserDrumSet>();
    private readonly drumSetSelector;
    private readonly patchSelectors = new Array<Selector>();

    public constructor(
        synth: Synthesizer,
        localeManager: LocaleManager,
        path: string
    ) {
        this.synth = synth;
        this.locale = localeManager;
        this.path = path;

        const wrapper = document.createElement("div");
        this.wrapper = wrapper;
        wrapper.classList.add("effect_wrapper", "synthui_tab");
        Ut.hide(wrapper);
        // Title, subtitle
        {
            const title = document.createElement("h2");
            this.locale.bindObjectProperty(
                title,
                "textContent",
                path + "title"
            );
            wrapper.append(title);

            // Subtitle
            const subtitle = document.createElement("h4");
            this.locale.bindObjectProperty(
                subtitle,
                "textContent",
                path + "description"
            );
            wrapper.append(subtitle);
        }

        // Lock + selector + show only changed
        {
            const controlRow = document.createElement("div");
            controlRow.classList.add("flex-wrap");
            wrapper.append(controlRow);

            // Lock
            const lock = document.createElement("button");
            lock.classList.add("synthui_button");
            this.locale.bindObjectProperty(
                lock,
                "textContent",
                LOCALE_PATH + "effectsConfig.toggleLock.title"
            );
            this.locale.bindTooltip(
                lock,
                LOCALE_PATH + "effectsConfig.toggleLock.description"
            );
            const toggleLock = () => {
                this.isLocked = !this.isLocked;
                this.synth.setSystemParameter("userDrumLock", this.isLocked);
                lock.style.color = this.isLocked ? "red" : "";
            };
            lock.addEventListener("click", toggleLock);
            this.toggleLock = toggleLock;
            controlRow.append(lock);

            // Show only changed
            const showOnlyChanged = document.createElement("button");
            showOnlyChanged.classList.add("synthui_button");
            this.locale.bindObjectProperty(
                showOnlyChanged,
                "textContent",
                path + "showOnlyChanged.title"
            );
            this.locale.bindTooltip(
                showOnlyChanged,
                path + "showOnlyChanged.description"
            );
            showOnlyChanged.addEventListener("click", () => {
                this.showOnlyChanged = !this.showOnlyChanged;
                showOnlyChanged.classList.toggle(
                    "enabled",
                    this.showOnlyChanged
                );
                this.updateVisibility();
            });
            controlRow.append(showOnlyChanged);

            // Show additional (unlabeled) values
            const showAdditionalValues = document.createElement("button");
            showAdditionalValues.classList.add("synthui_button");
            this.locale.bindObjectProperty(
                showAdditionalValues,
                "textContent",
                path + "showAdditionalValues.title"
            );
            this.locale.bindTooltip(
                showAdditionalValues,
                path + "showAdditionalValues.description"
            );
            showAdditionalValues.addEventListener("click", () => {
                this.showAdditionalValues = !this.showAdditionalValues;
                showAdditionalValues.classList.toggle(
                    "enabled",
                    this.showAdditionalValues
                );
                this.updateVisibility();
            });
            controlRow.append(showAdditionalValues);

            // Drum Set Selector
            this.drumSetSelector = document.createElement("select");
            this.drumSetSelector.classList.add("synthui_button");
            localeManager.bindTooltip(
                this.drumSetSelector,
                path + "selector.description"
            );
            controlRow.append(this.drumSetSelector);
            this.drumSetSelector.addEventListener("change", () =>
                this.selectDrum(Number.parseInt(this.drumSetSelector.value))
            );
        }

        const tableWrapper = document.createElement("div");
        tableWrapper.classList.add("synthui_table_wrapper");
        wrapper.append(tableWrapper);

        // Init params and tables themselves
        {
            for (let drumSet = 0; drumSet < DRUM_SET_COUNT; drumSet++) {
                // Main table
                const table = document.createElement("table");

                // Header
                const headerRow = document.createElement("tr");

                for (const cell of TABLE_CELLS) {
                    const cellElement = document.createElement("th");
                    this.locale.bindObjectProperty(
                        cellElement,
                        "textContent",
                        path + `params.${cell}.title`
                    );
                    headerRow.append(cellElement);
                }
                table.append(headerRow);

                const keys = new Array<UserDrumSetKey>();
                for (let midiNote = 0; midiNote < 128; midiNote++) {
                    const key = this.createKey(drumSet, midiNote);
                    keys.push(key);
                    table.append(key.row);
                }

                tableWrapper.append(table);

                this.drumSets.push({
                    keys,
                    table
                });
            }
        }

        this.selectDrum(0);
        this.updateVisibility();
        // Set up change listener
        this.synth.eventHandler.addEvent(
            "userDrumSetChange",
            "user-drum-set-editor",
            (e) => {
                const key = this.drumSets[e.drumSet].keys[e.midiNote];
                key.param[e.parameter] = e.value as never;
                const isReallyChanged = !DrumParameterUtils.isUserDefault(
                    key.param,
                    e.midiNote
                );
                if (isReallyChanged !== key.changed) {
                    key.changed = isReallyChanged;
                    key.row.classList.toggle("changed", isReallyChanged);
                    this.updateVisibility();
                }

                if (
                    e.parameter === "program" ||
                    e.parameter === "sourceDrumSet"
                ) {
                    key.selector.set(UserDrumSetEditor.paramToPatch(key.param));
                } else if (
                    e.parameter === "rxNoteOn" ||
                    e.parameter === "rxNoteOff"
                ) {
                    const t = key.toggles[e.parameter];
                    if (t) {
                        t.classList.toggle("enabled_bg", e.value);
                    }
                } else {
                    const i = key.inputs[e.parameter];
                    if (i) {
                        i.value = e.value.toString();
                    }
                }
            }
        );
    }

    private static paramToPatch(param: UserDrumSetParameter): MIDIPatch {
        return {
            bankLSB: param.sourceDrumSet,
            bankMSB: 0,
            program: param.program,
            isGMGSDrum: true
        };
    }

    public updateDrumList(drumList: PresetListElement[]) {
        this.drumSetSelector.innerHTML = "";
        const userDrums = drumList.filter(
            (d) =>
                d.program >= FIRST_USER_DRUM &&
                d.program < FIRST_USER_DRUM + DRUM_SET_COUNT
        );
        for (const drum of userDrums) {
            const opt = document.createElement("option");
            opt.textContent = drum.name;
            opt.value = (drum.program - FIRST_USER_DRUM).toString();
            this.drumSetSelector.append(opt);
        }
        const availableDrums = drumList.filter(
            (d) =>
                d.program < FIRST_USER_DRUM ||
                d.program >= FIRST_USER_DRUM + DRUM_SET_COUNT
        );
        if (availableDrums.length === 0) {
            return;
        }
        for (const selector of this.patchSelectors) {
            selector.reload(availableDrums);
            if (!selector.value) {
                selector.set(availableDrums[0]);
            }
        }
    }

    public reset() {
        if (!this.isLocked) {
            for (const drumSet of this.drumSets) {
                for (let i = 0; i < drumSet.keys.length; i++) {
                    const key = drumSet.keys[i];
                    if (!key.changed) {
                        continue;
                    }
                    DrumParameterUtils.copyIntoUser(
                        DrumParameterUtils.DEFAULT_USER_DATA[i],
                        key.param
                    );
                    key.selector.set(UserDrumSetEditor.paramToPatch(key.param));
                    for (const [param, input] of Object.entries(key.inputs)) {
                        input.value =
                            key.param[
                                param as NumericUserDrumParams
                            ].toString();
                    }
                    for (const [param, toggle] of Object.entries(key.toggles)) {
                        toggle.classList.toggle(
                            "enabled_bg",
                            key.param[param as BooleanUserInputParams]
                        );
                    }
                    key.changed = false;
                    key.row.classList.remove("changed");
                }
            }

            // Do not touch the channels here: this runs on the synth's reset event,
            // Which is emitted before the channels are reset (and arrives asynchronously from the worker).
            // Re-sending the user drum program change would override
            // The channel reset and keep the user drum selected.
            this.updateVisibility();
        }
    }

    private createKey(drumSet: number, midiNote: number): UserDrumSetKey {
        // Create a single key row in the table
        const param = {
            ...DrumParameterUtils.DEFAULT_USER_DATA[midiNote]
        };
        const row = document.createElement("tr");

        const keyNum = document.createElement("td");
        const drumName = GS_DRUM_NAMES[midiNote];
        keyNum.textContent =
            drumName === undefined
                ? midiNote.toString()
                : `${drumName} (${midiNote})`;
        row.append(keyNum);

        // Patch selector
        const selector = new Selector(
            [],
            this.locale,
            this.path + "params.preset",
            [midiNote],
            (patch: MIDIPatch) => {
                this.updateUserDrumParam(
                    drumSet,
                    midiNote,
                    "program",
                    patch.program
                );
                // The source drum set is the bank LSB of the source patch
                this.updateUserDrumParam(
                    drumSet,
                    midiNote,
                    "sourceDrumSet",
                    patch.bankLSB
                );
            }
        );
        this.patchSelectors.push(selector);
        const selectorWrapper = document.createElement("td");
        selectorWrapper.append(selector.mainButton);
        row.append(selectorWrapper);
        selector.set(UserDrumSetEditor.paramToPatch(param));

        return {
            param,
            selector,
            changed: false,
            row,
            inputs: {
                // Order is important here!!!
                sourceNoteNumber: this.getNumberInput(
                    row,
                    drumSet,
                    midiNote,
                    "sourceNoteNumber",
                    DrumParameterUtils.DEFAULT_USER_DATA[midiNote]
                        .sourceNoteNumber
                ),
                pitchCoarse: this.getNumberInput(
                    row,
                    drumSet,
                    midiNote,
                    "pitchCoarse",
                    DrumParameterUtils.DEFAULT_USER_DATA[midiNote].pitchCoarse,
                    // Centers at 60
                    -60,
                    67
                ),
                level: this.getNumberInput(
                    row,
                    drumSet,
                    midiNote,
                    "level",
                    DrumParameterUtils.DEFAULT_USER_DATA[midiNote].level
                ),
                assignGroup: this.getNumberInput(
                    row,
                    drumSet,
                    midiNote,
                    "assignGroup",
                    DrumParameterUtils.DEFAULT_USER_DATA[midiNote].assignGroup
                ),
                pan: this.getNumberInput(
                    row,
                    drumSet,
                    midiNote,
                    "pan",
                    DrumParameterUtils.DEFAULT_USER_DATA[midiNote].pan
                ),
                reverbSend: this.getNumberInput(
                    row,
                    drumSet,
                    midiNote,
                    "reverbSend",
                    DrumParameterUtils.DEFAULT_USER_DATA[midiNote].reverbSend
                ),
                chorusSend: this.getNumberInput(
                    row,
                    drumSet,
                    midiNote,
                    "chorusSend",
                    DrumParameterUtils.DEFAULT_USER_DATA[midiNote].chorusSend
                ),
                variationSend: this.getNumberInput(
                    row,
                    drumSet,
                    midiNote,
                    "variationSend",
                    DrumParameterUtils.DEFAULT_USER_DATA[midiNote].variationSend
                )
            },
            toggles: {
                // Order is also important here!!!
                rxNoteOn: this.getToggleInput(
                    row,
                    drumSet,
                    midiNote,
                    "rxNoteOn",
                    DrumParameterUtils.DEFAULT_USER_DATA[midiNote].rxNoteOn
                ),
                rxNoteOff: this.getToggleInput(
                    row,
                    drumSet,
                    midiNote,
                    "rxNoteOff",
                    DrumParameterUtils.DEFAULT_USER_DATA[midiNote].rxNoteOff
                )
            }
        };
    }

    private updateUserDrumParam<P extends keyof UserDrumSetParameter>(
        drumSet: number,
        midiNote: number,
        parameter: P,
        value: UserDrumSetParameter[P]
    ) {
        if (this.isLocked) {
            this.synth.setSystemParameter("userDrumLock", false);
        }

        this.synth.systemExclusive(
            MIDIUtils.setUserDrumParameter(
                0,
                drumSet,
                midiNote,
                parameter,
                value
            ).data
        );

        for (const channel of this.synth.midiChannels.filter(
            (c) =>
                c.patch.isGMGSDrum &&
                c.patch.program === FIRST_USER_DRUM + drumSet
        )) {
            this.updateDrumsOnChannel(channel);
        }

        if (this.isLocked) {
            this.synth.setSystemParameter("userDrumLock", true);
        }
    }

    private getToggleInput(
        row: HTMLTableRowElement,
        drumSet: number,
        midiNote: number,
        param: BooleanUserInputParams,
        initial: boolean
    ) {
        const td = document.createElement("td");
        this.locale.bindTooltip(
            td,
            this.path + "params." + param + ".description",
            [midiNote]
        );
        const toggle = document.createElement("button");
        toggle.classList.add("synthui_button", "synthui_input");
        toggle.classList.toggle("enabled_bg", initial);
        toggle.addEventListener("click", () => {
            // The class follows the synthesizer state, including resets
            const active = !toggle.classList.contains("enabled_bg");
            this.updateUserDrumParam(drumSet, midiNote, param, active);
        });
        td.append(toggle);
        row.append(td);
        return toggle;
    }

    private getNumberInput(
        row: HTMLTableRowElement,
        drumSet: number,
        midiNote: number,
        param: NumericUserDrumParams,
        initial: number,
        min = 0,
        max = 127
    ) {
        const td = document.createElement("td");
        this.locale.bindTooltip(
            td,
            this.path + "params." + param + ".description",
            [midiNote]
        );
        const wrapper = document.createElement("button");
        wrapper.classList.add("synthui_button", "synthui_input");
        td.append(wrapper);
        const input = document.createElement("input");

        input.type = "number";
        input.min = min.toString();
        input.max = max.toString();
        input.value = initial.toString();
        input.addEventListener("keydown", (e) => {
            if (e.key === "Enter") {
                input.dispatchEvent(new Event("change", { bubbles: true }));
                input.blur();
            }
            e.stopPropagation();
        });
        input.addEventListener("change", () => {
            let v = Number.parseInt(input.value);
            if (Number.isNaN(v)) {
                return;
            }
            v = Math.max(min, Math.min(max, v));
            input.value = v.toString();
            this.updateUserDrumParam(drumSet, midiNote, param, Math.floor(v));
        });
        wrapper.append(input);
        row.append(td);

        return input;
    }

    private updateVisibility() {
        for (const drumSet of this.drumSets) {
            for (let midiNote = 0; midiNote < drumSet.keys.length; midiNote++) {
                const key = drumSet.keys[midiNote];
                const isChangedVisible = !this.showOnlyChanged || key.changed;
                const isAdditionalVisible =
                    this.showAdditionalValues ||
                    GS_DRUM_NAMES[midiNote] !== undefined;
                Ut.toggle(key.row, isChangedVisible && isAdditionalVisible);
            }
        }
    }

    private updateDrumsOnChannel(channel: (typeof this.synth.midiChannels)[0]) {
        const lock = channel.systemParameters.presetLock;
        if (lock) {
            channel.setSystemParameter("presetLock", false);
        }
        this.synth.programChange(
            this.synth.midiChannels.indexOf(channel),

            channel.patch.program
        );
        if (lock) {
            channel.setSystemParameter("presetLock", true);
        }
    }

    private selectDrum(drumSet: number) {
        for (const set of this.drumSets) {
            Ut.hide(set.table);
        }
        Ut.show(this.drumSets[drumSet].table);
    }
}
