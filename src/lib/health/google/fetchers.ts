/**
 * Google Health API responses → rows, and the calls that fetch them.
 *
 * The parsers are pure and lenient: the API is new, parts of its contract are
 * unverified, and one malformed point must not cost the user a whole sync. A
 * point that cannot be read is skipped and counted, never thrown.
 *
 * Shapes the parsers rely on (verified against the v4 docs):
 *  - int64 values arrive as strings, doubles as numbers, durations as `"1800s"`,
 *  - proto3 JSON leaves out zero values and empty lists,
 *  - rollup points carry `civilStartTime.date`, daily points a `date`,
 *    sessions an `interval`, samples a `sampleTime`.
 *
 * Every fetcher reports `complete`: `false` means a page cap was hit, the
 * result is a part of the truth and the caller must not prune with it.
 *
 * Free of database and Next imports (`scripts/health-check.ts` imports it).
 */
import {
  addDays,
  civilToDateKey,
  dateKeyFromOffset,
  dateKeyInZone,
  dateKeyToCivil,
  isDateKey,
  parseGoogleDuration,
  parseInt64,
  splitDateRange,
} from '../civil';
import {
  GOOGLE_DATA_TYPES,
  VALUE_BOUNDS,
  type ActivityType,
  type BodySampleKind,
  type HealthBodySampleRow,
  type HealthRowKey,
  type HealthSleepRow,
  type HealthWorkoutRow,
  type SleepKind,
  type SleepStage,
  type StageMinutes,
} from '../types';
import { NO_PRUNE_SCOPE, type DailyFieldResult } from '../write-plan';
import { collectPages, GoogleHealthApiError, type GoogleHealthClient } from './client';

/** Rows as Google gives them; the caller adds the key columns (owner, source, device, connection). */
export type GoogleBodySample = Omit<HealthBodySampleRow, keyof HealthRowKey>;
export type GoogleSleep = Omit<HealthSleepRow, keyof HealthRowKey>;
export type GoogleWorkout = Omit<HealthWorkoutRow, keyof HealthRowKey>;

export type GoogleRollupType = 'steps' | 'distance' | 'active-energy-burned' | 'total-calories' | 'active-minutes';
export type GoogleDailyPointType = 'daily-resting-heart-rate' | 'daily-heart-rate-variability';

// ---------------------------------------------------------------------------
// Reading helpers
// ---------------------------------------------------------------------------

type Json = Record<string, unknown>;
type Bounds = readonly [number, number];

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;
/** No place on Earth is further from UTC than this; a larger offset is noise. */
const MAX_OFFSET_MIN = 18 * 60;
const MAX_SOURCE_ID_LENGTH = 512;
const MAX_RAW_TYPE_LENGTH = 80;
const MAX_TITLE_LENGTH = 120;
/** Not in `VALUE_BOUNDS` (Health Connect uploads no climb): metres gained in one workout. */
const ELEVATION_GAIN_BOUNDS: Bounds = [0, 30_000];
const RFC3339_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/;

function asRecord(value: unknown): Json | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Json) : undefined;
}

const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

const within = (value: number, [min, max]: Bounds): boolean => value >= min && value <= max;

/** An optional metric: a value outside its bounds is dropped, the row stays. */
const bounded = (value: number | undefined, bounds: Bounds): number | undefined =>
  value !== undefined && within(value, bounds) ? value : undefined;

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/** Drops `undefined` members, so a row never `$set`s a field to null. */
function defined<T extends object>(row: T): T {
  const result = { ...row };
  for (const key of Object.keys(result) as Array<keyof T>) {
    if (result[key] === undefined) delete result[key];
  }
  return result;
}

/** An RFC 3339 timestamp as the API prints it (`Z`, up to nine fraction digits). */
function parseInstant(value: unknown): Date | undefined {
  if (typeof value !== 'string' || !RFC3339_RE.test(value)) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

/** Date key of a Google `Date` message found somewhere in a response. */
function dateKeyOf(value: unknown): string | undefined {
  return civilToDateKey(asRecord(value) as { year?: number; month?: number; day?: number } | undefined);
}

/** A `utcOffset` duration (`"3600s"`) in minutes. */
function offsetMinutes(value: unknown): number | undefined {
  const seconds = parseGoogleDuration(value);
  if (seconds === undefined) return undefined;
  const minutes = Math.round(seconds / 60);
  return Math.abs(minutes) <= MAX_OFFSET_MIN ? minutes : undefined;
}

/**
 * Civil day of an instant: the day Google printed, else the one its offset
 * gives, else the day in the app's default zone — a slightly wrong day is
 * better than a lost reading.
 */
function civilDay(civilDate: unknown, instant: Date, offsetMin: number | undefined): string {
  return (
    dateKeyOf(civilDate) ?? (offsetMin === undefined ? dateKeyInZone(instant) : dateKeyFromOffset(instant, offsetMin))
  );
}

/** `dataPointName` (reconcile) or `name` (list): the id a row is upserted on. */
function pointName(point: Json): string | undefined {
  for (const name of [point.dataPointName, point.name]) {
    if (typeof name === 'string' && name !== '' && name.length <= MAX_SOURCE_ID_LENGTH) return name;
  }
  return undefined;
}

const NO_DATA: unique symbol = Symbol('no data');

/**
 * Reads every point of a list. `read` answers with a row, with `NO_DATA` for
 * a point that is fine but holds nothing for us, or with `undefined` (or an
 * exception) for a malformed one — which is counted and left out.
 */
function mapPoints<T>(
  points: unknown,
  read: (point: Json) => T | typeof NO_DATA | undefined
): { rows: T[]; skipped: number } {
  const rows: T[] = [];
  let skipped = 0;
  for (const entry of asArray(points)) {
    let row: T | typeof NO_DATA | undefined;
    try {
      const point = asRecord(entry);
      row = point ? read(point) : undefined;
    } catch {
      row = undefined;
    }
    if (row === NO_DATA) continue;
    if (row === undefined) skipped += 1;
    else rows.push(row);
  }
  return { rows, skipped };
}

function toValues(rows: Array<{ date: string; value: number }>): Record<string, number> {
  const values: Record<string, number> = {};
  for (const row of rows) values[row.date] = row.value;
  return values;
}

// ---------------------------------------------------------------------------
// Daily rollups: steps, distance, calories, active minutes
// ---------------------------------------------------------------------------

const ROLLUP_SPECS: Record<GoogleRollupType, { key: string; bounds: Bounds }> = {
  steps: { key: 'steps', bounds: VALUE_BOUNDS.steps },
  distance: { key: 'distance', bounds: VALUE_BOUNDS.distanceM },
  'active-energy-burned': { key: 'activeEnergyBurned', bounds: VALUE_BOUNDS.kcal },
  'total-calories': { key: 'totalCalories', bounds: VALUE_BOUNDS.kcal },
  'active-minutes': { key: 'activeMinutes', bounds: VALUE_BOUNDS.activeMinutes },
};

/**
 * A sum field of a rollup value. Left out, it is a measured zero: the value
 * object is there, so the watch was worn, and proto3 does not print zeros.
 */
const sumOf = (value: unknown): number | undefined => (value === undefined || value === null ? 0 : parseInt64(value));

function rollupValue(type: GoogleRollupType, payload: Json): number | undefined {
  switch (type) {
    case 'steps':
      return sumOf(payload.countSum);
    case 'distance': {
      const millimetres = sumOf(payload.millimetersSum);
      return millimetres === undefined ? undefined : millimetres / 1000;
    }
    case 'total-calories':
    case 'active-energy-burned':
      return sumOf(payload.kcalSum);
    case 'active-minutes': {
      const levels = payload.activeMinutesRollupByActivityLevel;
      if (levels === undefined || levels === null) return 0;
      if (!Array.isArray(levels)) return undefined;
      // "Active minutes" the way Fitbit counted them: moderate plus vigorous, light left out.
      let total = 0;
      for (const entry of levels) {
        const level = asRecord(entry);
        if (!level) return undefined;
        if (level.activityLevel !== 'MODERATE' && level.activityLevel !== 'VIGOROUS') continue;
        const minutes = sumOf(level.activeMinutesSum);
        if (minutes === undefined) return undefined;
        total += minutes;
      }
      return total;
    }
  }
}

/**
 * Values of a `dailyRollUp` response, keyed by `civilStartTime.date`.
 *  - a point WITHOUT the type's value object means "no data" and is left out
 *    (a missing day must stay missing, it is not a zero),
 *  - a value object without its sum field is a measured zero,
 *  - an unreadable date or sum and a value outside `VALUE_BOUNDS` are skipped.
 */
export function parseRollupPoints(
  type: GoogleRollupType,
  response: unknown
): { values: Record<string, number>; skipped: number } {
  const spec = ROLLUP_SPECS[type];
  const { rows, skipped } = mapPoints(asRecord(response)?.rollupDataPoints, point => {
    const raw = point[spec.key];
    if (raw === undefined || raw === null) return NO_DATA;
    const payload = asRecord(raw);
    const date = dateKeyOf(asRecord(point.civilStartTime)?.date);
    const value = payload ? rollupValue(type, payload) : undefined;
    if (!date || value === undefined || !within(value, spec.bounds)) return undefined;
    return { date, value };
  });
  return { values: toValues(rows), skipped };
}

// ---------------------------------------------------------------------------
// Daily points: resting heart rate, heart rate variability
// ---------------------------------------------------------------------------

const DAILY_POINT_SPECS: Record<
  GoogleDailyPointType,
  { key: string; valueKey: string; bounds: Bounds; filterPrefix: string; valueOptional: boolean }
> = {
  'daily-resting-heart-rate': {
    key: 'dailyRestingHeartRate',
    valueKey: 'beatsPerMinute',
    bounds: VALUE_BOUNDS.restingHr,
    filterPrefix: 'daily_resting_heart_rate',
    valueOptional: false,
  },
  'daily-heart-rate-variability': {
    key: 'dailyHeartRateVariability',
    valueKey: 'averageHeartRateVariabilityMilliseconds',
    bounds: VALUE_BOUNDS.hrvMs,
    filterPrefix: 'daily_heart_rate_variability',
    // A daily HRV point may hold other metrics only (entropy, deep-sleep RMSSD); that is not an error.
    valueOptional: true,
  },
};

/**
 * Values of a list or reconcile response of a daily type, keyed by the
 * payload's own `date`. Reconcile wraps a point as `{ dataPointName, <payload> }`.
 */
export function parseDailyPoints(
  type: GoogleDailyPointType,
  response: unknown
): { values: Record<string, number>; skipped: number } {
  const spec = DAILY_POINT_SPECS[type];
  const { rows, skipped } = mapPoints(asRecord(response)?.dataPoints, point => {
    const payload = asRecord(point[spec.key]);
    if (!payload) return undefined;
    const date = dateKeyOf(payload.date);
    const raw = payload[spec.valueKey];
    if (date && spec.valueOptional && (raw === undefined || raw === null)) return NO_DATA;
    const value = parseInt64(raw);
    if (!date || value === undefined || !within(value, spec.bounds)) return undefined;
    return { date, value };
  });
  return { values: toValues(rows), skipped };
}

// ---------------------------------------------------------------------------
// Body samples: weight, body fat
// ---------------------------------------------------------------------------

/**
 * Rows of a weight or body-fat list response (`{ name, dataSource, weight | bodyFat }`).
 * Weight comes in grams and is stored in kilograms; a point without a `name`
 * is keyed on its timestamp, which is as stable as a name within one type.
 */
export function parseBodySamples(
  kind: BodySampleKind,
  response: unknown
): { rows: GoogleBodySample[]; skipped: number } {
  const weight = kind === 'weight';
  return mapPoints<GoogleBodySample>(asRecord(response)?.dataPoints, point => {
    const payload = asRecord(point[weight ? 'weight' : 'bodyFat']);
    const sampleTime = asRecord(payload?.sampleTime);
    const at = parseInstant(sampleTime?.physicalTime);
    const raw = parseInt64(weight ? payload?.weightGrams : payload?.percentage);
    if (!sampleTime || !at || raw === undefined) return undefined;

    const value = weight ? round(raw / 1000, 2) : round(raw, 1);
    if (!within(value, weight ? VALUE_BOUNDS.weightKg : VALUE_BOUNDS.bodyFatPercent)) return undefined;

    const offsetMin = offsetMinutes(sampleTime.utcOffset);
    return defined({
      kind,
      sourceId: pointName(point) ?? `t:${String(sampleTime.physicalTime)}`,
      at,
      offsetMin,
      date: civilDay(asRecord(sampleTime.civilTime)?.date, at, offsetMin),
      value,
    });
  });
}

// ---------------------------------------------------------------------------
// Sessions: sleep, exercise
// ---------------------------------------------------------------------------

function parseInterval(value: unknown): { raw: Json; startAt: Date; endAt: Date } | undefined {
  const raw = asRecord(value);
  const startAt = parseInstant(raw?.startTime);
  const endAt = parseInstant(raw?.endTime);
  return raw && startAt && endAt ? { raw, startAt, endAt } : undefined;
}

const SLEEP_KINDS: ReadonlyMap<unknown, SleepKind> = new Map([
  ['STAGES', 'stages'],
  ['CLASSIC', 'classic'],
]);

/** The phases that are kept. `ASLEEP` and `RESTLESS` of a classic log are not phases. */
const SLEEP_STAGE_NAMES: ReadonlyMap<unknown, SleepStage> = new Map([
  ['AWAKE', 'awake'],
  ['LIGHT', 'light'],
  ['DEEP', 'deep'],
  ['REM', 'rem'],
]);

/** Minutes per phase from `summary.stagesSummary`; the phase timeline itself is deliberately not read. */
function stageMinutesOf(summary: Json): StageMinutes | undefined {
  const minutes: StageMinutes = {};
  for (const entry of asArray(summary.stagesSummary)) {
    const stage = asRecord(entry);
    const name = SLEEP_STAGE_NAMES.get(stage?.type);
    if (!stage || !name) continue;
    // proto3 again: a phase of zero minutes has no `minutes` field.
    const value = stage.minutes === undefined ? 0 : parseInt64(stage.minutes);
    if (value === undefined || !within(value, [0, VALUE_BOUNDS.sleepMinutes[1]])) continue;
    minutes[name] = (minutes[name] ?? 0) + value;
  }
  return Object.keys(minutes).length > 0 ? minutes : undefined;
}

/**
 * Rows of a sleep reconcile response (`{ dataPointName, sleep }`).
 *  - the session belongs to the civil day it ENDS on (the day of waking up),
 *  - minutes come from the server-made `summary`; without a usable one the
 *    session length stands in for both "asleep" and "in bed" and no phases
 *    are reported,
 *  - `isMainSleep` is set only when Google said so: `mainSleep`, or `nap` for
 *    a session that is explicitly not the main one. Otherwise it is left to
 *    the read side to decide.
 */
export function parseSleep(response: unknown): { rows: GoogleSleep[]; skipped: number } {
  return mapPoints<GoogleSleep>(asRecord(response)?.dataPoints, point => {
    const sleep = asRecord(point.sleep);
    const interval = parseInterval(sleep?.interval);
    const sourceId = pointName(point);
    if (!sleep || !interval || !sourceId) return undefined;
    const { startAt, endAt } = interval;

    const lengthMin = Math.round((endAt.getTime() - startAt.getTime()) / MINUTE_MS);
    if (!within(lengthMin, VALUE_BOUNDS.sleepMinutes)) return undefined;

    const summary = asRecord(sleep.summary);
    const asleep = summary ? parseInt64(summary.minutesAsleep) : undefined;
    const minutesAsleep = asleep ?? lengthMin;
    if (!within(minutesAsleep, VALUE_BOUNDS.sleepMinutes)) return undefined;

    const fromSummary = summary !== undefined && asleep !== undefined;
    const metadata = asRecord(sleep.metadata);
    const isMainSleep =
      typeof metadata?.mainSleep === 'boolean' ? metadata.mainSleep : metadata?.nap === true ? false : undefined;

    return defined({
      sourceId,
      startAt,
      endAt,
      date: civilDay(asRecord(interval.raw.civilEndTime)?.date, endAt, offsetMinutes(interval.raw.endUtcOffset)),
      isMainSleep,
      kind: SLEEP_KINDS.get(sleep.type) ?? 'unknown',
      minutesAsleep,
      minutesInBed: fromSummary
        ? bounded(parseInt64(summary.minutesInSleepPeriod), VALUE_BOUNDS.sleepMinutes)
        : lengthMin,
      // Within a summary a missing counter is a zero the API did not print.
      minutesAwake: fromSummary
        ? bounded(summary.minutesAwake === undefined ? 0 : parseInt64(summary.minutesAwake), [
            0,
            VALUE_BOUNDS.sleepMinutes[1],
          ])
        : undefined,
      stageMinutes: fromSummary ? stageMinutesOf(summary) : undefined,
      sourceUpdatedAt: parseInstant(sleep.updateTime),
    });
  });
}

const RUN_TYPES: ReadonlySet<string> = new Set(['RUNNING', 'TREADMILL', 'TRAIL_RUN', 'INCLINE_RUN']);
const WALK_TYPES: ReadonlySet<string> = new Set([
  'WALKING',
  'POWER_WALKING',
  'NORDIC_WALKING',
  'TREADMILL_WALK',
  'INCLINE_WALK',
  'STROLLER_WALK',
  'WALK_WITH_WEIGHTS',
]);
const RIDE_TYPES: ReadonlySet<string> = new Set([
  'BIKING',
  'OUTDOOR_BIKE',
  'MOUNTAIN_BIKE',
  'STATIONARY_BIKE',
  'SPINNING',
  'ELECTRIC_BIKE',
  'ASSAULT_BIKE',
  'HAND_CYCLING',
]);
const STRENGTH_MARKS = ['WEIGHT', 'STRENGTH', 'WORKOUT', 'CROSSFIT'];

/**
 * Our activity type of a Google `exerciseType`. The enum grows ("values may be
 * added"), so the exact lists come first (which is what keeps
 * `WALK_WITH_WEIGHTS` a walk), then name fragments, and anything unknown is
 * `other`.
 */
function activityTypeOf(exerciseType: string | undefined): ActivityType {
  if (!exerciseType) return 'other';
  const type = exerciseType.toUpperCase();
  if (RUN_TYPES.has(type)) return 'run';
  if (WALK_TYPES.has(type)) return 'walk';
  if (type === 'HIKING') return 'hike';
  if (RIDE_TYPES.has(type)) return 'ride';
  if (type.includes('SWIM')) return 'swim';
  if (STRENGTH_MARKS.some(mark => type.includes(mark))) return 'strength';
  return 'other';
}

/**
 * Rows of an exercise reconcile response (`{ dataPointName, exercise }`). The
 * workout belongs to the civil day it STARTS on. `durationS` is the active
 * time (pauses excluded) and never longer than the session; metrics outside
 * their bounds are dropped one by one, the workout itself stays.
 */
export function parseExercise(response: unknown): { rows: GoogleWorkout[]; skipped: number } {
  return mapPoints<GoogleWorkout>(asRecord(response)?.dataPoints, point => {
    const exercise = asRecord(point.exercise);
    const interval = parseInterval(exercise?.interval);
    const sourceId = pointName(point);
    if (!exercise || !interval || !sourceId) return undefined;
    const { startAt, endAt } = interval;

    const lengthS = Math.round((endAt.getTime() - startAt.getTime()) / 1000);
    if (!within(lengthS, VALUE_BOUNDS.workoutSeconds)) return undefined;
    const activeS = Math.round(parseGoogleDuration(exercise.activeDuration) ?? 0);
    const durationS = activeS >= VALUE_BOUNDS.workoutSeconds[0] ? Math.min(activeS, lengthS) : lengthS;

    const rawType =
      typeof exercise.exerciseType === 'string' && exercise.exerciseType !== '' ? exercise.exerciseType : undefined;
    const title = typeof exercise.displayName === 'string' ? exercise.displayName.trim() : '';
    const metrics = asRecord(exercise.metricsSummary) ?? {};
    const metres = (value: unknown): number | undefined => {
      const millimetres = parseInt64(value);
      return millimetres === undefined ? undefined : millimetres / 1000;
    };

    return defined({
      sourceId,
      activityType: activityTypeOf(rawType),
      rawType: rawType?.slice(0, MAX_RAW_TYPE_LENGTH),
      title: title.slice(0, MAX_TITLE_LENGTH) || undefined,
      startAt,
      endAt,
      date: civilDay(asRecord(interval.raw.civilStartTime)?.date, startAt, offsetMinutes(interval.raw.startUtcOffset)),
      durationS,
      distanceM: bounded(metres(metrics.distanceMillimeters), VALUE_BOUNDS.distanceM),
      kcal: bounded(parseInt64(metrics.caloriesKcal), VALUE_BOUNDS.kcal),
      avgHr: bounded(parseInt64(metrics.averageHeartRateBeatsPerMinute), VALUE_BOUNDS.avgHr),
      steps: bounded(parseInt64(metrics.steps), VALUE_BOUNDS.steps),
      elevationGainM: bounded(metres(metrics.elevationGainMillimeters), ELEVATION_GAIN_BOUNDS),
      sourceUpdatedAt: parseInstant(exercise.updateTime),
    });
  });
}

// ---------------------------------------------------------------------------
// Fetchers
// ---------------------------------------------------------------------------
// Filters use `>=` and `<` only, joined with AND, on snake_case names, and
// never mix physical and civil bounds — everything else is a 400.

const ALL_SOURCES = 'users/me/dataSourceFamilies/all-sources';

const dataPointsPath = (type: string, verb?: 'dailyRollUp' | 'reconcile'): string =>
  `/users/me/dataTypes/${type}/dataPoints${verb ? `:${verb}` : ''}`;

const utcDateKey = (date: Date): string => date.toISOString().slice(0, 10);

const inWindow = (instant: Date, start: Date, endExclusive?: Date): boolean =>
  instant.getTime() >= start.getTime() && (endExclusive === undefined || instant.getTime() < endExclusive.getTime());

/** `field >= "start"`, plus `AND field < "end"` for a window closed on both sides. */
function boundsFilter(field: string, start: string, endExclusive?: string): string {
  const lower = `${field} >= "${start}"`;
  return endExclusive === undefined ? lower : `${lower} AND ${field} < "${endExclusive}"`;
}

function requireDateKeys(...keys: Array<string | undefined>): void {
  if (keys.some(key => key !== undefined && !isDateKey(key))) throw new RangeError('Invalid date range');
}

/**
 * Day totals of one type over `[from, toExclusive)`, read with `dailyRollUp`
 * in chunks no longer than the type allows (14 or 90 days).
 *
 * `result.scope` is what was really read completely, which is all the caller
 * may prune: `NO_PRUNE_SCOPE` after a page cap (the values read so far are
 * still returned, so they get written), and a shorter range when the end had
 * to be pulled in. Whether Google accepts a range end in the future is
 * unverified, so a chunk refused as an invalid request whose end lies beyond
 * tomorrow (UTC) is tried once more with the end clipped to tomorrow.
 */
export async function fetchDailyRollup(
  client: GoogleHealthClient,
  type: GoogleRollupType,
  range: { from: string; toExclusive: string },
  opts: { todayUtc?: string } = {}
): Promise<{ result: DailyFieldResult; complete: boolean; skipped: number }> {
  requireDateKeys(range.from, range.toExclusive);
  const { field, maxRangeDays } = GOOGLE_DATA_TYPES[type];
  const latestEnd = addDays(isDateKey(opts.todayUtc) ? opts.todayUtc : utcDateKey(new Date()), 1);
  const path = dataPointsPath(type, 'dailyRollUp');
  const midnight = { hours: 0, minutes: 0, seconds: 0, nanos: 0 };

  // No `pageSize`: the default is the largest the type accepts, and a larger one is refused.
  const readChunk = (from: string, toExclusive: string) =>
    collectPages(
      client,
      'post',
      path,
      {
        range: {
          start: { date: dateKeyToCivil(from), time: midnight },
          end: { date: dateKeyToCivil(toExclusive), time: midnight },
        },
        windowSizeDays: 1,
        dataSourceFamily: ALL_SOURCES,
      },
      'rollupDataPoints'
    );

  const values: Record<string, number> = {};
  let skipped = 0;
  let complete = true;
  let fetchedTo = range.from;

  for (const chunk of splitDateRange(range.from, range.toExclusive, maxRangeDays)) {
    let { toExclusive } = chunk;
    let pages: Awaited<ReturnType<typeof readChunk>>;
    try {
      pages = await readChunk(chunk.from, toExclusive);
    } catch (error) {
      const refused = error instanceof GoogleHealthApiError && error.code === 'invalid_request';
      if (!refused || toExclusive <= latestEnd) throw error;
      toExclusive = latestEnd;
      // The whole chunk lies in the future: there is nothing to read in it.
      if (toExclusive <= chunk.from) break;
      pages = await readChunk(chunk.from, toExclusive);
    }

    const parsed = parseRollupPoints(type, { rollupDataPoints: pages.items });
    skipped += parsed.skipped;
    for (const [date, value] of Object.entries(parsed.values)) {
      // A day nobody asked for would be written but could never be pruned again.
      if (date >= chunk.from && date < toExclusive) values[date] = value;
      else skipped += 1;
    }

    if (!pages.complete) {
      complete = false;
      break;
    }
    fetchedTo = toExclusive;
    // Clipped: the chunks after this one are in the future as well.
    if (toExclusive !== chunk.toExclusive) break;
  }

  return {
    result: { field, values, scope: complete ? { from: range.from, toExclusive: fetchedTo } : NO_PRUNE_SCOPE },
    complete,
    skipped,
  };
}

/**
 * Resting heart rate or HRV, one value per civil day from `range.from` on
 * (`reconcile`, filtered on the payload's `date`). `result.scope` mirrors the
 * range, so an open-ended read prunes open-endedly.
 */
export async function fetchDailyPoints(
  client: GoogleHealthClient,
  type: GoogleDailyPointType,
  range: { from: string; toExclusive?: string }
): Promise<{ result: DailyFieldResult; complete: boolean; skipped: number }> {
  requireDateKeys(range.from, range.toExclusive);
  const { from, toExclusive } = range;
  const { field } = GOOGLE_DATA_TYPES[type];
  const scope: DailyFieldResult['scope'] = toExclusive === undefined ? { from } : { from, toExclusive };
  // An empty range: nothing to ask for, and a scope that covers no day.
  if (toExclusive !== undefined && from >= toExclusive) {
    return { result: { field, values: {}, scope }, complete: true, skipped: 0 };
  }

  const pages = await collectPages(
    client,
    'get',
    dataPointsPath(type, 'reconcile'),
    { pageSize: 1000, filter: boundsFilter(`${DAILY_POINT_SPECS[type].filterPrefix}.date`, from, toExclusive) },
    'dataPoints'
  );

  const parsed = parseDailyPoints(type, { dataPoints: pages.items });
  const values: Record<string, number> = {};
  let skipped = parsed.skipped;
  for (const [date, value] of Object.entries(parsed.values)) {
    if (date >= from && (toExclusive === undefined || date < toExclusive)) values[date] = value;
    else skipped += 1;
  }

  return {
    result: { field, values, scope: pages.complete ? scope : NO_PRUNE_SCOPE },
    complete: pages.complete,
    skipped,
  };
}

/**
 * Weigh-ins or body-fat readings taken in `[start, endExclusive)` (`list`,
 * filtered on the physical sample time). The caller prunes on `at >= start`.
 */
export async function fetchBodySamples(
  client: GoogleHealthClient,
  kind: BodySampleKind,
  start: Date,
  endExclusive?: Date
): Promise<{ rows: GoogleBodySample[]; complete: boolean; skipped: number }> {
  // The kind is already the snake_case name the filter wants: `weight`, `body_fat`.
  const filter = boundsFilter(`${kind}.sample_time.physical_time`, start.toISOString(), endExclusive?.toISOString());
  const pages = await collectPages(
    client,
    'get',
    dataPointsPath(kind === 'weight' ? 'weight' : 'body-fat'),
    { pageSize: 10000, filter },
    'dataPoints'
  );

  const parsed = parseBodySamples(kind, { dataPoints: pages.items });
  const rows = parsed.rows.filter(row => inWindow(row.at, start, endExclusive));
  return { rows, complete: pages.complete, skipped: parsed.skipped + (parsed.rows.length - rows.length) };
}

/**
 * Sleep sessions that ENDED in `[start, endExclusive)` (`reconcile`: `list`
 * returns overlapping copies of one night). End time is the only physical
 * field sleep can be filtered on; the caller prunes on `endAt >= start`.
 */
export async function fetchSleep(
  client: GoogleHealthClient,
  start: Date,
  endExclusive?: Date
): Promise<{ rows: GoogleSleep[]; complete: boolean; skipped: number }> {
  const filter = boundsFilter('sleep.interval.end_time', start.toISOString(), endExclusive?.toISOString());
  const pages = await collectPages(
    client,
    'get',
    dataPointsPath('sleep', 'reconcile'),
    { pageSize: 25, filter },
    'dataPoints'
  );

  const parsed = parseSleep({ dataPoints: pages.items });
  const rows = parsed.rows.filter(row => inWindow(row.endAt, start, endExclusive));
  return { rows, complete: pages.complete, skipped: parsed.skipped + (parsed.rows.length - rows.length) };
}

/** Civil time runs at most this far ahead of UTC (UTC+14). */
const MAX_CIVIL_LEAD_MS = 14 * 60 * 60_000;

/**
 * Workouts that STARTED in `[start, endExclusive)`. Exercise can only be
 * filtered on the civil start time, a wall-clock time without a zone, so the
 * filter is cast wider than the window and the rows are cut back to it here —
 * the caller prunes on `startAt >= start` and must see exactly that window.
 *
 * Lower bound: the UTC day of `start` minus one day (civil time is at most 12
 * hours behind UTC). Upper bound: the day after the latest civil day a
 * workout starting before `endExclusive` can carry (civil time is at most 14
 * hours ahead) — one day after the UTC day of `endExclusive` when that is a
 * UTC midnight, as the sync windows are.
 */
export async function fetchExercise(
  client: GoogleHealthClient,
  start: Date,
  endExclusive?: Date
): Promise<{ rows: GoogleWorkout[]; complete: boolean; skipped: number }> {
  const filter = boundsFilter(
    'exercise.interval.civil_start_time',
    utcDateKey(new Date(start.getTime() - DAY_MS)),
    endExclusive && utcDateKey(new Date(endExclusive.getTime() + MAX_CIVIL_LEAD_MS + DAY_MS))
  );
  const pages = await collectPages(
    client,
    'get',
    dataPointsPath('exercise', 'reconcile'),
    { pageSize: 25, filter },
    'dataPoints'
  );

  // Rows outside the window are expected here (the filter's margin), not malformed: they are not counted.
  const parsed = parseExercise({ dataPoints: pages.items });
  const rows = parsed.rows.filter(row => inWindow(row.startAt, start, endExclusive));
  return { rows, complete: pages.complete, skipped: parsed.skipped };
}
