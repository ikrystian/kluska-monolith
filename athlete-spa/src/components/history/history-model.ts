import {
  addDays,
  addMinutes,
  differenceInMinutes,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths,
} from 'date-fns';
import type { PlannedWorkout, WorkoutLog } from '@/lib/types';
import type { RunActivity } from '@/components/running/running-format';
import { rideTitle, type RideActivity } from '@/components/cycling/cycling-format';
import type { CalendarEvent } from '@/components/schedule/FullCalendarWrapper';
import type { TrainingSessionData } from '@/components/schedule/SessionDetailsDialog';
import { KIND_COLOR, type AgendaEvent } from '@/components/schedule/agenda';
import { formatDate, t } from '@/i18n';

export interface WorkoutHistoryItem {
  kind: 'workout';
  id: string;
  date: Date;
  log: WorkoutLog;
  stats: WorkoutStats;
}

export interface RunHistoryItem {
  kind: 'run';
  id: string;
  date: Date;
  run: RunActivity;
}

export interface RideHistoryItem {
  kind: 'ride';
  id: string;
  date: Date;
  ride: RideActivity;
}

export interface PlannedHistoryItem {
  kind: 'planned';
  id: string;
  date: Date;
  plan: PlannedWorkout;
}

export interface TrainerHistoryItem {
  kind: 'trainer';
  id: string;
  date: Date;
  session: TrainingSessionData;
}

export type HistoryItem = WorkoutHistoryItem | RunHistoryItem | RideHistoryItem | PlannedHistoryItem | TrainerHistoryItem;
export type HistoryFilter = 'all' | 'planned' | 'trainer' | 'workout' | 'interval' | 'run' | 'ride';

/** Interval sessions are workout logs too; the "Siłownia" and "Interwały" filters split them. */
export function matchesFilter(item: HistoryItem, filter: HistoryFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'interval') return item.kind === 'workout' && !!item.log.interval;
  if (filter === 'workout') return item.kind === 'workout' && !item.log.interval;
  return item.kind === filter;
}
export type CalendarViewMode = 'month' | 'strip';

export interface WorkoutStats {
  /** Σ reps × weight over weight exercises — the same number the detail screen shows. */
  volume: number;
  sets: number;
  durationMin?: number;
  records: number;
}

export function workoutStats(log: WorkoutLog): WorkoutStats {
  let volume = 0;
  let sets = 0;
  for (const series of log.exercises ?? []) {
    const isWeight = !series.exercise?.type || series.exercise.type === 'weight';
    for (const set of series.sets ?? []) {
      sets += 1;
      if (isWeight) volume += (set.weight || 0) * (set.reps || 0);
    }
  }

  let durationMin = log.duration && log.duration > 0 ? log.duration : undefined;
  if (!durationMin && log.startTime && log.endTime) {
    const diff = differenceInMinutes(new Date(log.endTime), new Date(log.startTime));
    if (diff > 0) durationMin = diff;
  }

  return { volume, sets, durationMin, records: log.newRecords?.length ?? 0 };
}

export function workoutItem(log: WorkoutLog): WorkoutHistoryItem {
  // A log without an end time (imported, or edited in the admin panel) is dated by its start.
  return { kind: 'workout', id: log.id, date: new Date(log.endTime ?? log.startTime), log, stats: workoutStats(log) };
}

export function runItem(run: RunActivity): RunHistoryItem {
  return { kind: 'run', id: `${run.source}-${run.id}`, date: run.date, run };
}

export function rideItem(ride: RideActivity): RideHistoryItem {
  return { kind: 'ride', id: ride.id, date: ride.date, ride };
}

export function plannedItem(plan: PlannedWorkout): PlannedHistoryItem {
  return { kind: 'planned', id: plan.id, date: new Date(plan.date), plan };
}

export function trainerItem(session: TrainingSessionData): TrainerHistoryItem {
  return { kind: 'trainer', id: session.id, date: new Date(session.date), session };
}

/* ------------------------------------------------------------------ */
/* Month groups                                                        */
/* ------------------------------------------------------------------ */

export interface MonthGroup {
  key: string;
  label: string;
  items: HistoryItem[];
  volume: number;
  km: number;
}

export function totalsOf(items: HistoryItem[]) {
  let volume = 0;
  let km = 0;
  let workouts = 0;
  let runs = 0;
  let rides = 0;
  let rideKm = 0;
  let rideMin = 0;
  let planned = 0;
  let trainer = 0;
  for (const item of items) {
    if (item.kind === 'workout') {
      workouts += 1;
      volume += item.stats.volume;
    } else if (item.kind === 'run') {
      runs += 1;
      km += item.run.distanceKm;
    } else if (item.kind === 'ride') {
      rides += 1;
      rideKm += item.ride.distanceKm ?? 0;
      rideMin += item.ride.durationMin;
    } else if (item.kind === 'planned') {
      planned += 1;
    } else {
      trainer += 1;
    }
  }
  return { volume, km, workouts, runs, rides, rideKm, rideMin, planned, trainer };
}

/** Items bucketed by calendar month (preserving caller order). */
export function groupByMonth(items: HistoryItem[]): MonthGroup[] {
  const groups = new Map<string, MonthGroup>();
  for (const item of items) {
    const key = format(item.date, 'yyyy-MM');
    let group = groups.get(key);
    if (!group) {
      group = { key, label: formatDate(item.date, 'LLLL yyyy'), items: [], volume: 0, km: 0 };
      groups.set(key, group);
    }
    group.items.push(item);
  }
  for (const group of groups.values()) {
    const { volume, km } = totalsOf(group.items);
    group.volume = volume;
    group.km = km;
  }
  return [...groups.values()];
}

/* ------------------------------------------------------------------ */
/* Calendar grids & stats                                              */
/* ------------------------------------------------------------------ */

export interface CalendarDay {
  date: Date;
  key: string;
  workout: boolean;
  run: boolean;
  ride: boolean;
  planned: boolean;
  trainer: boolean;
  isCurrentMonth: boolean;
  isToday: boolean;
  isFuture: boolean;
}

/** Full Monday-first calendar grid covering `month`. */
export function monthCalendarGrid(items: HistoryItem[], month: Date, today: Date): CalendarDay[] {
  const todayStart = startOfDay(today);
  const monthStart = startOfMonth(month);
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
  const gridEnd = endOfWeek(endOfMonth(month), { weekStartsOn: 1 });

  const flagsByDay = new Map<string, { workout: boolean; run: boolean; ride: boolean; planned: boolean; trainer: boolean }>();
  for (const item of items) {
    const key = format(item.date, 'yyyy-MM-dd');
    let entry = flagsByDay.get(key);
    if (!entry) {
      entry = { workout: false, run: false, ride: false, planned: false, trainer: false };
      flagsByDay.set(key, entry);
    }
    entry[item.kind] = true;
  }

  return eachDayOfInterval({ start: gridStart, end: gridEnd }).map(date => {
    const key = format(date, 'yyyy-MM-dd');
    const flags = flagsByDay.get(key);
    return {
      date,
      key,
      workout: flags?.workout ?? false,
      run: flags?.run ?? false,
      ride: flags?.ride ?? false,
      planned: flags?.planned ?? false,
      trainer: flags?.trainer ?? false,
      isCurrentMonth: isSameMonth(date, monthStart),
      isToday: date.getTime() === todayStart.getTime(),
      isFuture: date.getTime() > todayStart.getTime(),
    };
  });
}

/** Totals for `month` and the completed-session delta against the month before it. */
export function monthStatsWithDelta(items: HistoryItem[], month: Date) {
  const monthKey = format(month, 'yyyy-MM');
  const prevMonthKey = format(subMonths(month, 1), 'yyyy-MM');
  const currentItems: HistoryItem[] = [];
  let prevCompleted = 0;

  for (const item of items) {
    const key = format(item.date, 'yyyy-MM');
    if (key === monthKey) currentItems.push(item);
    else if (key === prevMonthKey && (item.kind === 'workout' || item.kind === 'run' || item.kind === 'ride')) prevCompleted += 1;
  }

  const totals = totalsOf(currentItems);
  const currCompleted = totals.workouts + totals.runs + totals.rides;
  return { totals, delta: currCompleted - prevCompleted };
}

/** Sessions in the 30 days up to `today`, and in the 30 days before that. */
export function rollingWindows(items: HistoryItem[], today: Date) {
  const end = addDays(startOfDay(today), 1).getTime();
  const mid = subDays(new Date(end), 30).getTime();
  const start = subDays(new Date(end), 60).getTime();

  const current: HistoryItem[] = [];
  let previousCount = 0;
  for (const item of items) {
    const t = item.date.getTime();
    if (t >= mid && t < end) current.push(item);
    else if (t >= start && t < mid) previousCount += 1;
  }
  return { current, previousCount };
}

/* ------------------------------------------------------------------ */
/* Agenda / DayStrip adapters                                          */
/* ------------------------------------------------------------------ */

export function toAgendaEvent(item: HistoryItem): AgendaEvent {
  switch (item.kind) {
    case 'workout':
      return { kind: 'completed', id: item.id, date: item.date, log: item.log };
    case 'planned':
      return { kind: 'planned', id: item.id, date: item.date, plan: item.plan };
    case 'trainer':
      return { kind: 'trainer', id: item.id, date: item.date, session: item.session };
    case 'run':
      return {
        kind: 'run',
        id: item.id,
        date: item.date,
        run: {
          id: item.run.id,
          date: item.run.date,
          title: item.run.title || (item.run.source === 'strava' ? t('Bieg (Strava)') : t('Bieg')),
          distanceKm: item.run.distanceKm,
          durationMin: item.run.durationMin,
          avgPace: item.run.avgPace,
          isClickable: Boolean(item.run.href),
          href: item.run.href ?? '',
        },
      };
    case 'ride':
      return {
        kind: 'ride',
        id: item.id,
        date: item.date,
        ride: { ...item.ride, title: rideTitle(item.ride) },
      };
  }
}

export function toCalendarEvents(items: HistoryItem[]): CalendarEvent[] {
  return items.map(item => {
    switch (item.kind) {
      case 'trainer':
        return {
          id: `session-${item.id}`,
          title: item.session.title,
          start: item.date,
          end: addMinutes(item.date, item.session.duration),
          backgroundColor: KIND_COLOR.trainer,
          borderColor: KIND_COLOR.trainer,
        };
      case 'workout':
        return {
          id: `workout-${item.id}`,
          title: item.log.workoutName,
          start: item.date,
          allDay: true,
          backgroundColor: KIND_COLOR.completed,
          borderColor: KIND_COLOR.completed,
        };
      case 'planned':
        return {
          id: `planned-${item.id}`,
          title: item.plan.workoutName,
          start: item.date,
          allDay: true,
          // Hollow dot: not done yet.
          backgroundColor: 'transparent',
          borderColor: KIND_COLOR.planned,
        };
      case 'run':
        return {
          id: `run-${item.id}`,
          title: item.run.title || t('Bieg'),
          start: item.date,
          allDay: true,
          backgroundColor: KIND_COLOR.run,
          borderColor: KIND_COLOR.run,
        };
      case 'ride':
        return {
          id: `ride-${item.id}`,
          title: rideTitle(item.ride),
          start: item.date,
          allDay: true,
          backgroundColor: KIND_COLOR.ride,
          borderColor: KIND_COLOR.ride,
        };
    }
  });
}
