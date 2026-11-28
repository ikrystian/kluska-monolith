import { NextRequest } from 'next/server';
import { getHealthUser, healthError, healthJson, resolveHealthSubject, toHealthErrorResponse } from '@/lib/health/access';
import { dateKeyInZone, diffDays, isDateKey } from '@/lib/health/civil';
import { forTrainer, readSummary } from '@/lib/health/read';

/**
 * Today at a glance: the day's metrics, the last seven days, last night's
 * sleep and the latest weight. The client says which day "today" is
 * (`?today=YYYY-MM-DD`) — the server does not guess the user's time zone.
 */
export async function GET(request: NextRequest) {
  try {
    const user = await getHealthUser(request);
    const subject = await resolveHealthSubject(request, user);
    const today = request.nextUrl.searchParams.get('today');
    // A client clock can be a day off the server's in either direction, not more.
    if (!isDateKey(today) || Math.abs(diffDays(today, dateKeyInZone(new Date(), 'UTC'))) > 2) {
      return healthError('invalid_request', 400);
    }
    const summary = await readSummary(subject.ownerId, today);
    if (subject.viewer === 'trainer' && summary.lastSleep) {
      summary.lastSleep = forTrainer([summary.lastSleep])[0];
    }
    return healthJson(summary);
  } catch (error) {
    return toHealthErrorResponse(error);
  }
}
