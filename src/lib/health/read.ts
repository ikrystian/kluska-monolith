/**
 * What `/api/health/*` serves: the stored rows of LIVE connections, resolved
 * by `resolve.ts`. Nothing here decides which row wins — this file loads the
 * rows the rules need and cuts the result to the range that was asked for.
 *
 * A row is visible only while the connection that wrote it is live (plan,
 * "Architektura", 6). Rows of a removed connection wait for the daily sweep
 * and must not show up meanwhile, and a connection that is still `pending`
 * has not been confirmed by its owner yet.
 */
import { connectToDatabase } from '@/lib/mongodb';
import { HealthBodySample } from '@/models/HealthBodySample';
import { HealthConnection } from '@/models/HealthConnection';
import { HealthDailyMetric } from '@/models/HealthDailyMetric';
import { HealthSleepSession } from '@/models/HealthSleepSession';
import { HealthWorkout } from '@/models/HealthWorkout';
import { RunningSession } from '@/models/RunningSession';
import { StravaActivity } from '@/models/StravaActivity';
import { addDays, isDateKey, utcMidnight } from './civil';
import {
  appRunInterval,
  resolveBody,
  resolveDaily,
  resolveSleep,
  resolveWorkouts,
  stravaRunInterval,
  type ExternalRun,
} from './resolve';
import {
  DAILY_FIELDS,
  VALUE_BOUNDS,
  type BodySampleKind,
  type ConnectionStatus,
  type HealthBodySampleRow,
  type HealthDailyRow,
  type HealthSleepRow,
  type HealthSummary,
  type HealthWorkoutRow,
  type ResolvedBodyDay,
  type ResolvedDay,
  type ResolvedSleep,
  type ResolvedWorkout,
  type Sourced,
} from './types';

/** Statuses whose rows are shown. `reauth_required` keeps its data on screen until the retention job removes it. */
const LIVE_STATUSES: ConnectionStatus[] = ['active', 'reauth_required', 'permissions_missing'];

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** In-app and Strava runs are read this far around the days asked for: a day starts up to 13 hours off UTC. */
const EXTERNAL_RUN_PAD_MS = 13 * HOUR_MS;
/** Sleeps of this many days before today may be "last night" (a nap today, a night not synced yet). */
const LAST_SLEEP_DAYS = 2;
/** No stored reading is older than this, so the search for the latest weight ends here. */
const LATEST_BODY_DAYS = VALUE_BOUNDS.maxAgeDays;

/** The owner is re-attached from the argument instead of being read back with every row. */
type Loaded<Row> = Omit<Row, 'ownerId'>;

const ROW_KEY_COLUMNS = { _id: 0, source: 1, deviceKey: 1, connectionId: 1 } as const;

const DAILY_COLUMNS = {
  ...ROW_KEY_COLUMNS,
  date: 1,
  syncedAt: 1,
  ...Object.fromEntries(DAILY_FIELDS.map(field => [field, 1])),
};
const BODY_COLUMNS = { ...ROW_KEY_COLUMNS, kind: 1, sourceId: 1, at: 1, date: 1, value: 1 };
const SLEEP_COLUMNS = {
  ...ROW_KEY_COLUMNS,
  sourceId: 1,
  startAt: 1,
  endAt: 1,
  date: 1,
  isMainSleep: 1,
  kind: 1,
  minutesAsleep: 1,
  minutesInBed: 1,
  minutesAwake: 1,
  stageMinutes: 1,
  sourceUpdatedAt: 1,
};
const WORKOUT_COLUMNS = {
  ...ROW_KEY_COLUMNS,
  sourceId: 1,
  activityType: 1,
  title: 1,
  startAt: 1,
  endAt: 1,
  date: 1,
  durationS: 1,
  distanceM: 1,
  kcal: 1,
  avgHr: 1,
  steps: 1,
  elevationGainM: 1,
  sourceUpdatedAt: 1,
};
/** A data export is the user's own data, not our bookkeeping. */
const EXPORT_COLUMNS = '-_id -__v -ownerId -connectionId -deviceKey -createdAt -updatedAt';

const isRange = (from: string, to: string): boolean => isDateKey(from) && isDateKey(to) && from <= to;
const within = (from: string, to: string) => (item: { date: string }) => item.date >= from && item.date <= to;

/**
 * Instants a row of the civil days `[from, to]` can have. `date` is a civil
 * day and the indexes of sleep and workouts are on instants; a civil day lies
 * within a day either side of its UTC day in every time zone. This bound only
 * lets a query use its index — the filter on `date` is the one that decides.
 */
const instantsOfDays = (from: string, to: string) => ({
  $gte: new Date(utcMidnight(from).getTime() - DAY_MS),
  $lt: new Date(utcMidnight(to).getTime() + 2 * DAY_MS),
});

// ---------------------------------------------------------------------------
// Live connections
// ---------------------------------------------------------------------------

/**
 * `String(_id)` of the user's connections whose rows may be shown. Every read
 * below filters on these ids, and none of them means there is nothing to read.
 */
export async function liveConnectionIds(ownerId: string): Promise<string[]> {
  if (typeof ownerId !== 'string' || ownerId === '') return [];
  await connectToDatabase();
  const connections = await HealthConnection.find({ userId: ownerId, status: { $in: LIVE_STATUSES } })
    .select({ _id: 1 })
    .lean();
  return connections.map(connection => String(connection._id));
}

// ---------------------------------------------------------------------------
// Loading rows (the caller has already looked up the live connections)
// ---------------------------------------------------------------------------

async function dailyRows(ownerId: string, live: string[], from: string, to: string): Promise<HealthDailyRow[]> {
  const rows = await HealthDailyMetric.find({ ownerId, date: { $gte: from, $lte: to }, connectionId: { $in: live } })
    .select(DAILY_COLUMNS)
    .lean<Array<Loaded<HealthDailyRow>>>();
  return rows.map(row => ({ ...row, ownerId }));
}

async function bodyRows(
  ownerId: string,
  live: string[],
  from: string,
  to: string,
  kind?: BodySampleKind
): Promise<HealthBodySampleRow[]> {
  const rows = await HealthBodySample.find({
    ownerId,
    date: { $gte: from, $lte: to },
    ...(kind ? { kind } : {}),
    connectionId: { $in: live },
  })
    .select(BODY_COLUMNS)
    .lean<Array<Loaded<HealthBodySampleRow>>>();
  return rows.map(row => ({ ...row, ownerId }));
}

async function sleepRows(ownerId: string, live: string[], from: string, to: string): Promise<HealthSleepRow[]> {
  const rows = await HealthSleepSession.find({
    ownerId,
    endAt: instantsOfDays(from, to),
    date: { $gte: from, $lte: to },
    connectionId: { $in: live },
  })
    .select(SLEEP_COLUMNS)
    .lean<Array<Loaded<HealthSleepRow>>>();
  return rows.map(row => ({ ...row, ownerId }));
}

async function workoutRows(ownerId: string, live: string[], from: string, to: string): Promise<HealthWorkoutRow[]> {
  const rows = await HealthWorkout.find({
    ownerId,
    startAt: instantsOfDays(from, to),
    date: { $gte: from, $lte: to },
    connectionId: { $in: live },
  })
    .select(WORKOUT_COLUMNS)
    .lean<Array<Loaded<HealthWorkoutRow>>>();
  return rows.map(row => ({ ...row, ownerId }));
}

/**
 * The runs the app already shows from its own data around the civil days
 * `[from, to]`. The two models disagree about everything: an in-app run's
 * `date` is the moment it was saved (its END), in kilometres and minutes; a
 * Strava activity's `date` is its start, in metres and seconds.
 */
async function externalRuns(ownerId: string, from: string, to: string): Promise<ExternalRun[]> {
  const date = {
    $gte: new Date(utcMidnight(from).getTime() - EXTERNAL_RUN_PAD_MS),
    $lte: new Date(utcMidnight(to).getTime() + DAY_MS + EXTERNAL_RUN_PAD_MS),
  };
  const [appRuns, stravaRuns] = await Promise.all([
    RunningSession.find({ ownerId, date })
      .select({ _id: 0, date: 1, duration: 1, distance: 1 })
      .lean<Array<{ date: Date; duration?: number; distance?: number }>>(),
    StravaActivity.find({ ownerId, date })
      .select({ _id: 0, date: 1, elapsedTime: 1, movingTime: 1, distance: 1 })
      .lean<Array<{ date: Date; elapsedTime?: number; movingTime?: number; distance?: number }>>(),
  ]);
  return [
    ...appRuns.map(run => appRunInterval({ date: run.date, durationMin: run.duration, distanceKm: run.distance })),
    ...stravaRuns.map(activity =>
      stravaRunInterval({
        date: activity.date,
        elapsedTimeS: activity.elapsedTime,
        movingTimeS: activity.movingTime,
        distanceM: activity.distance,
      })
    ),
  ];
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

/** Resolved daily metrics of `[from, to]` (date keys, inclusive): one entry per day that has data, oldest first. */
export async function readDaily(ownerId: string, from: string, to: string): Promise<ResolvedDay[]> {
  if (!isRange(from, to)) return [];
  const live = await liveConnectionIds(ownerId);
  if (live.length === 0) return [];
  return resolveDaily(await dailyRows(ownerId, live, from, to));
}

/** Synced weight and body fat of `[from, to]` per civil day, oldest first. */
export async function readBody(ownerId: string, from: string, to: string): Promise<ResolvedBodyDay[]> {
  if (!isRange(from, to)) return [];
  const live = await liveConnectionIds(ownerId);
  if (live.length === 0) return [];
  return resolveBody(await bodyRows(ownerId, live, from, to));
}

/**
 * Distinct sleeps whose day of waking up is in `[from, to]`, by wake-up time.
 * Copies of one sleep can carry neighbouring dates, so the rules run over a
 * day more on each side: a copy just outside the range still has to beat (or
 * lose to) the one inside it, as it would in a wider request.
 */
export async function readSleep(ownerId: string, from: string, to: string): Promise<ResolvedSleep[]> {
  if (!isRange(from, to)) return [];
  const live = await liveConnectionIds(ownerId);
  if (live.length === 0) return [];
  const rows = await sleepRows(ownerId, live, addDays(from, -1), addDays(to, 1));
  return resolveSleep(rows).filter(within(from, to));
}

/**
 * Synced workouts that started on a day in `[from, to]` and that the app does
 * not already show as an in-app or Strava run, newest first. Like sleep, they
 * are resolved over a day more on each side.
 */
export async function readWorkouts(ownerId: string, from: string, to: string): Promise<ResolvedWorkout[]> {
  if (!isRange(from, to)) return [];
  const live = await liveConnectionIds(ownerId);
  if (live.length === 0) return [];
  const first = addDays(from, -1);
  const last = addDays(to, 1);
  const rows = await workoutRows(ownerId, live, first, last);
  // Without synced workouts there is nothing a run could hide.
  if (rows.length === 0) return [];
  return resolveWorkouts(rows, await externalRuns(ownerId, first, last)).filter(within(from, to));
}

/**
 * The newest reading of one kind: the latest day that has one, resolved like
 * any other day, so that Google still wins over a phone on that day.
 */
async function latestBodyReading(
  ownerId: string,
  live: string[],
  kind: BodySampleKind,
  today: string
): Promise<(Sourced & { at: string; date: string }) | undefined> {
  const newest = await HealthBodySample.findOne({
    ownerId,
    date: { $gte: addDays(today, -LATEST_BODY_DAYS), $lte: today },
    kind,
    connectionId: { $in: live },
  })
    .sort({ date: -1 })
    .select({ _id: 0, date: 1 })
    .lean<{ date: string }>();
  if (!newest) return undefined;

  const day = resolveBody(await bodyRows(ownerId, live, newest.date, newest.date, kind))[0];
  const reading = kind === 'weight' ? day?.weight : day?.bodyFat;
  return reading ? { value: reading.value, source: reading.source, at: reading.at, date: day.date } : undefined;
}

/**
 * Today at a glance. `today` is the client's own date key: the server does not
 * guess the user's time zone. `week` always has seven entries.
 */
export async function readSummary(ownerId: string, today: string): Promise<HealthSummary> {
  if (!isDateKey(today)) throw new RangeError('Invalid date key');
  const weekStart = addDays(today, -6);
  const weekOf = (days: ResolvedDay[]): ResolvedDay[] => {
    const byDate = new Map(days.map(day => [day.date, day]));
    return Array.from({ length: 7 }, (_, index) => {
      const date = addDays(weekStart, index);
      return byDate.get(date) ?? { date };
    });
  };

  const live = await liveConnectionIds(ownerId);
  if (live.length === 0) return { today, day: { date: today }, week: weekOf([]) };

  const sleepFrom = addDays(today, -LAST_SLEEP_DAYS);
  const [daily, sleeps, latestWeight, latestBodyFat] = await Promise.all([
    dailyRows(ownerId, live, weekStart, today),
    sleepRows(ownerId, live, addDays(sleepFrom, -1), addDays(today, 1)),
    latestBodyReading(ownerId, live, 'weight', today),
    latestBodyReading(ownerId, live, 'body_fat', today),
  ]);

  const week = weekOf(resolveDaily(daily));
  // Ordered by wake-up time, so the latest is the last one.
  const recentSleeps = resolveSleep(sleeps).filter(within(sleepFrom, today)).reverse();
  const lastSleep = recentSleeps.find(sleep => sleep.isMainSleep) ?? recentSleeps[0];

  return {
    today,
    day: week[week.length - 1],
    week,
    ...(lastSleep ? { lastSleep } : {}),
    ...(latestWeight ? { latestWeight } : {}),
    ...(latestBodyFat ? { latestBodyFat } : {}),
  };
}

/**
 * A trainer must not receive source identifiers: the `id` of a resolved item
 * is `<source>:<sourceId>`. Each one is replaced with its position in the
 * list, which is all a client needs as a list key.
 */
export function forTrainer<T extends { id: string }>(items: T[]): T[] {
  return items.map((item, index) => ({ ...item, id: String(index) }));
}

/**
 * The owner's own stored rows for a data export: unresolved, every source and
 * device as it was synced, oldest first. Only rows of live connections — the
 * rest is already on its way out.
 */
export async function exportHealthRows(
  ownerId: string
): Promise<{ daily: object[]; body: object[]; sleep: object[]; workouts: object[] }> {
  const live = await liveConnectionIds(ownerId);
  if (live.length === 0) return { daily: [], body: [], sleep: [], workouts: [] };

  const filter = { ownerId, connectionId: { $in: live } };
  const [daily, body, sleep, workouts] = await Promise.all([
    HealthDailyMetric.find(filter).sort({ date: 1 }).select(EXPORT_COLUMNS).lean<object[]>(),
    HealthBodySample.find(filter).sort({ date: 1 }).select(EXPORT_COLUMNS).lean<Array<{ at: Date }>>(),
    HealthSleepSession.find(filter).sort({ endAt: 1 }).select(EXPORT_COLUMNS).lean<object[]>(),
    HealthWorkout.find(filter).sort({ startAt: 1 }).select(EXPORT_COLUMNS).lean<object[]>(),
  ]);
  // The body index orders by day only; readings of one day are put in order here.
  body.sort((a, b) => a.at.getTime() - b.at.getTime());
  return { daily, body, sleep, workouts };
}
