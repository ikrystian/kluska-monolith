/**
 * Read-time resolution: the ONLY place that decides which stored row the user
 * sees. Every source writes its own rows and nothing is merged on write, so a
 * rule changed here changes history too, without a migration.
 *
 * Pure functions over the row interfaces of `types.ts`. A result is always the
 * value of ONE stored row — values of different sources are never added up.
 *
 * Rules, and why:
 *  - Day totals (steps, distance, calories, active minutes): the largest value
 *    among sources and devices; Google on a tie. Every source undercounts when
 *    the watch was off the wrist or a phone was not carried, none overcounts.
 *  - Resting heart rate and HRV: Google first, else the Health Connect row
 *    written last (`syncedAt`). They are readings, not totals: "largest" would
 *    be noise, and Google's value is the one the user sees in their own app.
 *  - Weight and body fat: per civil day and kind the latest reading of a
 *    source; Google before Health Connect; among phones the latest reading.
 *    (A manual measurement of the same day wins in the client, not here.)
 *  - Sleep: sessions overlapping by at least half of the shorter one are the
 *    same sleep, transitively. Winner: Google, then a session with phases,
 *    then the one the source edited last, then the longer one. A nap and a
 *    night do not overlap, so both stay.
 *  - Workouts: intervals are compared, not days, so a run across midnight
 *    still matches its copy. Same workout: starts within 20 minutes (and the
 *    two touch, unless one has no length — back-to-back sessions stay apart)
 *    OR an overlap of at least half of the shorter one, AND — when both know
 *    the distance — distances within max(500 m, 15 %). Copies collapse to one
 *    (Google, then newest edit, then longest); a workout on foot the user also
 *    logged in the app or imported from Strava is dropped, because that copy
 *    is the one they named, shared and were rewarded for.
 *  - Every remaining tie is broken by the smaller source id, then the source,
 *    then the device, so the same rows always resolve the same way whatever
 *    order they were read in.
 */
import {
  CUMULATIVE_DAILY_FIELDS,
  DAILY_FIELDS,
  SLEEP_STAGES,
  type ActivityType,
  type DailyField,
  type HealthBodySampleRow,
  type HealthDailyRow,
  type HealthSleepRow,
  type HealthSource,
  type HealthWorkoutRow,
  type ResolvedBodyDay,
  type ResolvedDay,
  type ResolvedSleep,
  type ResolvedWorkout,
} from './types';

/** Lower wins. */
const SOURCE_RANK: Record<HealthSource, number> = { 'google-health': 0, 'health-connect': 1 };

const MINUTE_MS = 60_000;
/** Two recordings of one workout rarely start further apart than this. */
const SAME_START_WINDOW_MS = 20 * MINUTE_MS;

/**
 * External copies are runs (in-app runs, Strava runs), so they can only stand
 * in for a synced workout done on foot — never for a strength, swim or ride
 * session that happened to overlap one.
 */
const HIDDEN_BY_RUN: ReadonlySet<ActivityType> = new Set(['run', 'walk', 'hike', 'other']);
/** Share of the shorter interval that has to be covered by the other one. */
const MIN_OVERLAP_SHARE = 0.5;
const DISTANCE_TOLERANCE_M = 500;
const DISTANCE_TOLERANCE_SHARE = 0.15;

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** Rows come from `lean()` as `Date`s; tolerate a serialized row all the same. */
const toMs = (value: Date | string | number | undefined | null): number =>
  value instanceof Date ? value.getTime() : value == null ? NaN : new Date(value).getTime();

const toIso = (value: Date | string | number): string => new Date(value).toISOString();

const compareStrings = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** Last-resort order of two rows: equal sort keys must not fall back to the input order. */
const compareRowIdentity = (
  a: { sourceId: string; source: HealthSource; deviceKey: string },
  b: { sourceId: string; source: HealthSource; deviceKey: string }
): number =>
  compareStrings(a.sourceId, b.sourceId) ||
  SOURCE_RANK[a.source] - SOURCE_RANK[b.source] ||
  compareStrings(a.deviceKey, b.deviceKey);

/**
 * Orders two optional timestamps; a missing one is the oldest. Returns a sign
 * rather than a difference: two missing values must compare equal, and
 * `-Infinity - -Infinity` is `NaN`.
 */
function compareInstants(a: Date | undefined | null, b: Date | undefined | null): number {
  const aMs = toMs(a);
  const bMs = toMs(b);
  const left = Number.isNaN(aMs) ? -Infinity : aMs;
  const right = Number.isNaN(bMs) ? -Infinity : bMs;
  return left === right ? 0 : left > right ? 1 : -1;
}

/** Copies `keys` that hold a number — an absent field stays absent instead of becoming `undefined`. */
function pickNumbers<T extends object, K extends keyof T>(row: T, keys: readonly K[]): Partial<Pick<T, K>> {
  const picked: Partial<Pick<T, K>> = {};
  for (const key of keys) {
    if (isNumber(row[key])) picked[key] = row[key];
  }
  return picked;
}

// ---------------------------------------------------------------------------
// Daily metrics
// ---------------------------------------------------------------------------

const cumulativeFields = new Set<DailyField>(CUMULATIVE_DAILY_FIELDS);

function largestRow(rows: HealthDailyRow[], field: DailyField): HealthDailyRow | undefined {
  let best: HealthDailyRow | undefined;
  for (const row of rows) {
    const value = row[field];
    if (!isNumber(value)) continue;
    const bestValue = best ? (best[field] as number) : -Infinity;
    if (!best || value > bestValue || (value === bestValue && SOURCE_RANK[row.source] < SOURCE_RANK[best.source])) {
      best = row;
    }
  }
  return best;
}

function preferredRow(rows: HealthDailyRow[], field: DailyField): HealthDailyRow | undefined {
  let best: HealthDailyRow | undefined;
  for (const row of rows) {
    if (!isNumber(row[field])) continue;
    if (!best) {
      best = row;
      continue;
    }
    const bySource = SOURCE_RANK[row.source] - SOURCE_RANK[best.source];
    const bySync = compareInstants(row.syncedAt, best.syncedAt);
    if (bySource < 0 || (bySource === 0 && (bySync > 0 || (bySync === 0 && row.deviceKey < best.deviceKey)))) {
      best = row;
    }
  }
  return best;
}

/**
 * One entry per date that has at least one value, oldest first. A field no row
 * carries is absent; a stored 0 is a measured zero and is kept.
 */
export function resolveDaily(rows: HealthDailyRow[]): ResolvedDay[] {
  const byDate = new Map<string, HealthDailyRow[]>();
  for (const row of rows) {
    const group = byDate.get(row.date);
    if (group) group.push(row);
    else byDate.set(row.date, [row]);
  }

  const days: ResolvedDay[] = [];
  for (const [date, group] of byDate) {
    const day: ResolvedDay = { date };
    let hasValue = false;
    for (const field of DAILY_FIELDS) {
      const winner = cumulativeFields.has(field) ? largestRow(group, field) : preferredRow(group, field);
      if (!winner) continue;
      day[field] = { value: winner[field] as number, source: winner.source };
      hasValue = true;
    }
    if (hasValue) days.push(day);
  }
  return days.sort((a, b) => compareStrings(a.date, b.date));
}

// ---------------------------------------------------------------------------
// Body samples
// ---------------------------------------------------------------------------

function bodySampleBeats(a: HealthBodySampleRow, b: HealthBodySampleRow): boolean {
  const bySource = SOURCE_RANK[a.source] - SOURCE_RANK[b.source];
  if (bySource !== 0) return bySource < 0;
  const byTime = toMs(a.at) - toMs(b.at);
  if (byTime !== 0) return byTime > 0;
  if (a.sourceId !== b.sourceId) return a.sourceId < b.sourceId;
  return a.deviceKey < b.deviceKey;
}

/** Synced weight and body fat per civil day, oldest first. */
export function resolveBody(samples: HealthBodySampleRow[]): ResolvedBodyDay[] {
  const winners = new Map<string, HealthBodySampleRow>();
  for (const sample of samples) {
    if (!isNumber(sample.value) || Number.isNaN(toMs(sample.at))) continue;
    const key = `${sample.date}|${sample.kind}`;
    const current = winners.get(key);
    if (!current || bodySampleBeats(sample, current)) winners.set(key, sample);
  }

  const days = new Map<string, ResolvedBodyDay>();
  for (const sample of winners.values()) {
    let day = days.get(sample.date);
    if (!day) {
      day = { date: sample.date };
      days.set(sample.date, day);
    }
    const reading = { value: sample.value, source: sample.source, at: toIso(sample.at) };
    if (sample.kind === 'weight') day.weight = reading;
    else day.bodyFat = reading;
  }
  return [...days.values()].sort((a, b) => compareStrings(a.date, b.date));
}

// ---------------------------------------------------------------------------
// Clustering of intervals
// ---------------------------------------------------------------------------

interface Span<T> {
  row: T;
  start: number;
  end: number;
}

/**
 * Rows as intervals, sorted by start. `lengthMs` is asked only for a row whose
 * end is not after its start (a source that gave no usable end): its own
 * duration then stands in, so it can still be matched by overlap.
 */
function toSpans<T extends { startAt: Date; endAt: Date }>(rows: T[], lengthMs?: (row: T) => number): Span<T>[] {
  const spans: Span<T>[] = [];
  for (const row of rows) {
    const start = toMs(row.startAt);
    const end = toMs(row.endAt);
    if (Number.isNaN(start) || Number.isNaN(end)) continue;
    spans.push({ row, start, end: end > start ? end : start + Math.max(0, lengthMs?.(row) ?? 0) });
  }
  return spans.sort((a, b) => a.start - b.start);
}

function overlapShare(aStart: number, aEnd: number, bStart: number, bEnd: number): number {
  const shorter = Math.min(aEnd - aStart, bEnd - bStart);
  if (shorter <= 0) return 0;
  return Math.max(0, Math.min(aEnd, bEnd) - Math.max(aStart, bStart)) / shorter;
}

/**
 * Groups spans (sorted by start) into connected components of `same`.
 * `reach` is the latest start a later span may have and still match, which
 * keeps the pass close to linear for a year of rows.
 */
function clusterSpans<T>(
  spans: Span<T>[],
  same: (a: Span<T>, b: Span<T>) => boolean,
  reach: (span: Span<T>) => number
): Span<T>[][] {
  const parent = spans.map((_, index) => index);
  const find = (index: number): number => {
    let root = index;
    while (parent[root] !== root) root = parent[root];
    while (parent[index] !== root) {
      const next = parent[index];
      parent[index] = root;
      index = next;
    }
    return root;
  };

  for (let i = 0; i < spans.length; i++) {
    const limit = reach(spans[i]);
    for (let j = i + 1; j < spans.length && spans[j].start <= limit; j++) {
      if (same(spans[i], spans[j])) parent[find(j)] = find(i);
    }
  }

  const clusters = new Map<number, Span<T>[]>();
  spans.forEach((span, index) => {
    const root = find(index);
    const cluster = clusters.get(root);
    if (cluster) cluster.push(span);
    else clusters.set(root, [span]);
  });
  return [...clusters.values()];
}

// ---------------------------------------------------------------------------
// Sleep
// ---------------------------------------------------------------------------

function sleepBeats(a: HealthSleepRow, b: HealthSleepRow): boolean {
  const bySource = SOURCE_RANK[a.source] - SOURCE_RANK[b.source];
  if (bySource !== 0) return bySource < 0;
  const byKind = Number(b.kind === 'stages') - Number(a.kind === 'stages');
  if (byKind !== 0) return byKind < 0;
  const byUpdate = compareInstants(a.sourceUpdatedAt, b.sourceUpdatedAt);
  if (byUpdate !== 0) return byUpdate > 0;
  if (a.minutesAsleep !== b.minutesAsleep) return a.minutesAsleep > b.minutesAsleep;
  if (a.sourceId !== b.sourceId) return a.sourceId < b.sourceId;
  return a.deviceKey < b.deviceKey;
}

/**
 * One entry per distinct sleep, ordered by wake-up time. `isMainSleep` is the
 * source's own flag when it gave one; otherwise the longest sleep of a date is
 * the main one, unless the source already named another session of that date.
 */
export function resolveSleep(rows: HealthSleepRow[]): ResolvedSleep[] {
  const clusters = clusterSpans(
    toSpans(rows),
    (a, b) => overlapShare(a.start, a.end, b.start, b.end) >= MIN_OVERLAP_SHARE,
    span => span.end
  );
  const winners = clusters.map(cluster => cluster.reduce((best, span) => (sleepBeats(span.row, best.row) ? span : best)));

  const byDate = new Map<string, Span<HealthSleepRow>[]>();
  for (const winner of winners) {
    const group = byDate.get(winner.row.date);
    if (group) group.push(winner);
    else byDate.set(winner.row.date, [winner]);
  }
  const inferredMain = new Set<HealthSleepRow>();
  for (const group of byDate.values()) {
    if (group.some(span => span.row.isMainSleep === true)) continue;
    const unflagged = group.filter(span => typeof span.row.isMainSleep !== 'boolean');
    if (unflagged.length === 0) continue;
    const longest = unflagged.reduce((best, span) =>
      span.row.minutesAsleep > best.row.minutesAsleep ||
      (span.row.minutesAsleep === best.row.minutesAsleep && sleepBeats(span.row, best.row))
        ? span
        : best
    );
    inferredMain.add(longest.row);
  }

  return winners
    .sort((a, b) => a.end - b.end || compareRowIdentity(a.row, b.row))
    .map(({ row }) => {
      const stageMinutes = row.stageMinutes ? pickNumbers(row.stageMinutes, SLEEP_STAGES) : {};
      return {
        id: `${row.source}:${row.sourceId}`,
        date: row.date,
        startAt: toIso(row.startAt),
        endAt: toIso(row.endAt),
        isMainSleep: typeof row.isMainSleep === 'boolean' ? row.isMainSleep : inferredMain.has(row),
        kind: row.kind,
        minutesAsleep: row.minutesAsleep,
        ...pickNumbers(row, ['minutesInBed', 'minutesAwake']),
        ...(Object.keys(stageMinutes).length > 0 ? { stageMinutes } : {}),
        source: row.source,
      };
    });
}

// ---------------------------------------------------------------------------
// Workouts
// ---------------------------------------------------------------------------

/** A run the app already shows from its own data: logged in the app or imported from Strava. */
export interface ExternalRun {
  source: 'app' | 'strava';
  startAt: Date;
  endAt: Date;
  distanceM?: number;
}

const positiveOrZero = (value: number | undefined | null): number => (isNumber(value) && value > 0 ? value : 0);

/**
 * Interval of an in-app `RunningSession`. Its `date` is the moment the user
 * tapped save — the END of the run — and `duration` is in minutes, so the run
 * started at `date − duration`. Comparing `date` with a watch's start time
 * would miss every run longer than the matching window.
 */
export function appRunInterval(run: { date: Date | string; durationMin?: number; distanceKm?: number }): ExternalRun {
  const end = toMs(run.date);
  const distanceM = positiveOrZero(run.distanceKm) * 1000;
  return {
    source: 'app',
    startAt: new Date(end - positiveOrZero(run.durationMin) * MINUTE_MS),
    endAt: new Date(end),
    ...(distanceM > 0 ? { distanceM } : {}),
  };
}

/** Interval of a `StravaActivity`: `date` is the start; elapsed time is wall-clock, moving time a fallback. */
export function stravaRunInterval(activity: {
  date: Date | string;
  elapsedTimeS?: number;
  movingTimeS?: number;
  distanceM?: number;
}): ExternalRun {
  const start = toMs(activity.date);
  const seconds = positiveOrZero(activity.elapsedTimeS) || positiveOrZero(activity.movingTimeS);
  const distanceM = positiveOrZero(activity.distanceM);
  return {
    source: 'strava',
    startAt: new Date(start),
    endAt: new Date(start + seconds * 1000),
    ...(distanceM > 0 ? { distanceM } : {}),
  };
}

interface WorkoutInterval {
  startAt: Date;
  endAt: Date;
  distanceM?: number;
}

function sameWorkoutSpan(
  aStart: number,
  aEnd: number,
  aDistance: number | undefined,
  bStart: number,
  bEnd: number,
  bDistance: number | undefined
): boolean {
  if (Number.isNaN(aStart) || Number.isNaN(bStart)) return false;
  const aStop = Math.max(aStart, aEnd);
  const bStop = Math.max(bStart, bEnd);
  // Close starts alone are not enough once both lengths are known: a ten-minute
  // warm-up followed by a strength session starts "close" but is two workouts.
  const touching = aStop === aStart || bStop === bStart || Math.min(aStop, bStop) > Math.max(aStart, bStart);
  const sameTime =
    (touching && Math.abs(aStart - bStart) <= SAME_START_WINDOW_MS) ||
    overlapShare(aStart, aStop, bStart, bStop) >= MIN_OVERLAP_SHARE;
  if (!sameTime) return false;
  // Distance can only veto: a workout without one (strength, a treadmill
  // without a footpod) is matched on time alone.
  const a = positiveOrZero(aDistance);
  const b = positiveOrZero(bDistance);
  if (a === 0 || b === 0) return true;
  return Math.abs(a - b) <= Math.max(DISTANCE_TOLERANCE_M, DISTANCE_TOLERANCE_SHARE * Math.max(a, b));
}

/** `true` when two recordings describe one workout (see the rules in the file header). */
export function isSameWorkout(a: WorkoutInterval, b: WorkoutInterval): boolean {
  return sameWorkoutSpan(toMs(a.startAt), toMs(a.endAt), a.distanceM, toMs(b.startAt), toMs(b.endAt), b.distanceM);
}

function workoutBeats(a: HealthWorkoutRow, b: HealthWorkoutRow): boolean {
  const bySource = SOURCE_RANK[a.source] - SOURCE_RANK[b.source];
  if (bySource !== 0) return bySource < 0;
  const byUpdate = compareInstants(a.sourceUpdatedAt, b.sourceUpdatedAt);
  if (byUpdate !== 0) return byUpdate > 0;
  if (a.durationS !== b.durationS) return a.durationS > b.durationS;
  if (a.sourceId !== b.sourceId) return a.sourceId < b.sourceId;
  return a.deviceKey < b.deviceKey;
}

/**
 * Synced workouts the app does not already show from its own data, newest
 * first. Health rows are clustered among themselves first (duplicates inside a
 * source and between Google and Health Connect), then every cluster with a
 * copy among `externalRuns` is dropped.
 */
export function resolveWorkouts(rows: HealthWorkoutRow[], externalRuns: ExternalRun[] = []): ResolvedWorkout[] {
  const sameSpan = (a: Span<{ distanceM?: number }>, b: Span<{ distanceM?: number }>) =>
    sameWorkoutSpan(a.start, a.end, a.row.distanceM, b.start, b.end, b.row.distanceM);

  const spans = toSpans(rows, row => positiveOrZero(row.durationS) * 1000);
  const clusters = clusterSpans(spans, sameSpan, span => Math.max(span.end, span.start + SAME_START_WINDOW_MS));
  const external = toSpans(externalRuns);

  const winners: Span<HealthWorkoutRow>[] = [];
  for (const cluster of clusters) {
    const hidden = cluster.some(
      span => HIDDEN_BY_RUN.has(span.row.activityType) && external.some(run => sameSpan(span, run))
    );
    if (hidden) continue;
    winners.push(cluster.reduce((best, span) => (workoutBeats(span.row, best.row) ? span : best)));
  }

  return winners
    .sort((a, b) => b.start - a.start || compareRowIdentity(a.row, b.row))
    .map(({ row }) => ({
      id: `${row.source}:${row.sourceId}`,
      date: row.date,
      startAt: toIso(row.startAt),
      endAt: toIso(row.endAt),
      activityType: row.activityType,
      ...(row.title ? { title: row.title } : {}),
      durationS: row.durationS,
      ...pickNumbers(row, ['distanceM', 'kcal', 'avgHr', 'steps', 'elevationGainM']),
      source: row.source,
    }));
}
