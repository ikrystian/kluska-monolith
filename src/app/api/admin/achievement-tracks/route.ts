import { NextRequest, NextResponse } from 'next/server';
import { adminErrorResponse, AdminApiError, requireAdmin } from '@/lib/admin/guard';
import { connectToDatabase } from '@/lib/mongodb';
import { CATALOG_METRICS, TRACK_ICONS, TRACK_UNITS } from '@/lib/gamification/catalog';
import { seedAchievementTracks } from '@/lib/gamification/catalog-store';
import { parseTrackInput, resolveTiers, toAdminTracks } from '@/lib/gamification/track-admin';
import { AchievementTrack } from '@/models/AchievementTrack';

/** GET /api/admin/achievement-tracks — wszystkie ścieżki osiągnięć (także wyłączone) i słowniki formularza. */
export async function GET(request: NextRequest) {
  try {
    await requireAdmin(request);
    await connectToDatabase();
    await seedAchievementTracks();
    const docs = await AchievementTrack.find().sort({ order: 1, createdAt: 1 }).lean();
    return NextResponse.json({
      tracks: await toAdminTracks(docs),
      metrics: CATALOG_METRICS,
      icons: TRACK_ICONS,
      units: TRACK_UNITS,
    });
  } catch (error) {
    return adminErrorResponse(error, 'GET /api/admin/achievement-tracks');
  }
}

/** POST /api/admin/achievement-tracks — nowa ścieżka. */
export async function POST(request: NextRequest) {
  try {
    await requireAdmin(request);
    const input = parseTrackInput(await request.json().catch(() => null));
    if (!input.trackId) throw new AdminApiError(400, 'Podaj identyfikator ścieżki.');

    await connectToDatabase();
    if (await AchievementTrack.exists({ trackId: input.trackId })) {
      throw new AdminApiError(409, 'Ścieżka o takim identyfikatorze już istnieje.');
    }

    const tiers = await resolveTiers(input.trackId, input.tiers, []);
    const doc = await AchievementTrack.create({ ...input, trackId: input.trackId, tiers });
    const [track] = await toAdminTracks([doc]);
    return NextResponse.json({ track }, { status: 201 });
  } catch (error) {
    return adminErrorResponse(error, 'POST /api/admin/achievement-tracks');
  }
}
