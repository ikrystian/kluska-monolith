import useSWR from 'swr';
import { jsonFetcher } from '@/lib/db-hooks';

interface PublicSettings {
  workoutSummaryEnabled?: boolean;
}

/**
 * Whether the AI coach writes summaries of finished workouts: an admin can
 * switch it off (Ustawienia in the admin panel). Off until the setting has
 * loaded, so a blocked summary is never asked for; on when the server is older
 * and doesn't know the setting yet.
 */
export function useWorkoutSummaryEnabled(): boolean {
  const { data } = useSWR<PublicSettings>('/api/public/settings', jsonFetcher);
  return data !== undefined && data.workoutSummaryEnabled !== false;
}
