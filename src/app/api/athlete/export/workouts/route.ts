import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser } from '@/lib/api-auth';
import { connectToDatabase } from '@/lib/mongodb';
import { createRateLimiter, tooManyRequests } from '@/lib/rate-limit';
import { csvHeader, workoutRows, type CsvLanguage, type CsvWorkout } from '@/lib/workout-csv';
import { WorkoutLog } from '@/models/WorkoutLog';

const exports = createRateLimiter({ limit: 20, windowMs: 60 * 60_000 });

// GET /api/athlete/export/workouts?lang=pl|en|de
// The caller's own finished workouts as CSV, one row per set.
export async function GET(request: NextRequest) {
  try {
    const user = await getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const wait = exports.take(user.id);
    if (wait > 0) return tooManyRequests(wait, 'Osiągnięto godzinny limit pobierania danych. Spróbuj ponownie później.');

    const requested = request.nextUrl.searchParams.get('lang');
    const lang: CsvLanguage = requested === 'en' || requested === 'de' ? requested : 'pl';

    await connectToDatabase();
    const parts = [csvHeader(lang)];
    const cursor = WorkoutLog.find({ athleteId: user.id, status: 'completed' })
      .sort({ endTime: -1 })
      .select('workoutName startTime duration exercises.exercise.name exercises.sets')
      .lean<CsvWorkout[]>()
      .cursor({ batchSize: 100 });
    for await (const workout of cursor) parts.push(workoutRows(workout as unknown as CsvWorkout, lang));

    return new NextResponse(parts.join(''), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="treningi.csv"',
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    console.error('Error exporting workouts:', error);
    return NextResponse.json({ error: 'Failed to export workouts' }, { status: 500 });
  }
}
