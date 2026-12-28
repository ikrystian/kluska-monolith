import { useCallback, useMemo, useState } from 'react';
import useSWR, { useSWRConfig } from 'swr';
import { apiFetch } from '@/lib/api-client';
import { swrFetcher } from '@/lib/db-hooks';
import { toast } from '@/hooks/use-toast';
import { t } from '@/i18n';

/** Public identity of a user in the social features (backend: src/lib/friends.ts). */
export interface SocialUserSummary {
  userId: string;
  displayName: string;
  nickname?: string;
  avatarUrl?: string;
  location?: string;
}

export type FriendRelation = 'none' | 'friends' | 'outgoing' | 'incoming';

export interface AthleteListItem extends SocialUserSummary {
  sameArea: boolean;
  relation: FriendRelation;
  friendshipId?: string;
}

export interface FriendEntry {
  friendshipId: string;
  since: string;
  user: SocialUserSummary;
}

export interface FriendsData {
  friends: FriendEntry[];
  incoming: FriendEntry[];
  outgoing: FriendEntry[];
}

export type LikeTargetType = 'workout' | 'run' | 'status' | 'goal';

/** Likes of a feed entry; missing when the backend predates them. */
export interface LikeState {
  likesCount?: number;
  likedByMe?: boolean;
}

export interface FriendActivityItem extends LikeState {
  id: string;
  type: 'workout' | 'run' | 'status';
  userId: string;
  date: string;
  title: string;
  distanceKm?: number;
  durationMin?: number;
  exerciseCount?: number;
  /** Photo the friend attached to a finished workout. */
  photoUrl?: string;
  text?: string;
  user: SocialUserSummary;
}

export interface FriendStatusPost extends LikeState {
  id: string;
  authorId: string;
  text: string;
  createdAt: string;
  author: SocialUserSummary;
}

/** A goal set by the caller or a friend, shown in the friends feed. */
export interface FriendGoalPost extends LikeState {
  id: string;
  ownerId: string;
  title: string;
  target: number;
  current: number;
  unit: string;
  deadline?: string;
  createdAt: string;
  author: SocialUserSummary;
}

export const SOCIAL_KEYS = {
  athletes: '/api/social/athletes',
  friends: '/api/social/friends',
  // The server's own default is 30 entries, which a busy crew fills in a few days; 100 is its maximum.
  activity: '/api/social/friends/activity?limit=100',
  statuses: '/api/social/statuses',
  goals: '/api/social/goals',
} as const;

export function useAthletes(enabled = true) {
  return useSWR<AthleteListItem[]>(enabled ? SOCIAL_KEYS.athletes : null, swrFetcher);
}

export function useFriends(enabled = true) {
  return useSWR<FriendsData>(enabled ? SOCIAL_KEYS.friends : null, swrFetcher);
}

const ACTIVITY_TYPES: readonly string[] = ['workout', 'run', 'status'] satisfies FriendActivityItem['type'][];

export function useFriendsActivity(enabled = true) {
  const { data, error, isLoading, mutate } = useSWR<FriendActivityItem[]>(enabled ? SOCIAL_KEYS.activity : null, swrFetcher);
  // Older backends, and lists the phone kept from them, still have Strava entries, which only their owner may see.
  const shown = useMemo(() => data?.filter(item => ACTIVITY_TYPES.includes(item.type)), [data]);
  return { data: shown, error, isLoading, mutate };
}

export function useFriendStatuses(enabled = true) {
  return useSWR<FriendStatusPost[]>(enabled ? SOCIAL_KEYS.statuses : null, swrFetcher);
}

export function useFriendGoals(enabled = true) {
  return useSWR<FriendGoalPost[]>(enabled ? SOCIAL_KEYS.goals : null, swrFetcher);
}

/** Invite / accept / remove, revalidating every friend-dependent list afterwards. */
export function useFriendActions() {
  // The app uses a custom SWR cache provider, so only the config-bound mutate
  // reaches it (the global `mutate` export from 'swr' is a no-op here).
  const { mutate } = useSWRConfig();
  const [pendingKey, setPendingKey] = useState<string | null>(null);

  const run = useCallback(
    async (key: string, request: () => Promise<Response>, successMessage: string) => {
      setPendingKey(key);
      try {
        const response = await request();
        if (!response.ok) throw new Error(`Request failed: ${response.status}`);
        toast({ title: successMessage });
        await Promise.all([
          ...Object.values(SOCIAL_KEYS).map(k => mutate(k)),
          // Some people show their training only to friends.
          mutate(key => typeof key === 'string' && /^\/api\/(public|social)\/profile\//.test(key)),
        ]);
        return true;
      } catch (error) {
        console.error('Friend action failed:', error);
        toast({
          title: t('Błąd'),
          description: t('Nie udało się wykonać akcji. Spróbuj ponownie.'),
          variant: 'destructive',
        });
        return false;
      } finally {
        setPendingKey(null);
      }
    },
    [mutate]
  );

  const invite = useCallback(
    (userId: string) =>
      run(
        userId,
        () =>
          apiFetch(SOCIAL_KEYS.friends, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId }),
          }),
        t('Zaproszenie wysłane')
      ),
    [run]
  );

  const accept = useCallback(
    (friendshipId: string) =>
      run(
        friendshipId,
        () =>
          apiFetch(`${SOCIAL_KEYS.friends}/${friendshipId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'accept' }),
          }),
        t('Zaproszenie przyjęte')
      ),
    [run]
  );

  const remove = useCallback(
    (friendshipId: string, successMessage: string) =>
      run(
        friendshipId,
        () => apiFetch(`${SOCIAL_KEYS.friends}/${friendshipId}`, { method: 'DELETE' }),
        successMessage
      ),
    [run]
  );

  return { invite, accept, remove, pendingKey };
}
