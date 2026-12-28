import mongoose, { type Model } from 'mongoose';
import { AccessContext, AccessError, scopeWrite } from '@/lib/db-access';

/**
 * Creating the same document twice.
 *
 * The app keeps writes in a queue on the phone and repeats a create whose answer
 * never arrived (athlete-spa: lib/offline-queue). It gives every new document its
 * `_id` itself, so the repeat can be recognised: the first one is returned, and
 * nothing is saved, announced or rewarded again.
 */

const OBJECT_ID = /^[0-9a-f]{24}$/;

/** Collections with a natural key: a second entry under it says the same thing as the first. */
const SAME_BY_KEY = new Set(['habitlogs']);

/** The caller's own document saved earlier under the id the app chose, or `null` for a genuinely new one. */
export async function findEarlierCreate(ctx: AccessContext, model: Model<any>, collection: string, id: unknown) {
  if (id === undefined) return null;
  if (typeof id !== 'string' || !OBJECT_ID.test(id)) throw new AccessError(400, 'Invalid ID format');
  return model.findOne(await scopeWrite(ctx, collection, { _id: id })).exec();
}

/**
 * For a create refused by a unique index: the caller's own document holding that
 * key — two repeats that ran at once, or the same fact saved twice. Somebody
 * else's document, or a key that has to stay unique, is a conflict.
 */
export async function findDuplicateOwner(ctx: AccessContext, model: Model<any>, collection: string, error: unknown) {
  const { code, keyValue } = error as { code?: number; keyValue?: Record<string, unknown> };
  if (code !== 11000 || !keyValue) throw error;
  if ('_id' in keyValue || SAME_BY_KEY.has(collection)) {
    const existing = await model.findOne(await scopeWrite(ctx, collection, keyValue)).exec();
    if (existing) return existing;
  }
  throw new AccessError(409, 'Taki wpis już istnieje.');
}

/** The data itself is wrong, so repeating the request can't help. */
export function isInvalidData(error: unknown): error is Error {
  return error instanceof mongoose.Error.ValidationError || error instanceof mongoose.Error.CastError;
}
