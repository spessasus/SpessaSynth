import {
    type AnalyzedMessage,
    type ChannelMIDIParameter,
    type MIDIMessage,
    MIDIUtils
} from "spessasynth_core";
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
 * Sends encoded MIDI messages to the synthesizer.
 * @param synth the synthesizer.
 * @param messages the messages to send.
 * @param port the MIDI port they arrive on, 0 is port A.
 */
export function sendMessages(
    synth: Synthesizer,
    messages: MIDIMessage[],
    port = 0
) {
    for (const message of messages) {
        synth.sendMessage(message.toBytes(), { port });
    }
}

/**
 * Sends a channel MIDI parameter as a GS part system exclusive, to the port of the channel.
 * It reaches the part whatever its Rx. channel is.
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
    const port = channel >> 4;
    sendMessages(
        synth,
        MIDIUtils.fromAnalyzedMessage(
            {
                type: "Channel MIDI Param",
                part: channel,
                parameter,
                value
            } as AnalyzedMessage.ChannelMIDIParam,
            { port }
        ),
        port
    );
}
