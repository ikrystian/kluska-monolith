import { useMemo } from 'react';
import { useCollection, useUser } from '@/lib/db-hooks';
import type { IntervalTimer } from '@/models/types';
import { mergeIntervals, type IntervalEntry } from '@/lib/intervals/timeline';

/** The athlete's interval timers merged with the app's presets (a changed preset shows the athlete's version). */
export function useIntervalTimers() {
  const { user } = useUser();
  const { data, isLoading, refetch } = useCollection<IntervalTimer>(
    user?.uid ? 'intervalTimers' : null,
    user?.uid ? { ownerId: user.uid } : undefined
  );
  const merged = useMemo(() => mergeIntervals(data), [data]);
  const all = useMemo(() => [...merged.own, ...merged.presets], [merged]);
  const find = (key: string | null): IntervalEntry | undefined => (key ? all.find(entry => entry.key === key) : undefined);
  return { ...merged, all, find, isLoading: isLoading && !data, refetch, userId: user?.uid ?? null };
}
