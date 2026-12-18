import useSWR from 'swr';
import { jsonFetcher } from '@/lib/db-hooks';

interface PublicSettings {
  trainerSignupEnabled?: boolean;
}

/**
 * Whether an athlete may switch to a trainer account: switched on by an admin
 * (Ustawienia in the admin panel). Off until the setting has loaded, so the
 * option doesn't flash for a moment when it is blocked.
 */
export function useTrainerSignup(): boolean {
  const { data } = useSWR<PublicSettings>('/api/public/settings', jsonFetcher);
  return data?.trainerSignupEnabled === true;
}
