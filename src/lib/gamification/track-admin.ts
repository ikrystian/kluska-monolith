import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { AdminApiError } from '@/lib/admin/guard';
import { AchievementBadge, type AchievementCategory } from '@/models/AchievementBadge';
import { AchievementTrack, type IAchievementTier, type IAchievementTrack } from '@/models/AchievementTrack';
import {
  CatalogMetric,
  defaultTierKey,
  isCatalogMetric,
  RARITY_XP,
  Rarity,
  tierDescription,
  TRACK_ICONS,
  TRACK_UNITS,
} from './catalog';

const tierInputSchema = z.object({
  key: z.string().trim().optional(),
  threshold: z.coerce.number().positive('Próg musi być większy od zera.'),
  name: z.string().trim().min(1, 'Każdy poziom musi mieć nazwę.'),
  rarity: z.enum(['common', 'rare', 'epic', 'legendary']),
  xp: z.coerce.number().int().min(0).nullable().optional(),
  badgeId: z.string().trim().nullable().optional(),
});

export const trackInputSchema = z.object({
  trackId: z
    .string()
    .trim()
    .regex(/^[a-z0-9_]+$/, 'Identyfikator może zawierać tylko małe litery, cyfry i podkreślnik.')
    .optional(),
  title: z.string().trim().min(1, 'Podaj nazwę ścieżki.'),
  blurb: z.string().trim().default(''),
  metric: z.string().refine(isCatalogMetric, 'Nieznana statystyka.'),
  unit: z.enum(TRACK_UNITS),
  scale: z.coerce.number().positive('Dzielnik musi być większy od zera.'),
  icon: z.enum(TRACK_ICONS),
  order: z.coerce.number().int().default(0),
  isActive: z.boolean().default(true),
  tiers: z.array(tierInputSchema).min(1, 'Ścieżka musi mieć co najmniej jeden poziom.'),
});

export type TrackInput = z.infer<typeof trackInputSchema>;

export function parseTrackInput(body: unknown): TrackInput {
  const parsed = trackInputSchema.safeParse(body);
  if (!parsed.success) throw new AdminApiError(400, parsed.error.issues[0]?.message ?? 'Nieprawidłowe dane.');
  return parsed.data;
}

const newTierKey = (trackId: string, threshold: number, taken: Set<string>) => {
  const base = defaultTierKey(trackId, threshold);
  // Klucz usuniętego kiedyś poziomu może wciąż siedzieć w profilach — nowy poziom dostaje unikalny sufiks.
  let key = `${base}_${Date.now().toString(36)}`;
  for (let i = 2; taken.has(key); i++) key = `${base}_${Date.now().toString(36)}${i}`;
  return key;
};

/**
 * Zamienia dane z formularza na poziomy do zapisu: zachowuje klucze istniejących
 * poziomów, nadaje nowe i sprawdza progi oraz odznaki.
 */
export async function resolveTiers(
  trackId: string,
  input: TrackInput['tiers'],
  existing: IAchievementTier[],
  ownTrackDocId?: string
): Promise<IAchievementTier[]> {
  const existingKeys = new Set(existing.map(tier => tier.key));
  const taken = new Set<string>();

  const thresholds = input.map(tier => tier.threshold);
  if (new Set(thresholds).size !== thresholds.length) {
    throw new AdminApiError(400, 'Dwa poziomy nie mogą mieć tego samego progu.');
  }

  const badgeIds = input.map(tier => tier.badgeId).filter((id): id is string => Boolean(id));
  if (new Set(badgeIds).size !== badgeIds.length) {
    throw new AdminApiError(400, 'Ta sama odznaka nie może być przypięta do dwóch poziomów.');
  }
  if (badgeIds.some(id => !isValidObjectId(id))) throw new AdminApiError(400, 'Nieprawidłowa odznaka.');
  if (badgeIds.length > 0) {
    const found = await AchievementBadge.countDocuments({ _id: { $in: badgeIds } });
    if (found !== badgeIds.length) throw new AdminApiError(400, 'Wybrana odznaka nie istnieje.');

    const elsewhere = await AchievementTrack.findOne({
      ...(ownTrackDocId ? { _id: { $ne: ownTrackDocId } } : {}),
      'tiers.badgeId': { $in: badgeIds },
    })
      .select('title')
      .lean();
    if (elsewhere) {
      throw new AdminApiError(400, `Jedna z odznak jest już przypięta do ścieżki „${elsewhere.title}”.`);
    }
  }

  return [...input]
    .sort((a, b) => a.threshold - b.threshold)
    .map(tier => {
      let key = tier.key && existingKeys.has(tier.key) && !taken.has(tier.key) ? tier.key : '';
      if (!key) key = newTierKey(trackId, tier.threshold, new Set([...existingKeys, ...taken]));
      taken.add(key);
      return {
        key,
        threshold: tier.threshold,
        name: tier.name,
        rarity: tier.rarity,
        ...(tier.xp !== null && tier.xp !== undefined ? { xp: tier.xp } : {}),
        ...(tier.badgeId ? { badgeId: tier.badgeId } : {}),
      };
    });
}

export interface AdminTrackData {
  id: string;
  trackId: string;
  title: string;
  blurb: string;
  metric: string;
  unit: string;
  scale: number;
  icon: string;
  order: number;
  isActive: boolean;
  tiers: {
    key: string;
    threshold: number;
    name: string;
    rarity: Rarity;
    xp: number | null;
    defaultXp: number;
    badgeId: string | null;
    badge: { id: string; name: string; iconUrl?: string; isActive: boolean } | null;
  }[];
}

type TrackDocLike = Pick<
  IAchievementTrack,
  '_id' | 'trackId' | 'title' | 'blurb' | 'metric' | 'unit' | 'scale' | 'icon' | 'order' | 'isActive' | 'tiers'
>;

/** Ścieżki dla panelu admina z danymi przypiętych odznak. */
export async function toAdminTracks(docs: TrackDocLike[]): Promise<AdminTrackData[]> {
  const ids = [...new Set(docs.flatMap(doc => doc.tiers.flatMap(tier => (tier.badgeId ? [tier.badgeId] : []))))].filter(id =>
    isValidObjectId(id)
  );
  const badges = ids.length ? await AchievementBadge.find({ _id: { $in: ids } }).select('name iconUrl isActive').lean() : [];
  const byId = new Map(badges.map(badge => [String(badge._id), badge]));

  return docs.map(doc => ({
    id: String(doc._id),
    trackId: doc.trackId,
    title: doc.title,
    blurb: doc.blurb ?? '',
    metric: doc.metric,
    unit: doc.unit ?? '',
    scale: doc.scale,
    icon: doc.icon,
    order: doc.order ?? 0,
    isActive: doc.isActive !== false,
    tiers: [...doc.tiers]
      .sort((a, b) => a.threshold - b.threshold)
      .map(tier => {
        const badge = tier.badgeId ? byId.get(tier.badgeId) : undefined;
        return {
          key: tier.key,
          threshold: tier.threshold,
          name: tier.name,
          rarity: tier.rarity as Rarity,
          xp: tier.xp ?? null,
          defaultXp: RARITY_XP[tier.rarity as Rarity] ?? RARITY_XP.common,
          badgeId: tier.badgeId ?? null,
          badge: badge
            ? { id: String(badge._id), name: badge.name, iconUrl: badge.iconUrl || undefined, isActive: badge.isActive !== false }
            : null,
        };
      }),
  }));
}

const BADGE_CATEGORY: Partial<Record<CatalogMetric, AchievementCategory>> = {
  activeDays: 'consistency',
  currentStreakDays: 'consistency',
  longestStreakDays: 'consistency',
  weekStreak: 'consistency',
  habitCompletions: 'consistency',
  earlyWorkouts: 'consistency',
  weekendWorkouts: 'consistency',
  totalVolumeKg: 'performance',
  bestWorkoutVolumeKg: 'performance',
  prCount: 'performance',
  runKm: 'performance',
};

/**
 * Tworzy odznaki dla poziomów, które jeszcze ich nie mają (albo mają usuniętą),
 * i od razu je przypina. Zwraca liczbę utworzonych odznak.
 */
export async function createMissingTierBadges(track: IAchievementTrack): Promise<number> {
  const existing = new Set(
    (
      await AchievementBadge.find({ _id: { $in: track.tiers.flatMap(t => (t.badgeId && isValidObjectId(t.badgeId) ? [t.badgeId] : [])) } })
        .select('_id')
        .lean()
    ).map(badge => String(badge._id))
  );
  const missing = track.tiers.filter(tier => !tier.badgeId || !existing.has(tier.badgeId));
  if (missing.length === 0) return 0;

  const category = BADGE_CATEGORY[track.metric as CatalogMetric] ?? 'milestone';
  const created = await AchievementBadge.insertMany(
    missing.map(tier => ({
      name: tier.name,
      description: tierDescription({ blurb: track.blurb, unit: track.unit }, tier.threshold),
      category,
      rarity: tier.rarity,
      pointsReward: 0,
      isActive: true,
      requirement: { type: 'achievement_tier', value: tier.threshold, comparison: 'gte' },
    }))
  );

  const badgeByKey = new Map(missing.map((tier, index) => [tier.key, String(created[index]._id)]));
  for (const tier of track.tiers) {
    const badgeId = badgeByKey.get(tier.key);
    if (badgeId) tier.badgeId = badgeId;
  }
  track.markModified('tiers');
  await track.save();
  return created.length;
}
