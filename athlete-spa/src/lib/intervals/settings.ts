import { useCallback, useSyncExternalStore } from 'react';

/** Sound settings of the interval stopwatch, kept on this device. */
export interface IntervalSettings {
  /** Beeps for the last 3 seconds and at each change. */
  beep: boolean;
  /** Read the next phase out loud ("Praca", "Przerwa", "Pompki"). */
  voice: boolean;
}

const DEFAULTS: IntervalSettings = { beep: true, voice: true };
const STORAGE_KEY = 'athlete-spa:interval-settings';

let current: IntervalSettings = read();
const listeners = new Set<() => void>();

function read(): IntervalSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<IntervalSettings> | null;
    return {
      beep: typeof raw?.beep === 'boolean' ? raw.beep : DEFAULTS.beep,
      voice: typeof raw?.voice === 'boolean' ? raw.voice : DEFAULTS.voice,
    };
  } catch {
    return DEFAULTS;
  }
}

export function getIntervalSettings(): IntervalSettings {
  return current;
}

export function useIntervalSettings(): [IntervalSettings, (patch: Partial<IntervalSettings>) => void] {
  const settings = useSyncExternalStore(
    listener => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current
  );
  const update = useCallback((patch: Partial<IntervalSettings>) => {
    current = { ...current, ...patch };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    } catch {
      // Private mode — the change still holds until the app closes.
    }
    listeners.forEach(listener => listener());
  }, []);
  return [settings, update];
}
