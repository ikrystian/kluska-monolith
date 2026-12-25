import { unlink } from 'fs/promises';
import path from 'path';
import type { Model } from 'mongoose';
import { UPLOAD_DIR } from '@/lib/upload-storage';
import {
  Achievement, Article, BodyMeasurement, Exercise, Gym, MuscleGroup, RunningProgram,
  SocialPost, SocialProfile, User, Workout, WorkoutLog, WorkoutPlan,
} from '@/models';
import { AchievementBadge } from '@/models/AchievementBadge';
import { Ad } from '@/models/Ad';
import { DashboardPromo } from '@/models/DashboardPromo';
import { ProductUpdate } from '@/models/ProductUpdate';
import { Reward } from '@/models/Reward';

/** Where a user's own photos and videos are referenced, and by which owner field. */
const PERSONAL: { model: Model<any>; owner: string; fields: string[] }[] = [
  { model: User, owner: '_id', fields: ['avatarUrl', 'trainerCard.coverImageUrl', 'trainerCard.gallery'] },
  { model: SocialProfile, owner: 'userId', fields: ['avatarUrl'] },
  { model: BodyMeasurement, owner: 'ownerId', fields: ['photoURLs'] },
  { model: WorkoutLog, owner: 'athleteId', fields: ['photoURL'] },
  { model: Achievement, owner: 'ownerId', fields: ['photoURLs'] },
  { model: SocialPost, owner: 'authorId', fields: ['imageUrl', 'videoUrl'] },
];

/** Shared content that may point at the same file and has to keep working. */
const SHARED: { model: Model<any>; fields: string[] }[] = [
  { model: Workout, fields: ['imageUrl'] },
  { model: WorkoutPlan, fields: ['imageUrl'] },
  { model: Exercise, fields: ['mediaUrl', 'image', 'mainMuscleGroups.imageUrl', 'secondaryMuscleGroups.imageUrl'] },
  { model: MuscleGroup, fields: ['imageUrl'] },
  { model: Gym, fields: ['logoUrl', 'photoUrls'] },
  { model: Article, fields: ['coverImageUrl', 'content'] },
  { model: RunningProgram, fields: ['cues.audioUrl'] },
  { model: AchievementBadge, fields: ['iconUrl'] },
  { model: Reward, fields: ['imageUrl'] },
  { model: Ad, fields: ['imageUrl'] },
  { model: DashboardPromo, fields: ['imageUrl'] },
  { model: ProductUpdate, fields: ['imageUrl'] },
];

const at = (doc: any, field: string): unknown => field.split('.').reduce((value, key) => value?.[key], doc);

/** `/upload-data/<uuid>.jpg` (also with a host in front) → the bare file name; anything else is not ours. */
function uploadName(url: unknown): string | null {
  return typeof url === 'string' ? /\/upload-data\/([\w-]+\.\w+)(?:[?#].*)?$/.exec(url)?.[1] ?? null : null;
}

/** Names of the uploaded files the user's own records point at. Call before those records are deleted. */
export async function collectUserFiles(userId: string): Promise<string[]> {
  const names = new Set<string>();
  await Promise.all(
    PERSONAL.map(async ({ model, owner, fields }) => {
      const docs = await model.find({ [owner]: userId }).select(fields.join(' ')).lean();
      for (const doc of docs) {
        for (const field of fields) {
          for (const url of [at(doc, field)].flat()) {
            const name = uploadName(url);
            if (name) names.add(name);
          }
        }
      }
    })
  );
  return [...names];
}

/**
 * Deletes those files once the user's records are gone. A file someone else's
 * record still points at stays: the URL fields are free text, so a user could
 * have named a file that was never theirs.
 */
export async function deleteUserFiles(userId: string, names: string[]): Promise<number> {
  let deleted = 0;
  for (const name of names) {
    const pattern = new RegExp(`/upload-data/${name.replace('.', '\\.')}`);
    const matches = (fields: string[]) => ({ $or: fields.map(field => ({ [field]: pattern })) });
    const uses = await Promise.all([
      ...PERSONAL.map(({ model, owner, fields }) => model.exists({ [owner]: { $ne: userId }, ...matches(fields) })),
      ...SHARED.map(({ model, fields }) => model.exists(matches(fields))),
    ]);
    if (uses.some(Boolean)) continue;
    try {
      await unlink(path.join(/* turbopackIgnore: true */ UPLOAD_DIR, name));
      deleted += 1;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.error('Could not delete a user file:', error);
    }
  }
  return deleted;
}
