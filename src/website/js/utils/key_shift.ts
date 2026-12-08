import type { Synthesizer } from "./synthesizer.ts";

/**
 * How many keys a channel's notes are shifted by when they sound.
 * Drum channels only use their own system key shift, since it picks the drum that plays.
 * Pitch based key shift is left out, as it changes how core shifts the pitch, not the pitch heard.
 * @param synth
 * @param channel
 */
export function getKeyShift(synth: Synthesizer, channel: number) {
    const ch = synth.midiChannels[channel];
    if (ch.patch.isDrum) {
        return Math.trunc(ch.systemParameters.keyShift);
    }
    return Math.trunc(
        synth.systemParameters.keyShift +
            synth.midiParameters.keyShift +
            ch.midiParameters.keyShift +
            ch.systemParameters.keyShift
    );
}
