import type { RecipeIngredient } from '@/lib/types';

const UNIT_PATTERN =
  'kg|dag|g|ml|l|szt\\.?|sztuk[ai]?|łyżk(?:a|i|ę)|łyżeczk(?:a|i|ę)|szklank(?:a|i|ę)|ząbek|ząbki|ząbków|plaster(?:ek|ki|ków)?|puszk(?:a|i|ę)|opakowanie|garść|szczypta';
const ITEM_LINE = new RegExp(`^(\\d+(?:[.,]\\d+)?)\\s*(${UNIT_PATTERN})?\\s+(.+)$`, 'iu');

/** "2 kg ziemniaków" → { name, amount: 2, unit: 'kg' }. Keep in sync with parseIngredientLine in src/lib/article-recipe.ts. */
export function parseShoppingInput(text: string): RecipeIngredient | null {
  const value = text.trim();
  if (!value) return null;
  const match = ITEM_LINE.exec(value);
  if (match) {
    const amount = Number(match[1].replace(',', '.'));
    if (Number.isFinite(amount) && amount > 0) {
      return { name: match[3].trim().slice(0, 120), amount, ...(match[2] ? { unit: match[2].toLowerCase() } : {}) };
    }
  }
  return { name: value.slice(0, 120) };
}
