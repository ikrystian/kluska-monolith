import assert from 'node:assert/strict';
import test from 'node:test';
import { haversine, type GeoPoint } from '../src/lib/geo';
import { MAX_BATCH, matchRoute, splitBatches, type MatchRequest } from '../src/lib/route-matching';

const LAT = 52;
const M_LAT = 1 / 111_195;
const M_LNG = M_LAT / Math.cos((LAT * Math.PI) / 180);

/** A run due east, 3 m a second, `offset(x)` metres north of the path at LAT. */
const run = (lengthM: number, offset: (x: number) => number): GeoPoint[] =>
  Array.from({ length: Math.floor(lengthM / 3) + 1 }, (_, i) => ({
    lat: LAT + offset(i * 3) * M_LAT,
    lng: 21 + i * 3 * M_LNG,
    at: 1_700_000_000_000 + i * 1000,
    alt: 100,
  }));

const northOf = (p: GeoPoint) => (p.lat - LAT) / M_LAT;
const eastOf = (p: GeoPoint) => (p.lng - 21) / M_LNG;
const length = (points: GeoPoint[]) => points.slice(1).reduce((sum, p, i) => sum + haversine(points[i], p), 0);

/** A matcher that knows one straight path along LAT. */
const straightPath: MatchRequest = async batch => ({
  code: 'Ok',
  matchings: [
    {
      geometry: { coordinates: batch.map(p => [p.lng, LAT]) },
      legs: batch.slice(1).map((p, i) => ({ distance: haversine({ ...batch[i], lat: LAT }, { ...p, lat: LAT }) })),
    },
  ],
  tracepoints: batch.map((p, i) => ({ matchings_index: 0, waypoint_index: i, location: [p.lng, LAT] })),
});

const wobble = (x: number) => 6 * Math.sin(x / 10);

test('a noisy route moves onto the path and keeps its times and altitudes', async () => {
  const recorded = run(900, wobble);
  const result = await matchRoute(recorded, straightPath);
  assert.ok(result.points.every(p => Math.abs(northOf(p)) < 0.01));
  assert.ok(result.matchedShare > 0.999);
  assert.ok(Math.abs(length(result.points) - 900) < 2);
  assert.ok(Math.abs(result.distanceDeltaM - (length(result.points) - length(recorded))) < 0.01);
  const times = new Set(result.points.map(p => p.at));
  assert.ok(recorded.every(p => times.has(p.at)));
  assert.ok(result.points.every((p, i) => p.alt === 100 && (i === 0 || p.at > result.points[i - 1].at)));
});

test('long routes go out in overlapping batches of at most 100 points', async () => {
  const sizes: number[] = [];
  const result = await matchRoute(run(6000, wobble), batch => {
    sizes.push(batch.length);
    return straightPath(batch);
  });
  assert.ok(sizes.length > 1);
  assert.ok(sizes.every(size => size >= 2 && size <= MAX_BATCH));
  assert.ok(result.points.every(p => Math.abs(northOf(p)) < 0.01));

  for (const count of [2, 99, 100, 101, 190, 191]) {
    const anchors = Array.from({ length: count }, (_, i) => i);
    const batches = splitBatches(anchors);
    assert.deepEqual([...new Set(batches.flat())], anchors);
    assert.ok(batches.every(batch => batch.length > 1 && batch.length <= MAX_BATCH));
  }
});

test('without an answer the recorded points stay', async () => {
  const recorded = run(600, wobble);
  const failed = await matchRoute(recorded, () => Promise.reject(new Error('offline')));
  assert.deepEqual(failed.points, recorded);
  assert.equal(failed.failedBatches, 1);
  assert.equal(failed.distanceDeltaM, 0);
});

test('one failed batch leaves only its own stretch as recorded', async () => {
  let calls = 0;
  const recorded = run(4000, wobble);
  const result = await matchRoute(recorded, batch => (calls++ === 1 ? Promise.reject(new Error('500')) : straightPath(batch)));
  assert.equal(result.failedBatches, 1);
  assert.ok(result.matchedShare > 0.5 && result.matchedShare < 1);
  assert.equal(length(result.points) > 3990, true);
});

test('a stretch away from any path is kept, although Mapbox refuses its whole batch', async () => {
  // Between 600 and 900 m the run crosses a field, up to 100 m from the path.
  const offset = (x: number) => (x > 600 && x < 900 ? 100 * Math.sin(((x - 600) / 300) * Math.PI) : 0) + 4;
  const recorded = run(1500, offset);
  const result = await matchRoute(recorded, async batch =>
    batch.some(p => northOf(p) > 25) ? { code: 'NoSegment' } : straightPath(batch)
  );
  assert.equal(result.failedBatches, 0);
  assert.ok(result.matchedShare > 0.4 && result.matchedShare < 0.95);
  const field = result.points.filter(p => eastOf(p) > 700 && eastOf(p) < 800);
  assert.ok(field.length > 0 && field.every(p => Math.abs(northOf(p) - offset(eastOf(p))) < 0.1));
  assert.ok(Math.abs(northOf(result.points[0])) < 0.01);
  // Eased in, so no step between neighbours is a sideways jump.
  assert.ok(result.points.every((p, i) => i === 0 || haversine(result.points[i - 1], p) < 6));
});

test('a detour or a path too far away is not believed', async () => {
  const recorded = run(600, () => 0);
  const detour: MatchRequest = async batch => {
    const answer = await straightPath(batch);
    const coordinates = batch.flatMap((p, i): [number, number][] =>
      i === 0 ? [[p.lng, LAT]] : [[p.lng, LAT + 40 * M_LAT], [p.lng, LAT]]
    );
    const legs = batch.slice(1).map((p, i) => ({
      distance: haversine(batch[i], { ...p, lat: LAT + 40 * M_LAT }) + 40,
    }));
    return { ...answer, matchings: [{ geometry: { coordinates }, legs }] };
  };
  assert.deepEqual((await matchRoute(recorded, detour)).points, recorded);
  const far = run(600, () => 40);
  assert.deepEqual((await matchRoute(far, straightPath)).points, far);
});

test('a pause is not bridged and short or empty routes are left alone', async () => {
  const first = run(300, wobble);
  const second = run(300, wobble).map(p => ({ ...p, lng: p.lng + 800 * M_LNG, at: p.at + 1_000_000 }));
  const batches: GeoPoint[][] = [];
  await matchRoute([...first, ...second], batch => {
    batches.push(batch);
    return straightPath(batch);
  });
  assert.equal(batches.length, 2);

  for (const points of [[], first.slice(0, 1), first.slice(0, 3)]) {
    assert.deepEqual((await matchRoute(points, straightPath)).points, points);
  }
});
