import useSWR from 'swr';
import { jsonFetcher } from '@/lib/db-hooks';

interface PublicSettings {
  featuredTrainerEnabled?: boolean;
}

/**
 * Whether the trainers screen shows the featured trainer section: switched on
 * by an admin (Ustawienia in the admin panel). Off until the setting has
 * loaded, so a disabled section doesn't flash.
 */
export function useFeaturedTrainer(): boolean {
  const { data } = useSWR<PublicSettings>('/api/public/settings', jsonFetcher);
  return data?.featuredTrainerEnabled === true;
}
