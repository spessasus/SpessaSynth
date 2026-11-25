import { type MIDIMessage, MIDIMessageTypes } from "spessasynth_core";
import type { Synthesizer } from "../../utils/synthesizer.ts";

/**
 * Sends encoded MIDI messages to the synthesizer.
 * System exclusives go through the system exclusive path, everything else is a regular message.
 * @param synth The synthesizer to send to.
 * @param messages The messages to send.
 * @param channelOffset Added to the channel of every message, for channels above 15.
 */
export function sendMIDIMessages(
    synth: Synthesizer,
    messages: MIDIMessage[],
    channelOffset = 0
) {
    for (const message of messages) {
        if (message.statusByte === MIDIMessageTypes.systemExclusive) {
            synth.systemExclusive(message.data, channelOffset);
        } else {
            synth.sendMessage(message.toBytes(), channelOffset);
        }
    }
}
