import type { IntervalConfig, IntervalEffort, IntervalLogData, WorkoutLog } from '@/models/types';
import { t } from '@/i18n';
import type { Segment } from './timeline';

/**
 * Interval sessions are saved as workout logs (`workoutLogs`) with an
 * `interval` block and no exercises: they count as a training unit
 * everywhere a workout does — history, calendar, streaks, XP, friends.
 */

export const isIntervalLog = (log: Pick<WorkoutLog, 'interval'> | null | undefined): log is WorkoutLog & { interval: IntervalLogData } =>
  !!log?.interval;

/** Runs the interval session again, from the snapshot stored on the log. */
export const intervalRepeatPath = (log: Pick<WorkoutLog, 'id'>) => `/athlete/intervals/session?log=${encodeURIComponent(log.id)}`;

/** Where "repeat" goes for any workout log. */
export const repeatWorkoutPath = (log: Pick<WorkoutLog, 'id' | 'interval'>) =>
  isIntervalLog(log) ? intervalRepeatPath(log) : `/athlete/log?historyId=${log.id}`;

export const EFFORT_LABELS: Record<IntervalEffort, string> = {
  easy: t('Za łatwo'),
  ok: t('W sam raz'),
  hard: t('Za trudno'),
};

/** Per-segment bookkeeping of a run: how long each segment actually ran and whether it reached its end. */
export interface RunProgress {
  spentMs: number[];
  done: boolean[];
  skipped: number;
}

export function emptyProgress(segments: Segment[]): RunProgress {
  return { spentMs: segments.map(() => 0), done: segments.map(() => false), skipped: 0 };
}

export interface RunSummary {
  workSec: number;
  restSec: number;
  workDone: number;
  workTotal: number;
  plannedSec: number;
  completed: boolean;
  doneMask: string;
}

/** Totals of a run, the "get ready" countdown left out. */
export function summarizeRun(segments: Segment[], progress: RunProgress): RunSummary {
  let workSec = 0;
  let restSec = 0;
  let workDone = 0;
  let workTotal = 0;
  let plannedSec = 0;
  let completed = true;
  let doneMask = '';
  segments.forEach((segment, index) => {
    if (segment.kind === 'prepare') return;
    doneMask += progress.done[index] ? '1' : '0';
    plannedSec += segment.seconds;
    const spent = Math.min(segment.seconds, (progress.spentMs[index] ?? 0) / 1000);
    if (!progress.done[index]) completed = false;
    if (segment.kind === 'work') {
      workTotal += 1;
      workSec += spent;
      if (progress.done[index]) workDone += 1;
    } else {
      restSec += spent;
    }
  });
  return { workSec: Math.round(workSec), restSec: Math.round(restSec), workDone, workTotal, plannedSec, completed, doneMask };
}

/** Sessions of one timer, newest first, for the "progress" part of its preview. */
export interface TimerProgress {
  logs: WorkoutLog[];
  count: number;
  completedCount: number;
  totalWorkSec: number;
  lastDate: Date | null;
}

export function progressByTimer(logs: WorkoutLog[] | null | undefined): Map<string, TimerProgress> {
  const map = new Map<string, TimerProgress>();
  for (const log of logs ?? []) {
    const key = log.interval?.timerKey;
    if (!key) continue;
    let entry = map.get(key);
    if (!entry) {
      entry = { logs: [], count: 0, completedCount: 0, totalWorkSec: 0, lastDate: null };
      map.set(key, entry);
    }
    entry.logs.push(log);
    entry.count += 1;
    if (log.interval!.completed) entry.completedCount += 1;
    entry.totalWorkSec += log.interval!.workSec ?? 0;
    const date = new Date(log.endTime ?? log.startTime ?? 0);
    if (!entry.lastDate || date > entry.lastDate) entry.lastDate = date;
  }
  for (const entry of map.values()) {
    entry.logs.sort((a, b) => new Date(b.endTime ?? 0).getTime() - new Date(a.endTime ?? 0).getTime());
  }
  return map;
}

/** Strips a timer document down to the config snapshot stored on a log. */
export function configSnapshot(config: IntervalConfig): IntervalConfig {
  return {
    name: config.name,
    description: config.description ?? '',
    warmupSec: config.warmupSec,
    steps: config.steps.map(step => ({ kind: step.kind, seconds: step.seconds, ...(step.label ? { label: step.label } : {}) })),
    rounds: config.rounds,
    sets: config.sets,
    setRestSec: config.setRestSec,
    cooldownSec: config.cooldownSec,
    skipLastRest: config.skipLastRest,
  };
}
