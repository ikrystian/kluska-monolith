export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface TierBadge {
  id: string;
  name: string;
  iconUrl?: string;
  isActive: boolean;
}

export interface AdminTier {
  key: string;
  threshold: number;
  name: string;
  rarity: Rarity;
  xp: number | null;
  defaultXp: number;
  badgeId: string | null;
  badge: TierBadge | null;
}

export interface AdminTrack {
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
  tiers: AdminTier[];
}

export interface TracksResponse {
  tracks: AdminTrack[];
  metrics: { value: string; label: string }[];
  icons: string[];
  units: string[];
}

/** Odznaka z `/api/gamification/admin/badges` — do wyboru przy poziomie. */
export interface BadgeOption {
  _id: string;
  name: string;
  iconUrl?: string;
  isActive: boolean;
  linkedTo?: string | null;
}

export const RARITY_LABEL: Record<Rarity, string> = {
  common: 'Zwykłe',
  rare: 'Rzadkie',
  epic: 'Epickie',
  legendary: 'Legendarne',
};

export const RARITY_XP: Record<Rarity, number> = { common: 50, rare: 150, epic: 400, legendary: 1000 };
