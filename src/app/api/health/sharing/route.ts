import { NextRequest } from 'next/server';
import { getHealthUser, healthError, healthJson, toHealthErrorResponse } from '@/lib/health/access';
import { setSharing } from '@/lib/health/consent';

/**
 * The athlete's "share with my trainer" switch. Off by default; the consent
 * is stored for the trainer the athlete has right now and ends when that
 * changes (see models/health-sharing-hook).
 */
export async function PUT(request: NextRequest) {
  try {
    const user = await getHealthUser(request);
    const body = (await request.json().catch(() => null)) as { enabled?: unknown } | null;
    if (typeof body?.enabled !== 'boolean') return healthError('invalid_request', 400);
    const sharing = await setSharing(user.id, body.enabled);
    return healthJson({ enabled: sharing.enabled });
  } catch (error) {
    return toHealthErrorResponse(error);
  }
}
