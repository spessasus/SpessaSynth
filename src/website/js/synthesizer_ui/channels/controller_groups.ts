import { MIDIControllers } from "spessasynth_core";
import type { ChannelControllerKey } from "../shared.ts";

/**
 * The meters a channel strip shows one group at a time. Meters outside every group are always shown.
 */
export const controllerGroups = {
    effects: [
        MIDIControllers.reverbDepth,
        MIDIControllers.chorusDepth,
        MIDIControllers.variationDepth
    ],
    volumeEnvelope: [
        MIDIControllers.attackTime,
        MIDIControllers.releaseTime,
        MIDIControllers.decayTime
    ],
    filter: [MIDIControllers.brightness, MIDIControllers.filterResonance],
    vibrato: [
        MIDIControllers.vibratoRate,
        MIDIControllers.vibratoDepth,
        MIDIControllers.vibratoDelay
    ],
    portamento: [
        MIDIControllers.portamentoTime,
        MIDIControllers.portamentoControl
    ],
    velocitySense: ["velocitySenseDepth", "velocitySenseOffset"],
    systemParameters: ["systemKeyShift", "systemFineTune", "gain"]
} as const satisfies Record<string, readonly ChannelControllerKey[]>;

export type ControllerGroup = keyof typeof controllerGroups;
