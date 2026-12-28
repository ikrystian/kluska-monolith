import { connectToDatabase } from '@/lib/mongodb';
import { activityDetailsLink, describeFinishedActivity, notifyFriendsOfActivity, notifyUser } from '@/lib/friends';
import { onWorkoutCompleted } from '@/lib/gamification';
import { maybeArchiveCompletedPublicPlan } from '@/lib/plan-completion';
import { WorkoutLog, type IWorkoutLog } from '@/models/WorkoutLog';

/**
 * A workout lasts at most four hours. Past that, the open app asks the athlete
 * whether to finish it (athlete-spa: WorkoutTimeLimitPrompt), and this job
 * finishes the ones nobody is there to answer for.
 */

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
export const WORKOUT_LIMIT_MS = 4 * HOUR_MS;

/** The app reports itself when the limit passes; this is how long it has for that. */
const APP_HEAD_START_MS = 2 * MINUTE_MS;
/** A sign of the app being used (it asked the question, or saved a set) holds the workout open this long. */
export const IN_USE_MS = 15 * MINUTE_MS;
/** Older ones are finished quietly: nobody wants news, or points, for a workout from last month. */
const NEWS_MS = 24 * HOUR_MS;

const TICK_MS = 5 * MINUTE_MS;
const BATCH = 200;

type TimedLog = Pick<IWorkoutLog, 'startTime' | 'updatedAt' | 'autoFinishAt'>;

/** When the workout runs out: four hours in, or later if the athlete chose to go on. */
export function workoutLimit({ startTime, autoFinishAt }: Pick<TimedLog, 'startTime' | 'autoFinishAt'>): Date {
  return new Date(Math.max(startTime.getTime() + WORKOUT_LIMIT_MS, autoFinishAt?.getTime() ?? 0));
}

/** The workout ended with the last thing saved in it, not when the job noticed. */
export function abandonedWorkoutEnd(log: TimedLog): Date {
  const lastSaved = Math.max(log.startTime.getTime(), log.updatedAt.getTime());
  return new Date(Math.min(lastSaved, workoutLimit(log).getTime()));
}

/** Workouts past their limit with no sign of the app being used. */
function overdue(now: Date) {
  const lastSign = new Date(now.getTime() - IN_USE_MS);
  return {
    status: 'in-progress' as const,
    startTime: { $lte: new Date(now.getTime() - WORKOUT_LIMIT_MS - APP_HEAD_START_MS) },
    updatedAt: { $lte: lastSign },
    // `$not` also matches logs without the field.
    appSeenAt: { $not: { $gt: lastSign } },
    autoFinishAt: { $not: { $gt: new Date(now.getTime() - APP_HEAD_START_MS) } },
  };
}

/** Finishes the abandoned workouts. Returns how many were closed. */
export async function finishAbandonedWorkouts(now: Date = new Date()): Promise<number> {
  await connectToDatabase();
  const logs = await WorkoutLog.find(overdue(now))
    .select('startTime updatedAt autoFinishAt exercises.sets.completed')
    .sort({ startTime: 1 })
    .limit(BATCH)
    .lean();

  let closed = 0;
  for (const log of logs) {
    try {
      if (await finishAbandoned(log as unknown as IWorkoutLog, now)) closed += 1;
    } catch (error) {
      console.error(`Failed to finish the abandoned workout ${log._id}:`, error);
    }
  }
  return closed;
}

async function finishAbandoned(log: IWorkoutLog, now: Date): Promise<boolean> {
  // Not a single set checked off: there was no workout to put in the history or reward.
  const isDone = log.exercises.some(series => series.sets.some(set => set.completed));
  const endTime = abandonedWorkoutEnd(log);
  const finished = await WorkoutLog.findOneAndUpdate(
    // The same conditions again: the athlete may have come back since the list was read.
    { _id: log._id, ...overdue(now) },
    {
      $set: {
        status: isDone ? 'completed' : 'cancelled',
        autoFinished: true,
        // The calendars and the trainer's panel show whatever has an end, so a cancelled one gets none.
        ...(isDone ? { endTime, duration: Math.round((endTime.getTime() - log.startTime.getTime()) / MINUTE_MS) } : {}),
      },
    },
    { new: true }
  );
  if (!finished) return false;

  const workout = finished.toObject();
  const isNews = now.getTime() - workoutLimit(log).getTime() < NEWS_MS;
  if (isDone) {
    if (isNews) {
      try {
        await onWorkoutCompleted(workout, { actorId: workout.athleteId });
      } catch (error) {
        console.error('Failed to award workout rewards:', error);
      }
      const activity = describeFinishedActivity('workoutLogs', workout);
      if (activity) void notifyFriendsOfActivity(workout.athleteId, activity, activityDetailsLink('workoutLogs', workout));
    }
    await maybeArchiveCompletedPublicPlan(workout);
  }
  if (isNews) {
    await notifyUser(
      workout.athleteId,
      'Trening zakończony automatycznie',
      isDone
        ? `Trening „${workout.workoutName}” był otwarty ponad 4 godziny, więc zapisaliśmy go w historii.`
        : `Trening „${workout.workoutName}” był otwarty ponad 4 godziny bez żadnej zaliczonej serii, więc go zamknęliśmy.`,
      isDone ? `/athlete/history/${workout._id}` : '/athlete/log'
    );
  }
  return true;
}

function schedulerEnabled(): boolean {
  // Off outside production by default: a local server usually points at the shared database.
  const flag = process.env.WORKOUT_LIMIT_SCHEDULER;
  if (flag === '1' || flag === 'true') return true;
  if (flag === '0' || flag === 'false') return false;
  return process.env.NODE_ENV === 'production';
}

const globalState = globalThis as typeof globalThis & { __workoutLimitTimer?: ReturnType<typeof setInterval> };

/** Starts the check in this server process. Safe to call repeatedly. */
export function startWorkoutLimitScheduler(): void {
  if (globalState.__workoutLimitTimer || !schedulerEnabled()) return;

  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await finishAbandonedWorkouts();
    } catch (error) {
      console.error('Workout limit job failed:', error);
    } finally {
      running = false;
    }
  };

  globalState.__workoutLimitTimer = setInterval(tick, TICK_MS);
  // Never keep the process alive just for this timer.
  globalState.__workoutLimitTimer.unref?.();
}
