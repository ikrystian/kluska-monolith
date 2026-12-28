import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

/**
 * The Android notification of a workout in progress (WorkoutNotifier.java):
 * the next set with a "Zatwierdź serię" button, the rest countdown with skip
 * and +30 s, and "Koniec przerwy" when the rest ends. A watch paired through
 * its phone app (Galaxy Wearable for a Galaxy Watch, also Wear OS) mirrors it
 * with the buttons: the athlete completes sets from the wrist and feels the
 * rest end there.
 *
 * The notification draws itself from the home-screen widget's session (see
 * live-widget.ts), and its buttons send the widget's commands, so the workout
 * screen handles both alike (useWidgetCommands). From here the app only
 * switches it on or off and schedules the rest-over moment, which has to come
 * on time with the WebView asleep.
 */

interface WorkoutNotificationPlugin {
  setEnabled(options: { enabled: boolean }): Promise<void>;
  /** At `at` (epoch ms) the notification shows "rest over"; with `alert` it is posted afresh, so the watch buzzes. */
  scheduleRestOver(options: { id: string; at: number; alert: boolean }): Promise<void>;
  cancelRestOver(options: { id: string }): Promise<void>;
  /** A button of the notification or the widget queued a command; read it with takeWidgetCommands. */
  addListener(event: 'commandQueued', listener: () => void): Promise<PluginListenerHandle>;
}

const WorkoutNotification = registerPlugin<WorkoutNotificationPlugin>('WorkoutNotification');

const ENABLED_KEY = 'athlete-spa:workout-notification-enabled';
/** Set once the app asked for the notification permission on its own, so a workout start asks only once. */
const PERMISSION_ASKED_KEY = 'athlete-spa:workout-notification-permission-asked';

export function isWorkoutNotificationSupported(): boolean {
  return Capacitor.getPlatform() === 'android' && Capacitor.isPluginAvailable('WorkoutNotification');
}

/** On unless switched off; the native side keeps its own copy, with the same default. */
export function isWorkoutNotificationEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(ENABLED_KEY) !== 'false';
}

export function setWorkoutNotificationEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(ENABLED_KEY, String(enabled));
  } catch {
    // Private mode / storage full — the native copy below still applies.
  }
  if (!isWorkoutNotificationSupported()) return;
  void WorkoutNotification.setEnabled({ enabled }).catch(error =>
    console.warn('Could not switch the workout notification:', error)
  );
}

/** Whether the system lets the app post notifications, asking first if it may. */
export async function requestWorkoutNotificationPermission(): Promise<boolean> {
  try {
    let permission = await LocalNotifications.checkPermissions();
    if (permission.display === 'prompt' || permission.display === 'prompt-with-rationale') {
      permission = await LocalNotifications.requestPermissions();
    }
    return permission.display === 'granted';
  } catch {
    return false;
  }
}

/**
 * At the start of a workout. Without the notification permission (Android 13+
 * asks for it) the notification never shows, so it is asked for, once. Then
 * the setting is handed to the native side again, which also redraws: the
 * notification appears as soon as the permission is there.
 */
export function prepareWorkoutNotification(): void {
  if (!isWorkoutNotificationSupported()) return;
  const enabled = isWorkoutNotificationEnabled();
  const sync = () => WorkoutNotification.setEnabled({ enabled }).catch(() => undefined);
  if (!enabled || window.localStorage.getItem(PERMISSION_ASKED_KEY) !== null) {
    void sync();
    return;
  }
  void LocalNotifications.checkPermissions()
    .then(async permission => {
      if (permission.display !== 'prompt' && permission.display !== 'prompt-with-rationale') return;
      try {
        window.localStorage.setItem(PERMISSION_ASKED_KEY, 'true');
      } catch {
        // Private mode — it may ask again at the next workout.
      }
      await LocalNotifications.requestPermissions();
    })
    .catch(() => undefined)
    .finally(sync);
}

/** Returns false when there is no notification to update, so nothing was scheduled. */
export function scheduleRestOverNotice(id: string, at: number, alert: boolean): boolean {
  if (!isWorkoutNotificationSupported() || !isWorkoutNotificationEnabled()) return false;
  void WorkoutNotification.scheduleRestOver({ id, at, alert }).catch(error =>
    console.warn('Could not schedule the rest-over notice:', error)
  );
  return true;
}

export function cancelRestOverNotice(id: string): void {
  if (isWorkoutNotificationSupported()) void WorkoutNotification.cancelRestOver({ id }).catch(() => undefined);
}

/** Calls `listener` whenever a notification or widget button queued a command. Returns the unsubscribe. */
export function onWorkoutCommandQueued(listener: () => void): () => void {
  if (!isWorkoutNotificationSupported()) return () => undefined;
  let removed = false;
  let handle: PluginListenerHandle | undefined;
  void WorkoutNotification.addListener('commandQueued', listener)
    .then(h => {
      if (removed) void h.remove();
      else handle = h;
    })
    .catch(() => undefined);
  return () => {
    removed = true;
    void handle?.remove();
  };
}
