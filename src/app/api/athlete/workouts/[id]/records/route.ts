import { NextRequest, NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import { getRequestUser } from '@/lib/api-auth';
import { getWorkoutRecords } from '@/lib/activity-records';
import { AccessContext, scopeRead } from '@/lib/db-access';
import { connectToDatabase } from '@/lib/mongodb';
import { WorkoutLog } from '@/models/WorkoutLog';

/** GET - Records broken in a workout, for its athlete and their trainer. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getRequestUser(request);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id } = await params;
    if (!isValidObjectId(id)) return NextResponse.json({ error: 'Invalid ID format' }, { status: 400 });

    await connectToDatabase();
    const log = await WorkoutLog.findOne(
      await scopeRead(new AccessContext(user), 'workoutLogs', { _id: id, status: 'completed' })
    ).lean();
    if (!log) return NextResponse.json({ error: 'Workout not found' }, { status: 404 });

    return NextResponse.json({ data: await getWorkoutRecords(log as unknown as Parameters<typeof getWorkoutRecords>[0]) });
  } catch (error) {
    console.error('GET /api/athlete/workouts/[id]/records error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
