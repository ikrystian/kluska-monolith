import { NextRequest } from 'next/server';
import { getHealthUser, healthError, healthJson, resolveHealthSubject, toHealthErrorResponse } from '@/lib/health/access';
import { readDaily } from '@/lib/health/read';
import { parseRange } from '@/lib/health/schemas';

/**
 * Resolved daily metrics (steps, distance, calories, active minutes, resting heart rate, HRV), one entry per day that has data.
 * `?from=YYYY-MM-DD&to=YYYY-MM-DD`; a trainer adds `athleteId` and gets the
 * data only while that athlete shares it with them.
 */
export async function GET(request: NextRequest) {
  try {
    const user = await getHealthUser(request);
    const subject = await resolveHealthSubject(request, user);
    const range = parseRange(request.nextUrl.searchParams);
    if (!range) return healthError('invalid_request', 400);
    const rows = await readDaily(subject.ownerId, range.from, range.to);
    return healthJson(rows);
  } catch (error) {
    return toHealthErrorResponse(error);
  }
}
