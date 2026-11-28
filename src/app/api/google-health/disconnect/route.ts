import { NextRequest } from 'next/server';
import { getHealthUser, healthJson, toHealthErrorResponse } from '@/lib/health/access';
import { deleteHealthData } from '@/lib/health/delete';
import { discardPendingGrants } from '@/lib/health/google/connect';
import { GOOGLE_HEALTH_PROVIDER } from '@/lib/health/types';

/**
 * Unlinks Google Health: the connection goes first (a running sync loses its
 * lease), then everything that source synced, then the grant is revoked at
 * Google. Reconnecting imports the history again.
 */
export async function POST(request: NextRequest) {
  try {
    const user = await getHealthUser(request);
    // A grant still waiting for confirmation would otherwise be left behind unrevoked.
    await discardPendingGrants({ userId: user.id });
    const removed = await deleteHealthData(user.id, { source: GOOGLE_HEALTH_PROVIDER, reason: 'user_disconnect' });
    return healthJson({ connected: false, removedRows: removed.rows });
  } catch (error) {
    return toHealthErrorResponse(error);
  }
}
