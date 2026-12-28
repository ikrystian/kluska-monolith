import assert from 'node:assert/strict';
import test from 'node:test';
import { suggestSet, type PastSet } from '../src/lib/weight-suggestion';
import { SetType } from '../src/models/types/enums';

const now = new Date('2026-12-25T12:00:00Z');
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000);
const set = (weight: number, reps: number, rest: Partial<PastSet> = {}): PastSet => ({ weight, reps, type: SetType.WorkingSet, completed: true, ...rest });
const suggest = (previousSets: PastSet[], rest: Partial<Parameters<typeof suggestSet>[0]> = {}) =>
  suggestSet({ exerciseType: 'weight', setTypes: [SetType.WorkingSet], setIndex: 0, previousSets, previousDate: daysAgo(4), now, ...rest });

test('RPE decides between more weight, one more rep and a repeat', () => {
  assert.deepEqual(suggest([set(80, 5, { rpe: 8 })]), { weight: 82.5, reps: 5, reason: 'easy' });
  assert.deepEqual(suggest([set(20, 8, { rpe: 7 })]), { weight: 21.25, reps: 8, reason: 'easy' });
  assert.deepEqual(suggest([set(80, 5, { rpe: 9 })]), { weight: 80, reps: 6, reason: 'steady' });
  assert.deepEqual(suggest([set(80, 5)]), { weight: 80, reps: 6, reason: 'steady' });
  assert.deepEqual(suggest([set(80, 5, { rpe: 10 })]), { weight: 80, reps: 5, reason: 'max' });
  assert.deepEqual(suggest([set(80, 5, { type: SetType.FailureSet })]), { weight: 80, reps: 5, reason: 'max' });
});

test('a long break lowers the weight, never raises it', () => {
  assert.deepEqual(suggest([set(100, 5, { rpe: 7 })], { previousDate: daysAgo(30) }), { weight: 90, reps: 5, reason: 'break' });
  assert.equal(suggest([set(1, 5)], { previousDate: daysAgo(30) })?.weight, 1);
});

test('warm-ups, drop sets, unfinished sets and timed exercises get nothing', () => {
  assert.equal(suggest([set(80, 5)], { setTypes: [SetType.WarmUpSet] }), null);
  assert.equal(suggest([set(80, 5)], { setTypes: [SetType.DropSet] }), null);
  assert.equal(suggest([set(80, 5, { completed: false })]), null);
  assert.equal(suggest([set(40, 5, { type: SetType.WarmUpSet })]), null);
  assert.equal(suggest([set(0, 5)], { exerciseType: 'duration' }), null);
  assert.equal(suggest([]), null);
});

test('working sets are paired by order, skipping warm-ups', () => {
  const previous = [set(40, 10, { type: SetType.WarmUpSet }), set(80, 5), set(85, 3)];
  const setTypes = [SetType.WorkingSet, SetType.WorkingSet, SetType.WorkingSet];
  assert.deepEqual([0, 1, 2].map(setIndex => suggest(previous, { setTypes, setIndex })?.weight), [80, 85, 85]);
});

test('body-weight sets only suggest reps', () => {
  assert.deepEqual(suggest([set(0, 12)], { exerciseType: 'reps' }), { reps: 13, reason: 'steady' });
  assert.deepEqual(suggest([set(0, 12, { rpe: 7 })]), { reps: 13, reason: 'easy' });
});
