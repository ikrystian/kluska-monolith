import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { hasPushNotificationsPreference, isPushNotificationsEnabled } from '@/lib/app-permissions';
import { ensureNativePushChannel, hasNativePushToken, NATIVE_PUSH_CHANNEL_ID } from '@/lib/push';
import { selectNewNotifications, trayId, type ListNotification } from '@/lib/new-notifications';

/**
 * Shows new entries of the notification list (the bell) in the system tray.
 * Normally the backend pushes them; this covers the ones that did not come as a
 * push: the phone isn't registered for push, the push failed, or the backend
 * keeps the entry off the push services. Runs whenever the app fetches the
 * list, so only while it is open. Does nothing in a browser.
 */

const SEEN_KEY = 'athlete-spa:notifications-seen-until';

/** Fired when a list entry arrives as a push, so the bell refreshes at once. */
export const NOTIFICATION_PUSHED_EVENT = 'athlete-spa:notification-pushed';

/** Entries that came as a push while the app was open; the list may not say `pushed` yet. */
const pushedIds = new Set<string>();

export function announcePushedNotification(id: string): void {
  pushedIds.add(id);
  window.dispatchEvent(new Event(NOTIFICATION_PUSHED_EVENT));
}

export async function showNewNotifications(userId: string, list: ListNotification[]): Promise<void> {
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable('LocalNotifications')) return;
  try {
    const key = `${SEEN_KEY}:${userId}`;
    const { fresh, seenUntil } = selectNewNotifications(list, {
      seenUntil: window.localStorage.getItem(key),
      pushedIds,
      receivesPush: hasNativePushToken(),
    });
    // Saved before anything async, so an overlapping refresh can't show the same entry again.
    window.localStorage.setItem(key, seenUntil);

    const switchedOff = hasPushNotificationsPreference() && !isPushNotificationsEnabled();
    if (fresh.length === 0 || switchedOff) return;
    // The permission is asked for in the settings and in chat, not out of the blue here.
    if ((await LocalNotifications.checkPermissions()).display !== 'granted') return;

    await ensureNativePushChannel();
    await LocalNotifications.schedule({
      notifications: fresh.map((entry) => ({
        id: trayId(entry._id),
        title: entry.title,
        body: entry.message,
        channelId: NATIVE_PUSH_CHANNEL_ID,
        // Opened by the listener in PetNotificationsBridge.
        extra: { url: entry.link },
      })),
    });
  } catch (error) {
    console.warn('Could not show new notifications:', error);
  }
}
