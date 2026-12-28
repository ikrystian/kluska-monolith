import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser } from '@/lib/api-auth';
import { connectToDatabase } from '@/lib/mongodb';
import { getFriendIds } from '@/lib/friends';
import { hiddenProfileIds } from '@/lib/profile-visibility';
import { findLikeTarget, getLikeStates, notifyLike } from '@/lib/social-likes';
import { SocialLike } from '@/models';
import { LIKE_TARGET_TYPES, type LikeTargetType } from '@/models/SocialLike';

// POST - Like or unlike an entry of the friends feed ({ type, id, liked }).
// States the wanted result rather than toggling, so a repeated request is harmless.
export async function POST(request: NextRequest) {
  try {
    const user = await getRequestUser(request);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const type: LikeTargetType | undefined = LIKE_TARGET_TYPES.find(t => t === body.type);
    const id: unknown = body.id;
    if (!type || typeof id !== 'string' || !/^[a-f\d]{24}$/i.test(id) || typeof body.liked !== 'boolean') {
      return NextResponse.json({ error: 'Invalid type, id or liked' }, { status: 400 });
    }

    await connectToDatabase();

    const key = { targetType: type, targetId: id.toLowerCase(), userId: user.id };

    if (body.liked) {
      const target = await findLikeTarget(type, key.targetId);
      // An entry outside the caller's feed is reported as missing.
      const visible =
        target &&
        (target.ownerId === user.id ||
          ((await getFriendIds(user.id)).includes(target.ownerId) &&
            (type === 'status' || !(await hiddenProfileIds(user)).includes(target.ownerId))));
      if (!visible) {
        return NextResponse.json({ error: 'Not found' }, { status: 404 });
      }

      let added = false;
      try {
        const result = await SocialLike.updateOne(key, { $setOnInsert: { ownerId: target.ownerId } }, { upsert: true });
        added = result.upsertedCount > 0;
      } catch (error) {
        // Two taps at the same moment: the other request stored the like.
        if ((error as { code?: number }).code !== 11000) throw error;
      }
      if (added) void notifyLike(user.id, target, `${type}:${key.targetId}`);
    } else {
      await SocialLike.deleteOne(key);
    }

    const states = await getLikeStates(type, [key.targetId], user.id);
    return NextResponse.json({ data: states.get(key.targetId) });
  } catch (error) {
    console.error('POST /api/social/likes error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
