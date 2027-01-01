import { NextRequest, NextResponse } from 'next/server';
import { ageOn, suggestCalories, WINDOW_DAYS } from '@/lib/adaptive-calories';
import { getRequestUser } from '@/lib/api-auth';
import { isDiaryDate } from '@/lib/food-diary';
import { dayKey, daysBetween, shiftDayKey } from '@/lib/gamification/streaks';
import { getHealthUser, HealthAccessError } from '@/lib/health/access';
import { hasCurrentConsent } from '@/lib/health/consent';
import { readBody } from '@/lib/health/read';
import { connectToDatabase } from '@/lib/mongodb';
import { BodyMeasurement } from '@/models/BodyMeasurement';
import { FoodDiaryEntry } from '@/models/FoodDiaryEntry';
import { HealthProfile } from '@/models/HealthProfile';
import { NutritionGoal } from '@/models/NutritionGoal';
import { User } from '@/models/User';

/**
 * Synced weight, only for a caller who may read health data at all (their own
 * SPA token, no guests, feature on) and who accepted the consent text that names
 * this use. Everyone else gets manual measurements.
 */
async function syncedWeights(request: NextRequest, userId: string, from: string, to: string) {
  try {
    const healthUser = await getHealthUser(request);
    if (healthUser.id !== userId) return [];
    const profile = await HealthProfile.findOne({ userId }).select('consent').lean();
    if (!hasCurrentConsent(profile)) return [];
    const days = await readBody(userId, from, to);
    return days.flatMap(day => (day.weight ? [{ date: day.date, kg: day.weight.value }] : []));
  } catch (error) {
    if (error instanceof HealthAccessError) return [];
    throw error;
  }
}

// GET /api/athlete/nutrition/goal/suggestion?today=YYYY-MM-DD
// What the athlete really burns, from their diary and weight, and the calorie
// target that follows. Computed on each call and never stored.
export async function GET(request: NextRequest) {
  try {
    const user = await getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const today = request.nextUrl.searchParams.get('today');
    // The athlete's own day may be a day off the server's, not more.
    if (!isDiaryDate(today) || Math.abs(daysBetween(today, dayKey(new Date()))) > 1) {
      return NextResponse.json({ error: 'Valid today parameter (YYYY-MM-DD) is required' }, { status: 400 });
    }

    await connectToDatabase();

    const from = shiftDayKey(today, -WINDOW_DAYS);
    const to = shiftDayKey(today, -1);
    const [goals, diary, measurements, synced, profile] = await Promise.all([
      NutritionGoal.find({ ownerId: user.id }).sort({ startDate: -1 }).lean(),
      FoodDiaryEntry.aggregate<{ _id: string; calories: number }>([
        { $match: { ownerId: user.id, date: { $gte: from, $lte: to } } },
        { $group: { _id: '$date', calories: { $sum: '$calories' } } },
      ]),
      BodyMeasurement.find({ ownerId: user.id, date: { $gte: new Date(`${shiftDayKey(from, -1)}T00:00:00Z`) } })
        .sort({ date: 1 })
        .select('date weight')
        .lean(),
      syncedWeights(request, user.id, from, to),
      User.findById(user.id).select('gender dateOfBirth').lean<{ gender?: string; dateOfBirth?: Date }>(),
    ]);

    const active = goals.find(goal => goal.isActive) ?? null;
    const goalOn = (date: string) => goals.find(goal => dayKey(goal.startDate) <= date)?.dailyCalories;

    // One weight per day; a manual measurement wins over a synced one.
    const weights = new Map(synced.map(row => [row.date, row.kg]));
    for (const row of measurements) if (row.weight > 0) weights.set(dayKey(row.date), row.weight);

    const suggestion = suggestCalories({
      today,
      goal: active && {
        dailyCalories: active.dailyCalories,
        direction: active.direction,
        setByTrainer: Boolean(active.trainerId),
        startDay: dayKey(active.startDate),
      },
      diary: diary.map(day => ({ date: day._id, calories: day.calories, goal: goalOn(day._id) })),
      weights: [...weights].map(([date, kg]) => ({ date, kg })),
      gender: profile?.gender,
      age: ageOn(profile?.dateOfBirth, today),
    });
    return NextResponse.json(suggestion, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('Error computing calorie suggestion:', error);
    return NextResponse.json({ error: 'Failed to compute calorie suggestion' }, { status: 500 });
  }
}
