import { useMemo } from 'react';
import { useCollection, useUser } from '@/lib/db-hooks';
import type { PushupSession } from '@/models/types';
import { computeStats, derivePlanState, sortSessions, type PushupPlanState, type PushupStats } from '@/lib/pushups/plan';

export interface UsePushupsResult {
  /** Newest first. */
  sessions: PushupSession[];
  state: PushupPlanState;
  stats: PushupStats;
  isLoading: boolean;
  /** The entries could not be read and none are cached; an empty list would claim a fresh start. */
  failed: boolean;
  refetch: () => void;
}

/** The athlete's push-up entries, with the plan position and the stats derived from them. */
export function usePushups(): UsePushupsResult {
  const { user } = useUser();
  const { data, isLoading, error, refetch } = useCollection<PushupSession>(
    user ? 'pushupSessions' : null,
    { ownerId: user?.uid },
    { sort: { date: -1 } }
  );

  return useMemo(() => {
    const sessions = sortSessions(data ?? []);
    return {
      sessions,
      state: derivePlanState(sessions),
      stats: computeStats(sessions),
      isLoading: isLoading && !data,
      failed: Boolean(error) && !data,
      refetch,
    };
  }, [data, isLoading, error, refetch]);
}
