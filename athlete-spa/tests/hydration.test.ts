import assert from 'node:assert/strict';
import test from 'node:test';
import {
  goalStreak,
  hydrationStats,
  mergeDays,
  ownGoalMl,
  paceMl,
  planWaterReminders,
  portionsMl,
  reminderTimes,
  suggestedGoalMl,
  trainingExtraMl,
  type HydrationDay,
} from '../src/lib/hydration';
import { todayISO, weekOf } from '../src/lib/iso-day';
import type { WaterEntry } from '../src/models/types/common';

const drink = (date: string, amountMl: number, time = '10:00', goalMl?: number): WaterEntry => ({
  id: `${date}-${time}-${amountMl}`,
  ownerId: 'me',
  date,
  at: `${date}T${time}:00.000Z`,
  amountMl,
  drink: 'water',
  goalMl,
});
const daysOf = (...days: HydrationDay[]) => new Map(days.map(day => [day.date, day]));

test('the suggested goal follows the weight and stays within reason', () => {
  assert.equal(suggestedGoalMl({ weight: 80 }), 2400);
  assert.equal(suggestedGoalMl({ weight: 62.3 }), 1850);
  assert.equal(suggestedGoalMl({ weight: 40 }), 1500);
  assert.equal(suggestedGoalMl({ weight: 200 }), 3500);
  assert.equal(suggestedGoalMl({}), 2000);
  assert.equal(suggestedGoalMl({ gender: 'female' }), 1600);
});

test('own settings win only when they make sense', () => {
  assert.equal(ownGoalMl(undefined), null);
  assert.equal(ownGoalMl({ goalMl: 3000 }), 3000);
  assert.equal(ownGoalMl({ goalMl: 90_000 }), 8000);
  assert.deepEqual(portionsMl({ portionsMl: [200, 330, 500] }), [200, 330, 500]);
  assert.deepEqual(portionsMl({ portionsMl: [200] }), [250, 500, 750]);
});

test('loaded days are counted from their drinks, the others come from the server', () => {
  const summary = [
    { date: '2026-12-20', ml: 2000, goalMl: 2000 },
    { date: '2026-12-25', ml: 500 },
    { date: '2026-12-26', ml: 250 },
  ];
  // The 25th was emptied a moment ago, the 26th has a drink the server doesn't know yet.
  const days = mergeDays(summary, [drink('2026-12-26', 250, '08:00', 2400), drink('2026-12-26', 500, '12:00', 2600)], ['2026-12-25', '2026-12-26']);
  assert.deepEqual([...days.keys()].sort(), ['2026-12-20', '2026-12-26']);
  assert.deepEqual(days.get('2026-12-26'), { date: '2026-12-26', ml: 750, goalMl: 2600 });
});

test('a streak survives an unfinished today and a changed goal, but not a missed day', () => {
  const past = [
    { date: '2026-12-22', ml: 2500, goalMl: 2000 },
    { date: '2026-12-24', ml: 2000, goalMl: 2000 },
    { date: '2026-12-25', ml: 2100, goalMl: 2000 },
  ];
  assert.equal(goalStreak(daysOf(...past), '2026-12-26', 3000), 2);
  assert.equal(goalStreak(daysOf(...past, { date: '2026-12-26', ml: 2900, goalMl: 2000 }), '2026-12-26', 3000), 2);
  assert.equal(goalStreak(daysOf(...past, { date: '2026-12-26', ml: 3000 }), '2026-12-26', 3000), 3);
  assert.equal(goalStreak(daysOf(), '2026-12-26', 2000), 0);
});

test('averages leave out the days nobody logged and an unfinished today', () => {
  const stats = hydrationStats(daysOf({ date: '2026-12-24', ml: 1000, goalMl: 2000 }, { date: '2026-12-26', ml: 2000 }), '2026-12-26', 2000, 7);
  assert.equal(stats.days.length, 7);
  assert.equal(stats.days[0].date, '2026-12-20');
  assert.deepEqual([stats.averageMl, stats.metDays], [1500, 1]);
  const unfinished = hydrationStats(daysOf({ date: '2026-12-24', ml: 1000, goalMl: 2000 }, { date: '2026-12-26', ml: 200 }), '2026-12-26', 2000, 7);
  assert.deepEqual([unfinished.averageMl, unfinished.metDays], [1000, 0]);
});

test('training and pace', () => {
  assert.equal(trainingExtraMl(10), 0);
  assert.equal(trainingExtraMl(60), 500);
  assert.equal(trainingExtraMl(600), 1500);
  const window = { from: 8 * 60, to: 20 * 60 };
  assert.equal(paceMl(2400, window, new Date(2026, 11, 26, 14, 0)), 1200);
  assert.equal(paceMl(2400, window, new Date(2026, 11, 26, 6, 0)), 0);
  assert.equal(paceMl(2400, window, new Date(2026, 11, 26, 23, 0)), 2400);
});

test('reminders skip a finished day and the moment right after a drink', () => {
  const settings = { enabled: true, from: 8 * 60, to: 20 * 60, every: 120 };
  assert.deepEqual(reminderTimes(settings), [480, 600, 720, 840, 960, 1080, 1200]);
  const now = new Date(2026, 11, 26, 13, 30);

  const open = planWaterReminders(settings, { goalMet: false }, 60, now);
  assert.equal(open.length, 4 + 6 * 7);
  assert.equal(open[0].getTime(), new Date(2026, 11, 26, 14, 0).getTime());

  const justDrank = planWaterReminders(settings, { goalMet: false, lastDrinkAt: new Date(2026, 11, 26, 13, 20).toISOString() }, 60, now);
  assert.equal(justDrank[0].getTime(), new Date(2026, 11, 26, 16, 0).getTime());

  const met = planWaterReminders(settings, { goalMet: true }, 60, now);
  assert.equal(met[0].getTime(), new Date(2026, 11, 27, 8, 0).getTime());

  assert.equal(planWaterReminders(settings, { goalMet: false }, 5, now).length, 5);
  assert.deepEqual(planWaterReminders({ ...settings, enabled: false }, { goalMet: false }, 60, now), []);
  assert.deepEqual(planWaterReminders({ ...settings, to: 60 }, { goalMet: false }, 60, now), []);
});

test('calendar days cross months and years', () => {
  assert.equal(todayISO(1, new Date(2026, 11, 31, 23, 59)), '2027-01-01');
  assert.deepEqual(weekOf('2027-01-01').slice(0, 5), ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01']);
});
