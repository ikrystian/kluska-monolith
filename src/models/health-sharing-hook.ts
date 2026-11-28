import type { Connection, Document, Query, Schema } from 'mongoose';
import type { ConsentEventType } from '../lib/health/types';

/**
 * Consent to share health data is given to one specific trainer. Whenever a
 * user's `trainerId` really changes (another trainer, null, or unset) the
 * share is switched off here, in one place, instead of in every route that
 * assigns or releases a trainer. Re-assigning the same trainer later therefore
 * never brings the access back on its own.
 *
 * The hook works on the raw collections so that User.ts does not import the
 * health models. It never throws and never fails the user update.
 */

const FIELD = 'trainerId';
// Default collection names of the HealthProfile and HealthConsentEvent models.
const PROFILES = 'healthprofiles';
const CONSENT_EVENTS = 'healthconsentevents';
const SHARE_OFF: ConsentEventType = 'share_off';

/** The update writes the field, but the new value is only known to the server. */
const UNKNOWN = Symbol('unknown trainer');
type NextTrainer = string | null | typeof UNKNOWN;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** "No trainer" is a missing field, null or '' depending on the write path. */
function trainerKey(value: unknown): string | null {
  return value === undefined || value === null || value === '' ? null : String(value);
}

/** Pipeline updates compute values on the server, so any stage able to write the field counts. */
function pipelineTouchesTrainer(stages: unknown[]): boolean {
  return stages.some(stage => {
    if (!isRecord(stage)) return false;
    if ('$replaceRoot' in stage || '$replaceWith' in stage || '$project' in stage) return true;
    const unset = stage.$unset;
    if (unset === FIELD || (Array.isArray(unset) && unset.includes(FIELD))) return true;
    return [stage.$set, stage.$addFields].some(part => isRecord(part) && FIELD in part);
  });
}

/** The trainer an update would write; `undefined` when it leaves the field alone. */
function nextTrainerOf(update: unknown): NextTrainer | undefined {
  if (Array.isArray(update)) return pipelineTouchesTrainer(update) ? UNKNOWN : undefined;
  if (!isRecord(update)) return undefined;

  let next: NextTrainer | undefined;
  for (const [key, value] of Object.entries(update)) {
    if (key === FIELD) {
      // A top-level key is shorthand for `$set`. Mongoose drops undefined values.
      if (value !== undefined) next = trainerKey(value);
    } else if (key === '$set') {
      if (isRecord(value) && value[FIELD] !== undefined) next = trainerKey(value[FIELD]);
    } else if (key === '$unset') {
      if (isRecord(value) && FIELD in value) next = null;
    } else if (key.startsWith('$') && key !== '$setOnInsert' && isRecord(value)) {
      // `$rename` (from the field or onto it), `$inc` and the like: written,
      // but not to a value we can compare.
      const renamedOnto = key === '$rename' && Object.values(value).includes(FIELD);
      if (FIELD in value || renamedOnto) return UNKNOWN;
    }
  }
  return next;
}

async function switchSharingOff(db: Connection, userIds: string[]): Promise<void> {
  if (userIds.length === 0) return;

  const profiles = db.collection(PROFILES);
  const sharing: string[] = await profiles.distinct('userId', {
    userId: { $in: userIds },
    'sharing.enabled': true,
  });
  if (sharing.length === 0) return;

  const at = new Date();
  await profiles.updateMany(
    { userId: { $in: sharing }, 'sharing.enabled': true },
    {
      // A raw update skips Mongoose's timestamps, hence `updatedAt` by hand.
      $set: { 'sharing.enabled': false, updatedAt: at },
      $unset: { 'sharing.trainerId': '', 'sharing.grantedAt': '' },
    }
  );
  await db
    .collection(CONSENT_EVENTS)
    .insertMany(sharing.map(userId => ({ userId, type: SHARE_OFF, reason: 'trainer_changed', at })));
}

function logFailure(error: unknown): void {
  // No ids and no values in the log; the error class is enough to find the cause.
  console.error('[health-sharing] reset after trainer change failed:', error instanceof Error ? error.name : 'unknown');
}

async function beforeSave(this: Document): Promise<void> {
  try {
    if (this.isNew || !this.isModified(FIELD)) return;
    await switchSharingOff(this.db, [String(this._id)]);
  } catch (error) {
    logFailure(error);
  }
}

async function beforeUpdate(this: Query<unknown, unknown>): Promise<void> {
  try {
    const next = nextTrainerOf(this.getUpdate());
    if (next === undefined) return;

    // Runs before the write, so a filter on the old trainerId still matches.
    // A single-document update gets every match checked as well: resetting one
    // share too many is the safe side.
    const users: Array<{ _id: unknown; trainerId?: unknown }> = await this.model
      .find(this.getFilter())
      .select(`_id ${FIELD}`)
      .lean();
    const changed = users.filter(user => next === UNKNOWN || trainerKey(user.trainerId) !== next);
    await switchSharingOff(
      this.model.db,
      changed.map(user => String(user._id))
    );
  } catch (error) {
    logFailure(error);
  }
}

/**
 * Attach to the User schema before the model is compiled. Covers document
 * saves and the `findOneAndUpdate` / `updateOne` / `updateMany` queries (which
 * includes `findByIdAndUpdate`). An update that does not mention `trainerId`
 * costs no extra query.
 */
export function attachHealthSharingReset(schema: Schema): void {
  schema.pre('save', beforeSave);
  schema.pre(['findOneAndUpdate', 'updateOne', 'updateMany'], { document: false, query: true }, beforeUpdate);
}
