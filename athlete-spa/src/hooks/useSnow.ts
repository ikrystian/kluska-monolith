import useSWR from 'swr';
import { jsonFetcher } from '@/lib/db-hooks';

interface PublicSettings {
  snowEnabled: boolean;
}

/**
 * Whether the snow overlay should be on screen: switched on by an admin
 * (Ustawienia in the admin panel). Nothing shows until the setting has loaded
 * so a disabled overlay doesn't flash.
 */
export function useSnow(): boolean {
  const { data } = useSWR<PublicSettings>('/api/public/settings', jsonFetcher);
  return data?.snowEnabled === true;
}
