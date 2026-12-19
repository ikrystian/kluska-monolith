import mongoose from 'mongoose';
import { Friendship, Notification, SocialProfile, User } from '@/models';
import { pushToUsers } from '@/lib/push';

export { pushToUsers };

/** Public-facing identity of a user in the social features (no email or other private data). */
export interface SocialUserSummary {
  userId: string;
  /** Social nickname when set up, otherwise the user's first name. */
  displayName: string;
  nickname?: string;
  avatarUrl?: string;
  location?: string;
}

export type FriendRelation = 'none' | 'friends' | 'outgoing' | 'incoming';

/** Ids of everyone with an accepted friendship with `userId`. */
export async function getFriendIds(userId: string): Promise<string[]> {
  const friendships = await Friendship.find({
    status: 'accepted',
    $or: [{ requesterId: userId }, { recipientId: userId }],
  })
    .select('requesterId recipientId')
    .lean();

  return friendships.map(f => (f.requesterId === userId ? f.recipientId : f.requesterId));
}

/**
 * Builds display summaries for the given user ids, preferring the social
 * profile (nickname + avatar) and falling back to the account's first name.
 */
export async function getUserSummaries(userIds: string[]): Promise<Map<string, SocialUserSummary>> {
  const ids = [...new Set(userIds)].filter(id => mongoose.isValidObjectId(id));
  const result = new Map<string, SocialUserSummary>();
  if (ids.length === 0) return result;

  const [users, profiles] = await Promise.all([
    User.find({ _id: { $in: ids } }).select('name avatarUrl location').lean(),
    SocialProfile.find({ userId: { $in: ids } }).select('userId nickname avatarUrl').lean(),
  ]);

  const profileByUser = new Map(profiles.map(p => [p.userId, p]));

  for (const user of users) {
    const userId = String(user._id);
    const profile = profileByUser.get(userId);
    result.set(userId, {
      userId,
      displayName: profile?.nickname || user.name?.split(' ')[0] || 'Sportowiec',
      nickname: profile?.nickname,
      avatarUrl: profile?.avatarUrl || user.avatarUrl || undefined,
      location: user.location?.trim() || undefined,
    });
  }

  return result;
}

/**
 * In-app notification for social events, optionally pushed to the user's
 * devices too. Failures never break the request that triggered it.
 */
export async function notifyUser(
  userId: string,
  title: string,
  message: string,
  link: string,
  options: { push?: boolean; metadata?: Record<string, string>; actorId?: string } = {}
) {
  try {
    await Notification.create({ userId, type: 'info', title, message, link, isRead: false, metadata: options.metadata, actorId: options.actorId });
    if (options.push) await pushToUsers([userId], { title, body: message, url: link });
  } catch (error) {
    console.error('Failed to notify user:', error);
  }
}

/**
 * Tells the people around `userId` about a finished activity: an in-app
 * notification plus a push to their registered devices. The athlete's trainer
 * gets it with a link straight to the activity's details (`detailsLink`);
 * friends, who can't open someone else's workout, land on the dashboard.
 * Never throws — a failed fan-out must not fail the save that triggered it.
 */
export async function notifyFriendsOfActivity(userId: string, message: string, detailsLink?: string) {
  try {
    const [friendIds, account] = await Promise.all([
      getFriendIds(userId),
      User.findById(userId).select('name trainerId').lean<{ name?: string; trainerId?: string }>(),
    ]);
    const trainerId = account?.trainerId;
    const recipients = trainerId ? friendIds.filter(id => id !== trainerId) : friendIds;
    if (recipients.length === 0 && !trainerId) return;

    const name = (await getUserSummaries([userId])).get(userId)?.displayName ?? 'Znajomy';
    const title = `${name}: nowa aktywność`;
    const body = `${name} ${message}`;
    const url = '/athlete/dashboard';

    const notifications = recipients.map(id => ({ userId: id, type: 'info', title, message: body, link: url, isRead: false, actorId: userId }));
    if (trainerId) {
      notifications.push({
        userId: trainerId,
        type: 'info',
        title: `${account?.name || name}: nowa aktywność`,
        message: `${account?.name || name} ${message}`,
        link: detailsLink ?? url,
        isRead: false,
        actorId: userId,
      });
    }
    await Notification.insertMany(notifications);

    await pushToUsers(recipients, { title, body, url });
    if (trainerId) {
      await pushToUsers([trainerId], {
        title: `${account?.name || name}: nowa aktywność`,
        body: `${account?.name || name} ${message}`,
        url: detailsLink ?? url,
      });
    }
  } catch (error) {
    console.error('Failed to notify friends of activity:', error);
  }
}

/** Where a trainer lands from the notification: the saved workout or run, or null for anything else. */
export function activityDetailsLink(collection: string, doc: Record<string, any>): string | undefined {
  const id = doc._id ?? doc.id;
  if (!id) return undefined;
  if (collection === 'workoutLogs') return `/athlete/history/${id}`;
  if (collection === 'runningSessions') return `/athlete/running/${id}`;
  return undefined;
}

/** Describes a saved workout/run for the friends' notification, or null if it isn't a finished activity. */
export function describeFinishedActivity(collection: string, doc: Record<string, any>): string | null {
  if (collection === 'workoutLogs' && doc.status === 'completed' && doc.interval) {
    const duration = doc.duration ? ` (${Math.round(doc.duration)} min)` : '';
    return `zakończył(a) interwały „${doc.workoutName}”${duration}.`;
  }
  if (collection === 'workoutLogs' && doc.status === 'completed') {
    const duration = doc.duration ? ` (${Math.round(doc.duration)} min)` : '';
    const place = doc.gymName ? ` w ${doc.gymName}` : '';
    return `zakończył(a) trening „${doc.workoutName}”${duration}${place}.`;
  }
  if (collection === 'runningSessions' && typeof doc.distance === 'number') {
    return `zakończył(a) bieg: ${doc.distance.toFixed(1)} km w ${Math.round(doc.duration ?? 0)} min.`;
  }
  return null;
}
