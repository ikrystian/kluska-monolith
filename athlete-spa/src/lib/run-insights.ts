import { haversine, smoothAltitudes, type GeoPoint, type RunSplit } from '@/lib/geo';

/** A split this long counts as a whole kilometre; the last, partial one is not comparable. */
export const FULL_SPLIT_M = 950;
/** Shorter runs have halves too short to say anything about pacing. */
const MIN_HALVES_M = 2000;
const PROFILE_SAMPLES = 90;

export const isFullSplit = (split: RunSplit) => split.distanceM >= FULL_SPLIT_M;

/** Fastest whole kilometre, or `null` when there are fewer than two to compare. */
export function fastestSplit(splits: RunSplit[]): RunSplit | null {
  const full = splits.filter(isFullSplit);
  if (full.length < 2) return null;
  return full.reduce((best, split) => (split.avgPaceMinPerKm < best.avgPaceMinPerKm ? split : best));
}

/** A run as matching arrays: metres covered and seconds elapsed at each sample. */
export interface RunTrack {
  distM: number[];
  timeS: number[];
}

export function trackFromPoints(points: GeoPoint[]): RunTrack {
  const distM = points.length > 0 ? [0] : [];
  for (let i = 1; i < points.length; i++) distM.push(distM[i - 1] + haversine(points[i - 1], points[i]));
  return { distM, timeS: points.map(p => (p.at - points[0].at) / 1000) };
}

/** Strava streams; stops don't count, as in Strava's own average pace. */
export function trackFromStreams(distance: number[], time: number[], moving?: boolean[]): RunTrack {
  const timeS = time.length > 0 ? [0] : [];
  for (let i = 1; i < time.length; i++) {
    timeS.push(timeS[i - 1] + (moving?.[i] === false ? 0 : time[i] - time[i - 1]));
  }
  return { distM: distance, timeS };
}

/** How many s/km the second half was slower (+) or faster (−) than the first. */
export function secondHalfDelta({ distM, timeS }: RunTrack): number | null {
  if (distM.length < 2 || distM.length !== timeS.length) return null;
  const last = distM.length - 1;
  const total = distM[last];
  if (total < MIN_HALVES_M) return null;
  const mid = distM.findIndex(d => d >= total / 2);
  const first = timeS[mid] / distM[mid];
  const second = (timeS[last] - timeS[mid]) / (total - distM[mid]);
  const delta = (second - first) * 1000;
  return Number.isFinite(delta) ? delta : null;
}

export interface ElevationProfile {
  samples: { km: number; alt: number }[];
  min: number;
  max: number;
  totalKm: number;
}

/** Altitude along the route, thinned out for a chart; `null` without altitude data. */
export function elevationProfile(distM: number[], altitudes: (number | null)[]): ElevationProfile | null {
  if (distM.length !== altitudes.length) return null;
  const all = altitudes.flatMap((alt, i) => (alt == null ? [] : [{ km: distM[i] / 1000, alt }]));
  if (all.length < 10) return null;
  const step = Math.max(1, Math.ceil(all.length / PROFILE_SAMPLES));
  const samples = all.filter((_, i) => i % step === 0 || i === all.length - 1);
  const alts = samples.map(s => s.alt);
  return { samples, min: Math.min(...alts), max: Math.max(...alts), totalKm: distM[distM.length - 1] / 1000 };
}

/** GPS altitude from a phone jitters, so our own points are smoothed first. */
export const profileFromPoints = (points: GeoPoint[]) =>
  elevationProfile(trackFromPoints(points).distM, smoothAltitudes(points));
