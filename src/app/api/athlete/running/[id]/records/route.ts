import { NextRequest, NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import { getRequestUser } from '@/lib/api-auth';
import { getRunRecords, getStravaRunRecords } from '@/lib/activity-records';
import { AccessContext, scopeRead } from '@/lib/db-access';
import { connectToDatabase } from '@/lib/mongodb';
import { RunningSession } from '@/models/RunningSession';
import { StravaActivity } from '@/models/StravaActivity';

/**
 * GET - Records broken in a run, for its athlete and their trainer.
 * With `?source=strava` the id is Strava's own activity id.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getRequestUser(request);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id } = await params;
    const ctx = new AccessContext(user);
    await connectToDatabase();

    if (new URL(request.url).searchParams.get('source') === 'strava') {
      const activity = await StravaActivity.findOne(
        await scopeRead(ctx, 'stravaActivities', { stravaActivityId: id })
      ).lean();
      if (!activity) return NextResponse.json({ error: 'Run not found' }, { status: 404 });
      return NextResponse.json({ data: await getStravaRunRecords(activity) });
    }

    if (!isValidObjectId(id)) return NextResponse.json({ error: 'Invalid ID format' }, { status: 400 });
    const session = await RunningSession.findOne(await scopeRead(ctx, 'runningSessions', { _id: id })).lean();
    if (!session) return NextResponse.json({ error: 'Run not found' }, { status: 404 });
    return NextResponse.json({ data: await getRunRecords(session) });
  } catch (error) {
    console.error('GET /api/athlete/running/[id]/records error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
