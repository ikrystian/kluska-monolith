/**
 * Shared vocabulary of the health sync (Google Health API + Health Connect).
 *
 * Pure module: no database, no env, no `server-only` — the models, both
 * ingestion paths, the read API and `scripts/health-check.ts` all import it.
 *
 * Ground rules the rest of `src/lib/health` relies on:
 *  - every source writes its own rows; nothing is merged on write,
 *  - what the user sees is decided at read time by `resolve.ts`,
 *  - values from different sources are never added together,
 *  - health rows are reachable only through `/api/health/*`.
 */

// ---------------------------------------------------------------------------
// Sources
// ---------------------------------------------------------------------------

export const HEALTH_SOURCES = ['google-health', 'health-connect'] as const;
export type HealthSource = (typeof HEALTH_SOURCES)[number];

/** OAuth provider id of the Google path: URL folder, `integration=` value. */
export const GOOGLE_HEALTH_PROVIDER = 'google-health' as const;

/** Google rows are not tied to a phone; Health Connect rows carry the HMAC of the install id. */
export const GOOGLE_DEVICE_KEY = '';

/** At most this many phones per user upload Health Connect data; the oldest is evicted. */
export const MAX_HEALTH_CONNECT_DEVICES = 5;

// ---------------------------------------------------------------------------
// Google scopes and data types
// ---------------------------------------------------------------------------

export const GOOGLE_HEALTH_SCOPES = {
  activity: 'https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly',
  sleep: 'https://www.googleapis.com/auth/googlehealth.sleep.readonly',
  metrics: 'https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly',
} as const;
export type HealthScopeKey = keyof typeof GOOGLE_HEALTH_SCOPES;
export const HEALTH_SCOPE_KEYS = Object.keys(GOOGLE_HEALTH_SCOPES) as HealthScopeKey[];

/** Numeric fields of a `HealthDailyMetric` row. */
export const DAILY_FIELDS = [
  'steps',
  'distanceM',
  'totalKcal',
  'activeKcal',
  'activeMinutes',
  'restingHr',
  'hrvMs',
] as const;
export type DailyField = (typeof DAILY_FIELDS)[number];

/**
 * Day totals: the largest value among sources and devices wins (still one
 * row's value — never a sum). The rest are point readings: Google first.
 */
export const CUMULATIVE_DAILY_FIELDS: readonly DailyField[] = [
  'steps',
  'distanceM',
  'totalKcal',
  'activeKcal',
  'activeMinutes',
];

export type GoogleDataTypeKind = 'rollup' | 'daily-point' | 'sample' | 'session';

export interface GoogleDataTypeSpec {
  /** Scope without which the type is skipped (never an error). */
  scope: HealthScopeKey;
  kind: GoogleDataTypeKind;
  /** Daily field this type fills (rollups and daily points). */
  field?: DailyField;
  /** Largest `dailyRollUp` range the API accepts for this type, in days. */
  maxRangeDays?: number;
  /** How far back every incremental run re-reads, in days. */
  trailingDays: number;
}

/** Google Health API data types the sync reads (kebab-case = URL path segment). */
export const GOOGLE_DATA_TYPES = {
  steps: { scope: 'activity', kind: 'rollup', field: 'steps', maxRangeDays: 90, trailingDays: 3 },
  distance: { scope: 'activity', kind: 'rollup', field: 'distanceM', maxRangeDays: 90, trailingDays: 3 },
  'active-energy-burned': { scope: 'activity', kind: 'rollup', field: 'activeKcal', maxRangeDays: 90, trailingDays: 3 },
  'total-calories': { scope: 'activity', kind: 'rollup', field: 'totalKcal', maxRangeDays: 14, trailingDays: 3 },
  'active-minutes': { scope: 'activity', kind: 'rollup', field: 'activeMinutes', maxRangeDays: 14, trailingDays: 3 },
  'daily-resting-heart-rate': { scope: 'metrics', kind: 'daily-point', field: 'restingHr', trailingDays: 3 },
  'daily-heart-rate-variability': { scope: 'metrics', kind: 'daily-point', field: 'hrvMs', trailingDays: 3 },
  weight: { scope: 'metrics', kind: 'sample', trailingDays: 7 },
  'body-fat': { scope: 'metrics', kind: 'sample', trailingDays: 7 },
  sleep: { scope: 'sleep', kind: 'session', trailingDays: 7 },
  exercise: { scope: 'activity', kind: 'session', trailingDays: 7 },
} as const satisfies Record<string, GoogleDataTypeSpec>;
export type GoogleDataType = keyof typeof GOOGLE_DATA_TYPES;
export const GOOGLE_DATA_TYPE_KEYS = Object.keys(GOOGLE_DATA_TYPES) as GoogleDataType[];

/** Sync windows, in days. */
export const SYNC_WINDOWS = {
  /** First sync after connecting, done inside the request. */
  initialInlineDays: 14,
  /** History fetched right after connecting. */
  initialDays: 30,
  /** One backfill chunk per scheduled run. */
  backfillChunkDays: 30,
  /** How far back the history goes. */
  backfillLimitDays: 365,
  /** Once a day every type is re-read this far back (late watch uploads). */
  deepDays: 30,
  /** A gap since the last good run is re-read at most this far back. */
  catchUpLimitDays: 90,
} as const;

// ---------------------------------------------------------------------------
// Health Connect
// ---------------------------------------------------------------------------

/** Read permissions the Android app declares; nothing else is ever requested. */
export const HEALTH_CONNECT_PERMISSIONS = {
  steps: 'android.permission.health.READ_STEPS',
  distance: 'android.permission.health.READ_DISTANCE',
  totalCalories: 'android.permission.health.READ_TOTAL_CALORIES_BURNED',
  activeCalories: 'android.permission.health.READ_ACTIVE_CALORIES_BURNED',
  sleep: 'android.permission.health.READ_SLEEP',
  restingHeartRate: 'android.permission.health.READ_RESTING_HEART_RATE',
  heartRateVariability: 'android.permission.health.READ_HEART_RATE_VARIABILITY',
  weight: 'android.permission.health.READ_WEIGHT',
  bodyFat: 'android.permission.health.READ_BODY_FAT',
  exercise: 'android.permission.health.READ_EXERCISE',
} as const;

/**
 * Permission behind each daily field a phone can report. A field is pruned
 * from an uploaded window only while its permission is still granted —
 * otherwise revoking one permission would erase that metric's last days.
 * Health Connect has no "active minutes" type.
 */
export const HEALTH_CONNECT_DAILY_PERMISSION: Partial<Record<DailyField, string>> = {
  steps: HEALTH_CONNECT_PERMISSIONS.steps,
  distanceM: HEALTH_CONNECT_PERMISSIONS.distance,
  totalKcal: HEALTH_CONNECT_PERMISSIONS.totalCalories,
  activeKcal: HEALTH_CONNECT_PERMISSIONS.activeCalories,
  restingHr: HEALTH_CONNECT_PERMISSIONS.restingHeartRate,
  hrvMs: HEALTH_CONNECT_PERMISSIONS.heartRateVariability,
};

export const INGEST_SECTIONS = ['daily', 'sleep', 'workouts', 'body'] as const;
export type IngestSection = (typeof INGEST_SECTIONS)[number];

/** Limits of one `POST /api/health/ingest` call. */
export const INGEST_LIMITS = {
  maxBodyBytes: 512 * 1024,
  maxWindowDays: 31,
  /** A phone never uploads further back than this (Health Connect's own history limit). */
  maxLookbackDays: 30,
  maxDailyRows: 62,
  maxSleepSessions: 100,
  maxSleepStages: 400,
  maxWorkouts: 200,
  maxBodySamples: 500,
  /** Calls per user in `rateWindowMs`. */
  rateCalls: 12,
  rateWindowMs: 10 * 60_000,
} as const;

/** Plausibility bounds, shared by the ingest schema and the Google parsers. */
export const VALUE_BOUNDS = {
  steps: [0, 200_000],
  distanceM: [0, 500_000],
  kcal: [0, 30_000],
  activeMinutes: [0, 1_440],
  restingHr: [20, 250],
  hrvMs: [0, 500],
  weightKg: [20, 500],
  bodyFatPercent: [1, 80],
  sleepMinutes: [1, 36 * 60],
  workoutSeconds: [1, 48 * 3600],
  avgHr: [20, 250],
  /** Dates must fall within `[today - maxAgeDays, today + 1]`. */
  maxAgeDays: 400,
} as const;

// ---------------------------------------------------------------------------
// Rows (what the collections hold, as plain objects)
// ---------------------------------------------------------------------------

export const BODY_SAMPLE_KINDS = ['weight', 'body_fat'] as const;
export type BodySampleKind = (typeof BODY_SAMPLE_KINDS)[number];

export const SLEEP_STAGES = ['awake', 'light', 'deep', 'rem'] as const;
export type SleepStage = (typeof SLEEP_STAGES)[number];
export type StageMinutes = Partial<Record<SleepStage, number>>;

/** `stages` = the source reported sleep phases; `classic` = asleep/restless only. */
export type SleepKind = 'stages' | 'classic' | 'unknown';

export const ACTIVITY_TYPES = ['run', 'walk', 'hike', 'ride', 'swim', 'strength', 'other'] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

/** Columns every health row carries. */
export interface HealthRowKey {
  ownerId: string;
  source: HealthSource;
  /** `GOOGLE_DEVICE_KEY` for Google rows. */
  deviceKey: string;
  /** `HealthConnection._id` that wrote the row; rows of a dead connection are never shown. */
  connectionId: string;
}

export interface HealthDailyRow extends HealthRowKey, Partial<Record<DailyField, number>> {
  /** `YYYY-MM-DD` exactly as the source reported it. The server never recomputes it. */
  date: string;
  syncedAt?: Date;
}

export interface HealthBodySampleRow extends HealthRowKey {
  kind: BodySampleKind;
  /** Google `name`, Health Connect `metadata.id`. */
  sourceId: string;
  at: Date;
  /** UTC offset of the reading in minutes, when the source gave one. */
  offsetMin?: number;
  /** Civil day of the reading, `YYYY-MM-DD`. */
  date: string;
  /** Kilograms for `weight`, percent for `body_fat`. */
  value: number;
}

export interface HealthSleepRow extends HealthRowKey {
  /** Google `dataPointName`, Health Connect `metadata.id`. */
  sourceId: string;
  startAt: Date;
  endAt: Date;
  /** Civil day of waking up, `YYYY-MM-DD`. */
  date: string;
  isMainSleep?: boolean;
  kind: SleepKind;
  minutesAsleep: number;
  minutesInBed?: number;
  minutesAwake?: number;
  /** Totals per phase; the phase timeline is deliberately not stored. */
  stageMinutes?: StageMinutes;
  sourceUpdatedAt?: Date;
}

export interface HealthWorkoutRow extends HealthRowKey {
  sourceId: string;
  activityType: ActivityType;
  /** Source's own type name, kept for diagnostics (`RUNNING`, `EXERCISE_TYPE_RUNNING`…). */
  rawType?: string;
  title?: string;
  startAt: Date;
  endAt: Date;
  /** Civil day of the start, `YYYY-MM-DD`. */
  date: string;
  /** Active time in seconds. */
  durationS: number;
  distanceM?: number;
  kcal?: number;
  avgHr?: number;
  steps?: number;
  elevationGainM?: number;
  sourceUpdatedAt?: Date;
}

// ---------------------------------------------------------------------------
// Connection state
// ---------------------------------------------------------------------------

export const CONNECTION_STATUSES = ['pending', 'active', 'reauth_required', 'permissions_missing'] as const;
export type ConnectionStatus = (typeof CONNECTION_STATUSES)[number];

export const CONSENT_EVENT_TYPES = [
  'consent',
  'connect',
  'disconnect',
  'scopes_changed',
  'share_on',
  'share_off',
  'reauth_required',
  'data_deleted',
] as const;
export type ConsentEventType = (typeof CONSENT_EVENT_TYPES)[number];

/** Machine codes the API answers with (`{ error: code }`) and the SPA maps to texts. */
export const HEALTH_ERROR_CODES = [
  'unauthorized',
  'forbidden',
  'not_shared',
  'not_available',
  'config_error',
  'consent_required',
  'capacity_full',
  'full_account_required',
  'invalid_request',
  'invalid_ticket',
  'invalid_state',
  'invalid_code',
  'access_denied',
  'no_scopes',
  'no_refresh_token',
  'no_health_profile',
  'legacy_account',
  'already_linked',
  'token_exchange_failed',
  'not_connected',
  'not_enabled',
  'rate_limited',
  'reauth_required',
  'scope_missing',
  'upstream_unavailable',
  'internal',
] as const;
export type HealthErrorCode = (typeof HEALTH_ERROR_CODES)[number];

// ---------------------------------------------------------------------------
// Read API (what `/api/health/*` returns inside `{ data }`)
// ---------------------------------------------------------------------------

/** A value together with the source it was taken from. */
export interface Sourced<T = number> {
  value: T;
  source: HealthSource;
}

export type ResolvedDay = { date: string } & Partial<Record<DailyField, Sourced>>;

/** Synced body readings of one civil day (manual measurements are merged in the client). */
export interface ResolvedBodyDay {
  date: string;
  weight?: Sourced & { at: string };
  bodyFat?: Sourced & { at: string };
}

export interface ResolvedSleep {
  /** Stable for the winning row: `<source>:<sourceId>`; trainers get an opaque index instead. */
  id: string;
  date: string;
  startAt: string;
  endAt: string;
  isMainSleep: boolean;
  kind: SleepKind;
  minutesAsleep: number;
  minutesInBed?: number;
  minutesAwake?: number;
  stageMinutes?: StageMinutes;
  source: HealthSource;
}

export interface ResolvedWorkout {
  id: string;
  date: string;
  startAt: string;
  endAt: string;
  activityType: ActivityType;
  title?: string;
  durationS: number;
  distanceM?: number;
  kcal?: number;
  avgHr?: number;
  steps?: number;
  elevationGainM?: number;
  source: HealthSource;
}

export interface HealthSummary {
  /** The client's own "today", echoed back. */
  today: string;
  day: ResolvedDay;
  /** Last seven days ending today, oldest first; days without data are present with only `date`. */
  week: ResolvedDay[];
  lastSleep?: ResolvedSleep;
  latestWeight?: Sourced & { at: string; date: string };
  latestBodyFat?: Sourced & { at: string; date: string };
}

export interface HealthGoogleStatus {
  /** OAuth client and encryption key are present on the server. */
  configured: boolean;
  connected: boolean;
  status?: ConnectionStatus;
  /** The unverified-app allowance is used up; connecting is disabled. */
  capacityFull: boolean;
  missingScopes: HealthScopeKey[];
  lastSyncAt?: string;
  lastSuccessAt?: string;
  lastErrorCode?: HealthErrorCode;
  syncing: boolean;
  /** History is still being fetched in the background. */
  backfilling: boolean;
}

export interface HealthConnectDeviceStatus {
  /**
   * Opaque id of the phone (a keyed hash of its install id). `enable` returns
   * the same value, so the app can tell which entry is the phone it runs on.
   */
  deviceKey: string;
  model?: string;
  grantedPermissions: string[];
  lastUploadAt?: string;
  /** Last day (`YYYY-MM-DD`) each section is known to be complete through. */
  completeThrough: Partial<Record<IngestSection, string>>;
}

export interface HealthStatus {
  /** `false` when the feature is switched off on the server. */
  available: boolean;
  consent: { current: string; accepted?: string; required: boolean };
  google: HealthGoogleStatus;
  healthConnect: { enabled: boolean; devices: HealthConnectDeviceStatus[] };
  sharing: { enabled: boolean; hasTrainer: boolean; trainerName?: string };
}

export interface HealthSyncResult {
  state: 'done' | 'running' | 'skipped';
  /** Rows inserted, changed or removed, per kind. */
  changed?: { daily: number; body: number; sleep: number; workouts: number };
  partial?: boolean;
  retryAfterSec?: number;
}
