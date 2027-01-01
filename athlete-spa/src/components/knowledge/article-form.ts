import { z } from 'zod';
import { parseShoppingInput } from '@/lib/shopping-entry';
import type { Article, ArticleRecipe, RecipeIngredient } from '@/lib/types';
import type { TParams } from '@/i18n';
import { hasContent } from './article-html';

/** Keep in sync with RECIPE_LIMITS in src/lib/article-recipe.ts in the backend. */
const LIMITS = {
  calories: 3000,
  protein: 300,
  carbs: 500,
  fat: 300,
  servings: 50,
  prepMinutes: 1440,
  ingredients: 60,
  ingredientName: 120,
  ingredientAmount: 100_000,
} as const;

/** The same test as in the backend: only these articles carry recipe data. */
export const isRecipeCategory = (category: string | undefined) => /przepis/i.test(category ?? '');

const toNumber = (value: string) => Number(value.trim().replace(',', '.'));

type Translate = (text: string, params?: TParams) => string;

/** Empty, or a number in range; people type both "12,5" and "12.5". */
const optionalNumber = (t: Translate, min: number, max: number) =>
  z.string().refine(value => value.trim() === '' || (toNumber(value) >= min && toNumber(value) <= max), t('Podaj liczbę od {min} do {max}.', { min, max }));

/** Takes `t` instead of importing it: the dictionaries load only inside Vite, and the rules are unit-tested outside it. */
export const buildArticleSchema = (t: Translate) => z
  .object({
    title: z.string().trim().min(1, t('Tytuł jest wymagany.')),
    category: z.string().min(1, t('Kategoria jest wymagana.')),
    content: z.string().refine(hasContent, t('Treść jest wymagana.')),
    coverImageUrl: z.string().refine(isImageAddress, t('Podaj pełny adres zdjęcia, np. https://…')),
    dishName: z.string().max(120, t('Maksymalnie {max} znaków.', { max: 120 })),
    mealType: z.enum(['', 'Breakfast', 'Lunch', 'Dinner', 'Snack']),
    servings: optionalNumber(t, 1, LIMITS.servings),
    prepMinutes: optionalNumber(t, 0, LIMITS.prepMinutes),
    calories: optionalNumber(t, 0, LIMITS.calories),
    protein: optionalNumber(t, 0, LIMITS.protein),
    carbs: optionalNumber(t, 0, LIMITS.carbs),
    fat: optionalNumber(t, 0, LIMITS.fat),
    /** One ingredient per line. */
    ingredients: z.string().refine(
      text => ingredientLines(text).length <= LIMITS.ingredients,
      t('Maksymalnie {max} składników.', { max: LIMITS.ingredients })
    ),
  })
  .superRefine((values, ctx) => {
    if (!isRecipeCategory(values.category)) return;
    const hasMacros = [values.protein, values.carbs, values.fat].some(value => toNumber(value) > 0);
    // The server drops macros that come without calories, so the author has to hear about it here.
    if (hasMacros && !(toNumber(values.calories) > 0)) {
      ctx.addIssue({ code: 'custom', path: ['calories'], message: t('Podaj też kalorie, inaczej makro się nie zapisze.') });
    }
  });

export type ArticleFormValues = z.infer<ReturnType<typeof buildArticleSchema>>;

export const EMPTY_ARTICLE: ArticleFormValues = {
  title: '',
  category: '',
  content: '',
  coverImageUrl: '',
  dishName: '',
  mealType: '',
  servings: '',
  prepMinutes: '',
  calories: '',
  protein: '',
  carbs: '',
  fat: '',
  ingredients: '',
};

/** Empty, a file on our server, a bare key of an old upload, or a web address. */
function isImageAddress(value: string): boolean {
  const address = value.trim();
  if (!address || /^\/(?!\/)/.test(address) || /^[\w-]+(\.\w+)?$/.test(address)) return true;
  try {
    return /^https?:$/.test(new URL(address).protocol);
  } catch {
    return false;
  }
}

const ingredientLines = (text: string) => text.split('\n').map(line => line.replace(/^[-*•\s]+/, '').trim()).filter(Boolean);

/** As typed, not as shown: a thousands separator ("1 000 g") could not be read back. */
const formatLine = ({ amount, unit, name }: RecipeIngredient) => [amount || null, unit, name].filter(Boolean).join(' ');

export function parseIngredients(text: string): RecipeIngredient[] {
  return ingredientLines(text).flatMap(line => {
    const parsed = parseShoppingInput(line);
    if (!parsed) return [];
    return [(parsed.amount ?? 0) > LIMITS.ingredientAmount ? { name: line.slice(0, LIMITS.ingredientName) } : parsed];
  });
}

const asText = (value: number | undefined | null) => (value === undefined || value === null ? '' : String(value));
/** Zero is how "the author gave no nutrition" is stored. */
const macroText = (recipe: ArticleRecipe | null | undefined, key: 'calories' | 'protein' | 'carbs' | 'fat') =>
  recipe && recipe.calories > 0 ? asText(recipe[key]) : '';

export function toFormValues(article: Article): ArticleFormValues {
  const { recipe } = article;
  return {
    title: article.title ?? '',
    category: article.category ?? '',
    content: article.content ?? '',
    coverImageUrl: article.coverImageUrl ?? '',
    dishName: recipe?.dishName ?? '',
    mealType: recipe?.mealType ?? '',
    servings: asText(recipe?.servings),
    prepMinutes: asText(recipe?.prepMinutes),
    calories: macroText(recipe, 'calories'),
    protein: macroText(recipe, 'protein'),
    carbs: macroText(recipe, 'carbs'),
    fat: macroText(recipe, 'fat'),
    ingredients: (recipe?.ingredients ?? []).map(formatLine).join('\n'),
  };
}

const round1 = (value: number) => Math.round(value * 10) / 10;

/** Recipe block to store, or `null` when there are neither calories nor ingredients. */
export function toRecipe(values: ArticleFormValues, original?: ArticleRecipe | null): ArticleRecipe | null {
  if (!isRecipeCategory(values.category)) return null;
  const calories = toNumber(values.calories);
  // Ingredients added by automations may use units the parser does not know: left alone unless edited.
  const untouched = original?.ingredients && values.ingredients === original.ingredients.map(formatLine).join('\n');
  const ingredients = untouched ? original.ingredients! : parseIngredients(values.ingredients);
  if (!(calories > 0) && ingredients.length === 0) return null;
  const prepMinutes = Math.round(toNumber(values.prepMinutes));
  const dishName = values.dishName.trim();
  return {
    calories: Math.round(calories),
    protein: round1(toNumber(values.protein)),
    carbs: round1(toNumber(values.carbs)),
    fat: round1(toNumber(values.fat)),
    servings: Math.max(1, Math.round(toNumber(values.servings))),
    ...(prepMinutes > 0 ? { prepMinutes } : {}),
    ...(values.mealType ? { mealType: values.mealType } : {}),
    ...(dishName ? { dishName } : {}),
    ...(ingredients.length ? { ingredients } : {}),
  };
}

/** What is sent to the server; author and status are added by the caller. */
export function toArticleFields(values: ArticleFormValues, original?: Article | null) {
  return {
    title: values.title.trim(),
    category: values.category,
    content: values.content,
    coverImageUrl: values.coverImageUrl.trim(),
    recipe: toRecipe(values, original?.recipe),
  };
}
