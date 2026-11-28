import { NextRequest } from 'next/server';
import { connectToDatabase } from '@/lib/mongodb';
import { getHealthUser, healthError, healthJson, toHealthErrorResponse } from '@/lib/health/access';
import { getHealthConfig, HEALTH_CONSENT_VERSION } from '@/lib/health/config';
import { acceptConsent } from '@/lib/health/consent';
import { isGoogleCapacityFull, mintConnectTicket } from '@/lib/health/google/connect';
import { User } from '@/models/User';

/**
 * First step of linking Google Health: the app, signed in with its Bearer
 * session, records the user's consent and gets a short-lived single-use
 * ticket. The browser then opens `/api/google-health/connect?ticket=…` — the
 * session token itself never appears in a URL.
 */
export async function POST(request: NextRequest) {
  try {
    const user = await getHealthUser(request);
    if (!getHealthConfig().google.configured) return healthError('config_error', 503);

    const body = (await request.json().catch(() => null)) as { consentVersion?: unknown } | null;
    await connectToDatabase();
    // The token outlives the account by up to 30 days; do not start a link for a deleted user.
    if (!(await User.exists({ _id: user.id }))) return healthError('unauthorized', 401);

    const accepted = await acceptConsent(user.id, typeof body?.consentVersion === 'string' ? body.consentVersion : '');
    if (!accepted) return healthError('consent_required', 409, { consentVersion: HEALTH_CONSENT_VERSION });

    if (await isGoogleCapacityFull(user.id)) return healthError('capacity_full', 409);

    return healthJson(await mintConnectTicket(user.id));
  } catch (error) {
    return toHealthErrorResponse(error);
  }
}
