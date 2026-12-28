import assert from 'node:assert/strict';
import test from 'node:test';
import { csvHeader, workoutRows, type CsvWorkout } from '../src/lib/workout-csv';

const workout = (set: object, over: Partial<CsvWorkout> = {}): CsvWorkout => ({
  workoutName: 'Góra',
  startTime: '2026-12-28T17:05:00Z',
  duration: 61,
  exercises: [{ exercise: { name: 'Wyciskanie leżąc' }, sets: [{ number: 1, type: 'Working set', completed: true, ...set }] }],
  ...over,
});

test('one row per set, in Polish time and with a decimal comma', () => {
  assert.equal(
    workoutRows(workout({ weight: 62.5, reps: 8, rpe: 8.5 }), 'pl'),
    '2026-12-28 18:05;Góra;61;Wyciskanie leżąc;1;Working set;62,5;8;8,5;;tak;\r\n'
  );
});

test('English files use commas and a decimal point', () => {
  assert.ok(workoutRows(workout({ weight: 62.5, reps: 8 }), 'en').includes(',62.5,8,,,yes,'));
});

test('separators and quotes are escaped, formulas defused', () => {
  assert.ok(workoutRows(workout({ note: 'lekko; "luźno"' }), 'pl').endsWith(';"lekko; ""luźno"""\r\n'));
  for (const start of ['=', '+', '-', '@']) {
    assert.ok(workoutRows(workout({ note: `${start}SUM(A1)` }), 'pl').endsWith(`;'${start}SUM(A1)\r\n`));
  }
});

test('a workout without sets keeps one row as wide as the header', () => {
  const row = workoutRows(workout({}, { exercises: [] }), 'pl');
  assert.equal(row.split(';').length, csvHeader('pl').split(';').length);
  assert.ok(csvHeader('pl').startsWith('\uFEFFData;'));
});
