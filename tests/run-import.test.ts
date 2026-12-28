import assert from 'node:assert/strict';
import test from 'node:test';
import { importMetrics, isSameRun, MAX_IMPORT_POINTS, readImportPoints } from '../src/lib/run-import';

const START = Date.parse('2026-12-01T10:00:00Z');
const M = 1 / 111_194.93; // one metre of latitude, in degrees

/** 3 m/s north, one fix a second. */
const track = (seconds: number, from = { metres: 0, at: START }) =>
  Array.from({ length: seconds + 1 }, (_, i) => ({ lat: 52 + (from.metres + i * 3) * M, lng: 21, at: from.at + i * 1000 }));

test('distance, time and pace of a steady run', () => {
  const metrics = importMetrics(track(1000))!;
  assert.equal(metrics.distanceKm, 3);
  assert.ok(Math.abs(metrics.durationMin - 1000 / 60) < 0.1);
  assert.equal(metrics.end, START + 1_000_000);
});

test('a stop does not count as running time', () => {
  const stop = Array.from({ length: 300 }, (_, i) => ({ lat: 52 + 1500 * M, lng: 21, at: START + (501 + i) * 1000 }));
  const metrics = importMetrics([...track(500), ...stop, ...track(500, { metres: 1503, at: START + 801_000 })])!;
  assert.equal(metrics.distanceKm, 3);
  assert.ok(Math.abs(metrics.durationMin - 1000 / 60) < 0.2, String(metrics.durationMin));
});

test('a GPS jump adds no distance', () => {
  const points = track(1000);
  points[500] = { ...points[500], lng: 21.05 };
  assert.ok(Math.abs(importMetrics(points)!.distanceKm - 3) < 0.02);
});

test('tracks that are no run are refused', () => {
  assert.equal(importMetrics(track(10)), null);
  assert.equal(importMetrics(track(1000).map((p, i) => ({ ...p, at: START + i * 320 }))), null);
});

test('bad points are refused', () => {
  const [a, b] = track(1);
  assert.equal(readImportPoints([a, b])?.length, 2);
  for (const bad of [null, [a], [b, a], [a, { ...b, lat: 91 }], [a, { ...b, lng: NaN }], [a, { ...b, at: Date.now() + 3_600_000 }]]) {
    assert.equal(readImportPoints(bad), null);
  }
  assert.equal(readImportPoints(Array.from({ length: MAX_IMPORT_POINTS + 1 }, () => a)), null);
});

test('the same run is recognised by its time', () => {
  const span = (start: number, end: number) => ({ start, end });
  assert.equal(isSameRun(span(0, 60), span(5, 65)), true);
  assert.equal(isSameRun(span(0, 60), span(10, 20)), true);
  assert.equal(isSameRun(span(0, 60), span(50, 110)), false);
  assert.equal(isSameRun(span(0, 60), span(60, 90)), false);
});
