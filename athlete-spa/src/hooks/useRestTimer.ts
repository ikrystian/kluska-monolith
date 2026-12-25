'use client';

import { useState, useEffect, useCallback, useRef, useId } from 'react';
import { haptic } from '@/lib/haptics';
import { cancelCue, playCue, playVibrationCue, preloadCue, scheduleCue, scheduleVibrationCue } from '@/lib/cue-audio';
import { getRestCue } from '@/lib/app-permissions';
import { cancelRestOverNotice, scheduleRestOverNotice } from '@/lib/workout-notification';

interface UseRestTimerOptions {
  /**
   * `false`: the hook does not re-render its component every second, so
   * `timeRemaining` and `progress` stand still while running. For large
   * screens, which leave the ticking to a small component of their own fed
   * with `deadline` and `totalDuration`.
   */
  tick?: boolean;
}

interface UseRestTimerReturn {
  timeRemaining: number;
  isRunning: boolean;
  isComplete: boolean;
  progress: number; // 0 to 1
  /** Epoch ms the running countdown ends; null while paused or idle. */
  deadline: number | null;
  /** Length of the current countdown in seconds, added time included. */
  totalDuration: number;
  start: (duration: number) => void;
  pause: () => void;
  resume: () => void;
  reset: () => void;
  skip: () => void;
  addTime: (seconds: number) => void;
}

interface TimerState {
  /** Epoch ms when the countdown ends; null while paused or idle. */
  deadline: number | null;
  /** Seconds left at the moment of pausing; null while running. */
  pausedRemaining: number | null;
  totalDuration: number;
  isComplete: boolean;
}

const COMPLETION_SOUND = '/ronnie_lightweight-baby.mp3';

const IDLE: TimerState = { deadline: null, pausedRemaining: null, totalDuration: 0, isComplete: false };

/** Remaining whole seconds until `deadline`, never negative. */
export function secondsUntil(deadline: number): number {
  return Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
}

/**
 * Countdown for the rest period between sets.
 *
 * The countdown is anchored to a wall-clock deadline rather than accumulated
 * from ticks: Android throttles (and eventually stops) timers in a backgrounded
 * WebView, so a tick-counting timer drifts badly the moment the athlete locks
 * the phone during a rest — exactly when the timer matters most. Ticks here
 * only drive re-renders; the value always comes from `Date.now()`, and the
 * timer is re-evaluated as soon as the page becomes visible again.
 *
 * The same goes for the completion sound: on Android it is scheduled natively
 * for the deadline (lib/cue-audio.ts), so it plays — over Spotify, ducking it —
 * with the app minimised, instead of when the athlete next opens the app.
 * The athlete can pick a vibration instead of the sound (getRestCue), which is
 * scheduled the same way. So is the moment the workout notification, and the
 * watch that mirrors it, announces the end of the rest (workout-notification.ts).
 */
export function useRestTimer(
  onComplete?: () => void,
  { tick = true }: UseRestTimerOptions = {}
): UseRestTimerReturn {
  const [state, setState] = useState<TimerState>(IDLE);
  const [timeRemaining, setTimeRemaining] = useState(0);

  const onCompleteRef = useRef(onComplete);
  const completedRef = useRef(false);
  const instanceId = useId();
  /** Id of the cue scheduled for the running countdown, so completing it doesn't play twice. */
  const cueIdRef = useRef<string | null>(null);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    preloadCue(COMPLETION_SOUND);
  }, []);

  const playCompletionCue = useCallback(() => {
    const cue = getRestCue();
    // A no-op when the native schedule already played this countdown's cue.
    const id = cueIdRef.current ?? undefined;
    cueIdRef.current = null;
    if (cue === 'vibration') {
      playVibrationCue(id);
      return;
    }
    if (cue === 'sound') playCue(COMPLETION_SOUND, id);
    // The sound is easy to miss in a loud gym, so a short buzz backs it up.
    haptic('success');
  }, []);

  /** Fires the completion side effects exactly once per countdown. */
  const complete = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    setState(prev => ({ ...prev, deadline: null, pausedRemaining: null, isComplete: true }));
    setTimeRemaining(0);
    playCompletionCue();
    onCompleteRef.current?.();
  }, [playCompletionCue]);

  const start = useCallback((duration: number) => {
    completedRef.current = false;
    setState({
      deadline: Date.now() + duration * 1000,
      pausedRemaining: null,
      totalDuration: duration,
      isComplete: false,
    });
    setTimeRemaining(duration);
  }, []);

  const pause = useCallback(() => {
    setState(prev =>
      prev.deadline === null
        ? prev
        : { ...prev, deadline: null, pausedRemaining: secondsUntil(prev.deadline) }
    );
  }, []);

  const resume = useCallback(() => {
    setState(prev => {
      if (prev.pausedRemaining === null || prev.pausedRemaining <= 0 || prev.isComplete) return prev;
      return { ...prev, deadline: Date.now() + prev.pausedRemaining * 1000, pausedRemaining: null };
    });
  }, []);

  const reset = useCallback(() => {
    completedRef.current = false;
    setState(prev => ({ ...prev, deadline: null, pausedRemaining: null, isComplete: false }));
    setTimeRemaining(state.totalDuration);
  }, [state.totalDuration]);

  const skip = useCallback(() => {
    complete();
  }, [complete]);

  const addTime = useCallback((seconds: number) => {
    setState(prev => ({
      ...prev,
      totalDuration: prev.totalDuration + seconds,
      deadline: prev.deadline === null ? null : prev.deadline + seconds * 1000,
      pausedRemaining: prev.pausedRemaining === null ? null : prev.pausedRemaining + seconds,
    }));
    setTimeRemaining(prev => prev + seconds);
  }, []);

  // Drive re-renders while running. Sub-second polling keeps the displayed
  // value from lagging when a tick lands just after a second boundary.
  const { deadline } = state;

  // Hand the cue to the native scheduler, which fires even when this
  // WebView is frozen in the background. Every deadline is its own cue, so
  // pausing or adding time cancels the old one and schedules afresh.
  useEffect(() => {
    if (deadline === null) return;
    const cue = getRestCue();
    if (cue === 'none') return;
    const id = `rest-${instanceId}-${deadline}`;
    const scheduled =
      cue === 'vibration' ? scheduleVibrationCue(id, deadline) : scheduleCue(id, COMPLETION_SOUND, deadline);
    if (!scheduled) return;
    cueIdRef.current = id;
    return () => {
      // Past the deadline the cue is due or already played — leave it alone.
      if (Date.now() >= deadline) return;
      cancelCue(id);
      if (cueIdRef.current === id) cueIdRef.current = null;
    };
  }, [deadline, instanceId]);

  // The workout notification turns to "rest over" at the deadline, posted
  // afresh so a paired watch buzzes — unless the athlete wants no signal at
  // all. Native for the same reason as the cue; skipping cancels it, as the
  // athlete already knows.
  useEffect(() => {
    if (deadline === null) return;
    const id = `rest-over-${instanceId}-${deadline}`;
    if (!scheduleRestOverNotice(id, deadline, getRestCue() !== 'none')) return;
    return () => {
      if (Date.now() < deadline) cancelRestOverNotice(id);
    };
  }, [deadline, instanceId]);

  useEffect(() => {
    if (deadline === null) return;

    const sync = () => {
      const remaining = secondsUntil(deadline);
      if (tick) setTimeRemaining(remaining);
      if (remaining === 0) complete();
    };

    sync();
    const interval = setInterval(sync, 250);

    // Coming back from the background can mean the deadline passed long ago;
    // sync immediately instead of waiting for the next tick.
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') sync();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [deadline, complete, tick]);

  const isRunning = deadline !== null;
  const progress =
    state.totalDuration > 0 ? (state.totalDuration - timeRemaining) / state.totalDuration : 0;

  return {
    timeRemaining,
    totalDuration: state.totalDuration,
    isRunning,
    isComplete: state.isComplete,
    progress,
    deadline,
    start,
    pause,
    resume,
    reset,
    skip,
    addTime,
  };
}
