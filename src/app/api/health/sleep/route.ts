import { NextRequest } from 'next/server';
import { getHealthUser, healthError, healthJson, resolveHealthSubject, toHealthErrorResponse } from '@/lib/health/access';
import { forTrainer, readSleep } from '@/lib/health/read';
import { parseRange } from '@/lib/health/schemas';

/**
 * Resolved sleep sessions by the day of waking up.
 * `?from=YYYY-MM-DD&to=YYYY-MM-DD`; a trainer adds `athleteId` and gets the
 * data only while that athlete shares it with them.
 */
export async function GET(request: NextRequest) {
  try {
    const user = await getHealthUser(request);
    const subject = await resolveHealthSubject(request, user);
    const range = parseRange(request.nextUrl.searchParams);
    if (!range) return healthError('invalid_request', 400);
    const rows = await readSleep(subject.ownerId, range.from, range.to);
    return healthJson(subject.viewer === 'trainer' ? forTrainer(rows) : rows);
  } catch (error) {
    return toHealthErrorResponse(error);
  }
}
