import type { IRunningTrackPoint } from '@/models/RunningSession';

/** Distances (km) a run can hold a "fastest X km" record for. */
export const EFFORT_DISTANCES_KM = [1, 5, 10, 21.0975, 42.195] as const;

/** A step faster than this (m/s) is a GPS jump, not running. */
export const MAX_STEP_SPEED = 10;
/** Anything quicker than this pace (s/km) is a GPS glitch. */
export const MIN_PLAUSIBLE_PACE = 130;

export function distanceM(a: IRunningTrackPoint, b: IRunningTrackPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const h =
    Math.sin(toRad(b.lat - a.lat) / 2) ** 2 +
    Math.sin(toRad(b.lng - a.lng) / 2) ** 2 * Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat));
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

export interface SegmentEffort {
  seconds: number;
  /** Where in the run the segment started, in km. */
  startKm: number;
}

/** The fastest continuous stretch of each distance in a GPS trail, keyed by distance in km. */
export function bestEfforts(points: IRunningTrackPoint[] | undefined | null): Map<number, SegmentEffort> {
  const best = new Map<number, SegmentEffort>();
  if (!points || points.length < 2) return best;

  const cum = [0];
  for (let i = 1; i < points.length; i++) {
    const step = distanceM(points[i - 1], points[i]);
    const seconds = (points[i].at - points[i - 1].at) / 1000;
    cum.push(cum[i - 1] + (seconds > 0 && step / seconds <= MAX_STEP_SPEED ? step : 0));
  }

  for (const km of EFFORT_DISTANCES_KM) {
    const target = km * 1000;
    let start = 0;
    let found: SegmentEffort | null = null;
    for (let end = 1; end < points.length; end++) {
      if (cum[end] < target) continue;
      const startAt = cum[end] - target;
      while (cum[start + 1] <= startAt) start++;
      // The segment starts between two fixes, so its start time is interpolated.
      const gap = cum[start + 1] - cum[start];
      const part = gap > 0 ? (startAt - cum[start]) / gap : 0;
      const startTime = points[start].at + part * (points[start + 1].at - points[start].at);
      const seconds = (points[end].at - startTime) / 1000;
      if (seconds / km < MIN_PLAUSIBLE_PACE) continue;
      if (!found || seconds < found.seconds) found = { seconds, startKm: startAt / 1000 };
    }
    if (found) best.set(km, found);
  }
  return best;
}
