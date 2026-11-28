import { NextRequest } from 'next/server';
import { connectToDatabase } from '@/lib/mongodb';
import { getHealthUser, healthError, healthJson, toHealthErrorResponse } from '@/lib/health/access';
import { HEALTH_CONSENT_VERSION } from '@/lib/health/config';
import { acceptConsent } from '@/lib/health/consent';
import { enableHealthConnect } from '@/lib/health/ingest';
import { User } from '@/models/User';

/**
 * Turns Health Connect on for this phone, after the user accepted the consent
 * screen in the app. Uploads from a phone that was not enabled this way are
 * refused. Answers with the phone's opaque `deviceKey`.
 */
export async function POST(request: NextRequest) {
  try {
    const user = await getHealthUser(request);
    const body = (await request.json().catch(() => null)) as {
      consentVersion?: unknown;
      installId?: unknown;
      model?: unknown;
      sdkInt?: unknown;
    } | null;
    const installId = typeof body?.installId === 'string' ? body.installId : '';
    if (installId.length < 8 || installId.length > 128) return healthError('invalid_request', 400);

    await connectToDatabase();
    if (!(await User.exists({ _id: user.id }))) return healthError('unauthorized', 401);

    const accepted = await acceptConsent(user.id, typeof body?.consentVersion === 'string' ? body.consentVersion : '');
    if (!accepted) return healthError('consent_required', 409, { consentVersion: HEALTH_CONSENT_VERSION });

    return healthJson(
      await enableHealthConnect(user.id, {
        installId,
        model: typeof body?.model === 'string' ? body.model : undefined,
        sdkInt: typeof body?.sdkInt === 'number' ? body.sdkInt : undefined,
      })
    );
  } catch (error) {
    return toHealthErrorResponse(error);
  }
}
