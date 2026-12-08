import { NextRequest, NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import { adminErrorResponse, AdminApiError, requireAdmin } from '@/lib/admin/guard';
import { connectToDatabase } from '@/lib/mongodb';
import { createMissingTierBadges, toAdminTracks } from '@/lib/gamification/track-admin';
import { AchievementTrack } from '@/models/AchievementTrack';

/** POST /api/admin/achievement-tracks/:id/badges — tworzy i przypina odznaki poziomom, które ich nie mają. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin(request);
    const { id } = await params;
    if (!isValidObjectId(id)) throw new AdminApiError(404, 'Nie znaleziono ścieżki.');

    await connectToDatabase();
    const doc = await AchievementTrack.findById(id);
    if (!doc) throw new AdminApiError(404, 'Nie znaleziono ścieżki.');

    const created = await createMissingTierBadges(doc);
    const [track] = await toAdminTracks([doc]);
    return NextResponse.json({ track, created });
  } catch (error) {
    return adminErrorResponse(error, 'POST /api/admin/achievement-tracks/[id]/badges');
  }
}
