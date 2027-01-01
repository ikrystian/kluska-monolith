import assert from 'node:assert/strict';
import test from 'node:test';
import { simplifyRoute, type GeoPoint } from '../src/lib/geo';
import { GpsFilter, type FilteredStep, type GpsFix } from '../src/lib/gps-filter';

const LAT = 52;
const M_LAT = 1 / 111_195;
const M_LNG = M_LAT / Math.cos((LAT * Math.PI) / 180);
const START = 1_700_000_000_000;

/** A fix `second` seconds into the run, so many metres east and north of the start. */
const fix = (second: number, east: number, north = 0, accuracy = 5): GpsFix => ({
  lat: LAT + north * M_LAT,
  lng: 21 + east * M_LNG,
  accuracy,
  at: START + second * 1000,
});

function record(fixes: GpsFix[], filter = new GpsFilter()) {
  const steps = fixes.map(f => filter.add(f)).filter((s): s is FilteredStep => s !== null);
  return { steps, distance: steps.reduce((sum, s) => sum + s.step, 0) };
}

const seconds = (n: number) => Array.from({ length: n }, (_, i) => i);

/** The same trail as in GpsFilterTest.java: wobble, a glitch, a weak signal, a stop and a turn. */
function sharedTrail(): GpsFix[] {
  return seconds(600).map(i => {
    const moved = 3 * (i < 400 ? i : Math.max(400, i - 60));
    const east = Math.min(moved, 900) + 4 * Math.sin(i * 0.7) + (i === 200 ? 500 : 0);
    const north = Math.max(0, moved - 900) + 3 * Math.sin(i * 0.45);
    return fix(i, east, north, i >= 300 && i <= 310 ? 60 : 8 + 4 * Math.sin(i / 9));
  });
}

test('measures a steady run along a straight line', () => {
  const { distance, steps } = record(seconds(601).map(i => fix(i, i * 3)));
  assert.ok(Math.abs(distance - 1800) < 15, `${distance}`);
  assert.ok(steps.slice(1).every(s => s.step >= 5 && s.step < 12));
});

test('matches the Android recorder on the shared trail', () => {
  const { distance, steps } = record(sharedTrail());
  assert.equal(steps.length, 181);
  assert.ok(Math.abs(distance - 1697.208) < 0.01, `${distance}`);
});

test('adds nothing while the athlete stands still', () => {
  const { distance, steps } = record(seconds(300).map(i => fix(i, 4 * Math.sin(i / 7), 4 * Math.cos(i / 11), 10)));
  assert.equal(steps.length, 1);
  assert.equal(distance, 0);
});

test('throws out a jump no runner could make, and carries on after it', () => {
  const clean = seconds(60).map(i => fix(i, i * 3));
  const glitched = clean.map((f, i) => (i === 30 ? fix(i, 400, 300) : f));
  assert.ok(Math.abs(record(glitched).distance - record(clean).distance) < 2);
});

test('a jump after a long stop is still a jump', () => {
  const filter = new GpsFilter();
  record(seconds(120).map(i => fix(i, 0)), filter);
  assert.equal(filter.add(fix(120, 300)), null);
});

test('ignores inaccurate fixes, except slightly worse ones once nothing better comes', () => {
  assert.equal(record(seconds(60).map(i => fix(i, i * 3, 0, 26))).steps.length, 0);

  const filter = new GpsFilter();
  assert.ok(filter.add(fix(0, 0)));
  assert.equal(record(seconds(9).map(i => fix(i + 1, (i + 1) * 3, 0, 24)), filter).steps.length, 0);
  assert.ok(record(seconds(20).map(i => fix(i + 10, (i + 10) * 3, 0, 24)), filter).steps.length > 0);
});

test('does not count the distance walked during a pause', () => {
  const filter = new GpsFilter();
  record(seconds(30).map(i => fix(i, i * 3)), filter);
  filter.startSegment();
  assert.equal(filter.add(fix(300, 500))?.step, 0);
});

test('continues after a gap in the signal', () => {
  const filter = new GpsFilter();
  record(seconds(30).map(i => fix(i, i * 3)), filter);
  const after = filter.add(fix(90, 270));
  assert.ok(after && Math.abs(after.step - 183) < 15, `${after?.step}`);
});

test('simplifyRoute keeps the corners and drops the points between them', () => {
  const at = (east: number, north: number): GeoPoint => fix(0, east, north);
  const legs = [
    ...seconds(50).map(i => at(i * 10, i % 2)),
    ...seconds(50).map(i => at(500, i * 10)),
  ];
  const simple = simplifyRoute(legs, 1.5);
  assert.ok(simple.length <= 5, `${simple.length}`);
  assert.equal(simple[0], legs[0]);
  assert.equal(simple.at(-1), legs.at(-1));
  assert.ok(simple.includes(legs[50]));
  assert.deepEqual(simplifyRoute([], 1), []);
});
