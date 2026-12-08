import { NextRequest, NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import { adminErrorResponse, AdminApiError, requireAdmin } from '@/lib/admin/guard';
import { connectToDatabase } from '@/lib/mongodb';
import { parseTrackInput, resolveTiers, toAdminTracks } from '@/lib/gamification/track-admin';
import { AchievementTrack } from '@/models/AchievementTrack';

type Params = { params: Promise<{ id: string }> };

async function findTrack(params: Params['params']) {
  const { id } = await params;
  if (!isValidObjectId(id)) throw new AdminApiError(404, 'Nie znaleziono ścieżki.');
  await connectToDatabase();
  const doc = await AchievementTrack.findById(id);
  if (!doc) throw new AdminApiError(404, 'Nie znaleziono ścieżki.');
  return doc;
}

/**
 * PUT /api/admin/achievement-tracks/:id — zapis ścieżki. Identyfikator ścieżki i
 * klucze istniejących poziomów zostają, więc zdobyte poziomy nie przepadają.
 */
export async function PUT(request: NextRequest, { params }: Params) {
  try {
    await requireAdmin(request);
    const input = parseTrackInput(await request.json().catch(() => null));
    const doc = await findTrack(params);

    const tiers = await resolveTiers(doc.trackId, input.tiers, doc.tiers, String(doc._id));
    doc.set({
      title: input.title,
      blurb: input.blurb,
      metric: input.metric,
      unit: input.unit,
      scale: input.scale,
      icon: input.icon,
      order: input.order,
      isActive: input.isActive,
      tiers,
    });
    await doc.save();

    const [track] = await toAdminTracks([doc]);
    return NextResponse.json({ track });
  } catch (error) {
    return adminErrorResponse(error, 'PUT /api/admin/achievement-tracks/[id]');
  }
}

/** DELETE /api/admin/achievement-tracks/:id — zdobyte poziomy zostają w profilach, ale przestają się liczyć. */
export async function DELETE(request: NextRequest, { params }: Params) {
  try {
    await requireAdmin(request);
    const doc = await findTrack(params);
    await doc.deleteOne();
    return NextResponse.json({ success: true });
  } catch (error) {
    return adminErrorResponse(error, 'DELETE /api/admin/achievement-tracks/[id]');
  }
}
