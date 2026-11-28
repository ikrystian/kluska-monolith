import useSWR, { type SWRConfiguration } from 'swr';
import { useAuth } from '@/contexts/AuthContext';
import { swrFetcher } from '@/lib/db-hooks';
import type {
  HealthBodyDay,
  HealthDay,
  HealthSleep,
  HealthStatus,
  HealthSummary,
  HealthWorkout,
} from '@/models/types';

/**
 * Reads of the health sync (`/api/health/*`: Google Health and Health Connect).
 *
 * Every hook here stays silent — a `null` SWR key, no request — for guests and
 * admins, whom the backend refuses, so screens that also show manual data
 * (measurements, runs) keep working without it. Keys under `/api/health` are
 * left out of the persisted cache on purpose (`lib/swr-cache`).
 */

export const HEALTH_API_PREFIX = '/api/health';

/** `YYYY-MM-DD` of a moment in the device's own time zone — the day the user means by "today". */
export function localDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** `dateKey` moved by `days` (negative goes back); calendar arithmetic, so month ends and leap years work. */
export function shiftDateKey(dateKey: string, days: number): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  return localDateKey(new Date(year, month - 1, day + days));
}

/** IANA zone of the device, sent with a sync so the server knows which day is "today" for the user. */
export function deviceTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
}

/** `true` for an account the health API serves at all (a full athlete or trainer account). */
export function useCanUseHealth(): boolean {
  const { user } = useAuth();
  return Boolean(user && !user.isGuest && user.role !== 'admin');
}

interface HealthReadOptions {
  /** A trainer reading an athlete who shares their data. */
  athleteId?: string;
  /** `false` skips the request (for example until a source is connected). */
  enabled?: boolean;
}

function useHealthRead<T>(path: string | null, opts: HealthReadOptions = {}, config?: SWRConfiguration<T>) {
  const allowed = useCanUseHealth();
  let key: string | null = null;
  if (allowed && path && opts.enabled !== false) {
    key = opts.athleteId ? `${path}${path.includes('?') ? '&' : '?'}athleteId=${encodeURIComponent(opts.athleteId)}` : path;
  }
  return useSWR<T>(key, swrFetcher, config);
}

/** Which sources are connected, what is missing, and the trainer-sharing switch. An error means the feature is off. */
export function useHealthStatus() {
  return useHealthRead<HealthStatus>(`${HEALTH_API_PREFIX}/status`, {}, { shouldRetryOnError: false });
}

/** `true` once at least one source is feeding data (a Google grant that needs re-linking still shows its history). */
export function hasHealthSource(status: HealthStatus | undefined): boolean {
  return Boolean(status?.available && (status.google.connected || status.healthConnect.enabled));
}

/** Today's metrics, the last seven days, last night's sleep and the latest weight. */
export function useHealthSummary(opts: HealthReadOptions = {}) {
  return useHealthRead<HealthSummary>(`${HEALTH_API_PREFIX}/summary?today=${localDateKey()}`, opts);
}

const rangePath = (resource: string, from: string, to: string) => `${HEALTH_API_PREFIX}/${resource}?from=${from}&to=${to}`;

export function useHealthDaily(from: string, to: string, opts: HealthReadOptions = {}) {
  return useHealthRead<HealthDay[]>(rangePath('daily', from, to), opts);
}

export function useHealthSleep(from: string, to: string, opts: HealthReadOptions = {}) {
  return useHealthRead<HealthSleep[]>(rangePath('sleep', from, to), opts);
}

export function useHealthWorkouts(from: string, to: string, opts: HealthReadOptions = {}) {
  return useHealthRead<HealthWorkout[]>(rangePath('workouts', from, to), opts);
}

/** Synced weight and body fat per day; merged with manual measurements in `useMergedMeasurements`. */
export function useHealthBody(from: string, to: string, opts: HealthReadOptions = {}) {
  return useHealthRead<HealthBodyDay[]>(rangePath('body', from, to), opts);
}
