import type { BasicSoundBank } from "spessasynth_core";
import { encodeVorbis } from "./encode_compressed_audio.ts";

/**
 * Compresses or decompresses the samples of the bank in place, if requested.
 * @param sf The bank to change.
 * @param action What to do with the samples.
 * @param quality The compression quality, if compressing.
 * @param progressFunction Called with the progress of the change.
 */
export async function applySampleAction(
    sf: BasicSoundBank,
    action: "keep" | "compress" | "decompress",
    quality: number,
    progressFunction?: (progress: number) => unknown
) {
    switch (action) {
        case "keep": {
            break;
        }

        case "compress": {
            await sf.setSampleFormat({
                compressionFunction: (audioData, sampleRate) =>
                    encodeVorbis(audioData, sampleRate, quality),
                format: "compressed",
                progressFunction
            });
            break;
        }

        case "decompress": {
            await sf.setSampleFormat({
                format: "pcm",
                progressFunction
            });
        }
    }
}
