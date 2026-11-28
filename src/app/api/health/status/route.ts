import { NextRequest } from 'next/server';
import { getHealthUser, healthJson, toHealthErrorResponse } from '@/lib/health/access';
import { buildHealthStatus } from '@/lib/health/status';

/** Which health sources are connected, what is missing and whether the trainer sees the data. No health values. */
export async function GET(request: NextRequest) {
  try {
    const user = await getHealthUser(request);
    return healthJson(await buildHealthStatus(user));
  } catch (error) {
    return toHealthErrorResponse(error);
  }
}
