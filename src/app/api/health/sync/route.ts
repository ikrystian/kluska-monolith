import { NextRequest } from 'next/server';
import { getHealthUser, healthJson, toHealthErrorResponse } from '@/lib/health/access';
import { syncNow } from '@/lib/health/google/sync';

/**
 * Asks for a Google Health sync: `open` when the app comes to the front (at
 * most every 15 minutes), `manual` from the "Sync now" button (at most once a
 * minute). Answers `skipped` when nothing ran, `running` when the run outlasts
 * the request. Health Connect is not touched here — the phone uploads itself.
 */
export async function POST(request: NextRequest) {
  try {
    const user = await getHealthUser(request);
    const body = (await request.json().catch(() => null)) as { trigger?: unknown; timeZone?: unknown } | null;
    const trigger = body?.trigger === 'manual' ? 'manual' : 'open';
    const timeZone = typeof body?.timeZone === 'string' ? body.timeZone : undefined;
    return healthJson(await syncNow(user.id, trigger, { timeZone }));
  } catch (error) {
    return toHealthErrorResponse(error);
  }
}
