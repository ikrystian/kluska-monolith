import { useSyncExternalStore } from 'react';
import type { WaterReminderSettings } from '@/lib/hydration';

/**
 * When to remind about drinking. Kept on this device, like the push-ups
 * reminders: the phone itself plans the notifications (lib/local-reminders).
 */

export const REMINDER_INTERVALS = [60, 90, 120, 180] as const;

export const DEFAULT_WATER_REMINDERS: WaterReminderSettings = { enabled: false, from: 8 * 60, to: 20 * 60, every: 120 };

const STORAGE_KEY = 'athlete-spa:hydration-reminders';

function sanitize(raw: unknown): WaterReminderSettings {
  const value = (raw && typeof raw === 'object' ? raw : {}) as Partial<WaterReminderSettings>;
  const minute = (time: unknown, fallback: number) => (Number.isInteger(time) && (time as number) >= 0 && (time as number) < 24 * 60 ? (time as number) : fallback);
  return {
    enabled: value.enabled === true,
    from: minute(value.from, DEFAULT_WATER_REMINDERS.from),
    to: minute(value.to, DEFAULT_WATER_REMINDERS.to),
    every: (REMINDER_INTERVALS as readonly unknown[]).includes(value.every) ? value.every! : DEFAULT_WATER_REMINDERS.every,
  };
}

let cached: WaterReminderSettings | null = null;
const listeners = new Set<() => void>();

export function getWaterReminderSettings(): WaterReminderSettings {
  if (cached) return cached;
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    cached = sanitize(stored ? JSON.parse(stored) : null);
  } catch {
    cached = DEFAULT_WATER_REMINDERS;
  }
  return cached;
}

export function setWaterReminderSettings(patch: Partial<WaterReminderSettings>): void {
  cached = sanitize({ ...getWaterReminderSettings(), ...patch });
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cached));
  } catch {
    // Storage full / private mode — the settings still apply until the app restarts.
  }
  listeners.forEach(listener => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useWaterReminderSettings(): WaterReminderSettings {
  return useSyncExternalStore(subscribe, getWaterReminderSettings, getWaterReminderSettings);
}
