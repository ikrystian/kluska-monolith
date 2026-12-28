import { Capacitor, registerPlugin } from '@capacitor/core';
import type { Quest } from '@/hooks/useRewards';

/**
 * The motivational stats widget on the Android home screen
 * (StatsWidgetProvider + StatsWidgetPlugin in the android project).
 *
 * The app only hands over numbers; the widget picks the message itself, by
 * the calendar, so the streak and the message stay true while the app is closed.
 */

// A type rather than an interface: the plugin call needs an implicit index signature.
export type StatsWidgetState = {
  /** The streak that ended on `lastActiveDay` — the widget lets it lapse. */
  streakDays: number;
  longestStreakDays: number;
  /** `YYYY-MM-DD` of the last active day; null before the first one. */
  lastActiveDay: string | null;
  /** All workouts and runs so far, shown when no streak is running. */
  trainings: number;
  level: number;
  currentXP: number;
  xpForNextLevel: number;
  /** Monday of the week the challenges are for, `YYYY-MM-DD`. */
  questWeek: string;
  quests: { id: Quest['id']; target: number; progress: number }[];
};

interface StatsWidgetPlugin {
  publish(options: { state: StatsWidgetState | null }): Promise<void>;
}

const StatsWidget = registerPlugin<StatsWidgetPlugin>('StatsWidget');

export function isStatsWidgetSupported(): boolean {
  return Capacitor.getPlatform() === 'android' && Capacitor.isPluginAvailable('StatsWidget');
}

/** Shows these numbers on the widget; null (signed out) clears it. */
export async function publishStatsWidget(state: StatsWidgetState | null): Promise<void> {
  if (!isStatsWidgetSupported()) return;
  try {
    await StatsWidget.publish({ state });
  } catch (error) {
    console.error('Stats widget publish failed:', error);
  }
}
