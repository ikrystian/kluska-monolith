import { apiFetch } from '@/lib/api-client';
import { updateCached } from '@/lib/cache-invalidation';

/**
 * Saves a few plain fields of the user's own profile (`language`,
 * `emailProductUpdates`). The cached profile changes at once, so a switch
 * reacts immediately; a failed save leaves the cache as it is until the next visit.
 */
export async function saveProfileFields(uid: string, fields: Record<string, unknown>): Promise<void> {
  await cacheFields(uid, fields);
  // Offline or refused: the next launch tries again.
  await sendFields(uid, fields);
}

/**
 * For a field that must not look saved when it isn't (who sees the profile):
 * the cached profile changes only once the server has it. Tells whether it does.
 */
export async function saveProfileFieldsNow(uid: string, fields: Record<string, unknown>): Promise<boolean> {
  const saved = await sendFields(uid, fields);
  if (saved) await cacheFields(uid, fields);
  return saved;
}

const profileKey = (uid: string) => `/api/db/users/${uid}`;

const cacheFields = (uid: string, fields: Record<string, unknown>) =>
  updateCached<Record<string, unknown>>(profileKey(uid), current => (current ? { ...current, ...fields } : current));

async function sendFields(uid: string, fields: Record<string, unknown>): Promise<boolean> {
  try {
    const response = await apiFetch(profileKey(uid), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fields),
    });
    return response.ok;
  } catch {
    return false;
  }
}
