/**
 * Validation and normalisation of what clients send to `/api/health/*`: the
 * Health Connect upload (`POST /api/health/ingest`) and the date-range query
 * of the read routes.
 *
 * The upload is checked in two layers on purpose:
 *  - the ENVELOPE is strict — an unknown key in it, in `window` or beside a
 *    section's list (`ownerId`, say), or a bad window, fails the whole
 *    request, because it means the client and the server disagree about the
 *    protocol;
 *  - the ITEMS are judged one by one — a single implausible reading must not
 *    cost the user a month of good ones. Bad items (an unknown key, a value
 *    out of bounds, a day outside the window) are left out and counted in
 *    `rejected`, and a section with rejections is not allowed to prune (the
 *    caller's job), since the server no longer knows what the phone really has.
 *
 * Nothing here ever reads an owner from the body: `normalizeIngest` builds
 * every row field by field around the key the route derived from the session
 * token, so no parsed value can stand in for an owner, source or device.
 *
 * Pure module: zod and `./types` / `./civil` only.
 */
import { z } from 'zod';
import {
  ACTIVITY_TYPES,
  BODY_SAMPLE_KINDS,
  INGEST_LIMITS,
  SLEEP_STAGES,
  VALUE_BOUNDS,
  type DailyField,
  type HealthBodySampleRow,
  type HealthDailyRow,
  type HealthRowKey,
  type HealthSleepRow,
  type HealthWorkoutRow,
  type SleepKind,
  type SleepStage,
  type StageMinutes,
} from './types';
import { addDays, dateKeyFromOffset, dateKeyInZone, diffDays, isDateKey, isValidTimeZone } from './civil';

const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;
/** Phone clocks drift and time zones differ; nothing legitimate is further ahead than a day. */
const MAX_FUTURE_MS = DAY_MS;
/** UTC offsets run from −12:00 to +14:00; `java.time.ZoneOffset` allows ±18:00. */
const MAX_OFFSET_MIN = 18 * 60;
const MAX_ISSUES = 20;
/** Key names are the client's own text; only plain identifiers are echoed in an issue. */
const SAFE_KEY_RE = /^[A-Za-z_][A-Za-z0-9_]{0,39}$/;

// ---------------------------------------------------------------------------
// Building blocks
// ---------------------------------------------------------------------------

const dateKeySchema = z.string().refine(isDateKey, 'Invalid date');

/** ISO 8601 instant with `Z` or an offset, parsed to a `Date`. */
const instantSchema = z.iso
  .datetime({ offset: true })
  .transform(value => new Date(value))
  .refine(date => !Number.isNaN(date.getTime()), 'Invalid timestamp');

const bounded = ([min, max]: readonly [number, number]) => z.number().min(min).max(max);
const boundedInt = ([min, max]: readonly [number, number]) => z.int().min(min).max(max);

const idSchema = z.string().min(1).max(200);
/** Package name of the app that wrote the record; accepted for diagnostics, never stored. */
const originSchema = z.string().max(200);
const offsetSchema = z.int().min(-MAX_OFFSET_MIN).max(MAX_OFFSET_MIN);

// ---------------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------------

/** Daily fields a phone can report — Health Connect has no "active minutes". */
const INGEST_DAILY_FIELDS = [
  'steps',
  'distanceM',
  'totalKcal',
  'activeKcal',
  'restingHr',
  'hrvMs',
] as const satisfies readonly DailyField[];

const dailyRowSchema = z
  .strictObject({
    date: dateKeySchema,
    steps: boundedInt(VALUE_BOUNDS.steps).optional(),
    distanceM: bounded(VALUE_BOUNDS.distanceM).optional(),
    totalKcal: bounded(VALUE_BOUNDS.kcal).optional(),
    activeKcal: bounded(VALUE_BOUNDS.kcal).optional(),
    restingHr: bounded(VALUE_BOUNDS.restingHr).optional(),
    hrvMs: bounded(VALUE_BOUNDS.hrvMs).optional(),
  })
  .refine(row => INGEST_DAILY_FIELDS.some(field => row[field] !== undefined), 'No value');

export const INGEST_SLEEP_STAGE_TYPES = ['awake', 'light', 'deep', 'rem', 'asleep', 'out_of_bed', 'unknown'] as const;
export type IngestSleepStageType = (typeof INGEST_SLEEP_STAGE_TYPES)[number];

const sleepStageSchema = z
  .strictObject({
    type: z.enum(INGEST_SLEEP_STAGE_TYPES),
    startAt: instantSchema,
    endAt: instantSchema,
  })
  .refine(stage => stage.endAt.getTime() >= stage.startAt.getTime(), 'Stage ends before it starts');

const sleepSessionSchema = z
  .strictObject({
    id: idSchema,
    origin: originSchema.optional(),
    startAt: instantSchema,
    endAt: instantSchema,
    endOffsetMin: offsetSchema.optional(),
    lastModifiedAt: instantSchema.optional(),
    stages: z.array(sleepStageSchema).max(INGEST_LIMITS.maxSleepStages).optional(),
  })
  .refine(session => {
    const minutes = (session.endAt.getTime() - session.startAt.getTime()) / MINUTE_MS;
    return minutes >= VALUE_BOUNDS.sleepMinutes[0] && minutes <= VALUE_BOUNDS.sleepMinutes[1];
  }, 'Sleep length out of bounds');

const workoutSchema = z
  .strictObject({
    id: idSchema,
    origin: originSchema.optional(),
    type: z.enum(ACTIVITY_TYPES),
    rawType: z.string().max(80).optional(),
    title: z.string().max(120).optional(),
    startAt: instantSchema,
    endAt: instantSchema,
    startOffsetMin: offsetSchema.optional(),
    durationS: bounded(VALUE_BOUNDS.workoutSeconds).optional(),
    distanceM: bounded(VALUE_BOUNDS.distanceM).optional(),
    kcal: bounded(VALUE_BOUNDS.kcal).optional(),
    steps: boundedInt(VALUE_BOUNDS.steps).optional(),
    lastModifiedAt: instantSchema.optional(),
  })
  .refine(workout => {
    const seconds = (workout.endAt.getTime() - workout.startAt.getTime()) / 1000;
    return seconds >= VALUE_BOUNDS.workoutSeconds[0] && seconds <= VALUE_BOUNDS.workoutSeconds[1];
  }, 'Workout length out of bounds');

const bodySampleSchema = z
  .strictObject({
    id: idSchema,
    origin: originSchema.optional(),
    kind: z.enum(BODY_SAMPLE_KINDS),
    at: instantSchema,
    offsetMin: offsetSchema.optional(),
    value: z.number(),
    lastModifiedAt: instantSchema.optional(),
  })
  .refine(sample => {
    const [min, max] = sample.kind === 'weight' ? VALUE_BOUNDS.weightKg : VALUE_BOUNDS.bodyFatPercent;
    return sample.value >= min && sample.value <= max;
  }, 'Value out of bounds');

export type IngestDailyRow = z.output<typeof dailyRowSchema>;
export type IngestSleepSession = z.output<typeof sleepSessionSchema>;
export type IngestWorkout = z.output<typeof workoutSchema>;
export type IngestBodySample = z.output<typeof bodySampleSchema>;

// ---------------------------------------------------------------------------
// Envelope
// ---------------------------------------------------------------------------

const windowSchema = z.strictObject({ from: dateKeySchema, to: dateKeySchema });

const envelopeSchema = z.strictObject({
  schemaVersion: z.literal(1),
  timeZone: z.string().max(64).refine(isValidTimeZone, 'Unknown time zone'),
  installId: z.string().min(8).max(128),
  model: z.string().max(80).optional(),
  sdkInt: z.int().min(1).max(10_000).optional(),
  grantedPermissions: z.array(z.string().max(120)).max(40),
  readAt: instantSchema,
  window: windowSchema,
  daily: z
    .strictObject({ complete: z.boolean(), rows: z.array(z.unknown()).max(INGEST_LIMITS.maxDailyRows) })
    .optional(),
  sleep: z
    .strictObject({ complete: z.boolean(), sessions: z.array(z.unknown()).max(INGEST_LIMITS.maxSleepSessions) })
    .optional(),
  workouts: z
    .strictObject({ complete: z.boolean(), sessions: z.array(z.unknown()).max(INGEST_LIMITS.maxWorkouts) })
    .optional(),
  body: z
    .strictObject({ complete: z.boolean(), samples: z.array(z.unknown()).max(INGEST_LIMITS.maxBodySamples) })
    .optional(),
});

/** The upload without its sections. `window` is inclusive on both ends, in `timeZone`. */
export interface IngestEnvelope {
  schemaVersion: 1;
  timeZone: string;
  installId: string;
  model?: string;
  sdkInt?: number;
  grantedPermissions: string[];
  readAt: Date;
  window: { from: string; to: string };
}

export interface IngestSections {
  daily?: { complete: boolean; rows: IngestDailyRow[]; rejected: number };
  sleep?: { complete: boolean; sessions: IngestSleepSession[]; rejected: number };
  workouts?: { complete: boolean; sessions: IngestWorkout[]; rejected: number };
  body?: { complete: boolean; samples: IngestBodySample[]; rejected: number };
}

export interface ParsedIngest {
  ok: true;
  envelope: IngestEnvelope;
  sections: IngestSections;
}

export type IngestParseResult = ParsedIngest | { ok: false; issues: string[] };

/**
 * `path: message` lines. zod's messages name limits and expected types, never
 * the offending value; the one exception is the name of an unknown key, which
 * is the client's own text and is echoed only when it is a plain identifier —
 * the lines may end up in a log.
 */
function formatIssues(error: z.ZodError): string[] {
  return error.issues.slice(0, MAX_ISSUES).map(issue => {
    const path = issue.path.map(String).join('.');
    const message =
      issue.code === 'unrecognized_keys'
        ? `Unrecognized key: ${issue.keys
            .slice(0, 5)
            .map(key => (SAFE_KEY_RE.test(key) ? key : '?'))
            .join(', ')}`
        : issue.message;
    return path ? `${path}: ${message}` : message;
  });
}

function windowIssues(envelope: IngestEnvelope, now: Date): string[] {
  const { from, to } = envelope.window;
  const today = dateKeyInZone(now, envelope.timeZone);
  const issues: string[] = [];
  if (from > to) issues.push('window: from is after to');
  else if (diffDays(to, from) + 1 > INGEST_LIMITS.maxWindowDays) {
    issues.push(`window: longer than ${INGEST_LIMITS.maxWindowDays} days`);
  }
  // One day of slack: the phone picked `from` on its own clock, possibly just
  // before a midnight the server has already passed.
  if (from < addDays(today, -(INGEST_LIMITS.maxLookbackDays + 1))) issues.push('window.from: too old');
  if (to > addDays(today, 1)) issues.push('window.to: in the future');
  return issues;
}

/** Keeps the items that pass `schema` and `accept`; the rest, and repeated keys, are counted. */
function parseItems<T>(
  items: unknown[],
  schema: z.ZodType<T>,
  keyOf: (item: T) => string,
  accept: (item: T) => boolean
): { items: T[]; rejected: number } {
  const kept = new Map<string, T>();
  let rejected = 0;
  for (const raw of items) {
    const parsed = schema.safeParse(raw);
    if (!parsed.success || !accept(parsed.data) || kept.has(keyOf(parsed.data))) {
      rejected += 1;
      continue;
    }
    kept.set(keyOf(parsed.data), parsed.data);
  }
  return { items: [...kept.values()], rejected };
}

/**
 * Validates a Health Connect upload. `ok: false` (answer 400) only for the
 * envelope; items that fail are dropped and counted per section. `now` is the
 * server clock every timestamp and the window are checked against.
 */
export function parseIngest(body: unknown, now: Date): IngestParseResult {
  const parsed = envelopeSchema.safeParse(body);
  if (!parsed.success) return { ok: false, issues: formatIssues(parsed.error) };

  const { daily, sleep, workouts, body: bodySection, ...envelope } = parsed.data;

  const oldest = now.getTime() - VALUE_BOUNDS.maxAgeDays * DAY_MS;
  const newest = now.getTime() + MAX_FUTURE_MS;
  /** An absent optional timestamp is fine; a present one has to be plausible. */
  const plausible = (...instants: Array<Date | undefined>): boolean =>
    instants.every(instant => instant === undefined || (instant.getTime() >= oldest && instant.getTime() <= newest));

  const issues = windowIssues(envelope, now);
  if (!plausible(envelope.readAt)) issues.push('readAt: out of range');
  if (issues.length > 0) return { ok: false, issues };

  const { from, to } = envelope.window;
  // Timed items are matched to the window by the civil day their row will be
  // filed under, with a day of slack each way: a reading's own offset may put
  // it a day off the phone's time zone, and a night belongs to the day it ended.
  const earliest = addDays(from, -1);
  const latest = addDays(to, 1);
  const nearWindow = (instant: Date, offsetMin: number | undefined): boolean => {
    const day = civilDay(instant, offsetMin, envelope.timeZone);
    return day >= earliest && day <= latest;
  };
  const sections: IngestSections = {};

  if (daily) {
    const result = parseItems(
      daily.rows,
      dailyRowSchema,
      row => row.date,
      row => row.date >= from && row.date <= to
    );
    sections.daily = { complete: daily.complete, rows: result.items, rejected: result.rejected };
  }
  if (sleep) {
    const result = parseItems(
      sleep.sessions,
      sleepSessionSchema,
      session => session.id,
      session =>
        plausible(session.startAt, session.endAt, session.lastModifiedAt) &&
        (session.stages ?? []).every(stage => plausible(stage.startAt, stage.endAt)) &&
        nearWindow(session.endAt, session.endOffsetMin)
    );
    sections.sleep = { complete: sleep.complete, sessions: result.items, rejected: result.rejected };
  }
  if (workouts) {
    const result = parseItems(
      workouts.sessions,
      workoutSchema,
      workout => workout.id,
      workout =>
        plausible(workout.startAt, workout.endAt, workout.lastModifiedAt) &&
        nearWindow(workout.startAt, workout.startOffsetMin)
    );
    sections.workouts = { complete: workouts.complete, sessions: result.items, rejected: result.rejected };
  }
  if (bodySection) {
    const result = parseItems(
      bodySection.samples,
      bodySampleSchema,
      sample => `${sample.kind}:${sample.id}`,
      sample => plausible(sample.at, sample.lastModifiedAt) && nearWindow(sample.at, sample.offsetMin)
    );
    sections.body = { complete: bodySection.complete, samples: result.items, rejected: result.rejected };
  }

  return { ok: true, envelope, sections };
}

// ---------------------------------------------------------------------------
// Normalisation
// ---------------------------------------------------------------------------

/** Where a Health Connect stage is counted. `asleep` (no phase known) counts as light sleep. */
const STAGE_BUCKET: Record<IngestSleepStageType, SleepStage | undefined> = {
  awake: 'awake',
  light: 'light',
  deep: 'deep',
  rem: 'rem',
  asleep: 'light',
  out_of_bed: undefined,
  unknown: undefined,
};

/** `-0` is valid JSON and passes a `>= 0` bound; a zero is stored as a plain zero. */
const plainZero = <T extends number | undefined>(value: T): T => (value === 0 ? (0 as T) : value);

const toMinutes = (ms: number): number => Math.round(ms / MINUTE_MS);

/** Drops `undefined` members, so a row never `$set`s a field to null. */
function defined<T extends object>(row: T): T {
  const result = { ...row };
  for (const key of Object.keys(result) as Array<keyof T>) {
    if (result[key] === undefined) delete result[key];
  }
  return result;
}

/** A source's own offset beats the upload's time zone: the reading may come from a trip. */
function civilDay(instant: Date, offsetMin: number | undefined, timeZone: string): string {
  return offsetMin === undefined ? dateKeyInZone(instant, timeZone) : dateKeyFromOffset(instant, offsetMin);
}

function sleepRow(session: IngestSleepSession, envelope: IngestEnvelope, key: HealthRowKey): HealthSleepRow {
  const start = session.startAt.getTime();
  const end = session.endAt.getTime();
  const sessionMinutes = toMinutes(end - start);

  // The stages are walked in time order and every moment is counted once, for
  // the stage that claims it first. Stages that overlap, repeat or reach
  // outside the session therefore never add up to more than the session.
  const stageMs: Partial<Record<SleepStage, number>> = {};
  let phaseMs = 0;
  let asleepMs = 0;
  let cursor = start;
  const stages = [...(session.stages ?? [])].sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
  for (const stage of stages) {
    const from = Math.max(stage.startAt.getTime(), cursor);
    const to = Math.min(stage.endAt.getTime(), end);
    if (to <= from) continue;
    cursor = to;
    const bucket = STAGE_BUCKET[stage.type];
    if (!bucket) continue;
    stageMs[bucket] = (stageMs[bucket] ?? 0) + (to - from);
    if (stage.type === 'asleep') asleepMs += to - from;
    else if (stage.type !== 'awake') phaseMs += to - from;
  }

  // Only the totals are kept — the phase timeline is deliberately not stored.
  // A phase of less than half a minute is no phase.
  const stageMinutes: StageMinutes = {};
  for (const stage of SLEEP_STAGES) {
    const minutes = toMinutes(stageMs[stage] ?? 0);
    if (minutes > 0) stageMinutes[stage] = minutes;
  }

  const sleptMinutes = toMinutes(phaseMs + asleepMs);
  const kind: SleepKind = toMinutes(phaseMs) > 0 ? 'stages' : sleptMinutes > 0 ? 'classic' : 'unknown';

  return defined({
    ...key,
    sourceId: session.id,
    startAt: session.startAt,
    endAt: session.endAt,
    date: civilDay(session.endAt, session.endOffsetMin, envelope.timeZone),
    kind,
    // Without a single sleep stage the session itself is the sleep, less what was marked awake.
    minutesAsleep:
      kind === 'unknown'
        ? Math.max(0, sessionMinutes - (stageMinutes.awake ?? 0))
        : Math.min(sessionMinutes, sleptMinutes),
    minutesInBed: sessionMinutes,
    minutesAwake: stageMinutes.awake,
    stageMinutes: Object.keys(stageMinutes).length > 0 ? stageMinutes : undefined,
    sourceUpdatedAt: session.lastModifiedAt,
  });
}

function workoutRow(workout: IngestWorkout, envelope: IngestEnvelope, key: HealthRowKey): HealthWorkoutRow {
  const title = workout.title?.trim();
  const lengthS = (workout.endAt.getTime() - workout.startAt.getTime()) / 1000;
  return defined({
    ...key,
    sourceId: workout.id,
    activityType: workout.type,
    rawType: workout.rawType || undefined,
    title: title || undefined,
    startAt: workout.startAt,
    endAt: workout.endAt,
    date: civilDay(workout.startAt, workout.startOffsetMin, envelope.timeZone),
    // Active time cannot be longer than the session it is part of.
    durationS: workout.durationS === undefined ? Math.round(lengthS) : Math.min(workout.durationS, lengthS),
    distanceM: plainZero(workout.distanceM),
    kcal: plainZero(workout.kcal),
    steps: plainZero(workout.steps),
    sourceUpdatedAt: workout.lastModifiedAt,
  });
}

function bodySampleRow(sample: IngestBodySample, envelope: IngestEnvelope, key: HealthRowKey): HealthBodySampleRow {
  return defined({
    ...key,
    kind: sample.kind,
    sourceId: sample.id,
    at: sample.at,
    offsetMin: sample.offsetMin,
    date: civilDay(sample.at, sample.offsetMin, envelope.timeZone),
    value: sample.value,
  });
}

function dailyRow(row: IngestDailyRow, key: HealthRowKey, now: Date): HealthDailyRow {
  const result: HealthDailyRow = { ...key, date: row.date, syncedAt: now };
  for (const field of INGEST_DAILY_FIELDS) {
    const value = row[field];
    if (value !== undefined) result[field] = plainZero(value);
  }
  return result;
}

const isNonEmptyString = (value: unknown): value is string => typeof value === 'string' && value.length > 0;

export interface NormalizedIngest {
  daily?: HealthDailyRow[];
  sleep?: HealthSleepRow[];
  workouts?: HealthWorkoutRow[];
  body?: HealthBodySampleRow[];
}

/**
 * Turns a parsed upload into rows of the `health-connect` source. A section
 * the phone did not send stays absent (an empty array means "sent, and empty").
 * `key` comes from the session token and the hashed install id — never from
 * the body. `now` stamps the daily rows (`syncedAt` orders uploads at read time).
 *
 * Throws a `TypeError` for an incomplete key: a row without an owner or a
 * device would be written with a filter that matches other people's rows, and
 * an empty `deviceKey` is the Google one.
 */
export function normalizeIngest(
  parsed: ParsedIngest,
  key: { ownerId: string; deviceKey: string; connectionId: string },
  now: Date
): NormalizedIngest {
  if (![key.ownerId, key.deviceKey, key.connectionId].every(isNonEmptyString)) {
    throw new TypeError('normalizeIngest: incomplete row key');
  }
  const { envelope, sections } = parsed;
  const rowKey: HealthRowKey = {
    ownerId: key.ownerId,
    source: 'health-connect',
    deviceKey: key.deviceKey,
    connectionId: key.connectionId,
  };

  const result: NormalizedIngest = {};
  if (sections.daily) result.daily = sections.daily.rows.map(row => dailyRow(row, rowKey, now));
  if (sections.sleep) result.sleep = sections.sleep.sessions.map(session => sleepRow(session, envelope, rowKey));
  if (sections.workouts) {
    result.workouts = sections.workouts.sessions.map(workout => workoutRow(workout, envelope, rowKey));
  }
  if (sections.body) result.body = sections.body.samples.map(sample => bodySampleRow(sample, envelope, rowKey));
  return result;
}

// ---------------------------------------------------------------------------
// Query params
// ---------------------------------------------------------------------------

/**
 * `from` and `to` of a read route: both date keys, `from <= to`, at most
 * `maxDays` days counting both ends (default 400). `null` → answer 400.
 */
export function parseRange(
  searchParams: URLSearchParams,
  opts: { maxDays?: number } = {}
): { from: string; to: string } | null {
  const from = searchParams.get('from');
  const to = searchParams.get('to');
  if (!isDateKey(from) || !isDateKey(to) || from > to) return null;
  // A `NaN` limit would compare false and let any range through.
  const maxDays = opts.maxDays !== undefined && opts.maxDays >= 1 ? opts.maxDays : 400;
  if (diffDays(to, from) + 1 > maxDays) return null;
  return { from, to };
}
