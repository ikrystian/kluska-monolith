'use client';

import { createContext, useContext, useEffect, ReactNode, useMemo } from 'react';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { forgetLocalWorkout, hasUnsentWorkout, useMergedActiveWorkouts } from '@/lib/active-workout';
import { apiFetch } from '@/lib/api-client';
import { useCollection, useUser } from '@/lib/db-hooks';
import { WorkoutLog } from '@/lib/types';

interface ActiveWorkoutContextType {
  activeWorkout: WorkoutLog | null;
  /** Everything in progress, `activeWorkout` first. */
  activeWorkouts: WorkoutLog[];
  isLoading: boolean;
  hasActiveWorkout: boolean;
  refetch: () => void;
}

const ActiveWorkoutContext = createContext<ActiveWorkoutContextType | undefined>(undefined);

interface ActiveWorkoutProviderProps {
  children: ReactNode;
}

/**
 * Drops the phone's copy of a workout that was finished or discarded elsewhere
 * (another device, the web panel). Asks about that one workout rather than
 * reading the list, which may be a snapshot from the previous launch.
 */
function useForgetWorkoutClosedElsewhere(localId: string | null) {
  const isOnline = useOnlineStatus();
  useEffect(() => {
    if (!localId || !isOnline) return;
    let cancelled = false;

    const check = async () => {
      if (document.visibilityState !== 'visible' || hasUnsentWorkout(localId)) return;
      try {
        const response = await apiFetch(`/api/db/workoutLogs/${localId}`);
        const status = response.ok ? (await response.json())?.data?.status : response.status === 404 ? 'deleted' : 'in-progress';
        if (!cancelled && status !== 'in-progress' && !hasUnsentWorkout(localId)) forgetLocalWorkout(localId);
      } catch {
        // No network: the copy on the phone is all there is.
      }
    };

    void check();
    document.addEventListener('visibilitychange', check);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', check);
    };
  }, [localId, isOnline]);
}

export function ActiveWorkoutProvider({ children }: ActiveWorkoutProviderProps) {
  const { user } = useUser();
  const userId = user?.uid ?? null;

  const { data: listed, isLoading: isLoadingList, refetch } = useCollection<WorkoutLog>(
    userId ? 'workoutLogs' : null,
    userId ? { athleteId: userId, status: 'in-progress' } : undefined
  );
  const { workouts, localId } = useMergedActiveWorkouts(listed, userId);
  useForgetWorkoutClosedElsewhere(localId);

  const value = useMemo<ActiveWorkoutContextType>(() => {
    const activeWorkout = workouts[0] ?? null;
    return {
      activeWorkout,
      activeWorkouts: workouts,
      isLoading: isLoadingList && !activeWorkout,
      hasActiveWorkout: !!activeWorkout,
      refetch,
    };
  }, [workouts, isLoadingList, refetch]);

  return (
    <ActiveWorkoutContext.Provider value={value}>
      {children}
    </ActiveWorkoutContext.Provider>
  );
}

export function useActiveWorkoutContext(): ActiveWorkoutContextType {
  const context = useContext(ActiveWorkoutContext);
  if (context === undefined) {
    throw new Error('useActiveWorkoutContext must be used within an ActiveWorkoutProvider');
  }
  return context;
}
