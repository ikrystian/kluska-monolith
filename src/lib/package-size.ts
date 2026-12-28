import { sanitizeServings, type FoodServing } from '@/lib/food-servings';

/** Net content of one retail unit as printed on it: a 250 ml bottle, a 75 g bar. */
export interface PackageSize {
    amount: number;
    unit: 'g' | 'ml';
}

const MAX_PACKAGE = 2000;
/** Up to this size a package is usually finished in one go, so it is the default amount. */
const SINGLE_USE_MAX = 500;

const UNITS: Record<string, { unit: PackageSize['unit']; factor: number }> = {
    g: { unit: 'g', factor: 1 },
    kg: { unit: 'g', factor: 1000 },
    ml: { unit: 'ml', factor: 1 },
    cl: { unit: 'ml', factor: 10 },
    dl: { unit: 'ml', factor: 100 },
    l: { unit: 'ml', factor: 1000 },
};

/** A plausible size from untrusted input (AI output, Open Food Facts), or `null`. */
export function parsePackageSize(amount: unknown, unit: unknown): PackageSize | null {
    const known = typeof unit === 'string' ? UNITS[unit.trim().toLowerCase()] : undefined;
    const value = Number(typeof amount === 'string' ? amount.replace(',', '.') : amount);
    if (!known || !Number.isFinite(value)) return null;
    const total = Math.round(value * known.factor * 10) / 10;
    return total > 0 && total <= MAX_PACKAGE ? { amount: total, unit: known.unit } : null;
}

/** The label's quantity text: "250 ml", "0,5 L", "75g". A multipack ("6 x 330 ml") counts as one of its units. */
export function parseQuantityText(text: unknown): PackageSize | null {
    if (typeof text !== 'string') return null;
    const match = text.match(/(\d+(?:[.,]\d+)?)\s*(kg|g|ml|cl|dl|l)(?![a-z])/i);
    return match ? parsePackageSize(match[1], match[2]) : null;
}

/**
 * Adds the whole package to a product's units. The app preselects the first
 * unit, so a single-use package goes first; a big one (2 l bottle, 1 kg of
 * flour) goes after the usual portion when there is one. 1 ml counts as 1 g,
 * as labels of drinks give nutrition per 100 ml.
 */
export function withPackageServing(servings: FoodServing[], size: PackageSize | null): FoodServing[] {
    if (!size) return servings;
    const whole = { label: `opakowanie (${String(size.amount).replace('.', ',')} ${size.unit})`, grams: size.amount };
    // A unit of the same weight is the same package under another name
    const others = servings.filter((serving) => serving.grams !== size.amount);
    const position = size.amount > SINGLE_USE_MAX && others.length > 0 ? 1 : 0;
    return sanitizeServings([...others.slice(0, position), whole, ...others.slice(position)]);
}
