import { NextRequest } from 'next/server';
import { getHealthUser, healthJson, toHealthErrorResponse } from '@/lib/health/access';
import { disableHealthConnect } from '@/lib/health/ingest';

/** Turns Health Connect off for the user: every phone, and everything they uploaded. */
export async function POST(request: NextRequest) {
  try {
    const user = await getHealthUser(request);
    const removed = await disableHealthConnect(user.id);
    return healthJson({ enabled: false, removedRows: removed.rows });
  } catch (error) {
    return toHealthErrorResponse(error);
  }
}
