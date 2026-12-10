import type {
    ChannelMIDIParameter,
    ChannelSystemParameter,
    MIDIController,
    MIDIPatchFull
} from "spessasynth_core";

export interface PresetListElement extends MIDIPatchFull {
    stringified: string;
}

export const LOCALE_PATH = "locale.synthesizerController.";

export type ChannelControllerKey =
    | MIDIController
    | keyof ChannelSystemParameter
    | keyof ChannelMIDIParameter
    // Separated because System and MIDI overlap otherwise
    | "systemKeyShift"
    | "systemFineTune";

export const ICON_SIZE = 32;
