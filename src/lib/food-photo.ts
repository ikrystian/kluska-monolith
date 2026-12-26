/** One thing on the plate: its estimated weight, and nutrition per 100 g like every other product. */
export interface FoodPhotoIngredient {
    name: string;
    grams: number;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
}

export interface FoodPhotoDish {
    name: string;
    ingredients: FoodPhotoIngredient[];
}

export const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
const MAX_INGREDIENTS = 15;
const MAX_NAME_LENGTH = 120;
/** Most one diary entry may weigh. */
const MAX_DISH_GRAMS = 5000;

const round1 = (n: number) => Math.round(n * 10) / 10;
const cleanName = (value: unknown) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, MAX_NAME_LENGTH) : '');

/** The image format told by the file's own bytes (the declared type can be anything); `null` for one the model can't read. */
export function photoMimeType(bytes: Buffer): string | null {
    if (bytes.length < 12) return null;
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
    if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
    if (bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
    return null;
}

/**
 * Reads the model's answer. `null` means there is no food in the photo;
 * throws when the answer can't be used, so the two are never confused.
 * Ingredients with impossible values are left out rather than guessed.
 */
export function parseFoodPhoto(content: string): FoodPhotoDish | null {
    const json = content.match(/\{[\s\S]*\}/);
    if (!json) throw new Error('No JSON in the food photo answer');
    const parsed = JSON.parse(json[0]);
    if (parsed.isFood === false) return null;

    const ingredients: FoodPhotoIngredient[] = [];
    let total = 0;
    for (const raw of Array.isArray(parsed.ingredients) ? parsed.ingredients : []) {
        const item = {
            name: cleanName(raw?.name),
            grams: Math.round(Number(raw?.grams)),
            calories: round1(Number(raw?.calories)),
            protein: round1(Number(raw?.protein)),
            carbs: round1(Number(raw?.carbs)),
            fat: round1(Number(raw?.fat)),
        };
        const plausible =
            item.name && item.grams > 0 && total + item.grams <= MAX_DISH_GRAMS &&
            item.calories >= 0 && item.calories <= 900 &&
            [item.protein, item.carbs, item.fat].every((value) => value >= 0 && value <= 100);
        if (!plausible) continue;
        total += item.grams;
        ingredients.push(item);
        if (ingredients.length === MAX_INGREDIENTS) break;
    }
    if (ingredients.length === 0) throw new Error('No usable ingredients in the food photo answer');

    return { name: cleanName(parsed.name) || ingredients[0].name, ingredients };
}
