import assert from 'node:assert/strict';
import test from 'node:test';
import { ageOn, suggestCalories, weightSlope, type AdaptiveInput } from '../src/lib/adaptive-calories';
import { shiftDayKey } from '../src/lib/gamification/streaks';

const today = '2026-12-28';
const ago = (days: number) => shiftDayKey(today, -days);
const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

/** 28 days of `kcal` with a weigh-in every 3 days, changing by `kgPerWeek`. */
function input(kcal: number, kgPerWeek: number, over: Partial<AdaptiveInput> = {}): AdaptiveInput {
  return {
    today,
    goal: { dailyCalories: 2000, direction: 'keep', setByTrainer: false, startDay: ago(30) },
    diary: range(28).map(d => ({ date: ago(d), calories: kcal, goal: 2000 })),
    weights: range(28).filter(d => d % 3 === 1).map(d => ({ date: ago(d), kg: 80 - (d * kgPerWeek) / 7 })),
    gender: 'male',
    age: 30,
    ...over,
  };
}

test('steady weight means the athlete burns what they eat', () => {
  const result = suggestCalories(input(2150, 0));
  assert.equal(result.status, 'ready');
  assert.equal(result.expenditure, 2150);
  assert.equal(result.suggestedCalories, 2150);
});

test('losing weight means burning more than eaten, gaining means less', () => {
  assert.equal(suggestCalories(input(2000, -0.5)).expenditure, 2550);
  assert.equal(suggestCalories(input(2000, 0.5)).expenditure, 1450);
});

test('one change is at most 200 kcal, in full fifties', () => {
  assert.equal(suggestCalories(input(3000, 0)).suggestedCalories, 2200);
  const odd = { dailyCalories: 2030, direction: 'keep', setByTrainer: false, startDay: ago(30) } as const;
  assert.equal(suggestCalories(input(3000, 0, { goal: odd })).suggestedCalories, 2200);
  assert.equal(suggestCalories(input(1600, 0, { goal: odd })).suggestedCalories, 1850);
});

test('a small difference leaves the goal alone', () => {
  assert.equal(suggestCalories(input(2060, 0)).status, 'on_track');
});

test('unfinished days and today are left out', () => {
  const base = input(2200, 0);
  const diary = [
    { date: today, calories: 9000, goal: 2000 },
    ...base.diary.map((d, i) => (i % 4 === 0 ? { ...d, calories: 850 } : d)),
  ];
  const result = suggestCalories({ ...base, diary });
  assert.equal(result.diaryDays, 21);
  assert.equal(result.averageCalories, 2200);
});

test('says what is missing', () => {
  const base = input(2200, 0);
  const few = suggestCalories({ ...base, diary: base.diary.slice(0, 10), weights: base.weights.slice(0, 2) });
  assert.equal(few.status, 'not_enough_data');
  assert.equal(few.missingDiaryDays, 4);
  assert.equal(few.missingWeighIns, 2);
  const close = suggestCalories({ ...base, weights: range(5).map(d => ({ date: ago(d), kg: 80 })) });
  assert.equal(close.status, 'not_enough_data');
  assert.equal(close.weighInsTooClose, true);
});

test('never suggests less than the floor', () => {
  const goal = { dailyCalories: 1600, direction: 'cut', setByTrainer: false, startDay: ago(30) } as const;
  const diary = range(28).map(d => ({ date: ago(d), calories: 1300, goal: 1600 }));
  assert.equal(suggestCalories(input(0, 0, { goal, diary })).suggestedCalories, 1500);
  const woman = suggestCalories(input(0, 0, { goal: { ...goal, dailyCalories: 1300 }, diary, gender: 'female' }));
  assert.equal(woman.suggestedCalories, 1200);
});

test('no cut for minors or an unknown age, a raise is fine', () => {
  assert.equal(suggestCalories(input(1700, 0, { age: 16 })).status, 'unavailable');
  assert.equal(suggestCalories(input(1700, 0, { age: undefined })).status, 'unavailable');
  assert.equal(suggestCalories(input(2300, 0, { age: 16 })).status, 'ready');
});

test('goals that are not up for a change', () => {
  const goal = { dailyCalories: 2000, direction: 'keep', setByTrainer: false, startDay: ago(30) } as const;
  assert.equal(suggestCalories(input(2300, 0, { goal: null })).status, 'no_goal');
  assert.equal(suggestCalories(input(2300, 0, { goal: { ...goal, setByTrainer: true } })).status, 'trainer_goal');
  assert.equal(suggestCalories(input(2300, 0, { goal: { ...goal, startDay: ago(6) } })).status, 'too_soon');
  assert.equal(suggestCalories(input(2300, 0, { goal: { ...goal, direction: undefined } })).status, 'needs_direction');
  assert.equal(suggestCalories(input(2300, 3)).status, 'unavailable');
});

test('slope and age', () => {
  assert.equal(weightSlope([{ date: ago(1), kg: 80 }]), 0);
  assert.equal(ageOn('2008-12-28T00:00:00Z', today), 18);
  assert.equal(ageOn('2008-12-29T00:00:00Z', today), 17);
  assert.equal(ageOn(undefined, today), undefined);
});
