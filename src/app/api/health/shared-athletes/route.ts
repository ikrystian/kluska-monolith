import { NextRequest } from 'next/server';
import { connectToDatabase } from '@/lib/mongodb';
import { getHealthUser, healthJson, toHealthErrorResponse } from '@/lib/health/access';
import { HealthProfile } from '@/models/HealthProfile';
import { User } from '@/models/User';

/** For the trainer panel: which of the caller's athletes currently share their health data with them. */
export async function GET(request: NextRequest) {
  try {
    const user = await getHealthUser(request);
    if (user.role !== 'trainer') return healthJson({ athleteIds: [] as string[] });

    await connectToDatabase();
    const athletes = await User.find({ trainerId: user.id }).select('_id').lean();
    const ids = athletes.map(athlete => String(athlete._id));
    if (ids.length === 0) return healthJson({ athleteIds: [] as string[] });

    const sharing = await HealthProfile.find({
      userId: { $in: ids },
      'sharing.enabled': true,
      'sharing.trainerId': user.id,
    })
      .select('userId')
      .lean();
    return healthJson({ athleteIds: sharing.map(profile => profile.userId) });
  } catch (error) {
    return toHealthErrorResponse(error);
  }
}
