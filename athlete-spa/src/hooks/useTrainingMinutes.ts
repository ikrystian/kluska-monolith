import { useMemo } from 'react';
import { useCollection, useUser } from '@/lib/db-hooks';
import type { CyclingSession, RunningSession, WorkoutLog } from '@/lib/types';

/** Minutes of training on one day (YYYY-MM-DD): the gym, runs and rides together. */
export function useTrainingMinutes(date: string): number {
  const { user } = useUser();
  const range = useMemo(() => {
    const [year, month, day] = date.split('-').map(Number);
    return { $gte: new Date(year, month - 1, day).toISOString(), $lt: new Date(year, month - 1, day + 1).toISOString() };
  }, [date]);

  const { data: workouts } = useCollection<WorkoutLog>(
    user ? 'workoutLogs' : null,
    { athleteId: user?.uid, status: 'completed', endTime: range },
    { omit: ['exercises'] }
  );
  const { data: runs } = useCollection<RunningSession>(user ? 'runningSessions' : null, { ownerId: user?.uid, date: range }, { omit: ['points', 'polyline'] });
  const { data: rides } = useCollection<CyclingSession>(user ? 'cyclingSessions' : null, { ownerId: user?.uid, date: range });

  return useMemo(() => {
    const gym = (workouts ?? []).reduce((sum, log) => {
      const measured = log.startTime && log.endTime ? (new Date(log.endTime).getTime() - new Date(log.startTime).getTime()) / 60_000 : 0;
      return sum + (log.duration ?? Math.max(0, measured));
    }, 0);
    const cardio = [...(runs ?? []), ...(rides ?? [])].reduce((sum, session) => sum + (session.duration || 0), 0);
    return Math.round(gym + cardio);
  }, [workouts, runs, rides]);
}
