import { useEffect, useState, type ReactNode } from 'react';
import { whenIdle } from '@/lib/idle';

/** Startup happens once; later mounts (e.g. back from a full-screen session) don't wait again. */
let startupDone = false;

/**
 * Mounts `children` only after the first screen is up. For things that draw
 * nothing on it (sync, notifications, widgets, tours), so their work and
 * requests don't compete with the first render.
 */
export function AfterFirstPaint({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(startupDone);

  useEffect(() => {
    if (ready) return;
    return whenIdle(() => {
      startupDone = true;
      setReady(true);
    }, 1500);
  }, [ready]);

  return ready ? <>{children}</> : null;
}
