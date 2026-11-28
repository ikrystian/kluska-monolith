/**
 * Local fake of Google OAuth and the Google Health API v4, so the health sync
 * can be developed and verified without real Google accounts.
 *
 *   node_modules/.bin/tsx scripts/fake-google-health.ts [--port 4010] [--host 127.0.0.1]
 *
 * Point the backend at it with
 *   GOOGLE_HEALTH_OAUTH_BASE_URL=http://localhost:4010
 *   GOOGLE_HEALTH_API_BASE_URL=http://localhost:4010/v4
 *
 * OAuth:  GET /o/oauth2/v2/auth, POST /token, POST /revoke
 * API:    GET /v4/users/me/identity
 *         POST /v4/users/me/dataTypes/{type}/dataPoints:dailyRollUp
 *         GET  /v4/users/me/dataTypes/{type}/dataPoints:reconcile
 *         GET  /v4/users/me/dataTypes/{type}/dataPoints
 * Tests:  POST /__control (merge into the scenario), GET /__control,
 *         GET /__log, DELETE /__log
 *
 * Control keys (see `Scenario`): grantedScopes, denyConsent, accountLinked,
 * healthUserId, invalidGrant, failEvery, pageSize, deletedSleepIds,
 * deletedExerciseIds, extraSteps, reset. A key replaces the stored value
 * (lists are not appended); `reset` restores the defaults first and keeps
 * issued tokens and the log. Scopes are fixed when consent is given, so a
 * later `grantedScopes` only affects new consents. Turning `invalidGrant` on
 * also drops every access token, so the next API call answers 401.
 *
 * It mirrors the shapes of the real API: camelCase JSON, int64 as strings,
 * durations like "1800s", civil times without zero subfields, RFC 3339 times
 * in Z, newest-first lists, `nextPageToken`, empty lists as `{}`.
 *
 * One fake user living in Europe/Warsaw, 400 days of data generated from the
 * date alone, so two reads of the same day always agree. Fixed when the
 * process starts: the day two days back has zero steps and the day three days
 * back has no data at all. Sessions and samples appear once they are over.
 *
 * Everything lives in memory: after a restart every token issued earlier is
 * unknown, so a refresh answers `invalid_grant`.
 *
 * Stdout carries one line per request (method, path, status) and nothing else.
 */
import { randomBytes } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import {
  GOOGLE_DATA_TYPES,
  GOOGLE_HEALTH_SCOPES,
  type GoogleDataType,
  type GoogleDataTypeSpec,
} from '../src/lib/health/types';

type Json = Record<string, unknown>;

// ---------------------------------------------------------------------------
// Command line
// ---------------------------------------------------------------------------

function argValue(name: string): string | undefined {
  const argv = process.argv.slice(2);
  const index = argv.indexOf(`--${name}`);
  if (index !== -1) return argv[index + 1];
  return argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
}

const PORT = Number(argValue('port') ?? 4010);
/** Loopback by default: the control surface has no authentication. */
const HOST = argValue('host') ?? '127.0.0.1';

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  console.error('fake-google-health: --port must be a number between 1 and 65535');
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Scenario and in-memory state
// ---------------------------------------------------------------------------

interface Scenario {
  /** Scopes the fake user agrees to; a consent grants the requested ones among these. */
  grantedScopes: string[];
  /** The user presses "Cancel" on the consent screen. */
  denyConsent: boolean;
  /** `false`: the Google account has no Google Health profile. */
  accountLinked: boolean;
  healthUserId: string;
  /** Refreshing fails with `invalid_grant`. */
  invalidGrant: boolean;
  /** Every n-th authenticated API call fails with this status. */
  failEvery: { status: 429 | 503; n: number } | null;
  /** Upper bound for every page, to force pagination. */
  pageSize: number | null;
  deletedSleepIds: string[];
  deletedExerciseIds: string[];
  /** Steps a watch uploaded late, added to the day's total. */
  extraSteps: Record<string, number>;
}

const ALL_SCOPES: string[] = Object.values(GOOGLE_HEALTH_SCOPES);

function defaultScenario(): Scenario {
  return {
    grantedScopes: [...ALL_SCOPES],
    denyConsent: false,
    accountLinked: true,
    healthUserId: 'fake-health-user-1',
    invalidGrant: false,
    failEvery: null,
    pageSize: null,
    deletedSleepIds: [],
    deletedExerciseIds: [],
    extraSteps: {},
  };
}

let scenario = defaultScenario();
/** Authenticated API calls since `failEvery` was last set. */
let apiCalls = 0;

interface Grant {
  clientId: string;
  scopes: string[];
  revoked: boolean;
}

interface PendingCode {
  clientId: string;
  redirectUri: string;
  scopes: string[];
  /** Google hands out a refresh token only for `access_type=offline`. */
  offline: boolean;
  expiresAt: number;
}

const codes = new Map<string, PendingCode>();
const accessTokens = new Map<string, { grant: Grant; expiresAt: number }>();
const refreshTokens = new Map<string, Grant>();

const ACCESS_TOKEN_TTL_S = 3599;
const CODE_TTL_MS = 10 * 60_000;
const MAX_LOGGED_REQUESTS = 5000;
const MAX_BODY_BYTES = 1024 * 1024;

interface LoggedRequest {
  method: string;
  path: string;
  at: string;
  status: number;
}

const log = {
  requests: [] as LoggedRequest[],
  revoked: [] as string[],
  tokenExchanges: 0,
  tokenRefreshes: 0,
};

// ---------------------------------------------------------------------------
// Seeded numbers and the fake user's clock
// ---------------------------------------------------------------------------

const DAY_MS = 86_400_000;
const MIN_MS = 60_000;
const HISTORY_DAYS = 400;

function hash32(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** mulberry32 seeded from a string: the same seed always yields the same series. */
function seeded(seed: string): () => number {
  let state = hash32(seed);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Whole number in `[min, max]`. */
function between(next: () => number, min: number, max: number): number {
  return min + Math.floor(next() * (max - min + 1));
}

const round1 = (value: number) => Math.round(value * 10) / 10;
const pad = (value: number, width = 2) => String(value).padStart(width, '0');

function lastSundayAt1Utc(year: number, monthIndex: number): number {
  const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0, 1));
  return lastDay.getTime() - lastDay.getUTCDay() * DAY_MS;
}

/** UTC offset of the fake user: CET, and CEST between the last Sundays of March and October. */
function offsetSec(ms: number): number {
  const year = new Date(ms).getUTCFullYear();
  return ms >= lastSundayAt1Utc(year, 2) && ms < lastSundayAt1Utc(year, 9) ? 7200 : 3600;
}

/** Days since 1970-01-01 of a `YYYY-MM-DD` date. */
function dayIndex(date: string): number {
  return Math.round(Date.parse(`${date}T00:00:00Z`) / DAY_MS);
}

function dateOfIndex(index: number): string {
  return new Date(index * DAY_MS).toISOString().slice(0, 10);
}

/** Wall clock of an instant for the fake user, as `YYYY-MM-DDTHH:mm:ss`. */
function civilString(ms: number): string {
  return new Date(ms + offsetSec(ms) * 1000).toISOString().slice(0, 19);
}

/** Instant of a wall-clock time, given in minutes after the local midnight of `date`. */
function instantOf(date: string, minutesAfterMidnight: number): number {
  const naive = Date.parse(`${date}T00:00:00Z`) + minutesAfterMidnight * MIN_MS;
  return naive - offsetSec(naive - 3600_000) * 1000;
}

const BOOT_DAY = dayIndex(civilString(Date.now()).slice(0, 10));
/** The watch was worn but counted nothing: a measured zero. */
const ZERO_STEPS_DAY = dateOfIndex(BOOT_DAY - 2);
/** The watch stayed in a drawer: no data point of any kind. */
const NO_DATA_DAY = dateOfIndex(BOOT_DAY - 3);

// ---------------------------------------------------------------------------
// Fake data, one civil day at a time
// ---------------------------------------------------------------------------

const LEVELS = ['LIGHT', 'MODERATE', 'VIGOROUS'] as const;
type Level = (typeof LEVELS)[number];

interface FakeStage {
  type: string;
  startMs: number;
  endMs: number;
}

interface FakeSleep {
  id: string;
  startMs: number;
  endMs: number;
  type: 'STAGES' | 'CLASSIC';
  main: boolean;
  stages: FakeStage[];
  toFallAsleepMin: number;
}

interface FakeExercise {
  id: string;
  startMs: number;
  endMs: number;
  exerciseType: string;
  displayName: string;
  activeSec: number;
  distanceM?: number;
  kcal: number;
  avgHr: number;
  steps?: number;
  climbM?: number;
}

interface FakeSample {
  id: string;
  atMs: number;
  value: number;
}

interface FakeDay {
  date: string;
  /** `false` on the day without data: every rollup leaves the day out. */
  worn: boolean;
  steps: number;
  distanceMm: number;
  activeKcal: number;
  totalKcal: number;
  minutes: Record<Level, number>;
  restingHr?: number;
  hrvMs?: number;
  sleeps: FakeSleep[];
  exercises: FakeExercise[];
  weight?: FakeSample;
  bodyFat?: FakeSample;
}

interface ExercisePlan {
  exerciseType: string;
  displayName: string;
  /** Earliest start, in minutes after local midnight. */
  startMin: number;
  minutes: [number, number];
  /** Metres per second; absent for a type without distance. */
  speed?: [number, number];
  /** Metres per step; absent for a type that counts no steps. */
  stride?: number;
  kcalPerMin: number;
  heartRate: [number, number];
  climbM?: [number, number];
}

/** Sunday walk, two runs, a ride and one type no mapping knows (it must end up as "other"). */
const EXERCISE_BY_WEEKDAY: Partial<Record<number, ExercisePlan>> = {
  0: {
    exerciseType: 'WALKING',
    displayName: 'Walk',
    startMin: 11 * 60,
    minutes: [35, 70],
    speed: [1.25, 1.55],
    stride: 0.76,
    kcalPerMin: 4.6,
    heartRate: [94, 112],
    climbM: [5, 40],
  },
  2: {
    exerciseType: 'RUNNING',
    displayName: 'Run',
    startMin: 18 * 60,
    minutes: [26, 46],
    speed: [2.7, 3.3],
    stride: 1.08,
    kcalPerMin: 11.5,
    heartRate: [142, 162],
    climbM: [10, 70],
  },
  3: {
    exerciseType: 'PADDLEBOARDING',
    displayName: 'Paddleboarding',
    startMin: 17 * 60,
    minutes: [30, 55],
    kcalPerMin: 6.2,
    heartRate: [104, 126],
  },
  4: {
    exerciseType: 'BIKING',
    displayName: 'Bike',
    startMin: 17 * 60 + 20,
    minutes: [40, 80],
    speed: [5.4, 7.4],
    kcalPerMin: 8.8,
    heartRate: [126, 150],
    climbM: [60, 320],
  },
  6: {
    exerciseType: 'RUNNING',
    displayName: 'Run',
    startMin: 8 * 60 + 30,
    minutes: [50, 85],
    speed: [2.6, 3.0],
    stride: 1.05,
    kcalPerMin: 11,
    heartRate: [138, 156],
    climbM: [20, 120],
  },
};

const compactDate = (date: string) => date.replace(/-/g, '');

function buildExercises(date: string): FakeExercise[] {
  const plan = EXERCISE_BY_WEEKDAY[new Date(`${date}T00:00:00Z`).getUTCDay()];
  if (!plan) return [];
  const next = seeded(`${date}:exercise`);
  const startMs = instantOf(date, plan.startMin + between(next, 0, 40));
  const activeSec = between(next, plan.minutes[0] * 60, plan.minutes[1] * 60);
  const pausedSec = between(next, 0, 3) * 30;
  const distanceM = plan.speed
    ? Math.round(activeSec * (plan.speed[0] + next() * (plan.speed[1] - plan.speed[0])))
    : undefined;
  return [
    {
      id: `exercise-${compactDate(date)}`,
      startMs,
      endMs: startMs + (activeSec + pausedSec) * 1000,
      exerciseType: plan.exerciseType,
      displayName: plan.displayName,
      activeSec,
      distanceM,
      kcal: Math.round((activeSec / 60) * plan.kcalPerMin),
      avgHr: between(next, plan.heartRate[0], plan.heartRate[1]),
      steps: distanceM !== undefined && plan.stride ? Math.round(distanceM / plan.stride) : undefined,
      climbM: plan.climbM ? between(next, plan.climbM[0], plan.climbM[1]) : undefined,
    },
  ];
}

/** The night that ends on `date`: fall asleep, then light / deep / light / REM cycles with short wake-ups. */
function buildMainSleep(date: string): FakeSleep {
  const next = seeded(`${date}:sleep`);
  const startMs = instantOf(date, between(next, -120, 40));
  const totalMin = between(next, 370, 510);
  const toFallAsleepMin = between(next, 2, 14);
  const stages: FakeStage[] = [];
  let cursor = 0;
  const push = (type: string, minutes: number) => {
    const length = Math.min(minutes, totalMin - cursor);
    if (length <= 0) return;
    stages.push({ type, startMs: startMs + cursor * MIN_MS, endMs: startMs + (cursor + length) * MIN_MS });
    cursor += length;
  };
  push('AWAKE', toFallAsleepMin);
  while (cursor < totalMin) {
    push('LIGHT', between(next, 18, 42));
    push('DEEP', between(next, 12, 38));
    push('LIGHT', between(next, 10, 30));
    push('REM', between(next, 10, 32));
    push('AWAKE', between(next, 1, 6));
  }
  return {
    id: `sleep-${compactDate(date)}`,
    startMs,
    endMs: startMs + totalMin * MIN_MS,
    type: 'STAGES',
    main: true,
    stages,
    toFallAsleepMin,
  };
}

/** Roughly every ninth day: an afternoon nap logged the "classic" way (asleep / restless, no phases). */
function buildNap(date: string): FakeSleep | undefined {
  if (hash32(`${date}:nap`) % 9 !== 0) return undefined;
  const next = seeded(`${date}:nap`);
  const startMs = instantOf(date, between(next, 800, 930));
  const parts: Array<[string, number]> = [
    ['ASLEEP', between(next, 8, 20)],
    ['RESTLESS', between(next, 1, 4)],
    ['ASLEEP', between(next, 8, 25)],
  ];
  const stages: FakeStage[] = [];
  let cursor = startMs;
  for (const [type, minutes] of parts) {
    stages.push({ type, startMs: cursor, endMs: cursor + minutes * MIN_MS });
    cursor += minutes * MIN_MS;
  }
  return {
    id: `nap-${compactDate(date)}`,
    startMs,
    endMs: cursor,
    type: 'CLASSIC',
    main: false,
    stages,
    toFallAsleepMin: 0,
  };
}

function buildDay(date: string): FakeDay {
  const day: FakeDay = {
    date,
    worn: false,
    steps: 0,
    distanceMm: 0,
    activeKcal: 0,
    totalKcal: 0,
    minutes: { LIGHT: 0, MODERATE: 0, VIGOROUS: 0 },
    sleeps: [],
    exercises: [],
  };
  if (date === NO_DATA_DAY) return day;

  const index = dayIndex(date);
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  const next = seeded(`${date}:day`);
  const idle = date === ZERO_STEPS_DAY;
  const basalKcal = 1690 + between(next, -25, 25);

  day.worn = true;
  day.totalKcal = round1(basalKcal + next());
  if (!idle) {
    day.exercises = buildExercises(date);
    const exerciseMin = day.exercises.reduce((sum, exercise) => sum + exercise.activeSec / 60, 0);
    const exerciseKcal = day.exercises.reduce((sum, exercise) => sum + exercise.kcal, 0);
    const baseSteps = between(next, 4200, 10500) + (weekday === 0 || weekday === 6 ? 1200 : 0);
    // Only exercises done on foot (the ones that count steps) add to the day's distance.
    const onFoot = day.exercises.filter((exercise) => exercise.steps !== undefined);
    day.steps = baseSteps + onFoot.reduce((sum, exercise) => sum + (exercise.steps ?? 0), 0);
    day.distanceMm =
      baseSteps * between(next, 700, 790) + onFoot.reduce((sum, exercise) => sum + (exercise.distanceM ?? 0) * 1000, 0);
    day.activeKcal = round1(baseSteps * 0.042 + exerciseKcal + next());
    day.totalKcal = round1(day.totalKcal + day.activeKcal);
    day.minutes = {
      LIGHT: between(next, 140, 260),
      MODERATE: between(next, 8, 35) + Math.round(exerciseMin * 0.35),
      VIGOROUS: between(next, 0, 12) + Math.round(exerciseMin * 0.5),
    };
  }

  day.restingHr = 54 + Math.round(3 * Math.sin(index / 27)) + between(next, -2, 2);
  // About one night in ten is too short or too restless for an HRV reading.
  if (next() >= 0.1) day.hrvMs = round1(46 + 7 * Math.sin(index / 19) + (next() - 0.5) * 9);

  day.sleeps = [buildMainSleep(date)];
  const nap = buildNap(date);
  if (nap) day.sleeps.push(nap);

  // A weigh-in most mornings; the scale reports body fat a minute later as a separate point.
  const scale = seeded(`${date}:scale`);
  if (scale() < 0.8) {
    const atMs = instantOf(date, between(scale, 400, 490));
    const kg = 80.5 + 2.2 * Math.sin(index / 58) + 0.6 * Math.sin(index / 9) + (scale() - 0.5) * 0.5;
    day.weight = { id: `weight-${compactDate(date)}`, atMs, value: Math.round(kg * 10) * 100 };
    day.bodyFat = {
      id: `body-fat-${compactDate(date)}`,
      atMs: atMs + MIN_MS,
      value: round1(19.5 + 1.2 * Math.sin(index / 58) + (scale() - 0.5) * 0.6),
    };
  }
  return day;
}

const dayCache = new Map<string, FakeDay>();

/** Data of one day, or `undefined` outside the 400 days that end today. */
function dayAt(index: number, todayIndex: number): FakeDay | undefined {
  if (index > todayIndex || index <= todayIndex - HISTORY_DAYS) return undefined;
  const date = dateOfIndex(index);
  let day = dayCache.get(date);
  if (!day) {
    day = buildDay(date);
    dayCache.set(date, day);
  }
  return day;
}

function todayIndexAt(now: number): number {
  return dayIndex(civilString(now).slice(0, 10));
}

// ---------------------------------------------------------------------------
// Wire shapes
// ---------------------------------------------------------------------------

/** RFC 3339 in Z; whole seconds carry no fraction, as Google prints them. */
const rfc3339 = (ms: number) => new Date(ms).toISOString().replace('.000Z', 'Z');
const seconds = (value: number) => `${value}s`;
const int64 = (value: number) => String(Math.round(value));
/** proto3 JSON leaves default values out, so a zero int64 is simply absent. */
const int64OrOmit = (value: number) => (value === 0 ? undefined : int64(value));

function civilDateJson(date: string): Json {
  const [year, month, day] = date.split('-').map(Number);
  return { year, month, day };
}

/** `CivilDateTime` the way the docs print it: zero subfields and an all-zero `time` are left out. */
function civilDateTimeJson(ms: number): Json {
  const civil = civilString(ms);
  const [hours, minutes, secs] = civil.slice(11).split(':').map(Number);
  const time: Json = {};
  if (hours) time.hours = hours;
  if (minutes) time.minutes = minutes;
  if (secs) time.seconds = secs;
  const date = civilDateJson(civil.slice(0, 10));
  return Object.keys(time).length > 0 ? { date, time } : { date };
}

function intervalJson(startMs: number, endMs: number): Json {
  return {
    startTime: rfc3339(startMs),
    startUtcOffset: seconds(offsetSec(startMs)),
    endTime: rfc3339(endMs),
    endUtcOffset: seconds(offsetSec(endMs)),
    civilStartTime: civilDateTimeJson(startMs),
    civilEndTime: civilDateTimeJson(endMs),
  };
}

/** `createTime` shortly after the session ended; `updateTime` a little later, with milliseconds. */
function auditTimes(id: string, endMs: number): { createTime: string; updateTime: string } {
  const createdMs = endMs + 9 * MIN_MS;
  return { createTime: rfc3339(createdMs), updateTime: rfc3339(createdMs + (hash32(id) % 900_000)) };
}

function sleepPayload(sleep: FakeSleep): Json {
  const totals = new Map<string, { minutes: number; count: number }>();
  for (const stage of sleep.stages) {
    const total = totals.get(stage.type) ?? { minutes: 0, count: 0 };
    total.minutes += (stage.endMs - stage.startMs) / MIN_MS;
    total.count += 1;
    totals.set(stage.type, total);
  }
  const minutesIn = (...types: string[]) => types.reduce((sum, type) => sum + (totals.get(type)?.minutes ?? 0), 0);
  const asleep = sleep.type === 'STAGES' ? minutesIn('LIGHT', 'DEEP', 'REM') : minutesIn('ASLEEP');
  const awake = sleep.type === 'STAGES' ? minutesIn('AWAKE') : minutesIn('RESTLESS', 'AWAKE');
  const times = auditTimes(sleep.id, sleep.endMs);
  return {
    interval: intervalJson(sleep.startMs, sleep.endMs),
    type: sleep.type,
    stages: sleep.stages.map((stage) => ({
      startTime: rfc3339(stage.startMs),
      startUtcOffset: seconds(offsetSec(stage.startMs)),
      endTime: rfc3339(stage.endMs),
      endUtcOffset: seconds(offsetSec(stage.endMs)),
      type: stage.type,
      ...times,
    })),
    summary: {
      minutesInSleepPeriod: int64((sleep.endMs - sleep.startMs) / MIN_MS),
      minutesAsleep: int64(asleep),
      minutesAwake: int64OrOmit(awake),
      minutesToFallAsleep: int64OrOmit(sleep.toFallAsleepMin),
      stagesSummary: [...totals].map(([type, total]) => ({
        type,
        minutes: int64(total.minutes),
        count: int64(total.count),
      })),
    },
    metadata: sleep.main
      ? { mainSleep: true, processed: true, stagesStatus: 'SUCCEEDED' }
      : { nap: true, processed: true },
    ...times,
  };
}

function exercisePayload(exercise: FakeExercise): Json {
  const { distanceM } = exercise;
  return {
    interval: intervalJson(exercise.startMs, exercise.endMs),
    exerciseType: exercise.exerciseType,
    displayName: exercise.displayName,
    activeDuration: seconds(exercise.activeSec),
    metricsSummary: {
      distanceMillimeters: distanceM === undefined ? undefined : distanceM * 1000,
      caloriesKcal: exercise.kcal,
      averageHeartRateBeatsPerMinute: int64(exercise.avgHr),
      steps: exercise.steps === undefined ? undefined : int64(exercise.steps),
      averagePaceSecondsPerMeter: distanceM ? Math.round((exercise.activeSec / distanceM) * 1e4) / 1e4 : undefined,
      averageSpeedMillimetersPerSecond: distanceM ? round1((distanceM * 1000) / exercise.activeSec) : undefined,
      elevationGainMillimeters: exercise.climbM === undefined ? undefined : exercise.climbM * 1000,
    },
    exerciseMetadata: distanceM === undefined ? {} : { hasGps: true },
    ...auditTimes(exercise.id, exercise.endMs),
  };
}

function sampleTimeJson(atMs: number): Json {
  return { physicalTime: rfc3339(atMs), utcOffset: seconds(offsetSec(atMs)), civilTime: civilDateTimeJson(atMs) };
}

// ---------------------------------------------------------------------------
// Replies and errors
// ---------------------------------------------------------------------------

interface Reply {
  status: number;
  body?: unknown;
  text?: string;
  headers?: Record<string, string>;
}

/** Thrown anywhere below the router to answer with a prepared reply. */
class ReplyError extends Error {
  readonly reply: Reply;

  constructor(reply: Reply) {
    super(`reply ${reply.status}`);
    this.reply = reply;
  }
}

/** Standard Google envelope: `error{code,message,status,details[]}` with one `ErrorInfo`. */
function googleError(
  code: number,
  status: string,
  message: string,
  reason?: string,
  metadata: Record<string, string> = {},
): ReplyError {
  const details = reason
    ? [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason, domain: 'health.googleapis.com', metadata }]
    : [];
  return new ReplyError({ status: code, body: { error: { code, message, status, details } } });
}

const invalidArgument = (message: string, reason = 'INVALID_ARGUMENT') =>
  googleError(400, 'INVALID_ARGUMENT', message, reason, { detailedReasons: `${reason}: ${message}` });

/** Filter errors keep one reason and name the precise cause in `metadata.detailedReasons`. */
const filterError = (detailedReason: string, message: string) =>
  googleError(400, 'INVALID_ARGUMENT', `Invalid data point filter: ${message}`, 'INVALID_DATA_POINT_FILTER', {
    detailedReasons: detailedReason,
  });

const unimplemented = (message: string) => googleError(501, 'UNIMPLEMENTED', message);
const notFound = (message: string) => googleError(404, 'NOT_FOUND', message);

const UNAUTHENTICATED_MESSAGE =
  'Request had invalid authentication credentials. Expected OAuth 2 access token, login cookie or other ' +
  'valid authentication credential. See https://developers.google.com/identity/sign-in/web/devconsole-project.';

function unauthenticated(detail: string): ReplyError {
  const error = googleError(401, 'UNAUTHENTICATED', UNAUTHENTICATED_MESSAGE, 'INVALID_AUTHENTICATOR', {
    detailedReasons: `INVALID_AUTHENTICATOR: ${detail}`,
  });
  error.reply.headers = { 'WWW-Authenticate': 'Bearer realm="https://accounts.google.com/", error="invalid_token"' };
  return error;
}

const oauthError = (status: number, error: string, description: string) =>
  new ReplyError({ status, body: { error, error_description: description } });

const controlError = (message: string) => new ReplyError({ status: 400, body: { error: 'invalid_control', message } });

function asRecord(value: unknown): Json | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Json) : undefined;
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new ReplyError({ status: 413, body: { error: 'payload_too_large' } }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

// ---------------------------------------------------------------------------
// OAuth
// ---------------------------------------------------------------------------

const newSecret = (prefix: string) => `${prefix}${randomBytes(24).toString('base64url')}`;

/** Google shows an error page instead of redirecting when the request itself is broken. */
const consentPageError = (code: string, message: string) =>
  new ReplyError({ status: 400, text: `Error 400: ${code}\n${message}\n` });

function authorize(query: URLSearchParams): Reply {
  const clientId = query.get('client_id');
  const redirectUri = query.get('redirect_uri');
  if (!clientId) throw consentPageError('invalid_request', 'Missing required parameter: client_id');
  if (!redirectUri) throw consentPageError('invalid_request', 'Missing required parameter: redirect_uri');
  let target: URL;
  try {
    target = new URL(redirectUri);
  } catch {
    throw consentPageError('redirect_uri_mismatch', 'redirect_uri is not an absolute URL');
  }
  if (target.protocol !== 'http:' && target.protocol !== 'https:') {
    throw consentPageError('redirect_uri_mismatch', 'redirect_uri must use http or https');
  }
  if (query.get('response_type') !== 'code') {
    throw consentPageError('invalid_request', 'response_type must be "code"');
  }
  const requested = (query.get('scope') ?? '').split(/\s+/).filter(Boolean);
  if (requested.length === 0) throw consentPageError('invalid_request', 'Missing required parameter: scope');

  const state = query.get('state');
  const redirect = (params: Record<string, string>): Reply => {
    for (const [key, value] of Object.entries(params)) target.searchParams.set(key, value);
    if (state !== null) target.searchParams.set('state', state);
    return { status: 302, headers: { Location: target.toString() } };
  };

  // Granular consent: the user may tick only some scopes; none ticked comes back as a denial.
  const granted = requested.filter((scope) => scenario.grantedScopes.includes(scope));
  if (scenario.denyConsent || granted.length === 0) return redirect({ error: 'access_denied' });

  const code = newSecret('4/fake-code-');
  codes.set(code, {
    clientId,
    redirectUri,
    scopes: granted,
    offline: query.get('access_type') === 'offline',
    expiresAt: Date.now() + CODE_TTL_MS,
  });
  return redirect({ code, scope: granted.join(' ') });
}

/** Form parameters of a token or revoke call; JSON bodies and HTTP Basic client credentials also work. */
async function readParams(req: IncomingMessage): Promise<URLSearchParams> {
  const text = await readBody(req);
  let params = new URLSearchParams(text);
  if ((req.headers['content-type'] ?? '').includes('application/json')) {
    params = new URLSearchParams();
    for (const [key, value] of Object.entries(asRecord(parseJson(text)) ?? {})) params.set(key, String(value));
  }
  const basic = /^Basic\s+(\S+)$/i.exec(req.headers.authorization ?? '')?.[1];
  if (basic && !params.has('client_id')) {
    const [id, ...secret] = Buffer.from(basic, 'base64').toString('utf8').split(':');
    params.set('client_id', id);
    params.set('client_secret', secret.join(':'));
  }
  return params;
}

function issueAccessToken(grant: Grant, now: number): string {
  for (const [token, entry] of accessTokens) {
    if (entry.expiresAt <= now) accessTokens.delete(token);
  }
  const token = newSecret('fake-access.');
  accessTokens.set(token, { grant, expiresAt: now + ACCESS_TOKEN_TTL_S * 1000 });
  return token;
}

function exchangeToken(params: URLSearchParams): Reply {
  const now = Date.now();
  const clientId = params.get('client_id');
  if (!clientId || !params.get('client_secret')) {
    throw oauthError(401, 'invalid_client', 'The OAuth client was not found.');
  }

  const grantType = params.get('grant_type');
  if (grantType === 'authorization_code') {
    const code = params.get('code') ?? '';
    const pending = codes.get(code);
    // A code works once, whatever the outcome.
    codes.delete(code);
    if (!pending || pending.expiresAt <= now || pending.clientId !== clientId) {
      throw oauthError(400, 'invalid_grant', 'Malformed auth code.');
    }
    if (params.get('redirect_uri') !== pending.redirectUri) {
      throw oauthError(400, 'redirect_uri_mismatch', 'Bad Request');
    }
    const grant: Grant = { clientId, scopes: pending.scopes, revoked: false };
    const body: Json = {
      access_token: issueAccessToken(grant, now),
      expires_in: ACCESS_TOKEN_TTL_S,
      scope: grant.scopes.join(' '),
      token_type: 'Bearer',
    };
    if (pending.offline) {
      // The slashes are deliberate: real codes and refresh tokens need URL-encoding too.
      const refreshToken = newSecret('fake-refresh//');
      refreshTokens.set(refreshToken, grant);
      body.refresh_token = refreshToken;
    }
    log.tokenExchanges += 1;
    return { status: 200, body };
  }

  if (grantType === 'refresh_token') {
    const grant = refreshTokens.get(params.get('refresh_token') ?? '');
    if (scenario.invalidGrant || !grant || grant.revoked) {
      throw oauthError(400, 'invalid_grant', 'Token has been expired or revoked.');
    }
    if (grant.clientId !== clientId) throw oauthError(401, 'unauthorized_client', 'Unauthorized');
    log.tokenRefreshes += 1;
    return {
      status: 200,
      body: {
        access_token: issueAccessToken(grant, now),
        expires_in: ACCESS_TOKEN_TTL_S,
        scope: grant.scopes.join(' '),
        token_type: 'Bearer',
      },
    };
  }

  throw oauthError(400, 'unsupported_grant_type', `Invalid grant_type: ${grantType ?? ''}`);
}

/** Revoking either token ends the whole grant, as it does at Google. */
function revokeToken(token: string | null): Reply {
  if (!token) throw oauthError(400, 'invalid_request', 'Missing required parameter: token');
  const grant = refreshTokens.get(token) ?? accessTokens.get(token)?.grant;
  if (!grant || grant.revoked) throw oauthError(400, 'invalid_token', 'Token expired or revoked');
  grant.revoked = true;
  for (const [key, value] of refreshTokens) if (value === grant) refreshTokens.delete(key);
  for (const [key, value] of accessTokens) if (value.grant === grant) accessTokens.delete(key);
  log.revoked.push(token);
  return { status: 200, body: {} };
}

// ---------------------------------------------------------------------------
// Health API: shared checks
// ---------------------------------------------------------------------------

type RollupType = {
  [K in GoogleDataType]: (typeof GOOGLE_DATA_TYPES)[K]['kind'] extends 'rollup' ? K : never;
}[GoogleDataType];
type ListedType = Exclude<GoogleDataType, RollupType>;

const isDataType = (value: string): value is GoogleDataType => Object.hasOwn(GOOGLE_DATA_TYPES, value);
const isRollupType = (type: GoogleDataType): type is RollupType => GOOGLE_DATA_TYPES[type].kind === 'rollup';

/** `body-fat` -> `bodyFat`: the payload key of a data type. */
const camelCase = (type: string) => type.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());

function authenticate(req: IncomingMessage, now: number): Grant {
  const token = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? '')?.[1];
  if (!token) throw unauthenticated('Missing access token');
  const entry = accessTokens.get(token);
  if (!entry || entry.grant.revoked) throw unauthenticated('Invalid access token');
  if (entry.expiresAt <= now) throw unauthenticated('Token expired');
  return entry.grant;
}

function requireScope(grant: Grant, anyOf: string[]): void {
  if (anyOf.some((scope) => grant.scopes.includes(scope))) return;
  const message = 'Request had insufficient authentication scopes.';
  throw googleError(403, 'PERMISSION_DENIED', message, 'MISSING_OAUTH_SCOPE', { requiredScopes: anyOf.join(' ') });
}

function failIfScheduled(): void {
  const plan = scenario.failEvery;
  if (!plan) return;
  apiCalls += 1;
  if (apiCalls % plan.n !== 0) return;
  throw plan.status === 429
    ? googleError(429, 'RESOURCE_EXHAUSTED', 'Quota exceeded for health.googleapis.com.', 'RATE_LIMIT_EXCEEDED')
    : googleError(503, 'UNAVAILABLE', 'The service is currently unavailable.');
}

/** Page size after the type's default and maximum, and the scenario's own cap. */
function pageSizeOf(raw: unknown, fallback: number, max: number): number {
  let size = fallback;
  if (raw !== undefined && raw !== null && raw !== '') {
    const requested = Number(raw);
    if (!Number.isInteger(requested) || requested < 0) {
      throw invalidArgument('page_size must be a non-negative integer.');
    }
    if (requested > 0) size = Math.min(requested, max);
  }
  return scenario.pageSize ? Math.min(size, scenario.pageSize) : size;
}

/** Offset pagination; the token is tied to the query, which must be repeated unchanged. */
function paginate<T>(items: T[], size: number, token: unknown, query: string): { page: T[]; nextPageToken?: string } {
  const fingerprint = hash32(query).toString(36);
  let offset = 0;
  if (token !== undefined && token !== null && token !== '') {
    const parsed = asRecord(parseJson(Buffer.from(String(token), 'base64url').toString('utf8')));
    const from = parsed?.o;
    if (!parsed || parsed.q !== fingerprint || typeof from !== 'number' || !Number.isInteger(from) || from < 0) {
      throw invalidArgument('The page token does not belong to this request.', 'INVALID_PAGE_TOKEN');
    }
    offset = from;
  }
  const end = offset + size;
  const nextPageToken =
    end < items.length ? Buffer.from(JSON.stringify({ o: end, q: fingerprint })).toString('base64url') : undefined;
  return { page: items.slice(offset, end), nextPageToken };
}

// ---------------------------------------------------------------------------
// Health API: dailyRollUp
// ---------------------------------------------------------------------------

const ROLLUP_BODY_KEYS = ['range', 'windowSizeDays', 'pageSize', 'pageToken', 'dataSourceFamily'];
const DATA_SOURCE_FAMILIES = ['all-sources', 'google-wearables', 'google-sources', 'self-sources'].map(
  (family) => `users/me/dataSourceFamilies/${family}`,
);
/** Only data written by the calling client: the fake user has none. */
const SELF_SOURCES = DATA_SOURCE_FAMILIES[3];

function checkFamily(family: unknown): void {
  if (family === undefined || family === null) return;
  if (typeof family !== 'string' || !DATA_SOURCE_FAMILIES.includes(family)) {
    throw invalidArgument('data_source_family must be a full name such as users/me/dataSourceFamilies/all-sources.');
  }
}

/** A `CivilDateTime` of the request, as a date and the seconds after its midnight. */
function parseCivilDateTime(value: unknown, label: string): { date: string; secondsOfDay: number } {
  const date = asRecord(asRecord(value)?.date);
  const time = asRecord(asRecord(value)?.time) ?? {};
  const whole = (part: unknown, min: number, max: number): number => {
    const number = part === undefined ? 0 : part;
    if (typeof number !== 'number' || !Number.isInteger(number) || number < min || number > max) {
      throw invalidArgument(`${label} is not a valid civil date-time.`);
    }
    return number;
  };
  if (!date) throw invalidArgument(`${label}.date is required.`);
  const text = `${pad(whole(date.year, 1, 9999), 4)}-${pad(whole(date.month, 1, 12))}-${pad(whole(date.day, 1, 31))}`;
  if (Number.isNaN(Date.parse(`${text}T00:00:00Z`)) || dateOfIndex(dayIndex(text)) !== text) {
    throw invalidArgument(`${label} is not a valid civil date-time.`);
  }
  return {
    date: text,
    secondsOfDay: whole(time.hours, 0, 23) * 3600 + whole(time.minutes, 0, 59) * 60 + whole(time.seconds, 0, 59),
  };
}

/** Steps of a day including late uploads; `undefined` when nothing was recorded. */
function stepsOf(day: FakeDay): number | undefined {
  const extra = scenario.extraSteps[day.date] ?? 0;
  return day.worn || extra > 0 ? day.steps + extra : undefined;
}

/**
 * Value of one window, or `undefined` when no day in it has data.
 * Whether Google prints a measured zero as `"0"` or leaves the field out is
 * unverified, so both forms occur: zero steps and zero active energy come as
 * `{}`, zero distance and zero active minutes are spelled out.
 */
function rollupValue(type: RollupType, days: FakeDay[]): Json | undefined {
  if (type === 'steps') {
    const counts = days.map(stepsOf).filter((count): count is number => count !== undefined);
    if (counts.length === 0) return undefined;
    return { steps: { countSum: int64OrOmit(counts.reduce((sum, count) => sum + count, 0)) } };
  }
  const worn = days.filter((day) => day.worn);
  if (worn.length === 0) return undefined;
  const total = (pick: (day: FakeDay) => number) => worn.reduce((sum, day) => sum + pick(day), 0);
  switch (type) {
    case 'distance':
      return { distance: { millimetersSum: int64(total((day) => day.distanceMm)) } };
    case 'total-calories':
      return { totalCalories: { kcalSum: round1(total((day) => day.totalKcal)) } };
    case 'active-energy-burned':
      return { activeEnergyBurned: { kcalSum: round1(total((day) => day.activeKcal)) || undefined } };
    case 'active-minutes':
      return {
        activeMinutes: {
          activeMinutesRollupByActivityLevel: LEVELS.map((activityLevel) => ({
            activityLevel,
            activeMinutesSum: int64(total((day) => day.minutes[activityLevel])),
          })),
        },
      };
  }
}

function dailyRollUp(type: RollupType, input: unknown, now: number): Reply {
  const body = asRecord(input);
  if (!body) throw invalidArgument('Invalid JSON payload received.');
  for (const key of Object.keys(body)) {
    if (!ROLLUP_BODY_KEYS.includes(key)) {
      throw invalidArgument(`Invalid JSON payload received. Unknown name "${key}": Cannot find field.`);
    }
  }
  checkFamily(body.dataSourceFamily);

  const range = asRecord(body.range);
  if (!range) throw invalidArgument('range is required.');
  const start = parseCivilDateTime(range.start, 'range.start');
  const end = parseCivilDateTime(range.end, 'range.end');
  if (start.secondsOfDay !== 0) throw invalidArgument('range.start must be the start of a civil day.');
  const startIndex = dayIndex(start.date);
  // An end inside a day still covers that day.
  const endIndex = dayIndex(end.date) + (end.secondsOfDay > 0 ? 1 : 0);
  if (endIndex <= startIndex) throw invalidArgument('range.end must be after range.start.');

  const spec: GoogleDataTypeSpec = GOOGLE_DATA_TYPES[type];
  const maxDays = spec.maxRangeDays ?? 90;
  const windowDays = body.windowSizeDays === undefined ? 1 : body.windowSizeDays;
  if (typeof windowDays !== 'number' || !Number.isInteger(windowDays) || windowDays < 1) {
    throw invalidArgument('window_size_days must be a positive integer.');
  }
  const tooLong = () =>
    invalidArgument(`window_size_days * page_size must not exceed ${maxDays} days.`, 'INVALID_ROLLUP_QUERY_DURATION');
  if (endIndex - startIndex > maxDays) throw tooLong();
  if (typeof body.pageSize === 'number' && body.pageSize * windowDays > maxDays) throw tooLong();
  const maxPage = Math.max(1, Math.floor(maxDays / windowDays));
  const pageSize = pageSizeOf(body.pageSize, maxPage, maxPage);

  const todayIndex = todayIndexAt(now);
  const points: Json[] = [];
  for (let from = startIndex; from < endIndex; from += windowDays) {
    const to = Math.min(from + windowDays, endIndex);
    const days: FakeDay[] = [];
    for (let index = from; index < to; index += 1) {
      const day = dayAt(index, todayIndex);
      if (day) days.push(day);
    }
    const value = body.dataSourceFamily === SELF_SOURCES ? undefined : rollupValue(type, days);
    if (!value) continue;
    points.push({
      civilStartTime: { date: civilDateJson(dateOfIndex(from)) },
      civilEndTime: { date: civilDateJson(dateOfIndex(to - 1)), time: { hours: 23, minutes: 59, seconds: 59 } },
      ...value,
    });
  }
  points.reverse();

  const query = `rollup|${type}|${JSON.stringify(range)}|${windowDays}`;
  const { page, nextPageToken } = paginate(points, pageSize, body.pageToken, query);
  return { status: 200, body: { rollupDataPoints: page.length > 0 ? page : undefined, nextPageToken } };
}

// ---------------------------------------------------------------------------
// Health API: list and reconcile
// ---------------------------------------------------------------------------

type FieldKind = 'physical' | 'civil' | 'date';

/**
 * Filterable members per type, after the snake_case type prefix. Anything
 * else is refused, including the members the docs name as not filterable
 * (sleep start, every exercise field other than the civil start).
 */
const FILTER_MEMBERS: Record<ListedType, Record<string, FieldKind>> = {
  sleep: { 'interval.end_time': 'physical', 'interval.civil_end_time': 'civil' },
  exercise: { 'interval.civil_start_time': 'civil' },
  'daily-resting-heart-rate': { date: 'date' },
  'daily-heart-rate-variability': { date: 'date' },
  weight: { 'sample_time.physical_time': 'physical' },
  'body-fat': { 'sample_time.physical_time': 'physical' },
};

/** Default and maximum page size: 25 for sessions, 1440 / 10000 otherwise. */
const pageLimits = (type: ListedType): [number, number] =>
  GOOGLE_DATA_TYPES[type].kind === 'session' ? [25, 25] : [1440, 10000];

interface Bound {
  member: string;
  op: '>=' | '<';
  value: number | string;
}

interface Point {
  id: string;
  /** Interval start, sample time or day: lists come newest first. */
  sortMs: number;
  /** Comparable value per filterable member: epoch ms, or a civil `YYYY-MM-DDTHH:mm:ss`. */
  fields: Record<string, number | string>;
  payload: () => Json;
}

const PHYSICAL_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
const CIVIL_TIME = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2})?$/;
const CIVIL_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** AIP-160 subset the API accepts: `field >= "value"` and `field < "value"`, joined by AND. */
function parseFilter(type: ListedType, raw: string): Bound[] {
  const text = raw.trim();
  if (!text) return [];
  if (/\sOR\s/.test(text)) throw filterError('INVALID_DATA_POINT_FILTER', 'OR is not supported.');

  const prefix = `${type.replace(/-/g, '_')}.`;
  const members = FILTER_MEMBERS[type];
  const kinds = new Set<FieldKind>();
  const bounds: Bound[] = [];
  for (const clause of text.split(/\s+AND\s+/)) {
    const match = /^([A-Za-z0-9_.-]+)\s*(>=|<=|!=|=|>|<|:)\s*(?:"([^"]*)"|(\S+))$/.exec(clause.trim());
    if (!match) throw filterError('INVALID_DATA_POINT_FILTER', `cannot parse "${clause.trim()}".`);
    const [, field, op] = match;
    const value = match[3] ?? match[4];
    if (field.includes('-')) {
      throw filterError('INVALID_DATA_POINT_FILTER', `"${field}" must be written in snake_case.`);
    }
    if (!field.startsWith(prefix)) {
      throw filterError('INVALID_DATA_POINT_FILTER', `"${field}" does not start with "${prefix}".`);
    }
    const member = field.slice(prefix.length);
    if (!Object.hasOwn(members, member)) {
      throw filterError('INVALID_DATA_POINT_FILTER_DATA_TYPE_MEMBER', `"${field}" cannot be used in a filter.`);
    }
    const kind = members[member];
    if (op !== '>=' && op !== '<') {
      throw filterError('INVALID_DATA_POINT_FILTER', `operator "${op}" is not supported; use >= and <.`);
    }
    if (kind === 'physical') {
      if (!PHYSICAL_TIME.test(value) || Number.isNaN(Date.parse(value))) {
        throw filterError('INVALID_DATA_POINT_FILTER', `"${field}" needs an RFC 3339 time with Z or an offset.`);
      }
      bounds.push({ member, op, value: Date.parse(value) });
    } else {
      if (!(kind === 'date' ? CIVIL_DATE : CIVIL_TIME).test(value)) {
        const expected = kind === 'date' ? 'YYYY-MM-DD' : 'YYYY-MM-DD or YYYY-MM-DDTHH:mm:ss';
        throw filterError('INVALID_DATA_POINT_FILTER', `"${field}" needs a civil ${expected}.`);
      }
      bounds.push({ member, op, value: value.length === 10 ? `${value}T00:00:00` : value });
    }
    kinds.add(kind);
  }
  if (kinds.has('physical') && kinds.has('civil')) {
    throw filterError('INVALID_DATA_POINT_FILTER_MIXED_TIME_RESTRICTIONS', 'physical and civil bounds cannot mix.');
  }
  return bounds;
}

function satisfies(point: Point, bound: Bound): boolean {
  const actual = point.fields[bound.member];
  const order =
    typeof actual === 'number' && typeof bound.value === 'number'
      ? actual - bound.value
      : String(actual).localeCompare(String(bound.value));
  return bound.op === '>=' ? order >= 0 : order < 0;
}

const isDeleted = (ids: string[], id: string) => ids.some((entry) => entry === id || entry.endsWith(`/${id}`));

/** Every point of a type the fake user has right now. Sessions and samples that are not over yet are hidden. */
function collectPoints(type: ListedType, now: number): Point[] {
  const todayIndex = todayIndexAt(now);
  const points: Point[] = [];
  for (let index = todayIndex; index > todayIndex - HISTORY_DAYS; index -= 1) {
    const day = dayAt(index, todayIndex);
    if (!day) continue;
    const compact = compactDate(day.date);
    const dayMs = index * DAY_MS;
    const date = civilDateJson(day.date);
    switch (type) {
      case 'sleep':
        for (const sleep of day.sleeps) {
          if (sleep.endMs > now || isDeleted(scenario.deletedSleepIds, sleep.id)) continue;
          points.push({
            id: sleep.id,
            sortMs: sleep.startMs,
            fields: { 'interval.end_time': sleep.endMs, 'interval.civil_end_time': civilString(sleep.endMs) },
            payload: () => sleepPayload(sleep),
          });
        }
        break;
      case 'exercise':
        for (const exercise of day.exercises) {
          if (exercise.endMs > now || isDeleted(scenario.deletedExerciseIds, exercise.id)) continue;
          points.push({
            id: exercise.id,
            sortMs: exercise.startMs,
            fields: { 'interval.civil_start_time': civilString(exercise.startMs) },
            payload: () => exercisePayload(exercise),
          });
        }
        break;
      case 'daily-resting-heart-rate': {
        const { restingHr } = day;
        if (restingHr === undefined) break;
        points.push({
          id: `rhr-${compact}`,
          sortMs: dayMs,
          fields: { date: `${day.date}T00:00:00` },
          payload: () => ({
            date,
            beatsPerMinute: int64(restingHr),
            dailyRestingHeartRateMetadata: { calculationMethod: 'WITH_SLEEP' },
          }),
        });
        break;
      }
      case 'daily-heart-rate-variability': {
        const { hrvMs } = day;
        if (hrvMs === undefined) break;
        points.push({
          id: `hrv-${compact}`,
          sortMs: dayMs,
          fields: { date: `${day.date}T00:00:00` },
          payload: () => ({
            date,
            averageHeartRateVariabilityMilliseconds: hrvMs,
            nonRemHeartRateBeatsPerMinute: int64((day.restingHr ?? 54) + 3),
            entropy: round1(2.4 + (hash32(compact) % 9) / 10),
            deepSleepRootMeanSquareOfSuccessiveDifferencesMilliseconds: round1(hrvMs * 0.86),
          }),
        });
        break;
      }
      case 'weight': {
        const sample = day.weight;
        if (!sample || sample.atMs > now) break;
        points.push({
          id: sample.id,
          sortMs: sample.atMs,
          fields: { 'sample_time.physical_time': sample.atMs },
          payload: () => ({ sampleTime: sampleTimeJson(sample.atMs), weightGrams: sample.value }),
        });
        break;
      }
      case 'body-fat': {
        const sample = day.bodyFat;
        if (!sample || sample.atMs > now) break;
        points.push({
          id: sample.id,
          sortMs: sample.atMs,
          fields: { 'sample_time.physical_time': sample.atMs },
          payload: () => ({ sampleTime: sampleTimeJson(sample.atMs), percentage: sample.value }),
        });
        break;
      }
    }
  }
  return points.sort((a, b) => b.sortMs - a.sortMs);
}

/** Origin of a stored record; only `list` reports it, `reconcile` never does. */
function dataSourceOf(type: ListedType): Json {
  if (type === 'weight' || type === 'body-fat') {
    return {
      recordingMethod: 'ACTIVELY_MEASURED',
      device: { formFactor: 'SCALE', manufacturer: 'Fitbit', displayName: 'Aria Air' },
      platform: 'FITBIT',
    };
  }
  const recordingMethod =
    type === 'exercise' ? 'ACTIVELY_MEASURED' : type === 'sleep' ? 'PASSIVELY_MEASURED' : 'DERIVED';
  return {
    recordingMethod,
    device: { formFactor: 'WATCH', manufacturer: 'Google', displayName: 'Pixel Watch 3' },
    platform: 'FITBIT',
  };
}

function listPoints(type: ListedType, mode: 'list' | 'reconcile', query: URLSearchParams, now: number): Reply {
  const family = query.get('dataSourceFamily') ?? query.get('data_source_family');
  checkFamily(family);
  if (family !== null && mode === 'list' && type === 'sleep') {
    throw invalidArgument('data_source_family is not supported when listing sleep; use reconcile.');
  }
  const filter = query.get('filter') ?? '';
  const bounds = parseFilter(type, filter);
  const [defaultSize, maxSize] = pageLimits(type);
  const size = pageSizeOf(query.get('pageSize') ?? query.get('page_size'), defaultSize, maxSize);

  const matching =
    family === SELF_SOURCES
      ? []
      : collectPoints(type, now).filter((point) => bounds.every((bound) => satisfies(point, bound)));
  const token = query.get('pageToken') ?? query.get('page_token');
  const { page, nextPageToken } = paginate(matching, size, token, `${mode}|${type}|${filter.trim()}`);

  const key = camelCase(type);
  const parent = `users/${scenario.healthUserId}/dataTypes/${type}/dataPoints`;
  const dataPoints = page.map((point) =>
    mode === 'reconcile'
      ? { dataPointName: `${parent}/${point.id}`, [key]: point.payload() }
      : { name: `${parent}/${point.id}`, dataSource: dataSourceOf(type), [key]: point.payload() },
  );
  return { status: 200, body: { dataPoints: dataPoints.length > 0 ? dataPoints : undefined, nextPageToken } };
}

// ---------------------------------------------------------------------------
// Health API: router
// ---------------------------------------------------------------------------

const methodNotAllowed = (allow: string) =>
  new ReplyError({ status: 405, body: { error: 'method_not_allowed' }, headers: { Allow: allow } });

async function healthApi(method: string, path: string, query: URLSearchParams, req: IncomingMessage): Promise<Reply> {
  const now = Date.now();
  const grant = authenticate(req, now);
  failIfScheduled();
  if (!scenario.accountLinked) {
    throw googleError(
      400,
      'FAILED_PRECONDITION',
      'The Google Account is not linked to a Google Health profile.',
      'ACCOUNT_NOT_LINKED',
      { redirect_uri: 'https://fitbit.google.com/auth/signup' },
    );
  }
  const checkUser = (user: string) => {
    if (user !== 'me' && user !== scenario.healthUserId) {
      throw googleError(403, 'PERMISSION_DENIED', 'The caller does not have permission');
    }
  };

  const identity = /^\/v4\/users\/([^/]+)\/identity$/.exec(path);
  if (identity) {
    if (method !== 'GET') throw methodNotAllowed('GET');
    checkUser(identity[1]);
    requireScope(grant, ALL_SCOPES);
    return {
      status: 200,
      body: {
        name: `users/${scenario.healthUserId}/identity`,
        legacyUserId: hash32(scenario.healthUserId).toString(36).toUpperCase(),
        healthUserId: scenario.healthUserId,
      },
    };
  }

  const data = /^\/v4\/users\/([^/]+)\/dataTypes\/([^/]+)\/dataPoints(?::([A-Za-z]+))?$/.exec(path);
  if (!data) throw notFound('Requested entity was not found.');
  const [, user, type, verb] = data;
  checkUser(user);
  if (!isDataType(type)) throw notFound(`Data type "${type}" is not served by this fake.`);
  requireScope(grant, [GOOGLE_HEALTH_SCOPES[GOOGLE_DATA_TYPES[type].scope]]);

  if (verb === 'dailyRollUp') {
    if (method !== 'POST') throw methodNotAllowed('POST');
    if (!isRollupType(type)) throw unimplemented(`dailyRollUp of "${type}" is not served by this fake.`);
    return dailyRollUp(type, parseJson(await readBody(req)), now);
  }
  if (verb === undefined || verb === 'reconcile') {
    if (method !== 'GET') throw methodNotAllowed('GET');
    if (isRollupType(type)) throw unimplemented(`"${type}" is served through dailyRollUp only by this fake.`);
    return listPoints(type, verb === undefined ? 'list' : 'reconcile', query, now);
  }
  throw unimplemented(`dataPoints:${verb} is not served by this fake.`);
}

// ---------------------------------------------------------------------------
// Control surface
// ---------------------------------------------------------------------------

const SCOPE_BY_KEY: Record<string, string> = GOOGLE_HEALTH_SCOPES;

function stringList(key: string, value: unknown): string[] {
  if (!Array.isArray(value) || value.some((entry) => typeof entry !== 'string')) {
    throw controlError(`${key} must be an array of strings`);
  }
  return value as string[];
}

function flag(key: string, value: unknown): boolean {
  if (typeof value !== 'boolean') throw controlError(`${key} must be a boolean`);
  return value;
}

/** Merges a control body into the scenario; nothing changes when any key is invalid. */
function applyControl(input: unknown): void {
  const body = asRecord(input);
  if (!body) throw controlError('the body must be a JSON object');
  const draft: Scenario = body.reset === true ? defaultScenario() : { ...scenario };

  for (const [key, value] of Object.entries(body)) {
    switch (key) {
      case 'reset':
        flag(key, value);
        break;
      case 'grantedScopes':
        // Short keys (`activity`, `sleep`, `metrics`) stand for the full scope URLs.
        draft.grantedScopes = stringList(key, value).map((scope) =>
          Object.hasOwn(SCOPE_BY_KEY, scope) ? SCOPE_BY_KEY[scope] : scope,
        );
        break;
      case 'denyConsent':
        draft.denyConsent = flag(key, value);
        break;
      case 'accountLinked':
        draft.accountLinked = flag(key, value);
        break;
      case 'invalidGrant':
        draft.invalidGrant = flag(key, value);
        break;
      case 'healthUserId':
        if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(value)) {
          throw controlError('healthUserId must be 1-64 letters, digits, "_" or "-"');
        }
        draft.healthUserId = value;
        break;
      case 'failEvery': {
        if (value === null) {
          draft.failEvery = null;
          break;
        }
        const plan = asRecord(value);
        const n = plan?.n;
        const status = plan?.status === 429 ? 429 : plan?.status === 503 ? 503 : undefined;
        if (!status || typeof n !== 'number' || !Number.isInteger(n) || n < 1) {
          throw controlError('failEvery must be null or { status: 429 | 503, n: positive integer }');
        }
        draft.failEvery = { status, n };
        break;
      }
      case 'pageSize': {
        const cap = value === null ? 0 : value;
        if (typeof cap !== 'number' || !Number.isInteger(cap) || cap < 0) {
          throw controlError('pageSize must be a non-negative integer (0 or null lifts the cap)');
        }
        draft.pageSize = cap || null;
        break;
      }
      case 'deletedSleepIds':
        draft.deletedSleepIds = stringList(key, value);
        break;
      case 'deletedExerciseIds':
        draft.deletedExerciseIds = stringList(key, value);
        break;
      case 'extraSteps': {
        const steps = asRecord(value);
        if (!steps) throw controlError('extraSteps must be an object of date -> steps');
        const extra: Record<string, number> = {};
        for (const [date, count] of Object.entries(steps)) {
          if (!CIVIL_DATE.test(date) || typeof count !== 'number' || !Number.isInteger(count) || count < 0) {
            throw controlError('extraSteps must map YYYY-MM-DD to a non-negative integer');
          }
          extra[date] = count;
        }
        draft.extraSteps = extra;
        break;
      }
      default:
        throw controlError(`unknown key "${key}"`);
    }
  }

  // A grant that died takes its access tokens along: the next API call gets 401
  // and the refresh that follows gets invalid_grant, without waiting an hour.
  if (draft.invalidGrant && !scenario.invalidGrant) accessTokens.clear();
  if (Object.hasOwn(body, 'failEvery') || body.reset === true) apiCalls = 0;
  scenario = draft;
}

function clearLog(): void {
  log.requests = [];
  log.revoked = [];
  log.tokenExchanges = 0;
  log.tokenRefreshes = 0;
}

// ---------------------------------------------------------------------------
// Server
// ---------------------------------------------------------------------------

function decodePath(pathname: string): string {
  try {
    return decodeURIComponent(pathname);
  } catch {
    return pathname;
  }
}

async function route(method: string, url: URL, req: IncomingMessage): Promise<Reply> {
  const path = decodePath(url.pathname);

  if (path === '/__control') {
    if (method === 'POST') applyControl(parseJson(await readBody(req)));
    else if (method !== 'GET') throw methodNotAllowed('GET, POST');
    return { status: 200, body: { scenario } };
  }
  if (path === '/__log') {
    if (method === 'DELETE') clearLog();
    else if (method !== 'GET') throw methodNotAllowed('GET, DELETE');
    return { status: 200, body: log };
  }

  if (path === '/o/oauth2/v2/auth') {
    if (method !== 'GET') throw methodNotAllowed('GET');
    return authorize(url.searchParams);
  }
  if (path === '/token') {
    if (method !== 'POST') throw methodNotAllowed('POST');
    return exchangeToken(await readParams(req));
  }
  if (path === '/revoke') {
    if (method !== 'POST') throw methodNotAllowed('POST');
    const params = await readParams(req);
    return revokeToken(params.get('token') ?? url.searchParams.get('token'));
  }
  if (path.startsWith('/v4/')) return healthApi(method, path, url.searchParams, req);

  return { status: 404, body: { error: 'not_found' } };
}

function send(res: ServerResponse, reply: Reply): void {
  const headers: Record<string, string> = { 'Cache-Control': 'no-store', ...reply.headers };
  if (reply.text !== undefined) {
    res.writeHead(reply.status, { ...headers, 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(reply.text);
  } else if (reply.body !== undefined) {
    res.writeHead(reply.status, { ...headers, 'Content-Type': 'application/json; charset=UTF-8' });
    res.end(JSON.stringify(reply.body));
  } else {
    res.writeHead(reply.status, headers);
    res.end();
  }
}

async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const method = req.method ?? 'GET';
  const url = new URL(req.url ?? '/', 'http://fake-google-health.local');
  let reply: Reply;
  try {
    reply = await route(method, url, req);
  } catch (error) {
    reply = error instanceof ReplyError ? error.reply : { status: 500, body: { error: 'internal' } };
  }
  send(res, reply);

  // Path only: the query can carry a token (`/revoke?token=`) or an OAuth code.
  if (!url.pathname.startsWith('/__')) {
    log.requests.push({ method, path: url.pathname, at: new Date().toISOString(), status: reply.status });
    if (log.requests.length > MAX_LOGGED_REQUESTS) log.requests.shift();
  }
  console.log(`${method} ${url.pathname} ${reply.status}`);
}

const server = createServer((req, res) => {
  void handle(req, res);
});

server.on('error', (error: NodeJS.ErrnoException) => {
  console.error(`fake-google-health: ${error.code ?? error.message}`);
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  // Stderr, so stdout stays one line per request.
  console.error(`fake-google-health: listening on http://${HOST}:${PORT}`);
});

function shutdown(): void {
  server.close(() => process.exit(0));
  server.closeAllConnections();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
