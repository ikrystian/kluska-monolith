import { useSyncExternalStore } from 'react';
import type { IntervalConfig } from '@/models/types';
import type { Segment } from './timeline';
import type { RunProgress } from './session-log';

/**
 * The interval session in progress, kept on the device so that an app the
 * system killed (or a reload) comes back to it instead of losing the work.
 * It is restored paused: the athlete decides when the clock runs again.
 */
export interface ActiveIntervalSession {
  version: 1;
  /** Where it was started from — matched against the session URL. */
  key: string | null;
  logId: string | null;
  timerId?: string;
  presetKey?: string;
  name: string;
  config: IntervalConfig;
  segments: Segment[];
  index: number;
  /** What was left of the current segment when saved. */
  remainingMs: number;
  status: 'running' | 'paused' | 'done';
  startedAt: number;
  pausedMs: number;
  finishedAt?: number;
  progress: RunProgress;
  savedAt: number;
}

const STORAGE_KEY = 'athlete-spa:interval-active';
/** An abandoned session older than this is not offered any more. */
const MAX_AGE_MS = 12 * 60 * 60 * 1000;

const listeners = new Set<() => void>();
let cached: ActiveIntervalSession | null | undefined;

function load(): ActiveIntervalSession | null {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as ActiveIntervalSession | null;
    if (!raw || raw.version !== 1 || !Array.isArray(raw.segments) || raw.segments.length === 0) return null;
    if (Date.now() - raw.savedAt > MAX_AGE_MS) {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return raw;
  } catch {
    return null;
  }
}

export function readActiveInterval(): ActiveIntervalSession | null {
  if (cached === undefined) cached = load();
  return cached;
}

export function writeActiveInterval(session: ActiveIntervalSession): void {
  cached = session;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Storage full or blocked — the session still runs, it just can't be restored.
  }
  listeners.forEach(listener => listener());
}

export function clearActiveInterval(): void {
  cached = null;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing stored.
  }
  listeners.forEach(listener => listener());
}

export function useActiveInterval(): ActiveIntervalSession | null {
  return useSyncExternalStore(
    listener => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    readActiveInterval
  );
}

export const RESUME_INTERVAL_PATH = '/athlete/intervals/session?resume=1';
