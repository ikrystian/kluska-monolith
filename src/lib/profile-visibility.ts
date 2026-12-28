import { Friendship, User, friendshipPairKey, type ProfileVisibility } from '@/models';
import { getFriendIds } from '@/lib/friends';
import type { RequestUser } from '@/lib/api-auth';

/**
 * Who may see an athlete's training: the profile page, their workouts in the
 * feeds of friends and gyms, their city. The athlete chooses it in the app's
 * settings (`User.profileVisibility`); accounts that never did are visible to
 * everyone. The athlete, their trainer and admins are never kept out.
 */

type Viewer = Pick<RequestUser, 'id' | 'role'> | null;

interface Account {
  _id: unknown;
  trainerId?: string | null;
  profileVisibility?: ProfileVisibility;
}

/** How the viewer relates to the athlete: decides how much of a visible profile they get. */
export type ProfileAudience = 'owner' | 'trainer' | 'member' | 'visitor';

export function audienceOf(viewer: Viewer, account: Account): ProfileAudience {
  if (!viewer) return 'visitor';
  if (viewer.id === String(account._id)) return 'owner';
  if (viewer.role === 'admin' || account.trainerId === viewer.id) return 'trainer';
  return 'member';
}

const isAlwaysAllowed = (audience: ProfileAudience) => audience === 'owner' || audience === 'trainer';

export async function canSeeProfile(viewer: Viewer, account: Account): Promise<boolean> {
  if (isAlwaysAllowed(audienceOf(viewer, account))) return true;
  switch (account.profileVisibility ?? 'everyone') {
    case 'everyone':
      return true;
    case 'friends':
      return (
        viewer !== null &&
        Boolean(await Friendship.exists({ pairKey: friendshipPairKey(viewer.id, String(account._id)), status: 'accepted' }))
      );
    default:
      return false;
  }
}

/** Ids of everyone who keeps their training from this viewer — for leaving them out of lists. */
export async function hiddenProfileIds(viewer: Viewer): Promise<string[]> {
  const restricted = await User.find({ profileVisibility: { $in: ['friends', 'nobody'] } })
    .select('trainerId profileVisibility')
    .lean<Account[]>();
  if (restricted.length === 0) return [];

  const friends = new Set(viewer ? await getFriendIds(viewer.id) : []);
  return restricted
    .filter(
      account =>
        !isAlwaysAllowed(audienceOf(viewer, account)) &&
        !(account.profileVisibility === 'friends' && friends.has(String(account._id)))
    )
    .map(account => String(account._id));
}
