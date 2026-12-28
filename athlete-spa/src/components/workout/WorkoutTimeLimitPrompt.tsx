import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useActiveWorkout } from '@/hooks/useActiveWorkout';
import { useLeaveClosedWorkout, type ClosedWorkout } from '@/hooks/useLeaveClosedWorkout';
import { t } from '@/i18n';
import { adoptWorkout, saveWorkout } from '@/lib/active-workout';
import { apiFetch } from '@/lib/api-client';
import { haptic } from '@/lib/haptics';
import { WORKOUT_EXTENSION_MS, workoutLimit } from '@/lib/workout-time-limit';

const ANSWER_TIMEOUT_MS = 5000;
/** After "Zakończ" the athlete is on the summary; ask again only if they are still not done with it. */
const SUMMARY_MS = 15 * 60 * 1000;
/** The server waits 15 minutes for an answer to the question; a later one has to ask what happened. */
const STALE_QUESTION_MS = 10 * 60 * 1000;

/**
 * Tells the server the app is open, so it leaves the workout to the athlete.
 * Returns the workout if the server has closed it already; null also when there
 * is no network or the server doesn't know the workout yet.
 */
async function reportWorkoutOpen(id: string): Promise<ClosedWorkout | null> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), ANSWER_TIMEOUT_MS);
  try {
    // No read depends on it, so nothing has to be fetched again.
    const response = await apiFetch(`/api/athlete/workouts/${id}/seen`, { method: 'POST', signal: abort.signal }, { affects: () => false });
    if (!response.ok) return null;
    const { data } = await response.json();
    return data?.status === 'completed' || data?.status === 'cancelled' ? { id, status: data.status, autoFinished: data.autoFinished } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Asks whether to finish a workout that has been running for over four hours. Needs the ActiveWorkoutProvider. */
export function WorkoutTimeLimitPrompt() {
  const { activeWorkout } = useActiveWorkout();
  const leaveClosedWorkout = useLeaveClosedWorkout();
  const navigate = useNavigate();
  const id = activeWorkout?.id ?? null;
  const limit = workoutLimit(activeWorkout?.startTime, activeWorkout?.autoFinishAt);

  /** The workout being asked about, and since when. */
  const [question, setQuestion] = useState<{ id: string; askedAt: number } | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  /** On the summary screen: no questions about this workout before `until`. */
  const [summary, setSummary] = useState<{ id: string; until: number } | null>(null);
  const isAskedRef = useRef(false);
  isAskedRef.current = question !== null && question.id === id;

  useEffect(() => {
    if (!id || limit === null) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const check = async () => {
      clearTimeout(timer);
      if (document.visibilityState !== 'visible') return;
      const left = limit - Date.now();
      if (left > 0) {
        timer = setTimeout(check, left);
        return;
      }

      const closed = await reportWorkoutOpen(id);
      if (cancelled) return;
      if (closed) {
        leaveClosedWorkout(closed);
        return;
      }
      const quietFor = summary?.id === id ? summary.until - Date.now() : 0;
      if (quietFor > 0) {
        clearTimeout(timer);
        timer = setTimeout(check, quietFor);
        return;
      }
      if (!isAskedRef.current) haptic('warning');
      setQuestion({ id, askedAt: Date.now() });
    };

    void check();
    // Timers stand still while the phone is locked.
    document.addEventListener('visibilitychange', check);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [id, limit, summary, leaveClosedWorkout]);

  if (!activeWorkout || question?.id !== activeWorkout.id) return null;

  /** False when the question lay unanswered for so long that the server finished the workout. */
  const isStillOpen = async (): Promise<boolean> => {
    if (Date.now() - question.askedAt < STALE_QUESTION_MS) return true;
    setIsChecking(true);
    const closed = await reportWorkoutOpen(activeWorkout.id);
    setIsChecking(false);
    if (closed) leaveClosedWorkout(closed);
    return !closed;
  };

  const finish = async () => {
    if (await isStillOpen()) {
      setSummary({ id: activeWorkout.id, until: Date.now() + SUMMARY_MS });
      navigate(`/athlete/log?logId=${activeWorkout.id}&finish=true`);
    }
    setQuestion(null);
  };

  const goOn = async () => {
    if (await isStillOpen()) {
      adoptWorkout(activeWorkout);
      saveWorkout(
        activeWorkout.id,
        { autoFinishAt: new Date(Date.now() + WORKOUT_EXTENSION_MS).toISOString() },
        activeWorkout.athleteId
      );
    }
    setQuestion(null);
  };

  return (
    // Controlled without `onOpenChange`: the back button must not answer for the athlete.
    <AlertDialog open>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('Zakończyć trening?')}</AlertDialogTitle>
          <AlertDialogDescription>
            {t('Trening „{name}” trwa już ponad 4 godziny. Jeśli nadal ćwiczysz, zapytamy ponownie za godzinę.', {
              name: activeWorkout.workoutName || t('Trening'),
            })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isChecking} onClick={() => void goOn()}>
            {t('Trenuję dalej')}
          </AlertDialogCancel>
          <AlertDialogAction disabled={isChecking} onClick={() => void finish()}>
            {isChecking && <Loader2 className="animate-spin" />}
            {t('Zakończ trening')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
