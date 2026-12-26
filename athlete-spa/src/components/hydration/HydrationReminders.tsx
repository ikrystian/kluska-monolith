import { useEffect } from 'react';
import { useHydration } from '@/hooks/useHydration';
import { useWaterReminderSettings } from '@/lib/hydration-reminders';
import { isLocalRemindersSupported, syncWaterReminders } from '@/lib/local-reminders';

/**
 * Plans the phone's reminders anew after every drink, on every start of the app
 * and after midnight, so they stop once the goal is met. Fetches nothing while
 * they are off or in a browser.
 */
export function HydrationReminders() {
  const settings = useWaterReminderSettings();
  const supported = isLocalRemindersSupported();
  const { today, entries, totalMl, goalMl, isLoading } = useHydration({ enabled: supported && settings.enabled });
  const goalMet = totalMl >= goalMl;
  const lastDrinkAt = entries[0]?.at;

  useEffect(() => {
    if (supported && !isLoading) void syncWaterReminders({ goalMet, lastDrinkAt });
  }, [supported, isLoading, settings, today, goalMet, lastDrinkAt]);

  return null;
}
