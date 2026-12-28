import type { IRunningTrackPoint } from '@/models/RunningSession';
import { distanceM, MAX_STEP_SPEED, MIN_PLAUSIBLE_PACE } from './run-efforts';

/** Bieg z pliku: kontrola punktów, dystans i czas. Czyste funkcje — bez bazy. */

export const MAX_IMPORT_POINTS = 50_000;
const MIN_DISTANCE_KM = 0.1;
const MAX_LENGTH_MS = 48 * 60 * 60_000;
/** Zegar urządzenia może się trochę spieszyć. */
const FUTURE_SLACK_MS = 5 * 60_000;
/** Ruch mierzymy co 10 m, bo pojedyncze odczyty GPS drgają. */
const MOVE_STEP_M = 10;
/** Wolniej niż 0,5 m/s to postój. */
const MIN_MOVING_SPEED = 0.5;

/** Punkty gotowe do zapisu albo `null`, gdy choć jeden jest zły. */
export function readImportPoints(value: unknown, now: number = Date.now()): IRunningTrackPoint[] | null {
  if (!Array.isArray(value) || value.length < 2 || value.length > MAX_IMPORT_POINTS) return null;
  const points: IRunningTrackPoint[] = [];
  let previous = 0;
  for (const raw of value) {
    const { lat, lng, at, alt } = (raw ?? {}) as Record<string, unknown>;
    if (typeof lat !== 'number' || typeof lng !== 'number' || typeof at !== 'number') return null;
    if (!(Math.abs(lat) <= 90) || !(Math.abs(lng) <= 180)) return null;
    if (!(at > previous) || at > now + FUTURE_SLACK_MS) return null;
    previous = at;
    points.push(typeof alt === 'number' && Number.isFinite(alt) ? { lat, lng, at, alt } : { lat, lng, at });
  }
  return previous - points[0].at <= MAX_LENGTH_MS ? points : null;
}

export interface ImportMetrics {
  start: number;
  end: number;
  distanceKm: number;
  /** Czas w ruchu. */
  durationMin: number;
  /** min/km */
  avgPace: number;
}

/** `null`, gdy z punktów nie wychodzi wiarygodny bieg. */
export function importMetrics(points: IRunningTrackPoint[]): ImportMetrics | null {
  let metres = 0;
  let movingMs = 0;
  let anchor = points[0];
  for (let i = 1; i < points.length; i++) {
    const step = distanceM(points[i - 1], points[i]);
    if (step / ((points[i].at - points[i - 1].at) / 1000) <= MAX_STEP_SPEED) metres += step;

    const moved = distanceM(anchor, points[i]);
    const last = i === points.length - 1;
    if (moved < MOVE_STEP_M && !last) continue;
    const elapsed = points[i].at - anchor.at;
    if (moved / (elapsed / 1000) >= MIN_MOVING_SPEED) movingMs += elapsed;
    anchor = points[i];
  }

  const distanceKm = Math.round(metres / 10) / 100;
  const durationMin = Math.round((movingMs / 60_000) * 100) / 100;
  if (distanceKm < MIN_DISTANCE_KM || durationMin <= 0) return null;
  const avgPace = Math.round((durationMin / distanceKm) * 100) / 100;
  if (avgPace * 60 < MIN_PLAUSIBLE_PACE) return null;
  return { start: points[0].at, end: points[points.length - 1].at, distanceKm, durationMin, avgPace };
}

export interface TimeSpan {
  start: number;
  end: number;
}

/** Ten sam bieg: wspólna co najmniej połowa krótszego z nich. */
export function isSameRun(a: TimeSpan, b: TimeSpan): boolean {
  const shared = Math.min(a.end, b.end) - Math.max(a.start, b.start);
  const shorter = Math.min(a.end - a.start, b.end - b.start);
  return shorter > 0 && shared >= shorter / 2;
}
