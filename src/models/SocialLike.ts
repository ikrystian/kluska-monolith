import mongoose, { Schema, Model } from 'mongoose';

/** What can be liked in the friends feed; photo posts keep their likes on the post itself. */
export const LIKE_TARGET_TYPES = ['workout', 'run', 'strava', 'status', 'goal'] as const;
export type LikeTargetType = (typeof LIKE_TARGET_TYPES)[number];

export interface ISocialLike {
  _id: mongoose.Types.ObjectId;
  targetType: LikeTargetType;
  targetId: string;
  /** Author of the liked entry. */
  ownerId: string;
  /** Who liked it. */
  userId: string;
  createdAt: Date;
  updatedAt: Date;
}

const SocialLikeSchema = new Schema<ISocialLike>(
  {
    targetType: { type: String, enum: LIKE_TARGET_TYPES, required: true },
    targetId: { type: String, required: true },
    ownerId: { type: String, required: true, index: true },
    userId: { type: String, required: true, index: true },
  },
  { timestamps: true }
);

SocialLikeSchema.index({ targetId: 1, targetType: 1, userId: 1 }, { unique: true });

export const SocialLike: Model<ISocialLike> =
  mongoose.models.SocialLike || mongoose.model<ISocialLike>('SocialLike', SocialLikeSchema);
