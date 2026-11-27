import { PushSubscription, type IPushSubscription, type PushPlatform } from '@/models/PushSubscription';
import { sendWebPush } from '@/lib/web-push';
import { sendNativePush } from '@/lib/firebase-admin';

export interface PushNotificationPayload {
  title: string;
  body: string;
  /** Optional in-app route (e.g. "/athlete/chat") opened when tapped. */
  url?: string;
  /** Optional metadata delivered in native FCM `data` and Web Push payloads. */
  data?: Record<string, string>;
}

export interface PushDeliveryItemResult {
  userId: string;
  platform: PushPlatform;
  endpoint: string;
  success: boolean;
  shouldDelete: boolean;
  error?: string;
}

export interface PushDeliverySummary {
  targetedDevices: number;
  sentCount: number;
  failedCount: number;
  results: PushDeliveryItemResult[];
}

/**
 * Sends a push notification to the provided subscriptions (Web Push via VAPID
 * and native mobile via Firebase Cloud Messaging), removing any subscriptions
 * that the push service reports as expired or unregistered.
 */
export async function deliverPushToSubscriptions(
  subscriptions: IPushSubscription[],
  payload: PushNotificationPayload
): Promise<PushDeliverySummary> {
  if (subscriptions.length === 0) {
    return { targetedDevices: 0, sentCount: 0, failedCount: 0, results: [] };
  }

  const settled = await Promise.all(
    subscriptions.map(async (sub) => {
      if (sub.platform === 'web') {
        if (!sub.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) {
          return {
            subId: sub._id,
            result: {
              userId: sub.userId,
              platform: sub.platform,
              endpoint: sub.endpoint ?? '',
              success: false,
              shouldDelete: true,
              error: 'Incomplete web push subscription',
            } satisfies PushDeliveryItemResult,
          };
        }
        const res = await sendWebPush({ endpoint: sub.endpoint, keys: sub.keys }, payload);
        return {
          subId: sub._id,
          result: { ...res, platform: sub.platform, userId: sub.userId } satisfies PushDeliveryItemResult,
        };
      }

      if (!sub.token) {
        return {
          subId: sub._id,
          result: {
            userId: sub.userId,
            platform: sub.platform,
            endpoint: '',
            success: false,
            shouldDelete: true,
            error: 'Missing native push token',
          } satisfies PushDeliveryItemResult,
        };
      }

      const res = await sendNativePush(sub.token, payload);
      return {
        subId: sub._id,
        result: {
          userId: sub.userId,
          platform: sub.platform,
          endpoint: res.token,
          success: res.success,
          shouldDelete: res.shouldDelete,
          error: res.error,
        } satisfies PushDeliveryItemResult,
      };
    })
  );

  const staleIds = settled.filter((entry) => entry.result.shouldDelete).map((entry) => entry.subId);
  if (staleIds.length > 0) {
    await PushSubscription.deleteMany({ _id: { $in: staleIds } });
  }

  const results = settled.map((entry) => entry.result);
  const sentCount = results.filter((r) => r.success).length;
  return {
    targetedDevices: results.length,
    sentCount,
    failedCount: results.length - sentCount,
    results,
  };
}

/** Push to every registered device of `userIds`, dropping subscriptions the push service rejects. */
export async function pushToUsers(
  userIds: string[],
  payload: PushNotificationPayload
): Promise<PushDeliverySummary> {
  if (userIds.length === 0) {
    return { targetedDevices: 0, sentCount: 0, failedCount: 0, results: [] };
  }
  const subscriptions = await PushSubscription.find({ userId: { $in: userIds } });
  return deliverPushToSubscriptions(subscriptions, payload);
}
