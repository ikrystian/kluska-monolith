import { haversine, type GeoPoint } from './geo';

/**
 * Snaps a recorded GPS trail to the paths and roads of the map (map matching).
 *
 * The trail is thinned to one anchor every few seconds of running, the anchors
 * go to the matcher in batches, and the stretch between two neighbouring
 * anchors moves onto the map only when the match is believable. Everything else
 * (a lawn, a beach, a failed request) keeps its recorded points. Every
 * recorded point keeps its time and altitude, so splits still add up.
 *
 * No network here: see lib/run-route-correction for the Mapbox call.
 */

type LngLat = [number, number];

/** The parts of Mapbox's Map Matching answer used here. */
export interface MatchResponse {
  code: string;
  matchings?: { geometry: { coordinates: LngLat[] }; legs: { distance: number }[] }[];
  tracepoints?: ({ matchings_index: number; waypoint_index: number | null; location: LngLat } | null)[];
}

/** Asks for one batch of at most MAX_BATCH points; throws when no usable answer came. */
export type MatchRequest = (batch: GeoPoint[]) => Promise<MatchResponse>;

export interface RouteMatchResult {
  points: GeoPoint[];
  /** How much longer (or shorter) the route became, in metres. */
  distanceDeltaM: number;
  /** 0–1 share of the route's length that lies on the map's paths. */
  matchedShare: number;
  /** The furthest any recorded point moved, in metres. */
  maxShiftM: number;
  /** Batches that got no answer; their points stay as recorded. */
  failedBatches: number;
}

/** Mapbox accepts up to 100 coordinates per request. */
export const MAX_BATCH = 100;
/** Neighbouring batches share this many anchors: a match is least certain at its ends. */
const BATCH_OVERLAP = 10;
/** A batch refused because some point has no path nearby is halved, down to this size. */
const MIN_BATCH = 7;
/** About 5 s of running, the spacing Mapbox matches best. */
const ANCHOR_SPACING_M = 15;
/** A longer jump between fixes is a pause or lost signal, with nothing recorded to match. */
const MAX_GAP_M = 150;
/** A point further than this from the path was not on it. */
const MAX_SHIFT_M = 25;
/** The path between two anchors may be this much longer than recorded, else it is a detour. */
const MAX_DETOUR = 1.5;
const DETOUR_SLACK_M = 12;
/** Shorter matched stretches are chance crossings of a path. */
const MIN_MATCHED_M = 60;
/** Where the route leaves the map's paths, it eases back to the recorded trail over this distance. */
const EASE_M = 30;
/** Bends of the path this close to a point add nothing. */
const MIN_VERTEX_GAP_M = 1;

const metres = (a: LngLat, b: LngLat) =>
  haversine({ lng: a[0], lat: a[1], at: 0 }, { lng: b[0], lat: b[1], at: 0 });

const toLngLat = (p: GeoPoint): LngLat => [p.lng, p.lat];

const lerp = (a: number, b: number, f: number) => a + (b - a) * f;

function lineLengths(line: LngLat[]): number[] {
  const out = [0];
  for (let i = 1; i < line.length; i++) out.push(out[i - 1] + metres(line[i - 1], line[i]));
  return out;
}

/** The piece of `line` between two distances along it, ends included. */
function sliceLine(line: LngLat[], lengths: number[], from: number, to: number): LngLat[] {
  const at = (d: number): LngLat => {
    let i = 1;
    while (i < line.length - 1 && lengths[i] < d) i++;
    const span = lengths[i] - lengths[i - 1];
    const f = span > 0 ? Math.min(1, Math.max(0, (d - lengths[i - 1]) / span)) : 0;
    return [lerp(line[i - 1][0], line[i][0], f), lerp(line[i - 1][1], line[i][1], f)];
  };
  return [at(from), ...line.filter((_, i) => lengths[i] > from && lengths[i] < to), at(to)];
}

/** Indexes of the points sent to the matcher: the first, the last and one every ANCHOR_SPACING_M. */
function pickAnchors(points: GeoPoint[], from: number, to: number): number[] {
  const anchors = [from];
  for (let i = from + 1; i < to; i++) {
    if (haversine(points[anchors[anchors.length - 1]], points[i]) >= ANCHOR_SPACING_M) anchors.push(i);
  }
  if (to > from) anchors.push(to);
  return anchors;
}

/** Cuts anchors into overlapping batches of at most MAX_BATCH. */
export function splitBatches(anchors: number[]): number[][] {
  const batches: number[][] = [];
  for (let start = 0; ; start += MAX_BATCH - BATCH_OVERLAP) {
    batches.push(anchors.slice(start, start + MAX_BATCH));
    if (start + MAX_BATCH >= anchors.length) return batches;
  }
}

/** The path between two neighbouring anchors, keyed by the index of the first one. */
interface MatchedLeg {
  end: number;
  path: LngLat[];
  /** Where the anchors at both ends sit in the batch: the further from its edge, the better. */
  margin: number;
}

function readLegs(points: GeoPoint[], batch: number[], response: MatchResponse): Map<number, MatchedLeg> {
  const legs = new Map<number, MatchedLeg>();
  const lines = (response.matchings ?? []).map(({ geometry, legs: parts }) => {
    const line = geometry.coordinates;
    const lengths = lineLengths(line);
    const ends = [0];
    for (const part of parts) ends.push(ends[ends.length - 1] + part.distance);
    // Mapbox measures distance slightly differently, so its legs are scaled to the drawn line.
    const sum = ends[ends.length - 1];
    const scale = sum > 0 ? lengths[lengths.length - 1] / sum : 0;
    return { line, lengths, ends: ends.map(d => d * scale) };
  });

  for (let i = 0; i + 1 < batch.length; i++) {
    const a = response.tracepoints?.[i];
    const b = response.tracepoints?.[i + 1];
    if (!a || !b || a.matchings_index !== b.matchings_index) continue;
    if (a.waypoint_index == null || b.waypoint_index !== a.waypoint_index + 1) continue;
    const match = lines[a.matchings_index];
    if (!match || match.line.length < 2 || b.waypoint_index >= match.ends.length) continue;

    legs.set(batch[i], {
      end: batch[i + 1],
      path: sliceLine(match.line, match.lengths, match.ends[a.waypoint_index], match.ends[b.waypoint_index]),
      margin: Math.min(i, batch.length - 2 - i),
    });
  }
  return legs;
}

interface PlacedLeg {
  path: LngLat[];
  lengths: number[];
  /** For each point of the leg (both anchors included), how far along the path it lies. */
  along: number[];
  recordedM: number;
}

/** Spreads the leg's points along its path; `null` when the path is not where the athlete ran. */
function placeLeg(points: GeoPoint[], start: number, leg: MatchedLeg): PlacedLeg | null {
  const recorded = [0];
  for (let i = start + 1; i <= leg.end; i++) {
    recorded.push(recorded[recorded.length - 1] + haversine(points[i - 1], points[i]));
  }
  const recordedM = recorded[recorded.length - 1];
  const lengths = lineLengths(leg.path);
  const pathM = lengths[lengths.length - 1];
  if (pathM > recordedM * MAX_DETOUR + DETOUR_SLACK_M) return null;
  if (recordedM > pathM * MAX_DETOUR + DETOUR_SLACK_M) return null;

  const along = recorded.map(d => (recordedM > 0 ? (d / recordedM) * pathM : 0));
  const tooFar = along.some((d, i) => {
    const [spot] = sliceLine(leg.path, lengths, d, d);
    return metres(spot, toLngLat(points[start + i])) > MAX_SHIFT_M;
  });
  return tooFar ? null : { path: leg.path, lengths, along, recordedM };
}

/** Legs of all batches, asking again in halves when one stray point spoils a batch. */
async function requestLegs(
  points: GeoPoint[],
  batch: number[],
  request: MatchRequest,
  onFailure: () => void
): Promise<Map<number, MatchedLeg>> {
  let response: MatchResponse;
  try {
    response = await request(batch.map(i => points[i]));
  } catch {
    onFailure();
    return new Map();
  }
  if (response.code === 'Ok') return readLegs(points, batch, response);
  if (response.code !== 'NoSegment' && response.code !== 'NoMatch') {
    onFailure();
    return new Map();
  }
  if (batch.length < MIN_BATCH * 2) return new Map();
  const middle = batch.length >> 1;
  const first = await requestLegs(points, batch.slice(0, middle + 1), request, onFailure);
  const second = await requestLegs(points, batch.slice(middle), request, onFailure);
  return new Map([...first, ...second]);
}

export async function matchRoute(points: GeoPoint[], request: MatchRequest): Promise<RouteMatchResult> {
  let failedBatches = 0;
  const matched = new Map<number, MatchedLeg>();

  for (let from = 0; from < points.length; ) {
    let to = from;
    while (to + 1 < points.length && haversine(points[to], points[to + 1]) <= MAX_GAP_M) to++;
    const anchors = pickAnchors(points, from, to);
    if (anchors.length >= 3) {
      for (const batch of splitBatches(anchors)) {
        const legs = await requestLegs(points, batch, request, () => failedBatches++);
        for (const [start, leg] of legs) {
          const known = matched.get(start);
          if (!known || leg.margin > known.margin) matched.set(start, leg);
        }
      }
    }
    from = to + 1;
  }

  const { placed, matchedM } = believableLegs(points, matched);
  let recordedM = 0;
  for (let i = 1; i < points.length; i++) recordedM += haversine(points[i - 1], points[i]);

  if (placed.size === 0) return { points, distanceDeltaM: 0, matchedShare: 0, maxShiftM: 0, failedBatches };

  const { route, maxShiftM } = buildRoute(points, placed);
  let routeM = 0;
  for (let i = 1; i < route.length; i++) routeM += haversine(route[i - 1], route[i]);
  return {
    points: route,
    distanceDeltaM: routeM - recordedM,
    matchedShare: recordedM > 0 ? Math.min(1, matchedM / recordedM) : 0,
    maxShiftM,
    failedBatches,
  };
}

/** Drops implausible legs, then matched stretches too short to mean anything. */
function believableLegs(points: GeoPoint[], matched: Map<number, MatchedLeg>) {
  const placed = new Map<number, PlacedLeg>();
  let matchedM = 0;
  let stretch: [number, PlacedLeg][] = [];
  let previous: { end: number; tail: LngLat } | null = null;

  const closeStretch = () => {
    const length = stretch.reduce((sum, [, leg]) => sum + leg.recordedM, 0);
    if (length >= MIN_MATCHED_M) {
      for (const [start, leg] of stretch) placed.set(start, leg);
      matchedM += length;
    }
    stretch = [];
  };

  for (const [start, leg] of [...matched].sort((a, b) => a[0] - b[0])) {
    const candidate = placeLeg(points, start, leg);
    if (!candidate) continue;
    // Two batches can put the shared anchor on different paths; the stretch ends there.
    const joins = previous !== null && previous.end === start && metres(previous.tail, candidate.path[0]) < MAX_SHIFT_M;
    if (!joins) closeStretch();
    stretch.push([start, candidate]);
    previous = { end: leg.end, tail: candidate.path[candidate.path.length - 1] };
  }
  closeStretch();
  return { placed, matchedM };
}

/** The final route: matched legs along their paths, the rest as recorded and eased into them. */
function buildRoute(points: GeoPoint[], placed: Map<number, PlacedLeg>) {
  const snapped: (LngLat | null)[] = points.map(() => null);
  /** Bends of the path between point i and i + 1, with their share of the way between the two. */
  const bends = new Map<number, { spot: LngLat; f: number }[]>();

  for (const [start, { path, lengths, along }] of placed) {
    along.forEach((d, i) => {
      snapped[start + i] ??= sliceLine(path, lengths, d, d)[0];
      if (i === 0) return;
      const from = along[i - 1];
      const inside = path.flatMap((spot, k) =>
        lengths[k] > from + MIN_VERTEX_GAP_M && lengths[k] < d - MIN_VERTEX_GAP_M
          ? [{ spot, f: (lengths[k] - from) / (d - from) }]
          : []
      );
      if (inside.length > 0) bends.set(start + i - 1, inside);
    });
  }

  const eased = easeOffsets(points, snapped);
  let maxShiftM = 0;
  const route: GeoPoint[] = [];
  points.forEach((point, i) => {
    const [lng, lat] = eased[i];
    maxShiftM = Math.max(maxShiftM, metres(eased[i], toLngLat(point)));
    route.push({ ...point, lat, lng });

    const next = points[i + 1];
    for (const { spot, f } of bends.get(i) ?? []) {
      const alt = point.alt != null && next.alt != null ? lerp(point.alt, next.alt, f) : undefined;
      route.push({ lat: spot[1], lng: spot[0], at: Math.round(lerp(point.at, next.at, f)), ...(alt != null ? { alt } : {}) });
    }
  });
  return { route, maxShiftM };
}

/**
 * Next to a matched stretch the recorded points take over part of its shift, less
 * with every metre: a sideways jump would look wrong and add distance.
 */
function easeOffsets(points: GeoPoint[], snapped: (LngLat | null)[]): LngLat[] {
  const out = points.map((p, i) => snapped[i] ?? toLngLat(p));

  for (let i = 0; i < points.length; i++) {
    if (snapped[i]) continue;
    let end = i;
    while (end < points.length && !snapped[end]) end++;

    const along = [0];
    for (let k = Math.max(i, 1); k <= Math.min(end, points.length - 1); k++) {
      along.push(along[along.length - 1] + haversine(points[k - 1], points[k]));
    }
    // With no point before the gap, `along` starts at its first point instead.
    const shift = i === 0 ? 0 : 1;
    const total = along[along.length - 1];
    const reach = Math.min(EASE_M, total);
    const offsetAt = (k: number): LngLat => {
      const spot = snapped[k];
      return spot ? [spot[0] - points[k].lng, spot[1] - points[k].lat] : [0, 0];
    };
    const before = i > 0 ? offsetAt(i - 1) : [0, 0];
    const after = end < points.length ? offsetAt(end) : [0, 0];
    for (let k = i; k < end; k++) {
      const d = along[k - i + shift];
      const w1 = reach > 0 ? Math.max(0, 1 - d / reach) : 0;
      const w2 = reach > 0 ? Math.max(0, 1 - (total - d) / reach) : 0;
      out[k] = [points[k].lng + before[0] * w1 + after[0] * w2, points[k].lat + before[1] * w1 + after[1] * w2];
    }
    i = end;
  }
  return out;
}
