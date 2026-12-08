import { apiFetch } from '@/lib/api-client';
import { updateCached } from '@/lib/cache-invalidation';

/**
 * Saves a few plain fields of the user's own profile (`language`,
 * `emailProductUpdates`). The cached profile changes at once, so a switch
 * reacts immediately; a failed save leaves the cache as it is until the next visit.
 */
export async function saveProfileFields(uid: string, fields: Record<string, unknown>): Promise<void> {
  const key = `/api/db/users/${uid}`;
  await updateCached<Record<string, unknown>>(key, current => (current ? { ...current, ...fields } : current));
  try {
    await apiFetch(key, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fields),
    });
  } catch {
    // Offline or refused: the next launch tries again.
  }
}
