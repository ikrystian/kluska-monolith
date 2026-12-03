import { NextRequest, NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import { getRequestUser } from '@/lib/api-auth';
import { connectToDatabase } from '@/lib/mongodb';
import { isDiaryDate } from '@/lib/food-diary';
import { FoodDiaryEntry } from '@/models/FoodDiaryEntry';
import { NutritionGoal } from '@/models/NutritionGoal';
import { User } from '@/models/User';

const MAX_RANGE_DAYS = 31;

// GET /api/trainer/athletes/:athleteId/nutrition?from=YYYY-MM-DD&to=YYYY-MM-DD
// Read-only food diary of one of the calling trainer's own athletes.
export async function GET(request: NextRequest, { params }: { params: Promise<{ athleteId: string }> }) {
    try {
        const user = await getRequestUser(request);
        if (!user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        if (user.role !== 'trainer') {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        const { athleteId } = await params;
        const from = request.nextUrl.searchParams.get('from');
        const to = request.nextUrl.searchParams.get('to');
        if (!isDiaryDate(from) || !isDiaryDate(to) || from > to) {
            return NextResponse.json({ error: 'Valid from/to dates (YYYY-MM-DD) are required' }, { status: 400 });
        }
        if ((Date.parse(to) - Date.parse(from)) / 86_400_000 + 1 > MAX_RANGE_DAYS) {
            return NextResponse.json({ error: `Range is limited to ${MAX_RANGE_DAYS} days` }, { status: 400 });
        }

        await connectToDatabase();

        // An athlete of another trainer is reported as missing.
        if (!isValidObjectId(athleteId) || !(await User.exists({ _id: athleteId, trainerId: user.id }))) {
            return NextResponse.json({ error: 'Athlete not found' }, { status: 404 });
        }

        const [entries, goal] = await Promise.all([
            FoodDiaryEntry.find({ ownerId: athleteId, date: { $gte: from, $lte: to } }).sort({ date: 1, createdAt: 1 }),
            NutritionGoal.findOne({ ownerId: athleteId, isActive: true }).sort({ startDate: -1 }),
        ]);

        return NextResponse.json({
            entries: entries.map((entry) => ({
                id: entry._id.toString(),
                date: entry.date,
                mealType: entry.mealType,
                name: entry.name,
                amount: entry.amount,
                unit: entry.unit,
                calories: entry.calories,
                protein: entry.protein,
                carbs: entry.carbs,
                fat: entry.fat,
            })),
            goal: goal
                ? {
                      dailyCalories: goal.dailyCalories,
                      dailyProtein: goal.dailyProtein,
                      dailyCarbs: goal.dailyCarbs,
                      dailyFat: goal.dailyFat,
                  }
                : null,
        });
    } catch (error) {
        console.error('Error fetching athlete food diary:', error);
        return NextResponse.json({ error: 'Failed to fetch food diary' }, { status: 500 });
    }
}
