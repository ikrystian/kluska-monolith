import { useCallback, useSyncExternalStore } from 'react';

/**
 * Settings of the push-ups trainer, kept on this device: how reps are counted
 * depends on the phone (not every one has a proximity sensor), and reminders
 * are scheduled locally by the phone anyway (lib/local-reminders.ts).
 */

export type PushupCountMethod = 'tap' | 'proximity';
/** `auto` — the rest the level is designed for (lib/pushups/plan.ts); otherwise seconds. */
export type PushupRestSetting = 'auto' | number;

export interface PushupReminderSettings {
  enabled: boolean;
  /** ISO weekdays: 1 = Monday … 7 = Sunday. */
  weekdays: number[];
  hour: number;
  minute: number;
}

export interface PushupSettings {
  countMethod: PushupCountMethod;
  rest: PushupRestSetting;
  /** Read the count out loud (device text-to-speech). */
  voice: boolean;
  /** A short beep on every counted rep. */
  beep: boolean;
  reminders: PushupReminderSettings;
}

export const REST_OPTIONS: PushupRestSetting[] = ['auto', 30, 45, 60, 90, 120, 180];

export const DEFAULT_PUSHUP_SETTINGS: PushupSettings = {
  countMethod: 'tap',
  rest: 'auto',
  voice: true,
  beep: true,
  // Every other day, as the plan is designed — Monday, Wednesday, Friday at 18:00.
  reminders: { enabled: false, weekdays: [1, 3, 5], hour: 18, minute: 0 },
};

const STORAGE_KEY = 'athlete-spa:pushups-settings';

function sanitize(raw: unknown): PushupSettings {
  const value = (raw && typeof raw === 'object' ? raw : {}) as Partial<PushupSettings>;
  const reminders = (value.reminders && typeof value.reminders === 'object' ? value.reminders : {}) as Partial<PushupReminderSettings>;
  const weekdays = Array.isArray(reminders.weekdays)
    ? [...new Set(reminders.weekdays.filter(day => Number.isInteger(day) && day >= 1 && day <= 7))].sort((a, b) => a - b)
    : DEFAULT_PUSHUP_SETTINGS.reminders.weekdays;
  const hour = Number.isInteger(reminders.hour) && reminders.hour! >= 0 && reminders.hour! <= 23 ? reminders.hour! : DEFAULT_PUSHUP_SETTINGS.reminders.hour;
  const minute =
    Number.isInteger(reminders.minute) && reminders.minute! >= 0 && reminders.minute! <= 59 ? reminders.minute! : DEFAULT_PUSHUP_SETTINGS.reminders.minute;
  return {
    countMethod: value.countMethod === 'proximity' ? 'proximity' : 'tap',
    rest: REST_OPTIONS.includes(value.rest as PushupRestSetting) ? (value.rest as PushupRestSetting) : DEFAULT_PUSHUP_SETTINGS.rest,
    voice: typeof value.voice === 'boolean' ? value.voice : DEFAULT_PUSHUP_SETTINGS.voice,
    beep: typeof value.beep === 'boolean' ? value.beep : DEFAULT_PUSHUP_SETTINGS.beep,
    reminders: {
      enabled: typeof reminders.enabled === 'boolean' ? reminders.enabled : DEFAULT_PUSHUP_SETTINGS.reminders.enabled,
      weekdays,
      hour,
      minute,
    },
  };
}

let cached: PushupSettings | null = null;
const listeners = new Set<() => void>();

export function getPushupSettings(): PushupSettings {
  if (cached) return cached;
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    cached = sanitize(stored ? JSON.parse(stored) : null);
  } catch {
    cached = DEFAULT_PUSHUP_SETTINGS;
  }
  return cached;
}

export function setPushupSettings(patch: Partial<PushupSettings>): PushupSettings {
  const next = sanitize({ ...getPushupSettings(), ...patch });
  cached = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage full / private mode — the settings still apply until the app restarts.
  }
  listeners.forEach(listener => listener());
  return next;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The settings plus a setter; every screen using it re-renders on a change. */
export function usePushupSettings(): [PushupSettings, (patch: Partial<PushupSettings>) => void] {
  const settings = useSyncExternalStore(subscribe, getPushupSettings, getPushupSettings);
  const update = useCallback((patch: Partial<PushupSettings>) => {
    setPushupSettings(patch);
  }, []);
  return [settings, update];
}

/** Rest between sets for a day of the plan, after the athlete's override. */
export function resolveRestSeconds(setting: PushupRestSetting, levelRest: number): number {
  return setting === 'auto' ? levelRest : setting;
}
