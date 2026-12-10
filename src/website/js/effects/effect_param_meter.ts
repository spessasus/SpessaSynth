import type { XGEffectParam } from "./xg_effect_params.ts";

/**
 * The range and display of a GS effect parameter entry.
 */
interface GSEffectParamEntry {
    r?: { min: number; max: number };
    td?: (v: number) => string;
}

/**
 * Reads the meter range and display of a GS or an XG effect parameter entry.
 * The default value is left to the caller, as the panels use different ones.
 * @param param a GS entry (p, r, td) or an XG entry (index, min, max, td).
 */
export function getEffectParamRange(param: GSEffectParamEntry | XGEffectParam) {
    if ("index" in param) {
        return { min: param.min, max: param.max, transform: param.td };
    }
    return {
        min: param.r?.min ?? 0,
        max: param.r?.max ?? 127,
        transform: param.td
    };
}
