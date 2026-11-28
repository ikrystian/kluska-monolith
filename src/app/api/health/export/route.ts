import { NextRequest } from 'next/server';
import { getHealthUser, healthJson, toHealthErrorResponse } from '@/lib/health/access';
import { exportHealthRows } from '@/lib/health/read';

/** The caller's own synced health data as JSON (data portability). Never available for another user. */
export async function GET(request: NextRequest) {
  try {
    const user = await getHealthUser(request);
    return healthJson({ exportedAt: new Date().toISOString(), ...(await exportHealthRows(user.id)) });
  } catch (error) {
    return toHealthErrorResponse(error);
  }
}
