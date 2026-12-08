/** A household unit of a product ("sztuka (średnia)", "szklanka") with the weight of one such unit in grams. */
export interface FoodServing {
    label: string;
    grams: number;
}

const MAX_SERVINGS = 6;
const MAX_LABEL_LENGTH = 40;
const MAX_GRAMS = 2000;

/** A label that only restates a weight ("100 g", "50 gramów") adds nothing next to the gram input. */
const WEIGHT_ONLY_LABEL = /^\s*[\d.,\s]*\s*(g|gr|gram|gramy|gramów|ml)\s*$/i;

/** A single household unit from untrusted input, or `null` when it isn't plausible. */
export function parseServing(input: unknown): FoodServing | null {
    return sanitizeServings([input])[0] ?? null;
}

/**
 * Keeps only plausible portions from untrusted input (AI output, Open Food
 * Facts): non-empty short label, weight above 0 and up to 2 kg, no duplicates.
 */
export function sanitizeServings(input: unknown): FoodServing[] {
    if (!Array.isArray(input)) return [];

    const seen = new Set<string>();
    const servings: FoodServing[] = [];
    for (const item of input) {
        // The athlete picks the count separately, so "1 szklanka" is stored as "szklanka"
        const label = typeof item?.label === 'string' ? item.label.trim().replace(/\s+/g, ' ').replace(/^1\s+/, '') : '';
        const grams = Math.round(Number(item?.grams) * 10) / 10;
        if (!label || label.length > MAX_LABEL_LENGTH || WEIGHT_ONLY_LABEL.test(label)) continue;
        if (!Number.isFinite(grams) || grams <= 0 || grams > MAX_GRAMS) continue;

        const key = label.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        servings.push({ label, grams });
        if (servings.length === MAX_SERVINGS) break;
    }
    return servings;
}
