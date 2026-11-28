import { NextRequest } from 'next/server';
import { getHealthUser, healthError, healthJson, toHealthErrorResponse } from '@/lib/health/access';
import { confirmPendingGrant } from '@/lib/health/google/connect';
import { HEALTH_SCOPE_KEYS } from '@/lib/health/types';

/**
 * Last step of linking: the app sends the one-time code from the callback
 * redirect together with its Bearer session. The grant goes live only for the
 * account that asked for the connect ticket.
 */
export async function POST(request: NextRequest) {
  try {
    const user = await getHealthUser(request);
    const body = (await request.json().catch(() => null)) as { code?: unknown } | null;
    const code = typeof body?.code === 'string' ? body.code : '';
    if (code.length < 16 || code.length > 200) return healthError('invalid_code', 400);

    const outcome = await confirmPendingGrant(user.id, code);
    if (!outcome.ok) return healthError(outcome.code, outcome.code === 'already_linked' ? 409 : 400);

    return healthJson({
      connected: true,
      missingScopes: HEALTH_SCOPE_KEYS.filter(key => !outcome.scopeKeys.includes(key)),
    });
  } catch (error) {
    return toHealthErrorResponse(error);
  }
}
