import assert from 'node:assert/strict';
import test from 'node:test';
import { recapRanges, recapTopExercises, recapTotals, type RecapInput } from '../src/lib/recap';

const empty: RecapInput = { workouts: [], runs: [], rides: [], records: [] };

test('an ongoing week is compared with the same days of the previous one', () => {
  // Wednesday
  assert.deepEqual(recapRanges('week', 0, new Date('2026-12-23T12:00:00Z')), {
    range: { start: '2026-12-21', end: '2026-12-27' },
    previous: { start: '2026-12-14', end: '2026-12-16' },
    ongoing: true,
  });
  assert.deepEqual(recapRanges('week', 1, new Date('2026-12-23T12:00:00Z')), {
    range: { start: '2026-12-14', end: '2026-12-20' },
    previous: { start: '2026-12-07', end: '2026-12-13' },
    ongoing: false,
  });
});

test('months cross the year and never compare past the end of a shorter month', () => {
  const january = recapRanges('month', 0, new Date('2027-01-10T12:00:00Z'));
  assert.deepEqual(january.previous, { start: '2026-12-01', end: '2026-12-10' });
  const march = recapRanges('month', 0, new Date('2026-03-31T12:00:00Z'));
  assert.deepEqual(march.range, { start: '2026-03-01', end: '2026-03-31' });
  assert.deepEqual(march.previous, { start: '2026-02-01', end: '2026-02-28' });
});

test('days follow Polish time, also around the clock change', () => {
  // Monday 00:30 in Warsaw is still Sunday in UTC.
  assert.equal(recapRanges('week', 0, new Date('2026-12-20T23:30:00Z')).range.start, '2026-12-21');
  // Clocks went back on Sunday 2026-10-25; 23:30 local is 22:30 UTC.
  const { range } = recapRanges('week', 0, new Date('2026-10-25T22:30:00Z'));
  assert.deepEqual(range, { start: '2026-10-19', end: '2026-10-25' });
  const runs = [
    { date: '2026-10-18T22:30:00Z', distance: 5, duration: 30 },
    { date: '2026-10-25T22:59:00Z', distance: 3, duration: 20 },
    { date: '2026-10-25T23:01:00Z', distance: 9, duration: 60 },
  ];
  assert.equal(recapTotals({ ...empty, runs }, range).runKm, 8);
});

test('sums only finished sets and ranks exercises by volume', () => {
  const range = { start: '2026-12-21', end: '2026-12-27' };
  const series = (id: string, weight: number, type = 'weight') => ({
    exerciseId: id,
    exercise: { name: id, type },
    sets: [
      { completed: true, weight, reps: 10 },
      { completed: false, weight, reps: 10 },
    ],
  });
  const workouts = [
    { endTime: '2026-12-22T18:00:00Z', duration: 60, exercises: [series('squat', 100), series('plank', 0, 'duration')] },
    { endTime: '2026-12-24T18:00:00Z', duration: 30, exercises: [series('squat', 50), series('curl', 20)] },
    { endTime: '2026-12-10T18:00:00Z', duration: 45, exercises: [series('curl', 500)] },
  ];
  const input = { ...empty, workouts, records: [{ achievedAt: '2026-12-22T18:00:00Z' }] };
  const totals = recapTotals(input, range);
  assert.deepEqual(
    [totals.workouts, totals.minutes, totals.volume, totals.sets, totals.records, totals.activeDays],
    [2, 90, 1700, 4, 1, 2]
  );
  assert.deepEqual(recapTopExercises(input, range).map(row => [row.name, row.volume]), [['squat', 1500], ['curl', 200]]);
});

test('a run counts as a workout and stays visible on its own', () => {
  const range = { start: '2026-12-21', end: '2026-12-27' };
  const totals = recapTotals(
    {
      ...empty,
      workouts: [{ endTime: '2026-12-22T18:00:00Z', duration: 60, exercises: [] }],
      runs: [
        { date: '2026-12-22T07:00:00Z', distance: 5, duration: 30 },
        { date: '2026-12-23T07:00:00Z', distance: 7.5, duration: 45 },
        { date: '2026-12-28T07:00:00Z', distance: 10, duration: 60 },
      ],
      rides: [{ date: '2026-12-24T07:00:00Z', distance: 20, duration: 60 }],
    },
    range
  );
  assert.deepEqual([totals.workouts, totals.runs, totals.runKm, totals.activeDays], [3, 2, 12.5, 3]);
});

test('an empty period is all zeros', () => {
  const totals = recapTotals(empty, { start: '2026-12-21', end: '2026-12-27' });
  assert.ok(Object.values(totals).every(value => value === 0));
});
