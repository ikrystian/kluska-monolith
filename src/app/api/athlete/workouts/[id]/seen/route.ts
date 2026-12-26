import { NextRequest, NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import { getRequestUser } from '@/lib/api-auth';
import { connectToDatabase } from '@/lib/mongodb';
import { WorkoutLog } from '@/models/WorkoutLog';

/**
 * POST - The app is open on a workout past its time limit and is asking the
 * athlete about it, so the server must not finish it meanwhile
 * (lib/workout-time-limit). Answers with the state the workout is in.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getRequestUser(request);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { id } = await params;
    if (!isValidObjectId(id)) return NextResponse.json({ error: 'Invalid ID format' }, { status: 400 });

    await connectToDatabase();
    // Not a change to the workout: `updatedAt` tells when the last set was saved.
    await WorkoutLog.updateOne(
      { _id: id, athleteId: user.id, status: 'in-progress' },
      { $set: { appSeenAt: new Date() } },
      { timestamps: false }
    );
    const log = await WorkoutLog.findOne({ _id: id, athleteId: user.id }).select('status autoFinished').lean();
    if (!log) return NextResponse.json({ error: 'Workout not found' }, { status: 404 });

    return NextResponse.json({ data: { status: log.status, autoFinished: Boolean(log.autoFinished) } });
  } catch (error) {
    console.error('POST /api/athlete/workouts/[id]/seen error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
