import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import dbConnect from '@/lib/db';
import { User } from '@/models/User';
import { WorkoutLog } from '@/models/WorkoutLog';
import { PersonalRecord } from '@/models/PersonalRecord';

export async function GET(request: NextRequest) {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user?.id) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        await dbConnect();

        const trainerId = session.user.id;

        // Get all athletes for this trainer
        const athletes = await User.find({ trainerId, role: 'athlete' }).lean();
        const athleteIds = athletes.map((a: any) => a._id.toString());

        if (athleteIds.length === 0) {
            return NextResponse.json({
                athletes: [],
                missedWorkouts: [],
                recentRecords: [],
                summary: {
                    totalAthletes: 0,
                    activeThisWeek: 0,
                    newRecords: 0,
                }
            });
        }

        const now = new Date();
        const oneWeekAgo = new Date(now);
        oneWeekAgo.setDate(now.getDate() - 7);

        // Get workout logs from last 7 days for all athletes
        const recentWorkouts = await WorkoutLog.find({
            athleteId: { $in: athleteIds },
            endTime: { $gte: oneWeekAgo },
            status: 'completed'
        }).lean();

        // Find athletes who haven't trained in the last 7 days
        const athletesWithWorkouts = new Set(recentWorkouts.map((w: any) => w.athleteId));
        const missedWorkouts = athletes
            .filter((a: any) => !athletesWithWorkouts.has(a._id.toString()))
            .map((a: any) => ({
                id: a._id.toString(),
                name: a.name,
                email: a.email,
                avatarUrl: a.avatarUrl,
                daysSinceLastWorkout: null // Could calculate from last workout
            }));

        // Get recent personal records (last 7 days)
        const recentRecords = await PersonalRecord.find({
            athleteId: { $in: athleteIds },
            achievedAt: { $gte: oneWeekAgo }
        })
            .sort({ achievedAt: -1 })
            .limit(10)
            .lean();

        // Enrich records with athlete names
        const enrichedRecords = recentRecords.map((record: any) => {
            const athlete = athletes.find((a: any) => a._id.toString() === record.athleteId);
            return {
                ...record,
                id: record._id.toString(),
                athleteName: athlete?.name || 'Nieznany',
            };
        });

        return NextResponse.json({
            athletes: athletes.map((a: any) => ({
                id: a._id.toString(),
                name: a.name,
                email: a.email,
                avatarUrl: a.avatarUrl,
                hasWorkedOutThisWeek: athletesWithWorkouts.has(a._id.toString()),
            })),
            missedWorkouts,
            recentRecords: enrichedRecords,
            summary: {
                totalAthletes: athletes.length,
                activeThisWeek: athletesWithWorkouts.size,
                newRecords: recentRecords.length,
            }
        });
    } catch (error) {
        console.error('Command Center API error:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
