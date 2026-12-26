import assert from 'node:assert/strict';
import test from 'node:test';
import { workoutEnd, workoutLimit } from '../src/lib/workout-time-limit';

const START = '2026-12-26T10:00:00.000Z';
const at = (time: string) => Date.parse(`2026-12-26T${time}:00.000Z`);

test('a workout runs out after four hours', () => {
  assert.equal(workoutLimit(START), at('14:00'));
  assert.equal(workoutLimit(undefined), null);
  assert.equal(workoutLimit('not a date'), null);
});

test('going on moves the limit, and never brings it closer', () => {
  assert.equal(workoutLimit(START, '2026-12-26T15:10:00.000Z'), at('15:10'));
  assert.equal(workoutLimit(START, '2026-12-26T11:00:00.000Z'), at('14:00'));
});

test('a workout saved late ends at its limit, one saved in time ends now', () => {
  assert.equal(workoutEnd(START, null, at('11:05')).getTime(), at('11:05'));
  assert.equal(workoutEnd(START, null, at('22:00')).getTime(), at('14:00'));
  assert.equal(workoutEnd(START, '2026-12-26T15:10:00.000Z', at('14:40')).getTime(), at('14:40'));
});
