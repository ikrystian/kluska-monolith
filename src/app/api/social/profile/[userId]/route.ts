import { NextRequest, NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import { getRequestUser } from '@/lib/api-auth';
import { connectToDatabase } from '@/lib/mongodb';
import { SocialProfile, SocialPost, PersonalRecord, User } from '@/models';
import { getUserSummaries } from '@/lib/friends';
import { canSeeProfile } from '@/lib/profile-visibility';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  try {
    const { userId } = await params;
    if (!isValidObjectId(userId)) {
      return NextResponse.json({ error: 'Profile not found' }, { status: 404 });
    }

    await connectToDatabase();

    const [viewer, account] = await Promise.all([
      getRequestUser(request),
      User.findById(userId).select('trainerId profileVisibility').lean(),
    ]);
    // Records are training data; posts are published on purpose and stay.
    const showsTraining = account !== null && (await canSeeProfile(viewer, account));

    // Independent lookups run in parallel — each one is a full round trip to Atlas.
    const [profile, posts, records, summaries] = await Promise.all([
      SocialProfile.findOne({ userId }).exec(),
      SocialPost.find({ authorId: userId }).sort({ createdAt: -1 }).exec(),
      // Personal records (top 5 by achievement date)
      showsTraining ? PersonalRecord.find({ athleteId: userId }).sort({ achievedAt: -1 }).limit(5).exec() : [],
      // Public identity (display name, location) — no email or other private data.
      getUserSummaries([userId]),
    ]);

    if (!profile) {
      return NextResponse.json({ error: 'Profile not found' }, { status: 404 });
    }

    // Post count and total likes
    const totalLikes = posts.reduce((sum, post) => sum + (post.likes?.length || post.likesCount || 0), 0);

    // Recent posts (last 6) — already sorted newest first
    const recentPosts = posts.slice(0, 6);

    return NextResponse.json({
      profile: profile.toJSON(),
      user: summaries.get(userId) ?? null,
      stats: {
        postsCount: posts.length,
        totalLikes
      },
      records: records.map(record => record.toJSON()),
      recentPosts: recentPosts.map(post => post.toJSON())
    });
  } catch (error) {
    console.error('GET /api/social/profile/[userId] error:', error);
    return NextResponse.json(
      { error: 'Internal server error', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}