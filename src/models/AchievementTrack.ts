import mongoose, { Schema, Model, Document } from 'mongoose';
import { cacheKeys, invalidateOnWrite } from '../lib/server-cache';

export type TrackRarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface IAchievementTier {
  /**
   * Klucz zapisywany w `GamificationProfile.unlocked`. Nadawany raz przy
   * tworzeniu poziomu i nigdy niezmieniany — dzięki temu zmiana progu nie
   * odbiera nikomu już zdobytego poziomu.
   */
  key: string;
  /** Próg w jednostce wyświetlanej (np. tony, nie kilogramy). */
  threshold: number;
  name: string;
  rarity: TrackRarity;
  /** XP za poziom; brak = domyślna wartość dla rzadkości. */
  xp?: number;
  /** Odznaka z `/admin/badges` przyznawana razem z poziomem. */
  badgeId?: string;
}

export interface IAchievementTrack extends Document {
  _id: mongoose.Types.ObjectId;
  /** Stały identyfikator (slug), prefiks kluczy poziomów. */
  trackId: string;
  title: string;
  blurb: string;
  /** Statystyka z `AthleteStats` albo `level`. */
  metric: string;
  unit: string;
  /** Dzielnik statystyki do jednostki wyświetlanej (np. kg → t = 1000). */
  scale: number;
  icon: string;
  order: number;
  isActive: boolean;
  tiers: IAchievementTier[];
  createdAt: Date;
  updatedAt: Date;
}

const TierSchema = new Schema<IAchievementTier>(
  {
    key: { type: String, required: true },
    threshold: { type: Number, required: true, min: 0 },
    name: { type: String, required: true, trim: true },
    rarity: { type: String, enum: ['common', 'rare', 'epic', 'legendary'], default: 'common' },
    xp: { type: Number, min: 0 },
    badgeId: { type: String },
  },
  { _id: false }
);

const AchievementTrackSchema = new Schema<IAchievementTrack>(
  {
    trackId: { type: String, required: true, unique: true, trim: true },
    title: { type: String, required: true, trim: true },
    blurb: { type: String, default: '', trim: true },
    metric: { type: String, required: true },
    unit: { type: String, default: '' },
    scale: { type: Number, default: 1, min: 0.000001 },
    icon: { type: String, default: 'trophy' },
    order: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
    tiers: { type: [TierSchema], default: [] },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_, ret: any) => {
        ret.id = ret._id.toString();
        delete ret.__v;
        return ret;
      },
    },
  }
);

AchievementTrackSchema.index({ order: 1 });

// Katalog osiągnięć czytany przez silnik grywalizacji jest cache'owany — każdy zapis go odświeża.
invalidateOnWrite(AchievementTrackSchema, cacheKeys.achievementCatalog);

export const AchievementTrack: Model<IAchievementTrack> =
  mongoose.models.AchievementTrack || mongoose.model<IAchievementTrack>('AchievementTrack', AchievementTrackSchema);
