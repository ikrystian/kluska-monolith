import { Notification, type INotification } from '@/models/Notification';
import { pushToUsers } from '@/lib/push';

export interface NewNotification {
  userId: string;
  type?: INotification['type'];
  title: string;
  message: string;
  link?: string;
  actorId?: string;
  metadata?: Record<string, unknown>;
}

type SavedNotification = Pick<INotification, '_id' | 'userId' | 'title' | 'message' | 'link'>;

/**
 * Sends saved notifications to their recipients' devices. The ones that reached
 * a phone are marked `pushed`, so the app doesn't show them there a second time
 * as a local notification. Never throws.
 */
export async function pushNotifications(notifications: SavedNotification[]): Promise<void> {
  await Promise.all(
    notifications.map(async ({ _id, userId, title, message, link }) => {
      try {
        const { results } = await pushToUsers([userId], {
          title,
          body: message,
          url: link,
          data: { notificationId: String(_id) },
        });
        if (results.some(result => result.success && result.platform !== 'web')) {
          await Notification.updateOne({ _id }, { $set: { pushed: true } }, { timestamps: false });
        }
      } catch (error) {
        console.error('Failed to push a notification:', error);
      }
    })
  );
}

/**
 * The one way to add entries to the notification list: saves them and pushes
 * each to its recipient's devices. The push runs in the background, so it
 * doesn't hold up the request. `push: false` keeps an entry off the push
 * services; an open app still shows it as a local notification.
 */
export async function createNotifications(rows: NewNotification[], options: { push?: boolean } = {}) {
  if (rows.length === 0) return [];
  const saved = await Notification.insertMany(rows.map(row => ({ type: 'info' as const, ...row, isRead: false })));
  if (options.push !== false) void pushNotifications(saved);
  return saved;
}
