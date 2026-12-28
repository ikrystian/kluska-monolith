import { useSyncExternalStore } from 'react';
import type { QueuedMutation } from '@/lib/mutation-queue';
import { offlineQueue } from '@/lib/offline-queue';

const NONE: readonly QueuedMutation[] = [];

/** How many writes wait to be sent, and how many the server refused. See lib/offline-queue. */
export function usePendingMutations(): { waiting: number; refused: number } {
  const waiting = useSyncExternalStore(offlineQueue.subscribe, () => offlineQueue.waiting().length, () => 0);
  const refused = useSyncExternalStore(offlineQueue.subscribe, () => offlineQueue.refused().length, () => 0);
  return { waiting, refused };
}

/** Unsent writes to one collection, for showing them before the server has them. */
export function useUnsentWrites(collection: string | null): readonly QueuedMutation[] {
  return useSyncExternalStore(
    offlineQueue.subscribe,
    () => (collection ? offlineQueue.snapshot(collection) : NONE),
    () => NONE
  );
}
