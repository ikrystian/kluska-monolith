import useSWR from 'swr';
import { apiFetch } from '@/lib/api-client';
import { jsonFetcher } from '@/lib/db-hooks';
import type { AchievementUnlock } from '@/hooks/useRewards';

export const CELEBRATIONS_KEY = '/api/gamification/celebrations';

/** Odpowiednik `Celebrations` z `src/lib/gamification/engine.ts` w aplikacji głównej. */
export interface Celebrations {
  achievements: AchievementUnlock[];
  goals: { id: string; title: string; points: number }[];
}

/**
 * Osiągnięcia i cele, których użytkownik jeszcze nie świętował. Każdy udany
 * zapis przez `apiFetch` odświeża ten klucz, więc nowe wpadają same.
 */
export function useCelebrations() {
  const { data } = useSWR<Celebrations>(CELEBRATIONS_KEY, jsonFetcher);
  return data;
}

export async function markCelebrationsSeen(seen: { achievements: string[]; goals: string[] }): Promise<void> {
  await apiFetch(CELEBRATIONS_KEY, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(seen),
  });
}
