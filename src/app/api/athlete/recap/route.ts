import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser } from '@/lib/api-auth';
import { connectToDatabase } from '@/lib/mongodb';
import { shiftDayKey } from '@/lib/gamification/streaks';
import { RECAP_MAX_OFFSET, recapRanges, recapTopExercises, recapTotals, type RecapInput } from '@/lib/recap';
import { CyclingSession } from '@/models/CyclingSession';
import { PersonalRecord } from '@/models/PersonalRecord';
import { RunningSession } from '@/models/RunningSession';
import { StravaActivity } from '@/models/StravaActivity';
import { WorkoutLog } from '@/models/WorkoutLog';

/** Only what the sums need: the snapshots carry full exercise descriptions. */
const WORKOUT_FIELDS = [
  'endTime',
  'duration',
  'exercises.exerciseId',
  'exercises.exercise.name',
  'exercises.exercise.original_name',
  'exercises.exercise.type',
  'exercises.exercise.translations.pl.name',
  'exercises.exercise.translations.en.name',
  'exercises.exercise.translations.de.name',
  'exercises.sets.completed',
  'exercises.sets.weight',
  'exercises.sets.reps',
].join(' ');

/** GET /api/athlete/recap?period=week|month&offset=0 — the caller's week or month in numbers. */
export async function GET(request: NextRequest) {
  try {
    const user = await getRequestUser(request);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const params = request.nextUrl.searchParams;
    const period = params.get('period') ?? 'week';
    const offset = Number(params.get('offset') ?? 0);
    if ((period !== 'week' && period !== 'month') || !Number.isInteger(offset) || offset < 0 || offset > RECAP_MAX_OFFSET) {
      return NextResponse.json({ error: 'Niepoprawny okres.' }, { status: 400 });
    }

    const { range, previous, ongoing } = recapRanges(period, offset, new Date());
    // A day of margin on both sides; the sums then sort rows by their Polish calendar day.
    const between = {
      $gte: new Date(`${shiftDayKey(previous.start, -1)}T00:00:00Z`),
      $lt: new Date(`${shiftDayKey(range.end, 2)}T00:00:00Z`),
    };

    await connectToDatabase();
    const [workouts, appRuns, stravaRuns, rides, records] = await Promise.all([
      WorkoutLog.find({ athleteId: user.id, status: 'completed', endTime: between }).select(WORKOUT_FIELDS).lean(),
      RunningSession.find({ ownerId: user.id, date: between }).select('date distance duration').lean(),
      // Only runs are imported from Strava.
      StravaActivity.find({ ownerId: user.id, date: between }).select('date distance movingTime').lean(),
      CyclingSession.find({ ownerId: user.id, date: between }).select('date distance duration').lean(),
      PersonalRecord.find({ athleteId: user.id, achievedAt: between }).select('achievedAt').lean(),
    ]);
    const runs = [
      ...appRuns,
      ...stravaRuns.map(run => ({ date: run.date, distance: run.distance / 1000, duration: run.movingTime / 60 })),
    ];
    const input = { workouts, runs, rides, records } as unknown as RecapInput;

    return NextResponse.json({
      period,
      offset,
      ongoing,
      ...range,
      totals: recapTotals(input, range),
      previousTotals: recapTotals(input, previous),
      topExercises: recapTopExercises(input, range),
    });
  } catch (error) {
    console.error('GET /api/athlete/recap error:', error);
    return NextResponse.json({ error: 'Nie udało się pobrać podsumowania.' }, { status: 500 });
  }
}
