import { type MIDIPatchFull, MIDIPatchTools } from "spessasynth_core";
import type { PresetListElement } from "./shared.ts";
import type { Synthesizer } from "../utils/synthesizer.ts";

/**
 * Sorts the synth's preset list into the lists the preset selectors show.
 * Missing GS drum kits are filled with XG ones and the other way around,
 * and an empty list falls back to the full list.
 * @param presetList the synth's preset list.
 */
function sortPresets(presetList: MIDIPatchFull[]) {
    const full: PresetListElement[] = presetList.map((p) => ({
        ...p,
        stringified: MIDIPatchTools.toFullMIDIString(p),
        name: p.name.replace(/\d{3}:\d{3}/, "") // Remove those pesky "000:001"
    }));

    const presetListSorted = [...full].sort(
        MIDIPatchTools.compare.bind(MIDIPatchTools)
    );
    let melodic = new Array<PresetListElement>();
    let xgDrum = new Array<PresetListElement>();
    let gsDrum = new Array<PresetListElement>();
    for (const preset of presetListSorted) {
        if (preset.isDrum) {
            if (preset.isGMGSDrum) {
                gsDrum.push(preset);
            } else {
                xgDrum.push(preset);
            }
        } else {
            melodic.push(preset);
        }
    }
    // Backfill missing drums
    for (const preset of xgDrum) {
        if (!gsDrum.some((p) => p.program === preset.program)) {
            gsDrum.push(preset);
        }
    }
    for (const preset of gsDrum) {
        if (!xgDrum.some((p) => p.program === preset.program)) {
            xgDrum.push(preset);
        }
    }
    if (melodic.length === 0) {
        console.warn("No presets found. There may be unexpected behavior!");
        melodic = full;
    }
    if (xgDrum.length === 0) {
        xgDrum = full;
    }
    if (gsDrum.length === 0) {
        gsDrum = full;
    }
    return { full, melodic, gsDrum, xgDrum };
}

/**
 * The synth's presets sorted into the lists the preset selectors show.
 * Sorted again on every preset list change.
 */
export class PresetLists {
    private lists;
    private readonly synth;
    private readonly listeners = new Array<() => unknown>();

    /**
     * Sorts the synth's current preset list and follows its changes.
     * @param synth the synthesizer.
     */
    public constructor(synth: Synthesizer) {
        this.synth = synth;
        this.lists = sortPresets(synth.presetList);
        synth.eventHandler.addEvent(
            "presetListChange",
            "synthui-preset-lists",
            (e) => {
                this.lists = sortPresets(e);
                for (const listener of this.listeners) {
                    listener();
                }
            }
        );
    }

    /**
     * The melodic presets.
     */
    public get melodic() {
        return this.lists.melodic;
    }

    /**
     * The GS drum kits, filled with XG kits where GS has none.
     */
    public get gsDrum() {
        return this.lists.gsDrum;
    }

    /**
     * The list for the drums of the current MIDI system.
     */
    public get drums() {
        return this.synth.midiParameters.system === "gs"
            ? this.lists.gsDrum
            : this.lists.xgDrum;
    }

    /**
     * The list a channel's preset selector shows: drum kits for a drum channel, melodic presets otherwise.
     * @param channel the channel number.
     */
    public forChannel(channel: number) {
        return this.synth.midiChannels[channel].patch.isDrum
            ? this.drums
            : this.lists.melodic;
    }

    /**
     * Adds a function called after the lists are sorted again.
     * @param listener the function.
     */
    public onChange(listener: () => unknown) {
        this.listeners.push(listener);
    }
}
