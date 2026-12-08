import { getUserSummaries, notifyUser } from '@/lib/friends';
import { Goal, Notification, RunningSession, SocialLike, SocialStatus, StravaActivity, WorkoutLog } from '@/models';
import type { LikeTargetType } from '@/models/SocialLike';

export interface LikeState {
  likesCount: number;
  likedByMe: boolean;
}

/** Likes of the given feed entries as seen by `userId`; every asked-for id is in the result. */
export async function getLikeStates(type: LikeTargetType, ids: string[], userId: string): Promise<Map<string, LikeState>> {
  const result = new Map<string, LikeState>(ids.map(id => [id, { likesCount: 0, likedByMe: false }]));
  if (ids.length === 0) return result;

  const likes = await SocialLike.find({ targetType: type, targetId: { $in: ids } }).select('targetId userId').lean();
  for (const like of likes) {
    const state = result.get(like.targetId);
    if (!state) continue;
    state.likesCount += 1;
    if (like.userId === userId) state.likedByMe = true;
  }
  return result;
}

export interface LikeTarget {
  ownerId: string;
  /** Ends the sentence "X lubi …". */
  label: string;
  /** Where the author can see the liked entry. */
  link: string;
}

const shorten = (text: string) => (text.length > 60 ? `${text.slice(0, 59).trimEnd()}…` : text);

/** The entry being liked, or null when it doesn't exist or isn't shown in the feed. */
export async function findLikeTarget(type: LikeTargetType, id: string): Promise<LikeTarget | null> {
  switch (type) {
    case 'workout': {
      const doc = await WorkoutLog.findOne({ _id: id, status: 'completed' }).select('athleteId workoutName').lean();
      return doc && { ownerId: doc.athleteId, label: `Twój trening „${shorten(doc.workoutName)}”`, link: `/athlete/history/${id}` };
    }
    case 'run': {
      const doc = await RunningSession.findById(id).select('ownerId distance').lean();
      return doc && { ownerId: doc.ownerId, label: `Twój bieg (${doc.distance.toFixed(1)} km)`, link: `/athlete/running/${id}` };
    }
    case 'strava': {
      const doc = await StravaActivity.findById(id).select('ownerId name stravaActivityId').lean();
      return (
        doc && {
          ownerId: doc.ownerId,
          label: `Twoją aktywność „${shorten(doc.name)}”`,
          link: `/athlete/running/strava/${doc.stravaActivityId}`,
        }
      );
    }
    case 'status': {
      const doc = await SocialStatus.findById(id).select('authorId text').lean();
      return doc && { ownerId: doc.authorId, label: `Twój status „${shorten(doc.text)}”`, link: '/athlete/social' };
    }
    case 'goal': {
      const doc = await Goal.findOne({ _id: id, status: { $ne: 'cancelled' } }).select('ownerId title').lean();
      return doc && { ownerId: doc.ownerId, label: `Twój cel „${shorten(doc.title)}”`, link: '/athlete/social' };
    }
  }
}

/**
 * Tells the author that someone liked their entry — once per person and entry,
 * so un-liking and liking again doesn't repeat it. Never throws.
 */
export async function notifyLike(likerId: string, target: LikeTarget, targetKey: string): Promise<void> {
  if (likerId === target.ownerId) return;
  try {
    const likeKey = `${targetKey}:${likerId}`;
    if (await Notification.exists({ userId: target.ownerId, 'metadata.likeKey': likeKey })) return;

    const name = (await getUserSummaries([likerId])).get(likerId)?.displayName ?? 'Ktoś';
    await notifyUser(target.ownerId, 'Nowe polubienie', `${name} lubi ${target.label}.`, target.link, {
      push: true,
      metadata: { kind: 'like', likeKey },
      actorId: likerId,
    });
  } catch (error) {
    console.error('Failed to notify about a like:', error);
  }
}
