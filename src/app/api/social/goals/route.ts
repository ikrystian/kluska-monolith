import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser } from '@/lib/api-auth';
import { connectToDatabase } from '@/lib/mongodb';
import { getFriendIds, getUserSummaries } from '@/lib/friends';
import { hiddenProfileIds } from '@/lib/profile-visibility';
import { getLikeStates } from '@/lib/social-likes';
import { Goal, RunningSession } from '@/models';

// Matches the window the friends feed advertises for its other entries.
const DEFAULT_DAYS = 14;
const MAX_ITEMS = 50;

interface RunningGoal {
  _id: unknown;
  ownerId: string;
  current: number;
  startDate?: Date;
  completedAt?: Date;
  createdAt: Date;
}

/**
 * Progress of friends' running goals as others may see it: runs saved in the app
 * since the goal was set. The stored progress also counts runs from Strava, and
 * its API terms allow showing those, totals included, only to their owner.
 */
async function progressWithoutStrava(goals: RunningGoal[]): Promise<Map<string, number>> {
  if (goals.length === 0) return new Map();
  const startOf = (goal: RunningGoal) => goal.startDate ?? goal.createdAt;
  const runs = await RunningSession.find({
    ownerId: { $in: goals.map(goal => goal.ownerId) },
    createdAt: { $gte: new Date(Math.min(...goals.map(goal => startOf(goal).getTime()))) },
  })
    .select('ownerId distance createdAt')
    .lean();

  return new Map(
    goals.map(goal => {
      const km = runs
        .filter(
          run =>
            run.ownerId === goal.ownerId &&
            run.createdAt >= startOf(goal) &&
            (!goal.completedAt || run.createdAt <= goal.completedAt)
        )
        .reduce((sum, run) => sum + run.distance, 0);
      return [String(goal._id), Math.min(goal.current, Math.round(km * 10) / 10)];
    })
  );
}

// GET - Goals set recently by the caller and their accepted friends, newest first.
// Only what the feed shows (title, progress, deadline) is returned — not the
// goal's description or any trainer/gamification fields.
export async function GET(request: NextRequest) {
  try {
    const user = await getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const days = Math.min(Math.max(Number(searchParams.get('days')) || DEFAULT_DAYS, 1), 60);
    const limit = Math.min(Math.max(Number(searchParams.get('limit')) || MAX_ITEMS, 1), 100);
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    await connectToDatabase();

    const [friendIds, hidden] = await Promise.all([getFriendIds(user.id), hiddenProfileIds(user)]);
    const openIds = friendIds.filter(id => !hidden.includes(id));
    const ownerIds = [user.id, ...openIds];

    const [goals, summaries] = await Promise.all([
      Goal.find({
        // A body weight goal shows the current weight, which is not for friends to see.
        $or: [{ ownerId: user.id }, { ownerId: { $in: openIds }, metric: { $ne: 'body_weight' } }],
        status: { $ne: 'cancelled' },
        createdAt: { $gte: since },
      })
        .select('ownerId title target current unit deadline createdAt metric startDate completedAt')
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean(),
      getUserSummaries(ownerIds),
    ]);

    const [likes, shownProgress] = await Promise.all([
      getLikeStates('goal', goals.map(goal => String(goal._id)), user.id),
      progressWithoutStrava(goals.filter(goal => goal.ownerId !== user.id && goal.metric === 'run_distance')),
    ]);
    const data = goals
      .filter(goal => summaries.has(goal.ownerId))
      .map(goal => ({
        id: String(goal._id),
        ownerId: goal.ownerId,
        title: goal.title,
        target: goal.target,
        current: shownProgress.get(String(goal._id)) ?? goal.current,
        unit: goal.unit,
        deadline: goal.deadline,
        createdAt: goal.createdAt,
        ...likes.get(String(goal._id)),
        author: summaries.get(goal.ownerId),
      }));

    return NextResponse.json({ data, meta: { friendsCount: friendIds.length } });
  } catch (error) {
    console.error('GET /api/social/goals error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
