import { bestsFromLog } from '@/lib/gamification/records';
import type { LogLike } from '@/lib/gamification/stats';
import { bestEfforts, EFFORT_DISTANCES_KM, type SegmentEffort } from '@/lib/run-efforts';
import { RunningSession } from '@/models/RunningSession';
import { StravaActivity } from '@/models/StravaActivity';
import { WorkoutLog } from '@/models/WorkoutLog';

/**
 * Records broken in one activity, with the result they beat. Computed on read
 * against the athlete's earlier activities only, so old activities show what
 * was a record at the time. The first result ever sets a baseline, not a record.
 */

export interface WorkoutRecordDetail {
  type: 'max_weight' | 'max_reps' | 'max_duration';
  exerciseId: string;
  exerciseName: string;
  value: number;
  reps?: number;
  /** Position of the record set in the log, both 0-based. */
  exerciseIndex: number;
  setIndex: number;
  previous: { value: number; reps?: number; date: Date };
}

type WorkoutLike = LogLike & { _id: unknown; athleteId: string; entryType?: string };

export async function getWorkoutRecords(log: WorkoutLike): Promise<WorkoutRecordDetail[]> {
  // Quick entries hold the template's weights, not lifted ones.
  if (log.entryType === 'quick' || !log.endTime) return [];
  const current = bestsFromLog(log);
  if (current.length === 0) return [];

  const earlier = await WorkoutLog.find({
    athleteId: log.athleteId,
    status: 'completed',
    _id: { $ne: String(log._id) },
    endTime: { $lt: new Date(log.endTime) },
    'exercises.exerciseId': { $in: current.map(best => best.exerciseId) },
  })
    .select(
      'endTime exercises.exerciseId exercises.exercise.type exercises.exercise.name exercises.sets.weight exercises.sets.reps exercises.sets.duration exercises.sets.completed'
    )
    .sort({ endTime: 1 })
    .lean();

  const previous = new Map<string, WorkoutRecordDetail['previous']>();
  for (const old of earlier) {
    for (const best of bestsFromLog(old as unknown as LogLike)) {
      const known = previous.get(best.exerciseId);
      if (!known || best.value > known.value) {
        previous.set(best.exerciseId, { value: best.value, reps: best.reps, date: old.endTime as Date });
      }
    }
  }

  return current.flatMap(best => {
    const prior = previous.get(best.exerciseId);
    if (!prior || best.value <= prior.value) return [];
    const field = best.type === 'max_weight' ? 'weight' : best.type === 'max_reps' ? 'reps' : 'duration';
    let exerciseIndex = -1;
    let setIndex = -1;
    (log.exercises ?? []).some((series, i) => {
      if (series.exerciseId !== best.exerciseId) return false;
      setIndex = (series.sets ?? []).findIndex(
        set => set.completed && set[field] === best.value && (best.reps === undefined || set.reps === best.reps)
      );
      exerciseIndex = i;
      return setIndex >= 0;
    });
    return [{ ...best, exerciseIndex, setIndex, previous: prior }];
  });
}

export interface RunRecordDetail {
  type: 'longest_distance' | 'longest_time' | 'best_pace' | 'fastest_segment';
  /** km, seconds, s/km or seconds, by type. */
  value: number;
  /** Segment length and where it started, for `fastest_segment`. */
  distanceKm?: number;
  startKm?: number;
  /** `estimated`: that run has no GPS trail here, so its average pace was used. */
  previous: { value: number; date: Date; estimated?: boolean };
}

/** Shorter runs would hold the average-pace record forever. */
const MIN_PACE_RECORD_KM = 3;
const STRAVA_RUN_TYPES = ['Run', 'TrailRun', 'VirtualRun'];
/** An in-app run is dated at its end and a Strava one at its start, so allow this much slack. */
const SAME_RUN_SLACK_MS = 30 * 60_000;

interface RunFacts {
  date: Date;
  km: number;
  seconds: number;
  efforts: Map<number, SegmentEffort>;
}

// GPS trails are large, so their efforts are remembered per run version.
const effortsCache = new Map<string, Map<number, SegmentEffort>>();
const EFFORTS_CACHE_LIMIT = 5000;
const cacheKey = (run: { _id: unknown; updatedAt?: Date }) => `${run._id}:${run.updatedAt?.getTime() ?? 0}`;

function remember(key: string, efforts: Map<number, SegmentEffort>) {
  if (effortsCache.size >= EFFORTS_CACHE_LIMIT) effortsCache.delete(effortsCache.keys().next().value!);
  effortsCache.set(key, efforts);
}

/** The athlete's runs before `current`, without the other copy of the same run (in-app vs Strava). */
async function earlierRuns(
  ownerId: string,
  current: RunFacts,
  source: 'app' | 'strava',
  withEfforts: boolean
): Promise<RunFacts[]> {
  const before = { ownerId, date: { $lt: current.date } };
  const [sessions, strava] = await Promise.all([
    RunningSession.find(before).select('date distance duration updatedAt').lean(),
    StravaActivity.find({ ...before, type: { $in: STRAVA_RUN_TYPES } })
      .select('date distance movingTime')
      .lean(),
  ]);

  const isSameRun = (date: Date) =>
    current.date.getTime() - new Date(date).getTime() < current.seconds * 1000 + SAME_RUN_SLACK_MS;

  const efforts = new Map<string, Map<number, SegmentEffort>>();
  if (withEfforts) {
    const missing: string[] = [];
    for (const run of sessions) {
      const cached = effortsCache.get(cacheKey(run));
      if (cached) efforts.set(String(run._id), cached);
      else missing.push(String(run._id));
    }
    if (missing.length > 0) {
      const cursor = RunningSession.find({ _id: { $in: missing } })
        .select('points.lat points.lng points.at updatedAt')
        .lean()
        .cursor({ batchSize: 10 });
      for await (const run of cursor) {
        const computed = bestEfforts(run.points);
        remember(cacheKey(run), computed);
        efforts.set(String(run._id), computed);
      }
    }
  }

  return [
    ...sessions
      .filter(run => source === 'app' || !isSameRun(run.date))
      .map(run => ({
        date: run.date,
        km: run.distance,
        seconds: run.duration * 60,
        efforts: efforts.get(String(run._id)) ?? new Map<number, SegmentEffort>(),
      })),
    ...strava
      .filter(run => source === 'strava' || !isSameRun(run.date))
      .map(run => ({
        date: run.date,
        km: run.distance / 1000,
        seconds: run.movingTime,
        efforts: new Map<number, SegmentEffort>(),
      })),
  ].filter(run => run.km > 0 && run.seconds > 0);
}

type Candidate = RunRecordDetail['previous'];

/** The best of the earlier results, or undefined when there is nothing to beat. */
function bestOf(candidates: Candidate[], lowerIsBetter: boolean): Candidate | undefined {
  return candidates.reduce<Candidate | undefined>(
    (best, c) => (!best || (lowerIsBetter ? c.value < best.value : c.value > best.value) ? c : best),
    undefined
  );
}

async function runRecords(ownerId: string, current: RunFacts, source: 'app' | 'strava'): Promise<RunRecordDetail[]> {
  if (!(current.km > 0) || !(current.seconds > 0)) return [];
  const earlier = await earlierRuns(ownerId, current, source, current.efforts.size > 0);
  const records: RunRecordDetail[] = [];

  // Improvements too small to show (10 m, 1 s) don't count.
  const distance = bestOf(earlier.map(run => ({ value: run.km, date: run.date })), false);
  if (distance && current.km - distance.value >= 0.01) {
    records.push({ type: 'longest_distance', value: current.km, previous: distance });
  }

  const time = bestOf(earlier.map(run => ({ value: run.seconds, date: run.date })), false);
  if (time && current.seconds - time.value >= 1) {
    records.push({ type: 'longest_time', value: current.seconds, previous: time });
  }

  if (current.km >= MIN_PACE_RECORD_KM) {
    const pace = bestOf(
      earlier.filter(run => run.km >= MIN_PACE_RECORD_KM).map(run => ({ value: run.seconds / run.km, date: run.date })),
      true
    );
    const value = current.seconds / current.km;
    if (pace && pace.value - value >= 1) records.push({ type: 'best_pace', value, previous: pace });
  }

  for (const km of EFFORT_DISTANCES_KM) {
    const effort = current.efforts.get(km);
    if (!effort) continue;
    const candidates = earlier.flatMap((run): Candidate[] => {
      const known = run.efforts.get(km);
      if (known) return [{ value: known.seconds, date: run.date }];
      return run.km >= km ? [{ value: (run.seconds / run.km) * km, date: run.date, estimated: true }] : [];
    });
    const previous = bestOf(candidates, true);
    if (previous && previous.value - effort.seconds >= 1) {
      records.push({
        type: 'fastest_segment',
        value: effort.seconds,
        distanceKm: km,
        startKm: effort.startKm,
        previous,
      });
    }
  }

  return records;
}

export function getRunRecords(run: {
  ownerId: string;
  date: Date;
  distance: number;
  duration: number;
  points?: Parameters<typeof bestEfforts>[0];
}): Promise<RunRecordDetail[]> {
  return runRecords(
    run.ownerId,
    { date: run.date, km: run.distance, seconds: run.duration * 60, efforts: bestEfforts(run.points) },
    'app'
  );
}

export async function getStravaRunRecords(activity: {
  ownerId: string;
  type: string;
  date: Date;
  distance: number;
  movingTime: number;
}): Promise<RunRecordDetail[]> {
  if (!STRAVA_RUN_TYPES.includes(activity.type)) return [];
  return runRecords(
    activity.ownerId,
    { date: activity.date, km: activity.distance / 1000, seconds: activity.movingTime, efforts: new Map() },
    'strava'
  );
}
