import { NextRequest } from 'next/server';
import { getHealthUser, healthJson, toHealthErrorResponse } from '@/lib/health/access';
import { deleteHealthData } from '@/lib/health/delete';
import { discardPendingGrants } from '@/lib/health/google/connect';

/**
 * "Delete my health data": every source is disconnected, everything they
 * synced is removed and the Google grant is revoked. The consent trail stays
 * until the account itself is deleted.
 */
export async function DELETE(request: NextRequest) {
  try {
    const user = await getHealthUser(request);
    await discardPendingGrants({ userId: user.id });
    const removed = await deleteHealthData(user.id, { reason: 'user_request' });
    return healthJson({ connections: removed.connections, rows: removed.rows });
  } catch (error) {
    return toHealthErrorResponse(error);
  }
}
