import type { EffectChangeEvent } from "spessasynth_core";
import {
    resolveXGEffectType,
    xgInsertionData,
    xgVariationData
} from "../../effects/xg_effect_params.ts";

/**
 * The state of an XG effect block that can be routed to a channel.
 * Used by the renderer.
 */
export interface XGRoutedBlock {
    /**
     * The channel routed through the block (127 for none).
     */
    part: number;
    /**
     * The effect type.
     */
    type: number;
}

/**
 * Creates the default state of the XG insertion blocks and the variation block.
 */
export function createXGRouting() {
    return {
        insertions: Array.from(
            { length: xgInsertionData.blockCount },
            (): XGRoutedBlock => ({
                part: 127,
                type: xgInsertionData.defaultType
            })
        ),
        variation: {
            part: 127,
            type: xgVariationData.defaultType,
            insertionMode: true
        }
    };
}

/**
 * Builds the per-channel XG insertion labels (the effect names joined by "+").
 * @returns An array of 16 labels, empty for channels without insertion.
 */
export function getXGInsertionLabels(
    routing: ReturnType<typeof createXGRouting>
) {
    const labels = Array.from({ length: 16 }, () => new Array<string>());
    for (const block of routing.insertions) {
        labels[block.part]?.push(
            resolveXGEffectType(xgInsertionData, block.type)?.name ??
                "Insertion"
        );
    }
    const variation = routing.variation;
    if (variation.insertionMode) {
        labels[variation.part]?.push(
            resolveXGEffectType(xgVariationData, variation.type)?.name ??
                "Variation"
        );
    }
    return labels.map((names) => names.join("+"));
}

/**
 * Updates the routing from an XG variation or insertion change.
 * @returns whether the routing changed, so the labels need to be built again.
 */
export function updateXGRouting(
    routing: ReturnType<typeof createXGRouting>,
    e: EffectChangeEvent
) {
    // The part number is as sent, counted from the group of 4 ports the message came from.
    // We keep it as the channel because the labels only cover channels 1-16 and a song with
    // XG insertion parts past the first 4 ports is very rare. Such a part shows on a channel of the first port.
    switch (e.effect) {
        case "xgVariation": {
            const variation = routing.variation;
            switch (e.parameter) {
                case "partNumber": {
                    variation.part = e.value;
                    return true;
                }
                case "type": {
                    variation.type = e.value;
                    return true;
                }
                case "connection": {
                    variation.insertionMode = e.value === "insertion";
                    return true;
                }
                default: {
                    return false;
                }
            }
        }
        case "xgInsertion": {
            const block = routing.insertions[e.insertionNumber];
            if (e.parameter === "partNumber") {
                block.part = e.value;
                return true;
            }
            if (e.parameter === "type") {
                block.type = e.value;
                return true;
            }
            return false;
        }
        default: {
            return false;
        }
    }
}
