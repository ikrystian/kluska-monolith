import useSWR from 'swr';
import type { AthleteProfileData } from '@/components/social/AthleteProfileSections';
import { apiFetch } from '@/lib/api-client';
import type { SocialUserSummary } from '@/lib/friends';
import type { ProfileVisibility } from '@/models/types';
import { HttpError } from '@/lib/db-hooks';

/** The person shows their training to nobody but their trainer, or only to friends. */
export interface HiddenProfile {
  hiddenBy: Exclude<ProfileVisibility, 'everyone'>;
  user?: SocialUserSummary;
}

type ProfileAnswer = AthleteProfileData | HiddenProfile;

/**
 * "You may not see it" is an answer like any other, not a failure: it has to
 * replace a profile cached before the person hid it.
 */
async function fetchProfile(url: string): Promise<ProfileAnswer> {
  const response = await apiFetch(url);
  const body = await response.json().catch(() => null);
  if (response.ok && body) return body;
  if (response.status === 403 && body?.visibility) return { hiddenBy: body.visibility, user: body.user };
  throw new HttpError(response.status, response.statusText);
}

/** Training profile of an athlete, as far as they show it to the caller. */
export function useAthleteProfile(userId: string | undefined) {
  const { data, error, isLoading, mutate } = useSWR<ProfileAnswer>(userId ? `/api/public/profile/${userId}` : null, fetchProfile);
  const hidden = data && 'hiddenBy' in data ? data : undefined;
  return {
    profile: hidden ? undefined : (data as AthleteProfileData | undefined),
    hidden,
    error,
    isLoading,
    retry: () => void mutate(),
  };
}
