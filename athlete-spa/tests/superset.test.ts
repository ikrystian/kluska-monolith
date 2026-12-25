import assert from 'node:assert/strict';
import test from 'node:test';
import {
  afterSet,
  isLinkedWithNext,
  normalizeSupersets,
  orderedSets,
  orderWithMove,
  orderWithout,
  prepareSupersetsForOrder,
  supersetLabels,
  toggleSupersetLink,
  type SeriesLike,
} from '../src/lib/superset';
import { SetType } from '../src/models/types/enums';

const W = SetType.WorkingSet;
const series = (supersetId: string | undefined, ...types: SetType[]): SeriesLike => ({
  supersetId,
  sets: types.map(type => ({ type, restTimeSeconds: 90, completed: false })),
});
/** "00 10r": exercise 0 set 0, then exercise 1 set 0 and a rest. */
const plan = (list: SeriesLike[]) =>
  orderedSets(list).map(ref => `${ref.exerciseIndex}${ref.setIndex}${ref.rest ? 'r' : ''}`).join(' ');
const ids = (list: SeriesLike[]) => list.map(item => item.supersetId ?? '-').join(' ');
const counter = (prefix = 'new') => {
  let n = 0;
  return () => `${prefix}${++n}`;
};

test('without supersets every set keeps its place and its rest', () => {
  assert.equal(plan([series(undefined, W, W), series(undefined, W)]), '00r 01r 10r');
});

test('rounds alternate exercises and rest only at their end', () => {
  assert.equal(plan([series('a', W, W, W), series('a', W, W, W)]), '00 10r 01 11r 02 12r');
  assert.equal(plan([series(undefined, W), series('a', W), series('a', W), series('a', W), series('b', W)]), '00r 10 20 30r 40r');
});

test('an exercise with fewer sets drops out of the later rounds', () => {
  assert.equal(plan([series('a', W, W, W), series('a', W)]), '00 10r 01r 02r');
  assert.equal(plan([series('a', W), series('a', W, W)]), '00 10r 11r');
});

test('warm-ups come first and a drop set stays with its set', () => {
  assert.equal(
    plan([series('a', SetType.WarmUpSet, W, SetType.DropSet, W), series('a', W, W)]),
    '00r 01 02 10r 03 11r'
  );
});

test('removing or moving an exercise leaves no lone or split supersets', () => {
  const circuit = [series('a', W), series('a', W), series('a', W)];
  assert.equal(ids(normalizeSupersets([circuit[0], circuit[2]])), 'a a');
  assert.equal(ids(normalizeSupersets([circuit[0]])), '-');
  assert.equal(ids(normalizeSupersets([circuit[0], series(undefined, W), circuit[2]])), '- - -');
  assert.equal(
    ids(normalizeSupersets([circuit[0], circuit[1], series(undefined, W), circuit[0], circuit[1]], counter())),
    'a a - new1 new1'
  );
});

test('linking joins whole supersets, unlinking splits at that place', () => {
  const four = [series('a', W), series('a', W), series(undefined, W), series(undefined, W)];
  const joined = toggleSupersetLink(four, 1, counter());
  assert.equal(ids(joined), 'new1 new1 new1 -');
  assert.equal(isLinkedWithNext(joined, 1), true);
  assert.equal(ids(toggleSupersetLink(joined, 0, counter('b'))), '- b1 b1 -');
  assert.equal(ids(toggleSupersetLink(joined, 3)), ids(joined));
});

test('labels name supersets in order', () => {
  assert.deepEqual(
    supersetLabels([series('x', W), series('x', W), series(undefined, W), series('y', W), series('y', W)]),
    ['A1', 'A2', null, 'B1', 'B2']
  );
});

test('after a set: on to the open one of the round, then a rest as long as the last set says', () => {
  const list = [series('a', W, W), series('a', W, W)];
  list[1].sets![0].restTimeSeconds = 120;
  const done = (e: number, s: number) => {
    list[e].sets![s].completed = true;
    return afterSet(list, e, s);
  };
  // Second exercise first: the round is not over until both are done.
  assert.deepEqual(done(1, 0), { next: { exerciseIndex: 0, setIndex: 0 }, restSeconds: null });
  assert.deepEqual(done(0, 0), { next: { exerciseIndex: 0, setIndex: 1 }, restSeconds: 120 });
  assert.deepEqual(done(0, 1), { next: { exerciseIndex: 1, setIndex: 1 }, restSeconds: null });
  assert.deepEqual(done(1, 1), { next: null, restSeconds: 90 });
});

test('outside supersets only the rest counts, and 0 s stays 0', () => {
  const single = [series(undefined, W, W)];
  single[0].sets![0].restTimeSeconds = 0;
  assert.deepEqual(afterSet(single, 0, 0), { next: null, restSeconds: 0 });
});

test('ids are settled before the form reorders its exercises', () => {
  const values = [series('a', W), series('a', W), series(undefined, W)];
  const form = {
    getValues: () => values,
    setValue: (name: string, value: string | undefined) => {
      values[Number(name.split('.')[1])].supersetId = value;
    },
  };
  assert.deepEqual(orderWithMove(3, 2, 1), [0, 2, 1]);
  prepareSupersetsForOrder(form, orderWithMove(3, 1, 0));
  assert.equal(ids(values), 'a a -');
  prepareSupersetsForOrder(form, orderWithout(3, 1));
  assert.equal(values[0].supersetId, undefined);
});
