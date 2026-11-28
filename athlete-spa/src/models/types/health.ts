/**
 * Health sync (Google Health API + Health Connect) — what `/api/health/*`
 * returns inside `{ data }`. Hand-kept mirror of the read-API part of the
 * backend's `src/lib/health/types.ts`; change both together.
 */

export type HealthSource = 'google-health' | 'health-connect';

export type HealthScopeKey = 'activity' | 'sleep' | 'metrics';

export type DailyField =
  | 'steps'
  | 'distanceM'
  | 'totalKcal'
  | 'activeKcal'
  | 'activeMinutes'
  | 'restingHr'
  | 'hrvMs';

export type SleepStage = 'awake' | 'light' | 'deep' | 'rem';
export type StageMinutes = Partial<Record<SleepStage, number>>;
export type SleepKind = 'stages' | 'classic' | 'unknown';

export type HealthActivityType = 'run' | 'walk' | 'hike' | 'ride' | 'swim' | 'strength' | 'other';

export type HealthIngestSection = 'daily' | 'sleep' | 'workouts' | 'body';

export type HealthConnectionStatus = 'pending' | 'active' | 'reauth_required' | 'permissions_missing';

/** A value together with the source it was taken from. */
export interface Sourced<T = number> {
  value: T;
  source: HealthSource;
}

/** One civil day (`YYYY-MM-DD`); a metric with no data is absent, a measured zero is present. */
export type HealthDay = { date: string } & Partial<Record<DailyField, Sourced>>;

/** Synced body readings of one civil day. Manual measurements are merged in `useMergedMeasurements`. */
export interface HealthBodyDay {
  date: string;
  weight?: Sourced & { at: string };
  bodyFat?: Sourced & { at: string };
}

export interface HealthSleep {
  id: string;
  /** Civil day of waking up. */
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

export interface HealthWorkout {
  id: string;
  date: string;
  startAt: string;
  endAt: string;
  activityType: HealthActivityType;
  title?: string;
  /** Active time in seconds. */
  durationS: number;
  distanceM?: number;
  kcal?: number;
  avgHr?: number;
  steps?: number;
  elevationGainM?: number;
  source: HealthSource;
}

export interface HealthSummary {
  today: string;
  day: HealthDay;
  /** Last seven days ending today, oldest first. */
  week: HealthDay[];
  lastSleep?: HealthSleep;
  latestWeight?: Sourced & { at: string; date: string };
  latestBodyFat?: Sourced & { at: string; date: string };
}

export interface HealthGoogleStatus {
  /** The server has an OAuth client and an encryption key for this path. */
  configured: boolean;
  connected: boolean;
  status?: HealthConnectionStatus;
  /** The unverified-app allowance is used up; connecting is disabled. */
  capacityFull: boolean;
  missingScopes: HealthScopeKey[];
  lastSyncAt?: string;
  lastSuccessAt?: string;
  lastErrorCode?: string;
  syncing: boolean;
  backfilling: boolean;
}

export interface HealthConnectDeviceStatus {
  /** Opaque id of the phone; `enable` returns this phone's, which the app keeps to recognise itself. */
  deviceKey: string;
  model?: string;
  grantedPermissions: string[];
  lastUploadAt?: string;
  /** Last day each section is known to be complete through. */
  completeThrough: Partial<Record<HealthIngestSection, string>>;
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
  changed?: { daily: number; body: number; sleep: number; workouts: number };
  partial?: boolean;
  retryAfterSec?: number;
}
