import { SavedMeal } from '@/models/SavedMeal';
import { SYSTEM_MEAL_OWNER, type DishCategory } from '@/lib/meal-catalog';
import type { ArticleRecipe } from '@/lib/article-recipe';

interface RecipeArticle {
  _id: unknown;
  title: string;
  status?: string;
  recipe?: ArticleRecipe | null;
}

const DISH_CATEGORY_BY_MEAL: Record<string, DishCategory> = {
  Breakfast: 'breakfast',
  Snack: 'snack',
};

/**
 * Keeps the ready-made dish ("Gotowe dania" in the calorie diary) of a recipe
 * article in step with the article: a published recipe with calories has a
 * public dish with the recipe's per-serving macros, linked back by `articleId`;
 * a draft, deleted or calorie-less recipe has none. Safe to call repeatedly.
 *
 * Never throws — a failed sync must not fail saving the article itself.
 */
export async function syncRecipeMeal(article: RecipeArticle): Promise<string | null> {
  const articleId = String(article._id);
  try {
    const recipe = article.recipe;
    if (article.status !== 'published' || !recipe || !(recipe.calories > 0)) {
      await SavedMeal.deleteMany({ articleId });
      return null;
    }

    const meal = await SavedMeal.findOneAndUpdate(
      { articleId },
      {
        $set: {
          name: (recipe.dishName || article.title).trim().slice(0, 160),
          trainerId: SYSTEM_MEAL_OWNER,
          isPublic: true,
          category: recipe.mealType ?? 'Lunch',
          dishCategory: DISH_CATEGORY_BY_MEAL[recipe.mealType ?? ''] ?? 'other',
          totalCalories: recipe.calories,
          totalProtein: recipe.protein,
          totalCarbs: recipe.carbs,
          totalFat: recipe.fat,
          // The recipe's amounts are for the whole dish; the article shows them.
          ingredients: [],
        },
      },
      { upsert: true, returnDocument: 'after' }
    );
    return meal?.id ?? null;
  } catch (error) {
    console.error('Failed to sync the dish of recipe article', articleId, error);
    return null;
  }
}

/** Removes the dish of a deleted recipe article. */
export async function removeRecipeMeal(articleId: unknown): Promise<void> {
  try {
    await SavedMeal.deleteMany({ articleId: String(articleId) });
  } catch (error) {
    console.error('Failed to remove the dish of recipe article', articleId, error);
  }
}
