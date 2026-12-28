import { useSyncExternalStore } from 'react';
import * as polyline from 'polyline-encoded';
import type { GeoPoint } from '@/lib/geo';
import { MAPBOX_TOKEN } from '@/lib/mapbox';
import { matchRoute, type MatchResponse } from '@/lib/route-matching';
import type { RunningSession } from '@/lib/types';

/**
 * Corrects a saved run's GPS route against the map's paths (rules:
 * lib/route-matching) and saves it. Used right after a run is recorded and by
 * the button in the run's details. A run is corrected once: matching a matched
 * route again only shaves a little more off it each time.
 */

/** Mapbox has no running profile; walking covers footpaths and parks. */
const MATCHING_URL = 'https://api.mapbox.com/matching/v5/mapbox/walking';
/** How far from a recorded point Mapbox looks for a path, in metres (at most 50). */
const SEARCH_RADIUS_M = 25;
const REQUEST_TIMEOUT_MS = 15_000;
const RETRY_DELAY_MS = 2_000;
/** Mapbox allows 300 requests a minute and doesn't tell browsers when the next minute starts. */
const RATE_LIMIT_DELAY_MS = 30_000;
/** Smaller corrections than this are not worth a write. */
const MIN_SHIFT_M = 1;

export const canCorrectRoutes = Boolean(MAPBOX_TOKEN);

export type CorrectionOutcome =
  /** Saved. */
  | 'corrected'
  /** The route already follows the map. */
  | 'unchanged'
  /** No paths near the route. */
  | 'off-path'
  /** Mapbox gave no answer; the run stays as it was. */
  | 'failed';

type CorrectableRun = Pick<RunningSession, 'id' | 'distance' | 'duration'> & { points?: GeoPoint[] };
type SaveRun = (collection: string, id: string, data: Record<string, unknown>) => Promise<unknown>;

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function requestMatch(batch: GeoPoint[]): Promise<MatchResponse> {
  const coordinates = batch.map(p => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`).join(';');
  const query = new URLSearchParams({
    geometries: 'geojson',
    overview: 'full',
    radiuses: batch.map(() => SEARCH_RADIUS_M).join(';'),
    access_token: MAPBOX_TOKEN ?? '',
  });

  for (let attempt = 0; ; attempt++) {
    const response = await fetch(`${MATCHING_URL}/${coordinates}?${query}`, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    // NoMatch and NoSegment also arrive as 200; matchRoute reads the code.
    if (response.ok) return response.json();
    const limited = response.status === 429;
    if (!(limited || response.status >= 500) || attempt > 0) throw new Error(`Map matching failed: ${response.status}`);
    await wait(limited ? RATE_LIMIT_DELAY_MS : RETRY_DELAY_MS);
  }
}

async function correct(run: CorrectableRun, save: SaveRun): Promise<CorrectionOutcome> {
  const recorded = run.points ?? [];
  let failed = false;
  const result = await matchRoute(recorded, async batch => {
    if (failed) throw new Error('Map matching unavailable');
    try {
      return await requestMatch(batch);
    } catch (error) {
      failed = true;
      throw error;
    }
  });

  // A run is corrected once, so half a correction would stay that way; the athlete can try again instead.
  if (failed || result.failedBatches > 0) return 'failed';
  if (result.matchedShare === 0) return 'off-path';
  if (result.maxShiftM < MIN_SHIFT_M) return 'unchanged';

  // Changed by the difference, not measured anew: the recorder leaves out what was walked during pauses.
  const distance = Math.max(0.01, Math.round((run.distance + result.distanceDeltaM / 1000) * 100) / 100);
  await save('runningSessions', run.id, {
    points: result.points,
    polyline: polyline.encode(result.points.map(p => [p.lat, p.lng])),
    distance,
    avgPace: Math.round((run.duration / distance) * 100) / 100,
    routeMatchedAt: new Date().toISOString(),
    originalPoints: recorded,
  });
  return 'corrected';
}

const running = new Map<string, Promise<CorrectionOutcome>>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(listener => listener());

/** One correction per run at a time: a second call joins the first. Throws when the server refuses the write. */
export function correctRunRoute(run: CorrectableRun, save: SaveRun): Promise<CorrectionOutcome> {
  const known = running.get(run.id);
  if (known) return known;
  const job = correct(run, save).finally(() => {
    running.delete(run.id);
    notify();
  });
  running.set(run.id, job);
  notify();
  return job;
}

/** Whether the run's route is being corrected now, also when that started on another screen. */
export function useIsCorrectingRoute(runId: string | undefined): boolean {
  return useSyncExternalStore(
    listener => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => runId !== undefined && running.has(runId)
  );
}
