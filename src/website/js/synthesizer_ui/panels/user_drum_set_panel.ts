import { LOCALE_PATH, type PresetListElement } from "../shared.ts";
import { clamp, Ut } from "../../utils/other.ts";
import { getKeyShift } from "../../utils/key_shift.ts";
import { isSharpMIDINote } from "../../canvas_keyboard/base/key_style.ts";
import {
    DrumParameterUtils,
    MIDI_DRUM_CHANNEL,
    MIDIControllers,
    type MIDIPatch,
    type MIDIPatchFull,
    MIDIPatchTools,
    MIDIUtils,
    type UserDrumSetParameter
} from "spessasynth_core";
import { PresetSelector } from "../widgets/preset_selector.ts";
import { Meter } from "../widgets/meter.ts";
import { xgPanDisplay } from "../../effects/xg_effect_params.ts";
import { createLocalizedButton, createRow } from "../widgets/dom.ts";
import { sendUnlocked } from "../sending.ts";
import { type PanelContext, PanelLock, SynthUIPanel } from "./panel.ts";
import type { PresetLists } from "../presets.ts";
import type { SynthUIEvents } from "../synthui_events.ts";
import type { LiveKeyboard } from "../../canvas_keyboard/live/live_keyboard.ts";

const PATH = LOCALE_PATH + "effectsConfig.userDrumSet.";
const DRUM_SET_COUNT = 2;
const FIRST_USER_DRUM = 64;
const KEY_COUNT = 128;
const TOGGLE_PARAMS = ["rxNoteOn", "rxNoteOff"] as const;
// A key played faster than this flashes only once, so dense drum parts stay cheap
const HIT_INTERVAL_MS = 60;
const HIT_KEYFRAMES = [{ opacity: 0.9 }, { opacity: 0 }];
const HIT_TIMING = { duration: 300, easing: "ease-out" };
// Every program change rebuilds the set's voices, so a slider drag sends one at most this often
const COMMIT_DELAY_MS = 50;
// How far each navigation key moves the selection on the strip
const KEY_STEPS: Record<string, number> = {
    ArrowLeft: -1,
    ArrowRight: 1,
    ArrowDown: -1,
    ArrowUp: 1,
    PageDown: -12,
    PageUp: 12,
    Home: -KEY_COUNT,
    End: KEY_COUNT
};

type NumericUserDrumParams = {
    [K in keyof UserDrumSetParameter]: UserDrumSetParameter[K] extends number
        ? K
        : never;
}[keyof UserDrumSetParameter];

interface MeterParam {
    param: NumericUserDrumParams;
    min?: number;
    max?: number;
    transform?: (value: number) => string;
}

/**
 * The user drum set a patch is, or -1 if it is not one.
 */
function userSetOf(patch: MIDIPatchFull) {
    const set = patch.program - FIRST_USER_DRUM;
    // A bank's own kit at program 64 or 65 hides the user set and looks the same here.
    // Only the name core gives the sets tells them apart, so a bank kit with that exact name fools this.
    return patch.isGMGSDrum &&
        set >= 0 &&
        set < DRUM_SET_COUNT &&
        patch.name === `User Drum Set ${set + 1}`
        ? set
        : -1;
}

/**
 * The GS user drum set editor.
 */
export class UserDrumSetPanel extends SynthUIPanel {
    private readonly lock;
    // The synthesizer UI starts hidden
    private controllerShown = false;
    private followPlaying = false;
    // The key that follow playing selects on the next frame
    private followKey = 0;
    private followFrame?: number;
    private commitTimeout?: number;
    private readonly editedSets = new Set<number>();
    private stripDragging = false;
    private shownKit = "";
    private setInUse = false;
    /**
     * DrumSets[drumSet][midiNote]
     */
    private readonly drumSets = new Array<UserDrumSetParameter[]>();
    private currentSet = 0;
    private selectedKey = 36;
    private copiedParams?: UserDrumSetParameter;
    private availableKits = new Array<PresetListElement>();
    private readonly drumSetSelector;
    private readonly warning;
    private readonly useButton;
    // The drum channel that the warning's button switches to this set
    private targetChannel = MIDI_DRUM_CHANNEL;
    // The button text reads this, also when the locale changes
    private readonly useButtonArgs = [MIDI_DRUM_CHANNEL + 1];
    private readonly strip;
    private readonly keyElements = new Array<HTMLDivElement>();
    private readonly lastHit = new Array<number>(KEY_COUNT).fill(0);
    private readonly keyNumber;
    private readonly keyChanged;
    private readonly pasteButton;
    private readonly patchSelector;
    // The selection prompt of the selector reads this when it opens
    private readonly selectorArgs = [this.selectedKey];
    private readonly meters = new Map<NumericUserDrumParams, Meter>();
    private readonly toggles = new Map<
        (typeof TOGGLE_PARAMS)[number],
        HTMLButtonElement
    >();

    /**
     * Creates the panel.
     * @param context what the synthesizer UI gives every panel.
     * @param presets the sorted preset lists, the GS drum kits fill the selectors.
     * @param events the synthesizer UI's events, the panel follows whether the UI is open.
     * @param keyboard the main keyboard, its pressed keys select keys here.
     */
    public constructor(
        context: PanelContext,
        presets: PresetLists,
        events: SynthUIEvents,
        keyboard: LiveKeyboard
    ) {
        super(context, PATH);
        events.on("visibilityChange", (shown) => {
            this.controllerShown = shown;
        });
        keyboard.onNotePressed = (midiNote) =>
            this.pickKey(keyboard.channel, midiNote);
        const localeManager = this.locale;

        for (let drumSet = 0; drumSet < DRUM_SET_COUNT; drumSet++) {
            this.drumSets.push(
                DrumParameterUtils.DEFAULT_USER_DATA.map((p) => ({ ...p }))
            );
        }

        const wrapper = this.wrapper;
        wrapper.classList.add("synthui_user_drum_panel");

        // Drum set selector, lock and follow playing
        {
            const controlRow = createRow();
            wrapper.append(controlRow);

            this.drumSetSelector = document.createElement("select");
            this.drumSetSelector.classList.add("synthui_button");
            localeManager.bindTooltip(
                this.drumSetSelector,
                PATH + "selector.description"
            );
            controlRow.append(this.drumSetSelector);
            this.drumSetSelector.addEventListener("change", () => {
                this.currentSet = Number.parseInt(this.drumSetSelector.value);
                this.refreshStrip();
                this.showParams();
                this.updateWarning();
            });

            this.lock = new PanelLock(context, "userDrumLock");
            controlRow.append(this.lock.button);

            const follow = createLocalizedButton(
                this.locale,
                PATH + "followPlaying",
                () => {
                    this.followPlaying = !this.followPlaying;
                    follow.classList.toggle("enabled", this.followPlaying);
                }
            );
            controlRow.append(follow);
        }

        // Shown when no channel uses this set, since then the changes are not heard
        {
            this.warning = document.createElement("div");
            this.warning.classList.add("synthui_user_drum_warning");
            wrapper.append(this.warning);

            const text = document.createElement("span");
            this.locale.bindObjectProperty(
                text,
                "textContent",
                PATH + "notInUse.title"
            );
            this.warning.append(text);

            this.useButton = document.createElement("button");
            this.useButton.classList.add(
                "synthui_button",
                "synthui_fit_button"
            );
            this.locale.bindObjectProperty(
                this.useButton,
                "textContent",
                PATH + "notInUse.use",
                this.useButtonArgs
            );
            this.locale.bindTooltip(
                this.useButton,
                PATH + "notInUse.description"
            );
            this.useButton.addEventListener("click", () =>
                this.programChangeUnlocked(
                    this.targetChannel,
                    FIRST_USER_DRUM + this.currentSet,
                    // The SC-55 map (bank LSB 1) has no user sets
                    0
                )
            );
            this.warning.append(this.useButton);
        }

        // The key strip: all 128 keys in one row
        {
            const stripWrapper = document.createElement("div");
            stripWrapper.classList.add("synthui_user_drum_strip_wrapper");
            wrapper.append(stripWrapper);

            this.strip = document.createElement("div");
            this.strip.classList.add("synthui_user_drum_strip");
            this.strip.tabIndex = 0;
            this.strip.setAttribute("role", "listbox");
            stripWrapper.append(this.strip);

            for (let midiNote = 0; midiNote < KEY_COUNT; midiNote++) {
                const key = document.createElement("div");
                key.classList.add("synthui_user_drum_key");
                key.classList.toggle("black", isSharpMIDINote(midiNote));
                key.id = `user_drum_key_${midiNote}`;
                key.setAttribute("role", "option");
                key.setAttribute("aria-label", midiNote.toString());
                key.dataset.tooltip = midiNote.toString();
                const hit = document.createElement("span");
                hit.classList.add("synthui_user_drum_key_hit");
                key.append(hit);
                this.strip.append(key);
                this.keyElements.push(key);
            }

            // Key numbers every octave
            const labels = document.createElement("div");
            labels.classList.add("synthui_user_drum_strip_labels");
            // Each key shows its own number as the tooltip, so the help goes here
            this.locale.bindTooltip(labels, PATH + "strip.description");
            for (let midiNote = 0; midiNote < KEY_COUNT; midiNote += 12) {
                const label = document.createElement("span");
                label.textContent = midiNote.toString();
                label.style.gridColumn = `${midiNote + 1} / span ${Math.min(12, KEY_COUNT - midiNote)}`;
                labels.append(label);
            }
            stripWrapper.append(labels);

            // Click or drag across the strip to pick a key.
            // The strip does not move during a drag, so its size is read once per press
            // The keys sit inside the strip's border and padding, so they are measured directly
            let keysLeft = 0;
            let keysWidth = 1;
            const keyAt = (clientX: number) =>
                clamp(
                    Math.floor(((clientX - keysLeft) / keysWidth) * KEY_COUNT),
                    0,
                    KEY_COUNT - 1
                );
            this.strip.addEventListener("pointerdown", (e) => {
                if (e.button !== 0) {
                    return;
                }
                this.strip.setPointerCapture(e.pointerId);
                this.stripDragging = true;
                keysLeft = this.keyElements[0].getBoundingClientRect().left;
                keysWidth =
                    this.keyElements[KEY_COUNT - 1].getBoundingClientRect()
                        .right - keysLeft;
                this.selectKey(keyAt(e.clientX));
            });
            this.strip.addEventListener("pointermove", (e) => {
                if (!this.strip.hasPointerCapture(e.pointerId)) {
                    return;
                }
                const key = keyAt(e.clientX);
                if (key !== this.selectedKey) {
                    this.selectKey(key);
                }
            });
            this.strip.addEventListener("lostpointercapture", () => {
                this.stripDragging = false;
            });
            this.strip.addEventListener("keydown", (e) => {
                const step = KEY_STEPS[e.key];
                // Keeps browser shortcuts like Alt+Left working
                if (step === undefined || e.altKey || e.ctrlKey || e.metaKey) {
                    return;
                }
                e.preventDefault();
                e.stopPropagation();
                this.selectKey(this.selectedKey + step);
            });
        }

        // The selected key and its tools
        {
            const header = document.createElement("div");
            header.classList.add("synthui_user_drum_key_header");
            wrapper.append(header);

            const title = document.createElement("div");
            title.classList.add("synthui_user_drum_key_title");
            this.keyNumber = document.createElement("span");
            this.keyNumber.classList.add("synthui_user_drum_key_number");
            this.keyChanged = document.createElement("span");
            this.keyChanged.classList.add("synthui_user_drum_key_changed");
            this.locale.bindObjectProperty(
                this.keyChanged,
                "textContent",
                PATH + "changed"
            );
            title.append(this.keyNumber, this.keyChanged);
            header.append(title);

            // The drum set this key takes its sound from
            this.patchSelector = new PresetSelector(
                [],
                this.locale,
                PATH + "keyParams.preset",
                this.selectorArgs,
                (patch: MIDIPatch) => {
                    this.applyParams({
                        program: patch.program,
                        // The source drum set is the bank LSB of the source patch
                        sourceDrumSet: patch.bankLSB
                    });
                }
            );
            header.append(this.patchSelector.mainButton);

            const resetButton = createLocalizedButton(
                this.locale,
                PATH + "tools.reset",
                () =>
                    this.applyParams(
                        DrumParameterUtils.DEFAULT_USER_DATA[this.selectedKey]
                    )
            );
            // The whole key is copied, sound included, so Paste makes an exact copy of it
            const copyButton = createLocalizedButton(
                this.locale,
                PATH + "tools.copy",
                () => {
                    this.copiedParams = { ...this.currentParams };
                    this.pasteButton.disabled = false;
                }
            );
            this.pasteButton = createLocalizedButton(
                this.locale,
                PATH + "tools.paste",
                () => {
                    if (this.copiedParams) {
                        this.applyParams(this.copiedParams);
                    }
                }
            );
            this.pasteButton.disabled = true;
            header.append(createRow(resetButton, copyButton, this.pasteButton));
        }

        // Parameters of the selected key
        {
            const params = createRow();
            params.classList.add("synthui_user_drum_params");
            wrapper.append(params);

            // These are the drag meters of every other controller tab, so there is no typed input.
            // Arrow or wheel steps would be a change to Meter itself, for all tabs at once.
            const meterParams: MeterParam[] = [
                { param: "sourceNoteNumber" },
                {
                    param: "pitchCoarse",
                    min: -60,
                    max: 67,
                    transform: (v) => {
                        // A GS step is a semitone only on the SC-55 map (drum set 1)
                        const semitones =
                            this.currentParams.sourceDrumSet === 1 ? v : v / 2;
                        return this.locale.getLocaleString(
                            PATH + "keyParams.pitchCoarse.value",
                            [(semitones > 0 ? "+" : "") + semitones.toString()]
                        );
                    }
                },
                { param: "level" },
                {
                    param: "pan",
                    transform: (v) =>
                        v === 0
                            ? this.locale.getLocaleString(
                                  PATH + "keyParams.pan.random"
                              )
                            : xgPanDisplay(v)
                },
                { param: "reverbSend" },
                { param: "chorusSend" },
                { param: "variationSend" },
                {
                    param: "assignGroup",
                    transform: (v) =>
                        v === 0
                            ? this.locale.getLocaleString(
                                  PATH + "keyParams.assignGroup.off"
                              )
                            : v.toString()
                }
            ];
            for (const {
                param,
                min = 0,
                max = 127,
                transform
            } of meterParams) {
                const meter = new Meter({
                    locale: this.locale,
                    localePath: PATH + `keyParams.${param}`,
                    min,
                    max,
                    // Each key has its own defaults, so Reset Key restores them and Meter.reset is not used
                    def: DrumParameterUtils.DEFAULT_USER_DATA[0][param],
                    transform,
                    // Every send leads to a program change, so a drag only sends when the whole number changes
                    step: 1,
                    onEdit: (v) => this.applyParams({ [param]: v })
                });
                params.append(meter.div);
                this.meters.set(param, meter);
            }

            const toggleGroup = document.createElement("div");
            toggleGroup.classList.add("synthui_button_group");
            params.append(toggleGroup);
            for (const param of TOGGLE_PARAMS) {
                const toggle = createLocalizedButton(
                    this.locale,
                    PATH + `keyParams.${param}`,
                    () =>
                        this.applyParams({
                            [param]: !this.currentParams[param]
                        })
                );
                toggleGroup.append(toggle);
                this.toggles.set(param, toggle);
            }
        }

        this.selectKey(this.selectedKey);
        this.updateWarning();
        this.synth.eventHandler.addEvent(
            "programChange",
            "user-drum-set-editor",
            () => this.updateWarning()
        );

        this.synth.eventHandler.addEvent(
            "noteOn",
            "user-drum-set-editor",
            (e) => {
                const key = this.playedKey(e.channel, e.midiNote);
                if (key < 0 || !this.isShown) {
                    return;
                }
                // Other kits play other sounds on these keys, so only the set's own channels count once it has any
                if (
                    this.setInUse &&
                    userSetOf(this.synth.midiChannels[e.channel].patch) !==
                        this.currentSet
                ) {
                    return;
                }
                // Dense drum parts select at most one key per frame
                if (this.followPlaying) {
                    this.followKey = key;
                    this.followFrame ??= requestAnimationFrame(() => {
                        this.followFrame = undefined;
                        // An edit in progress stays on the key it started on
                        if (
                            this.followPlaying &&
                            this.followKey !== this.selectedKey &&
                            !Meter.currentMeter &&
                            !this.stripDragging &&
                            !this.patchSelector.isWindowShown
                        ) {
                            this.selectKey(this.followKey);
                        }
                    });
                }
                const now = performance.now();
                if (now - this.lastHit[key] < HIT_INTERVAL_MS) {
                    return;
                }
                this.lastHit[key] = now;
                this.keyElements[key].firstElementChild?.animate(
                    HIT_KEYFRAMES,
                    HIT_TIMING
                );
            }
        );

        this.synth.eventHandler.addEvent(
            "userDrumSetChange",
            "user-drum-set-editor",
            (e) => {
                // The synth's reply is the only place the stored values change
                this.drumSets[e.drumSet][e.midiNote][e.parameter] =
                    e.value as never;
                if (e.drumSet !== this.currentSet) {
                    return;
                }
                this.keyElements[e.midiNote].classList.toggle(
                    "changed",
                    this.isChanged(e.midiNote)
                );
                if (e.midiNote === this.selectedKey) {
                    this.showParams();
                }
            }
        );

        this.synth.eventHandler.addEvent("reset", "user-drum-set-editor", () =>
            this.reset()
        );
        // The change events came before the editor existed, read the current sets instead
        void context.snapshot.then((snapshot) =>
            this.loadSets(snapshot.userDrumSets)
        );

        this.updateDrumList(presets.gsDrum);
        presets.onChange(() => this.updateDrumList(presets.gsDrum));
    }

    private get currentParams() {
        return this.drumSets[this.currentSet][this.selectedKey];
    }

    private get isShown() {
        // Background tabs still get note events, so skip the flashes nobody sees
        return (
            !document.hidden &&
            this.controllerShown &&
            !this.wrapper.classList.contains("hidden")
        );
    }

    private updateDrumList(drumList: PresetListElement[]) {
        this.drumSetSelector.innerHTML = "";
        for (const drum of drumList.filter((d) => userSetOf(d) >= 0)) {
            const opt = document.createElement("option");
            opt.textContent = drum.name;
            opt.value = userSetOf(drum).toString();
            this.drumSetSelector.append(opt);
        }
        this.drumSetSelector.value = this.currentSet.toString();
        // A bank kit at the same program hides that user set, so switch to one that is listed.
        // With both hidden the list stays empty and the edits can't be heard.
        const firstSet = this.drumSetSelector.options[0];
        if (this.drumSetSelector.value === "" && firstSet) {
            this.currentSet = Number.parseInt(firstSet.value);
            this.drumSetSelector.value = firstSet.value;
            this.refreshStrip();
        }
        this.updateWarning();
        // The drum list can hold XG kits that fill gaps, or every preset when the bank has no kits.
        // A key stores only a GS program and map, so only GS kits can be its source.
        const availableKits = drumList.filter(
            (d) => d.isGMGSDrum && userSetOf(d) < 0
        );
        // A bank without GS kits keeps the previous bank's list, so the selector is never empty
        if (availableKits.length > 0) {
            this.availableKits = availableKits;
            this.patchSelector.reload(availableKits);
            this.shownKit = "";
        }
        this.showParams();
    }

    /**
     * Takes the sets from a synth snapshot.
     */
    private loadSets(sets: UserDrumSetParameter[][]) {
        for (const [set, params] of sets.entries()) {
            for (const [midiNote, param] of params.entries()) {
                Object.assign(this.drumSets[set][midiNote], param);
            }
        }
        this.refreshStrip();
        this.shownKit = "";
        this.showParams();
    }

    private reset() {
        // A commit sent after the reset would select the user set again
        window.clearTimeout(this.commitTimeout);
        this.commitTimeout = undefined;
        this.editedSets.clear();
        if (this.lock.isLocked) {
            return;
        }
        for (const set of this.drumSets) {
            for (const [midiNote, param] of set.entries()) {
                DrumParameterUtils.copyIntoUser(
                    DrumParameterUtils.DEFAULT_USER_DATA[midiNote],
                    param
                );
            }
        }
        // Do not touch the channels here: this runs on the synth's reset event,
        // Which is emitted before the channels are reset (and arrives asynchronously from the worker).
        // Re-sending the user drum program change would override
        // The channel reset and keep the user drum selected.
        this.refreshStrip();
        this.showParams();
    }

    /**
     * Picks a key pressed on the main keyboard, if that keyboard plays drums
     */
    private pickKey(channel: number, midiNote: number) {
        const key = this.playedKey(channel, midiNote);
        if (key >= 0 && this.isShown) {
            this.selectKey(key);
        }
    }

    private isChanged(midiNote: number) {
        return !DrumParameterUtils.isUserDefault(
            this.drumSets[this.currentSet][midiNote],
            midiNote
        );
    }

    /**
     * The key a drum channel plays for a note, or -1 if the channel does not play drums.
     * Drum channels only use the channel's system key shift.
     * Core takes the sound from the shifted key but Rx, level, pan and sends from the key before the shift.
     * The shifted key is shown, as the kit and source key are what the editor is mostly used for.
     */
    private playedKey(channel: number, midiNote: number) {
        const ch = this.synth.midiChannels[channel];
        if (!ch?.patch.isDrum) {
            return -1;
        }
        const key = midiNote + getKeyShift(this.synth, channel);
        return key >= 0 && key < KEY_COUNT ? key : -1;
    }

    private selectKey(midiNote: number) {
        const note = clamp(midiNote, 0, KEY_COUNT - 1);
        this.keyElements[this.selectedKey].classList.remove("selected");
        this.keyElements[this.selectedKey].setAttribute(
            "aria-selected",
            "false"
        );
        this.selectedKey = note;
        this.selectorArgs[0] = note;
        const key = this.keyElements[note];
        key.classList.add("selected");
        key.setAttribute("aria-selected", "true");
        this.strip.setAttribute("aria-activedescendant", key.id);
        this.keyNumber.textContent = note.toString();
        this.showParams();
    }

    private showParams() {
        const params = this.currentParams;
        Ut.toggle(this.keyChanged, this.isChanged(this.selectedKey));
        this.showKit();
        for (const [param, meter] of this.meters) {
            // The pitch text depends on the source drum set, so it is always redrawn
            meter.update(params[param], param === "pitchCoarse");
        }
        for (const [param, toggle] of this.toggles) {
            toggle.classList.toggle("enabled", params[param]);
        }
    }

    private showKit() {
        if (this.availableKits.length === 0) {
            return;
        }
        const params = this.currentParams;
        // Neighboring keys usually share a kit, and selectPatch logs every replacement it makes
        const kit = `${params.sourceDrumSet}:${params.program}`;
        if (kit === this.shownKit) {
            return;
        }
        this.shownKit = kit;
        // The synth plays the closest kit when the bank lacks this one, so the closest is shown
        const stored: MIDIPatch = {
            bankLSB: params.sourceDrumSet,
            bankMSB: 0,
            program: params.program,
            isGMGSDrum: true
        };
        const shown = MIDIPatchTools.selectPatch(
            this.availableKits,
            stored,
            "gs"
        );
        this.patchSelector.set(shown, !MIDIPatchTools.matches(shown, stored));
    }

    private programChangeUnlocked(
        channelNumber: number,
        program: number,
        bankLSB?: number
    ) {
        const channel = this.synth.midiChannels[channelNumber];
        sendUnlocked(
            channel.systemParameters.presetLock,
            (locked) => channel.setSystemParameter("presetLock", locked),
            () => {
                if (bankLSB !== undefined) {
                    this.synth.controllerChange(
                        channelNumber,
                        MIDIControllers.bankSelectLSB,
                        bankLSB
                    );
                }
                this.synth.programChange(channelNumber, program);
            }
        );
    }

    private updateWarning() {
        const channels = this.synth.midiChannels;
        this.setInUse = channels.some(
            (c) => userSetOf(c.patch) === this.currentSet
        );
        Ut.toggle(this.warning, !this.setInUse);
        if (this.setInUse) {
            return;
        }
        // Prefer the usual drum channel. XG and GM2 kits can't select the user set.
        const target = channels[MIDI_DRUM_CHANNEL]?.patch.isGMGSDrum
            ? MIDI_DRUM_CHANNEL
            : channels.findIndex((c) => c.patch.isGMGSDrum);
        // A set hidden by a bank kit can't be selected, as the program change picks the bank kit
        const setListed = [...this.drumSetSelector.options].some(
            (o) => o.value === this.currentSet.toString()
        );
        Ut.toggle(this.useButton, target >= 0 && setListed);
        this.targetChannel = target;
        this.useButtonArgs[0] = target + 1;
        this.useButton.textContent = this.locale.getLocaleString(
            PATH + "notInUse.use",
            this.useButtonArgs
        );
    }

    private refreshStrip() {
        for (const [midiNote, key] of this.keyElements.entries()) {
            key.classList.toggle("changed", this.isChanged(midiNote));
        }
    }

    /**
     * Sends the parameters to the selected key,
     * then makes the channels using the set hear them.
     */
    private applyParams(newParams: Partial<UserDrumSetParameter>) {
        const drumSet = this.currentSet;
        const midiNote = this.selectedKey;
        // GS user drums have no fine pitch, so the full keys from Reset Key and Paste leave it out
        const changes = Object.entries(newParams).filter(
            ([param]) => param !== "pitchFine"
        ) as [keyof UserDrumSetParameter, number | boolean][];
        if (changes.length === 0) {
            return;
        }
        // Built before unlocking, so a parameter the GS map lacks throws with the lock still on
        const messages = changes.map(
            ([param, value]) =>
                MIDIUtils.setUserDrumParameter(
                    0,
                    drumSet,
                    midiNote,
                    param,
                    value
                ).data
        );
        this.lock.send(() => {
            for (const message of messages) {
                this.synth.systemExclusive(message);
            }
        });

        // The set only plays the new parameters after the program change that selects it.
        // Like on a Sound Canvas, that also resets the drum edits the song made on these channels.
        this.editedSets.add(drumSet);
        this.commitTimeout ??= window.setTimeout(() => {
            this.commitTimeout = undefined;
            for (const [index, channel] of this.synth.midiChannels.entries()) {
                if (this.editedSets.has(userSetOf(channel.patch))) {
                    // The channel's bank select is kept, as forcing LSB 0 would undo the song's own bank select.
                    // So if the song switched to the SC-55 map (CC32 1) after selecting the set, the set is lost here.
                    this.programChangeUnlocked(index, channel.patch.program);
                }
            }
            this.editedSets.clear();
        }, COMMIT_DELAY_MS);
    }
}
