import { type ChannelMIDIParameter, MIDIUtils } from "spessasynth_core";
import type { Synthesizer } from "../utils/synthesizer.ts";

/**
 * Sends a change that a lock would block: unlocks, sends and locks again.
 * @param isLocked if the target is locked. Nothing gets unlocked when it is not.
 * @param setLock sets the lock of the target.
 * @param send sends the change.
 */
export function sendUnlocked(
    isLocked: boolean,
    setLock: (locked: boolean) => unknown,
    send: () => unknown
) {
    if (!isLocked) {
        send();
        return;
    }
    setLock(false);
    try {
        send();
    } finally {
        setLock(true);
    }
}

/**
 * Sends a channel MIDI parameter as GS system exclusive, to the port of the channel.
 * @param synth the synthesizer.
 * @param channel the channel number, including the port offset.
 * @param parameter the parameter to set.
 * @param value the new value.
 */
export function sendChannelParameter<P extends keyof ChannelMIDIParameter>(
    synth: Synthesizer,
    channel: number,
    parameter: P,
    value: ChannelMIDIParameter[P]
) {
    const portChannel = channel % 16;
    for (const message of MIDIUtils.setChannelMIDIParameter(
        0,
        portChannel,
        "gs",
        parameter,
        value
    )) {
        synth.systemExclusive(message.data, channel - portChannel);
    }
}
