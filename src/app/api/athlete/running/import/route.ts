import { NextRequest, NextResponse } from 'next/server';
import * as polyline from 'polyline-encoded';
import { getRequestUser } from '@/lib/api-auth';
import { refreshUserChallenges } from '@/lib/challenges';
import { onActivityLogged } from '@/lib/gamification/engine';
import { connectToDatabase } from '@/lib/mongodb';
import { createRateLimiter, tooManyRequests } from '@/lib/rate-limit';
import { importMetrics, isSameRun, readImportPoints, type TimeSpan } from '@/lib/run-import';
import { RunningSession } from '@/models/RunningSession';
import { StravaActivity } from '@/models/StravaActivity';

const DAY_MS = 24 * 60 * 60_000;
const imports = createRateLimiter({ limit: 120, windowMs: 60 * 60_000 });

/** When the athlete's runs around `span` took place. */
async function runsAround(ownerId: string, span: TimeSpan): Promise<TimeSpan[]> {
  const date = { $gte: new Date(span.start - 2 * DAY_MS), $lte: new Date(span.end + 2 * DAY_MS) };
  const [sessions, strava] = await Promise.all([
    RunningSession.aggregate<{ date: Date; duration: number; first?: number; last?: number }>([
      { $match: { ownerId, date } },
      { $project: { date: 1, duration: 1, first: { $first: '$points.at' }, last: { $last: '$points.at' } } },
    ]),
    StravaActivity.find({ ownerId, date }).select('date elapsedTime').lean(),
  ]);
  return [
    // An in-app run is dated when it was saved, so its GPS track is the better clock.
    ...sessions.map(run => {
      const end = run.last ?? new Date(run.date).getTime();
      return { start: run.first ?? end - run.duration * 60_000, end };
    }),
    ...strava.map(run => {
      const start = new Date(run.date).getTime();
      return { start, end: start + run.elapsedTime * 1000 };
    }),
  ];
}

// POST /api/athlete/running/import
// Body: { points: [{ lat, lng, at, alt? }], preview?: boolean }
// Saves a run read from a GPX file. Distance and time are worked out here;
// `preview` answers with them and saves nothing. A run already in the history
// is refused with 409. Imported runs earn no FitCoins of their own.
export async function POST(request: NextRequest) {
  try {
    const user = await getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const wait = imports.take(user.id);
    if (wait > 0) return tooManyRequests(wait, 'Osiągnięto godzinny limit importu. Spróbuj ponownie później.');

    const body = await request.json().catch(() => null);
    const points = readImportPoints(body?.points);
    const metrics = points && importMetrics(points);
    if (!points || !metrics) {
      return NextResponse.json({ error: 'Not a valid run', code: 'INVALID_RUN' }, { status: 400 });
    }

    await connectToDatabase();
    if ((await runsAround(user.id, metrics)).some(run => isSameRun(run, metrics))) {
      return NextResponse.json({ error: 'This run is already in the history', code: 'DUPLICATE_RUN' }, { status: 409 });
    }

    const run = {
      // Dated at its end, like a run recorded in the app.
      date: new Date(metrics.end),
      distance: metrics.distanceKm,
      duration: metrics.durationMin,
      avgPace: metrics.avgPace,
      polyline: polyline.encode(points.map(p => [p.lat, p.lng])),
    };
    if (body.preview === true) return NextResponse.json({ data: run });

    // `rewardedAt` from the start: old files must not turn into FitCoins.
    const saved = await RunningSession.create({ ...run, ownerId: user.id, points, source: 'gpx', rewardedAt: new Date() });
    void refreshUserChallenges(user.id);
    void onActivityLogged(user.id);
    return NextResponse.json({ data: { ...run, id: String(saved._id) } }, { status: 201 });
  } catch (error) {
    console.error('Error importing run:', error);
    return NextResponse.json({ error: 'Failed to import run' }, { status: 500 });
  }
}
