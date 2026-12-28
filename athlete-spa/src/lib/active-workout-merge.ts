import type { WorkoutLog } from './types';

export interface LocalWorkout {
  log: WorkoutLog;
  /** `updatedAt` of the last state the server confirmed. Missing until its first answer. */
  syncedAt?: string;
}

/**
 * Workouts in progress, the one on this phone first. The local copy wins over
 * the server's list, which may be a snapshot from before the last sets — unless
 * the server has a later version, saved from another device.
 */
export function mergeActiveWorkouts(
  listed: WorkoutLog[],
  local: LocalWorkout | null,
  { hasUnsent, isClosed }: { hasUnsent: (id: string) => boolean; isClosed: (id: string) => boolean }
): WorkoutLog[] {
  const open = listed.filter((log) => !isClosed(log.id));
  if (!local || isClosed(local.log.id)) return open;

  const remote = open.find((log) => log.id === local.log.id) as (WorkoutLog & { updatedAt?: string }) | undefined;
  const isRemoteNewer = Boolean(remote?.updatedAt && !hasUnsent(remote.id) && (!local.syncedAt || remote.updatedAt > local.syncedAt));
  return [isRemoteNewer ? remote! : local.log, ...open.filter((log) => log.id !== local.log.id)];
}
