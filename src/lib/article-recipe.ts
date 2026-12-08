/**
 * Recipe data attached to a knowledge-zone article (category "Przepisy").
 * Macros are per serving, so the athlete can log the dish straight to the
 * food diary from the article. Keep in sync with athlete-spa/src/lib/types.ts.
 */

export const RECIPE_CATEGORY = 'Przepisy';

export const RECIPE_MEAL_TYPES = ['Breakfast', 'Lunch', 'Dinner', 'Snack'] as const;
export type RecipeMealType = (typeof RECIPE_MEAL_TYPES)[number];

export interface RecipeIngredient {
  name: string;
  /** Quantity for the whole recipe; omitted for "do smaku", "szczypta"... */
  amount?: number;
  /** "g", "ml", "szt."... — only meaningful together with `amount`. */
  unit?: string;
}

export interface ArticleRecipe {
  /** Dish name used for the diary entry; falls back to the article title. */
  dishName?: string;
  /** How many servings the recipe makes. */
  servings: number;
  prepMinutes?: number;
  /** Meal the dish suits best — preselected when logging it. */
  mealType?: RecipeMealType;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  /** Shopping-list items. Amounts are for the whole recipe (all servings). */
  ingredients?: RecipeIngredient[];
}

/** Per-serving limits shared by validation of article recipes and diary input. */
export const RECIPE_LIMITS = {
  calories: 3000,
  protein: 300,
  carbs: 500,
  fat: 300,
  servings: 50,
  prepMinutes: 1440,
  ingredients: 60,
  ingredientName: 120,
  ingredientAmount: 100000,
} as const;

export function isRecipeCategory(category: unknown): boolean {
  return typeof category === 'string' && /przepis/i.test(category);
}

function number(value: unknown, max: number): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n <= max ? n : null;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Per-serving macros from untrusted input (external API, diary request).
 * Returns null unless calories are present and every value is in range.
 */
export function parseNutrition(input: unknown): Pick<ArticleRecipe, 'calories' | 'protein' | 'carbs' | 'fat'> | null {
  if (!input || typeof input !== 'object') return null;
  const raw = input as Record<string, unknown>;
  const calories = number(raw.calories ?? raw.kcal, RECIPE_LIMITS.calories);
  if (calories === null || calories <= 0) return null;
  const protein = number(raw.protein ?? 0, RECIPE_LIMITS.protein);
  const carbs = number(raw.carbs ?? 0, RECIPE_LIMITS.carbs);
  const fat = number(raw.fat ?? 0, RECIPE_LIMITS.fat);
  if (protein === null || carbs === null || fat === null) return null;
  return { calories: Math.round(calories), protein: round1(protein), carbs: round1(carbs), fat: round1(fat) };
}

const UNIT_PATTERN =
  'kg|dag|g|ml|l|szt\\.?|sztuk[ai]?|łyżk(?:a|i|ę)|łyżeczk(?:a|i|ę)|szklank(?:a|i|ę)|ząbek|ząbki|ząbków|plaster(?:ek|ki|ków)?|puszk(?:a|i|ę)|opakowanie|garść|szczypta';
const INGREDIENT_LINE = new RegExp(`^(\\d+(?:[.,]\\d+)?)\\s*(${UNIT_PATTERN})?\\s+(.+)$`, 'iu');

/** "200 g kurczaka" → { name: "kurczaka", amount: 200, unit: "g" }; no leading number → name only. */
export function parseIngredientLine(line: string): RecipeIngredient | null {
  const text = line.replace(/^[-*•\s]+/, '').trim();
  if (!text) return null;
  const match = INGREDIENT_LINE.exec(text);
  if (match) {
    const amount = Number(match[1].replace(',', '.'));
    if (Number.isFinite(amount) && amount > 0 && amount <= RECIPE_LIMITS.ingredientAmount) {
      return {
        name: match[3].trim().slice(0, RECIPE_LIMITS.ingredientName),
        amount,
        ...(match[2] ? { unit: match[2].toLowerCase() } : {}),
      };
    }
  }
  return { name: text.slice(0, RECIPE_LIMITS.ingredientName) };
}

/**
 * Ingredients from untrusted input: an array of `{ name, amount?, unit? }`
 * and/or plain strings ("200 g kurczaka"), or one string with a line each.
 */
export function parseIngredients(input: unknown): RecipeIngredient[] {
  const items = typeof input === 'string' ? input.split(/\r?\n/) : Array.isArray(input) ? input : [];
  const result: RecipeIngredient[] = [];
  for (const item of items) {
    let ingredient: RecipeIngredient | null = null;
    if (typeof item === 'string') {
      ingredient = parseIngredientLine(item);
    } else if (item && typeof item === 'object') {
      const raw = item as Record<string, unknown>;
      const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, RECIPE_LIMITS.ingredientName) : '';
      if (name) {
        const amount = number(raw.amount ?? raw.quantity, RECIPE_LIMITS.ingredientAmount);
        const unit = typeof raw.unit === 'string' ? raw.unit.trim().slice(0, 20) : '';
        ingredient = { name, ...(amount ? { amount, ...(unit ? { unit } : {}) } : {}) };
      }
    }
    if (ingredient) result.push(ingredient);
    if (result.length >= RECIPE_LIMITS.ingredients) break;
  }
  return result;
}

/** Ingredient as shown to people: "200 g kurczaka". */
export function formatIngredient({ name, amount, unit }: RecipeIngredient): string {
  return [amount, unit, name].filter((part) => part !== undefined && part !== '').join(' ');
}

/**
 * Full recipe block from untrusted input. Needs usable macros, usable
 * ingredients, or both — null otherwise. Missing macros are stored as 0, which
 * the app reads as "author gave no nutrition".
 */
export function parseRecipe(input: unknown): ArticleRecipe | null {
  if (!input || typeof input !== 'object') return null;
  const raw = input as Record<string, unknown>;
  const ingredients = parseIngredients(raw.ingredients);
  const nutrition = parseNutrition(input) ?? (ingredients.length > 0 ? { calories: 0, protein: 0, carbs: 0, fat: 0 } : null);
  if (!nutrition) return null;
  const servings = number(raw.servings ?? 1, RECIPE_LIMITS.servings);
  const prepMinutes = number(raw.prepMinutes, RECIPE_LIMITS.prepMinutes);
  const mealType = RECIPE_MEAL_TYPES.find((type) => type === raw.mealType);
  const dishName = typeof raw.dishName === 'string' ? raw.dishName.trim().slice(0, 120) : '';
  return {
    ...nutrition,
    servings: servings && servings >= 1 ? Math.round(servings) : 1,
    ...(prepMinutes ? { prepMinutes: Math.round(prepMinutes) } : {}),
    ...(mealType ? { mealType } : {}),
    ...(dishName ? { dishName } : {}),
    ...(ingredients.length ? { ingredients } : {}),
  };
}
