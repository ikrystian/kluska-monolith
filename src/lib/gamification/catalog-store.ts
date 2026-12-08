import { isValidObjectId } from 'mongoose';
import { connectToDatabase } from '@/lib/mongodb';
import { cached, cacheKeys } from '@/lib/server-cache';
import { AchievementTrack, type IAchievementTrack } from '@/models/AchievementTrack';
import { AchievementBadge } from '@/models/AchievementBadge';
import { AppSettings, APP_SETTINGS_KEY } from '@/models/AppSettings';
import {
  buildCatalog,
  Catalog,
  CatalogBadge,
  CatalogTrack,
  DEFAULT_TRACKS,
  defaultTierKey,
  isCatalogMetric,
  RARITY_XP,
  Rarity,
} from './catalog';

/** Katalog czyta każda synchronizacja postępów; zapisy w panelu admina go odświeżają. */
const CATALOG_TTL_MS = 60_000;

/**
 * Jednorazowo kopiuje ścieżki z kodu do bazy. Flaga w ustawieniach aplikacji
 * sprawia, że ścieżki usunięte przez admina nie wracają przy kolejnym starcie.
 */
export async function seedAchievementTracks(): Promise<void> {
  await connectToDatabase();
  const settings = await AppSettings.findOne({ key: APP_SETTINGS_KEY }).select('achievementTracksSeededAt').lean();
  if (settings?.achievementTracksSeededAt) return;

  await AchievementTrack.bulkWrite(
    DEFAULT_TRACKS.map((track, index) => ({
      updateOne: {
        filter: { trackId: track.id },
        update: {
          $setOnInsert: {
            trackId: track.id,
            title: track.title,
            blurb: track.blurb,
            metric: track.metric,
            unit: track.unit,
            scale: track.scale,
            icon: track.icon,
            order: (index + 1) * 10,
            isActive: true,
            tiers: track.tiers.map(tier => ({
              key: defaultTierKey(track.id, tier.threshold),
              threshold: tier.threshold,
              name: tier.name,
              rarity: tier.rarity,
            })),
          },
        },
        upsert: true,
      },
    }))
  );

  await AppSettings.updateOne(
    { key: APP_SETTINGS_KEY },
    { $set: { achievementTracksSeededAt: new Date() } },
    { upsert: true, setDefaultsOnInsert: true }
  );
}

type TrackLike = Pick<IAchievementTrack, 'trackId' | 'title' | 'blurb' | 'metric' | 'unit' | 'scale' | 'icon' | 'tiers'>;

export function toCatalogTrack(doc: TrackLike): CatalogTrack | null {
  if (!isCatalogMetric(doc.metric)) return null;
  return {
    id: doc.trackId,
    title: doc.title,
    blurb: doc.blurb ?? '',
    metric: doc.metric,
    unit: doc.unit ?? '',
    scale: doc.scale > 0 ? doc.scale : 1,
    icon: doc.icon,
    tiers: [...(doc.tiers ?? [])]
      .sort((a, b) => a.threshold - b.threshold)
      .map(tier => ({
        key: tier.key,
        threshold: tier.threshold,
        name: tier.name,
        rarity: tier.rarity as Rarity,
        xp: tier.xp ?? RARITY_XP[tier.rarity as Rarity] ?? RARITY_XP.common,
        badgeId: tier.badgeId || undefined,
      })),
  };
}

async function loadCatalog(): Promise<Catalog> {
  await connectToDatabase();
  await seedAchievementTracks();

  const docs = await AchievementTrack.find({ isActive: true }).sort({ order: 1, createdAt: 1 }).lean();
  const tracks = docs.map(doc => toCatalogTrack(doc)).filter((track): track is CatalogTrack => track !== null);

  const badgeIds = [...new Set(tracks.flatMap(track => track.tiers.flatMap(tier => (tier.badgeId ? [tier.badgeId] : []))))].filter(
    id => isValidObjectId(id)
  );
  const badgeDocs = badgeIds.length
    ? await AchievementBadge.find({ _id: { $in: badgeIds } }).select('name iconUrl isActive').lean()
    : [];
  const badges: CatalogBadge[] = badgeDocs.map(badge => ({
    id: String(badge._id),
    name: badge.name,
    iconUrl: badge.iconUrl || undefined,
    isActive: badge.isActive !== false,
  }));

  return buildCatalog(tracks, badges);
}

/** Aktualny katalog osiągnięć (z bazy, z krótkim cache). */
export function getCatalog(): Promise<Catalog> {
  return cached(cacheKeys.achievementCatalog, { ttlMs: CATALOG_TTL_MS }, loadCatalog);
}
