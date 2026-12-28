import { useEffect, useRef } from 'react';
import { isLiveWidgetSupported, takeWidgetCommands } from '@/lib/live-widget';
import { onWorkoutCommandQueued } from '@/lib/workout-notification';

/** The widget's button only queues a command; this is how soon a visible screen notices it. */
const POLL_INTERVAL_MS = 1500;
/** A command older than this was tapped long ago (screen closed, WebView asleep) and would surprise now. */
const MAX_COMMAND_AGE_MS = 30_000;

/**
 * Carries out commands sent from the home-screen widget or the workout
 * notification (also tapped on a watch) while the calling screen is mounted.
 * Commands are looked at the moment the native side announces one, on a short
 * timer and when the app becomes visible again; ones that went stale in
 * between are dropped.
 */
export function useWidgetCommands(handlers: Record<string, () => void>, enabled = true) {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    if (!enabled || !isLiveWidgetSupported()) return;

    let cancelled = false;
    let polling = false;
    /** Asked to look while a look was under way, which may have read the queue before the new command. */
    let pollAgain = false;

    const poll = async () => {
      if (polling) {
        pollAgain = true;
        return;
      }
      polling = true;
      try {
        const commands = await takeWidgetCommands();
        if (cancelled) return;
        for (const command of commands) {
          if (Date.now() - command.createdAt > MAX_COMMAND_AGE_MS) continue;
          handlersRef.current[command.name]?.();
        }
      } finally {
        polling = false;
        if (pollAgain && !cancelled) {
          pollAgain = false;
          void poll();
        }
      }
    };

    void poll();
    const interval = setInterval(() => void poll(), POLL_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void poll();
    };
    document.addEventListener('visibilitychange', onVisible);
    // A watch tap arrives with the screen locked, where the timer runs slowly if at all.
    const stopListening = onWorkoutCommandQueued(() => void poll());

    return () => {
      cancelled = true;
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
      stopListening();
    };
  }, [enabled]);
}
