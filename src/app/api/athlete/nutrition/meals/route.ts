import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser } from '@/lib/api-auth';
import { connectToDatabase } from '@/lib/mongodb';
import { FoodDiaryEntry } from '@/models/FoodDiaryEntry';
import { SavedMeal } from '@/models/SavedMeal';
import { User } from '@/models/User';
import { DIARY_MEAL_TYPES } from '@/lib/food-diary';
import { parseSavedMealPayload } from '@/lib/saved-meal-payload';
import { diacriticInsensitivePattern, isDishCategory, visibleMealsFilter } from '@/lib/meal-catalog';

/** How many meals one athlete can save from their diary. */
const MAX_OWN_MEALS = 100;
/** How many dishes made from recipe articles one list shows (newest first). */
const MAX_RECIPE_MEALS = 60;

// GET /api/athlete/nutrition/meals?query=&category=[&mine=1]
// Ready-made dishes the athlete can log in one tap: public catalogue meals
// plus private meals prepared by their trainer. Meals saved from the athlete's
// own diary come first (newest on top); `mine=1` returns only those.
export async function GET(request: NextRequest) {
    try {
        const user = await getRequestUser(request);
        if (!user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const query = request.nextUrl.searchParams.get('query')?.trim() ?? '';
        const category = request.nextUrl.searchParams.get('category');

        await connectToDatabase();
        const profile = await User.findById(user.id, { trainerId: 1 }).lean().catch(() => null);
        const trainerId = (profile as { trainerId?: string } | null)?.trainerId ?? null;

        const mineOnly = request.nextUrl.searchParams.get('mine') === '1';
        const filter: Record<string, unknown> = {};
        if (query) filter.name = { $regex: diacriticInsensitivePattern(query), $options: 'i' };
        if (isDishCategory(category)) filter.dishCategory = category;

        // Separate reads, so the alphabetical catalogue's limit can't cut off the athlete's own meals or the recipes.
        const ownFilter = { trainerId: user.id, fromDiary: true };
        const recipeFilter = { articleId: { $exists: true } };
        const [own, recipes, catalogue] = await Promise.all([
            SavedMeal.find({ ...filter, ...ownFilter }).sort({ createdAt: -1 }).limit(MAX_OWN_MEALS).lean(),
            mineOnly ? [] : SavedMeal.find({ ...filter, ...recipeFilter, isPublic: true }).sort({ createdAt: -1 }).limit(MAX_RECIPE_MEALS).lean(),
            mineOnly
                ? []
                : SavedMeal.find({ ...filter, ...visibleMealsFilter(user.id, trainerId), $nor: [ownFilter, recipeFilter] })
                      .sort({ name: 1 })
                      .limit(60)
                      .lean(),
        ]);
        const meals = [...own, ...recipes, ...catalogue];

        return NextResponse.json({
            meals: meals.map((meal: any) => ({
                mine: meal.fromDiary === true && meal.trainerId === user.id,
                id: meal._id.toString(),
                name: meal.name,
                description: meal.description,
                mealType: meal.category,
                dishCategory: meal.dishCategory ?? 'other',
                calories: meal.totalCalories,
                protein: meal.totalProtein,
                carbs: meal.totalCarbs,
                fat: meal.totalFat,
                ingredients: (meal.ingredients ?? []).map((i: any) => ({
                    name: i.name,
                    amount: i.amount,
                    unit: i.unit,
                })),
                fromTrainer: Boolean(trainerId) && meal.trainerId === trainerId,
                articleId: meal.articleId,
            })),
        });
    } catch (error) {
        console.error('Error searching meals:', error);
        return NextResponse.json({ error: 'Failed to search meals' }, { status: 500 });
    }
}

// POST /api/athlete/nutrition/meals
// Body: { name, mealType, entryIds } — saves the athlete's chosen diary entries
// as one private meal (a single serving) that can be logged again later.
export async function POST(request: NextRequest) {
    try {
        const user = await getRequestUser(request);
        if (!user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { name, mealType, entryIds } = await request.json();
        if (!DIARY_MEAL_TYPES.includes(mealType)) {
            return NextResponse.json({ error: 'Invalid meal type' }, { status: 400 });
        }
        const validIds =
            Array.isArray(entryIds) &&
            entryIds.length > 0 &&
            entryIds.length <= 50 &&
            entryIds.every((id) => typeof id === 'string' && /^[a-f\d]{24}$/i.test(id));
        if (!validIds) {
            return NextResponse.json({ error: 'Between 1 and 50 diary entries are required' }, { status: 400 });
        }

        await connectToDatabase();

        const entries = await FoodDiaryEntry.find({ _id: { $in: entryIds }, ownerId: user.id }).sort({ createdAt: 1 }).lean();
        if (entries.length !== new Set(entryIds).size) {
            return NextResponse.json({ error: 'Diary entry not found' }, { status: 404 });
        }

        const parsed = parseSavedMealPayload({
            name,
            category: mealType,
            ingredients: entries.map((entry) => ({
                name: entry.name,
                amount: entry.amount,
                unit: entry.unit,
                calories: entry.calories,
                protein: entry.protein,
                carbs: entry.carbs,
                fat: entry.fat,
            })),
        });
        if ('error' in parsed) {
            return NextResponse.json({ error: parsed.error }, { status: 400 });
        }

        if ((await SavedMeal.countDocuments({ trainerId: user.id, fromDiary: true })) >= MAX_OWN_MEALS) {
            return NextResponse.json({ error: 'Saved meals limit reached' }, { status: 409 });
        }

        const meal = await SavedMeal.create({ ...parsed.data, isPublic: false, trainerId: user.id, fromDiary: true });
        return NextResponse.json({ id: meal.id }, { status: 201 });
    } catch (error) {
        console.error('Error saving meal from diary:', error);
        return NextResponse.json({ error: 'Failed to save meal' }, { status: 500 });
    }
}
