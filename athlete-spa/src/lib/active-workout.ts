import { useMemo, useSyncExternalStore } from 'react';
import { mergeActiveWorkouts, type LocalWorkout } from './active-workout-merge';
import { newObjectId } from './object-id';
import { flushOfflineQueue, offlineQueue, onQueuedWriteSent } from './offline-queue';
import { purgePersistedEntries } from './swr-cache';
import type { Settled } from './mutation-queue';
import type { WorkoutLog } from './types';

/**
 * The strength workout in progress.
 *
 * It lives on the phone from the first second: every change goes into a local
 * copy and into the queue of unsent writes (lib/offline-queue), and the server
 * catches up whenever there is a network. So a workout can be started, logged,
 * finished or discarded in a basement without a signal, and survives the app
 * being closed half way.
 */

const STORAGE_KEY = 'athlete-spa:active-workout';
const COLLECTION = 'workoutLogs';
/** The summary shows points and records counted by the server, so it is worth a moment; not longer. */
const FINISH_TIMEOUT_MS = 12_000;

const listeners = new Set<() => void>();
/** Finished or discarded. A list read a moment earlier may still call them "in progress". */
const closed = new Set<string>();

let current: LocalWorkout | null = null;
let isLoaded = false;

function load(): LocalWorkout | null {
  if (isLoaded) return current;
  isLoaded = true;
  try {
    current = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
  } catch {
    current = null;
  }
  return current;
}

function store(workout: LocalWorkout | null): void {
  isLoaded = true;
  // As it will be read back after a restart: dates as texts, no `undefined`.
  const raw = workout ? JSON.stringify(workout) : null;
  current = raw ? JSON.parse(raw) : null;
  try {
    if (raw) localStorage.setItem(STORAGE_KEY, raw);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Full storage: the copy lasts until the app is closed, and the queue holds the same changes.
  }
  notify();
}

function notify(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The workout is over on this phone, whatever an older read of the server says. */
function close(id: string): void {
  closed.add(id);
  if (load()?.log.id === id) store(null);
  else notify();
}

onQueuedWriteSent((write, data) => {
  if (write.collection !== COLLECTION) return;
  if (write.method === 'DELETE' || write.body?.status === 'completed') {
    // Lists saved on the phone before this would show it as running again after a
    // restart. Until it was sent, the queue took care of that by itself.
    purgePersistedEntries((key) => key.startsWith(`/api/db/${COLLECTION}?`));
    close(write.docId);
    return;
  }
  const workout = load();
  if (workout?.log.id === write.docId && data?.updatedAt) store({ ...workout, syncedAt: data.updatedAt });
});

/** Starts a workout and returns its id, which is final from the beginning. */
export function startWorkout(log: Omit<WorkoutLog, 'id' | 'endTime'>): string {
  const id = newObjectId();
  store({ log: { ...log, id } as WorkoutLog });
  offlineQueue.add({ method: 'POST', collection: COLLECTION, docId: id, body: { ...log, _id: id }, userId: log.athleteId });
  void flushOfflineQueue();
  return id;
}

/** Keeps a local copy of a workout started on another device or by an older version of the app. */
export function adoptWorkout(log: WorkoutLog): void {
  if (load()?.log === log || closed.has(log.id)) return;
  store({ log, syncedAt: (log as { updatedAt?: string }).updatedAt });
}

/**
 * Saves the exercises and sets logged so far. The owner is named, because the
 * last save may come just after the session has expired.
 */
export function saveWorkout(id: string, changes: Partial<WorkoutLog>, userId: string): void {
  if (closed.has(id)) return;
  const workout = load();
  if (workout?.log.id === id) store({ ...workout, log: { ...workout.log, ...changes } });
  // The server refused to finish it and the athlete went on: this save must not finish it either.
  const isReopened = offlineQueue.refused().some((entry) => entry.docId === id && entry.body?.status === 'completed');
  offlineQueue.add({
    method: 'PATCH',
    collection: COLLECTION,
    docId: id,
    body: isReopened ? { ...changes, status: 'in-progress' } : changes,
    userId,
  });
  void flushOfflineQueue();
}

/**
 * Finishes the workout. `sent` brings the server's answer with the rewards;
 * `waiting` means it is safe on the phone and goes out on its own; after
 * `refused` it stays open, so nothing typed is lost.
 */
export async function finishWorkout(id: string, final: Partial<WorkoutLog>, userId: string): Promise<Settled> {
  const workout = load();
  // The exercises are in `final`; what the history needs besides them is not.
  const { exercises: _exercises, ...base } = workout?.log.id === id ? workout.log : ({} as Partial<WorkoutLog>);
  offlineQueue.add({
    method: 'PATCH',
    collection: COLLECTION,
    docId: id,
    body: final,
    ...(base.athleteId ? { base } : {}),
    userId,
  });
  const result = await offlineQueue.settled(COLLECTION, id, FINISH_TIMEOUT_MS);
  if (result.state !== 'refused') close(id);
  return result;
}

export function discardWorkout(id: string, userId: string): void {
  offlineQueue.add({ method: 'DELETE', collection: COLLECTION, docId: id, userId });
  close(id);
  void flushOfflineQueue();
}

/** Finished or discarded on this phone, whatever an older read says. */
export const isWorkoutClosed = (id: string): boolean => closed.has(id);

/** Removes the local copy, for signing out. */
export function forgetLocalWorkout(): void {
  store(null);
}

/** The workout was closed somewhere else: another device, the web panel, or the server after the time limit. */
export function leaveClosedWorkout(id: string): void {
  purgePersistedEntries((key) => key.startsWith(`/api/db/${COLLECTION}?`));
  close(id);
}

/** Whether the phone still holds something about this workout that the server lacks. */
export const hasUnsentWorkout = (id: string): boolean => offlineQueue.hasWrites(COLLECTION, id);

/** `mergeActiveWorkouts` for the signed-in athlete, kept up to date. */
export function useMergedActiveWorkouts(listed: WorkoutLog[] | null, userId: string | null): { workouts: WorkoutLog[]; localId: string | null } {
  const stored = useSyncExternalStore(subscribe, load, () => null);
  const local = stored && stored.log.athleteId === userId ? stored : null;
  const workouts = useMemo(
    () => mergeActiveWorkouts(listed ?? [], local, { hasUnsent: hasUnsentWorkout, isClosed: isWorkoutClosed }),
    [listed, local]
  );
  return { workouts, localId: local?.log.id ?? null };
}
