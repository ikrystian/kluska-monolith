import { useCallback, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useToast } from '@/hooks/use-toast';
import { t } from '@/i18n';
import { isWorkoutClosed, leaveClosedWorkout } from '@/lib/active-workout';
import { invalidateAfterMutation } from '@/lib/cache-invalidation';

export interface ClosedWorkout {
  id: string;
  status: 'completed' | 'cancelled' | 'deleted';
  /** The server closed it, because it ran past the limit with nobody in the app. */
  autoFinished?: boolean;
}

/** Drops a workout that was closed somewhere else, says why, and leaves its session screen if that is what is open. */
export function useLeaveClosedWorkout() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const location = useLocation();
  const locationRef = useRef(location);
  locationRef.current = location;
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;

  return useCallback(
    ({ id, status, autoFinished }: ClosedWorkout) => {
      if (isWorkoutClosed(id)) return;
      leaveClosedWorkout(id);
      // A write made elsewhere: the reads from before it still show the workout as running, or not at all.
      invalidateAfterMutation('/api/db/workoutLogs');

      if (autoFinished) {
        toast({
          title: t('Trening zakończony automatycznie'),
          description:
            status === 'completed'
              ? t('Był otwarty ponad 4 godziny. Znajdziesz go w historii.')
              : t('Był otwarty ponad 4 godziny bez żadnej zaliczonej serii.'),
        });
      }
      const { pathname, search } = locationRef.current;
      if (pathname === '/athlete/log' && new URLSearchParams(search).get('logId') === id) {
        navigateRef.current(status === 'completed' ? `/athlete/history/${id}` : '/athlete/dashboard', { replace: true });
      }
    },
    [toast]
  );
}
