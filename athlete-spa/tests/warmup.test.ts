import assert from 'node:assert/strict';
import test from 'node:test';
import { warmupFor, warmupSets } from '../src/lib/warmup';
import { SetType } from '../src/models/types/enums';

const load = (weight: number, bar: number) => warmupSets(weight, bar).map(set => [set.weight, set.reps]);

test('builds up to the working weight in loadable steps', () => {
  assert.deepEqual(load(100, 20), [[40, 8], [60, 5], [80, 3]]);
  assert.deepEqual(load(82.5, 20), [[32.5, 8], [47.5, 5], [65, 3]]);
});

test('skips what is lighter than the bar or no lighter than the working set', () => {
  assert.deepEqual(load(25, 20), [[20, 3]]);
  assert.deepEqual(load(20, 20), []);
  assert.deepEqual(load(0, 20), []);
});

test('without a bar uses 2.5 kg steps and never repeats a weight', () => {
  assert.deepEqual(load(30, 0), [[12.5, 8], [17.5, 5], [25, 3]]);
  assert.deepEqual(load(5, 0), [[2.5, 8]]);
});

test('offered only for an untouched exercise; falls back to the last workout', () => {
  const working = { type: SetType.WorkingSet, weight: 100, completed: false };
  assert.equal(warmupFor([working], undefined, 20).length, 3);
  assert.equal(warmupFor([{ ...working, completed: true }], undefined, 20).length, 0);
  assert.equal(warmupFor([{ ...working, type: SetType.WarmUpSet }, working], undefined, 20).length, 0);
  assert.equal(warmupFor([{ ...working, weight: 0 }], [working], 20).length, 3);
  assert.equal(warmupFor([{ ...working, weight: 0 }], undefined, 20).length, 0);
});
