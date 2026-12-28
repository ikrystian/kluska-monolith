import assert from 'node:assert/strict';
import test from 'node:test';
import type { ActivityInput } from '../src/lib/gamification/stats';

const empty: ActivityInput = {
  logs: [],
  runs: [],
  otherActivityDates: [],
  prCount: 0,
  goalsCompleted: 0,
  habitCompletions: 0,
  measurementsCount: 0,
};

/** The module opens no connection by itself, it only refuses to load without an address. */
async function summarize(input: Partial<ActivityInput>, now: string) {
  process.env.MONGO_DB_URI ??= 'mongodb://127.0.0.1:1/test';
  const { summarizeActivity } = await import('../src/lib/gamification/stats');
  return summarizeActivity({ ...empty, ...input }, new Date(now));
}

const logs = [{ endTime: '2026-12-22T18:00:00Z' }, { endTime: '2026-12-29T18:00:00Z' }];

test('a new run counts as a workout and as a run', async () => {
  const runs = [{ date: '2026-12-30T16:00:00Z', km: 5 }];
  const stats = await summarize({ logs, runs }, '2026-12-31T12:00:00Z');
  assert.deepEqual([stats.workoutCount, stats.runCount, stats.runKm], [3, 1, 5]);
  assert.deepEqual([stats.week.workouts, stats.week.runKm, stats.week.activeDays], [2, 5, 2]);
});

test('runs from before the change earn nothing back but stay in the shown total', async () => {
  const runs = [
    { date: '2026-12-26T05:00:00Z', km: 10 },
    // Monday 00:30 in Warsaw is still Sunday in UTC.
    { date: '2026-12-27T23:30:00Z', km: 4 },
  ];
  const stats = await summarize({ logs, runs }, '2026-12-31T12:00:00Z');
  assert.deepEqual([stats.workoutCount, stats.trainingCount, stats.runCount], [3, 4, 2]);
  assert.deepEqual([stats.earlyWorkouts, stats.weekendWorkouts], [1, 0]);
});

test('past runs raise the weekly target only once runs can meet it', async () => {
  const runs = [{ date: '2026-12-16T16:00:00Z', km: 5 }, { date: '2026-12-18T16:00:00Z', km: 5 }];
  const before = await summarize({ runs }, '2026-12-23T12:00:00Z');
  const after = await summarize({ runs }, '2026-12-29T12:00:00Z');
  assert.deepEqual([before.baseline.workoutsPerWeek, after.baseline.workoutsPerWeek], [0, 0.5]);
});
