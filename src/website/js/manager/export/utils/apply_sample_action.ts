import { AudioFiles, type BasicSoundBank } from "spessasynth_core";
import { encodeVorbis } from "./encode_compressed_audio.ts";

/**
 * Compresses or decompresses the samples of the bank in place, if requested.
 * A sample that fails stays as it was.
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
    if (action === "keep") return;
    for (const [index, sample] of sf.samples.entries()) {
        try {
            if (action === "decompress") {
                if (AudioFiles.isCompressed(sample.getRawData()))
                    sample.setAudioData(
                        sample.getAudioData(),
                        sample.sampleRate
                    );
            } else if (
                !AudioFiles.isCompressed(sample.getRawData()) &&
                sample.sampleRate > 0
            ) {
                // Compressed samples are kept, and the encoder can't use a rate of 0
                sample.setRawData(
                    await encodeVorbis(
                        sample.getAudioData(),
                        sample.sampleRate,
                        quality
                    ),
                    sample.sampleLength
                );
            }
        } catch (error) {
            console.warn(`Failed to ${action} sample ${sample.name}:`, error);
        }
        progressFunction?.((index + 1) / sf.samples.length);
    }
}
