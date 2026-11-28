/**
 * Consent to process health data, and consent to show it to the trainer.
 *
 * Both live on `HealthProfile`; every change is also appended to the
 * `HealthConsentEvent` trail, which is what proves later what the user agreed
 * to and when.
 */
import { connectToDatabase } from '@/lib/mongodb';
import { HealthConsentEvent } from '@/models/HealthConsentEvent';
import { HealthProfile } from '@/models/HealthProfile';
import { User } from '@/models/User';
import { HealthAccessError } from './access';
import { HEALTH_CONSENT_VERSION } from './config';
import { healthLogError } from './log';
import type { ConsentEventType, HealthSource } from './types';

/**
 * Appends one entry to the consent trail. Never throws: the action it records
 * has already happened and must not be reported as failed because of the log.
 */
export async function recordConsentEvent(event: {
  userId: string;
  type: ConsentEventType;
  provider?: HealthSource;
  scopes?: string[];
  consentVersion?: string;
  trainerId?: string;
  reason?: string;
}): Promise<void> {
  try {
    await connectToDatabase();
    await HealthConsentEvent.create({
      userId: event.userId,
      type: event.type,
      provider: event.provider,
      // No empty array on events that have nothing to do with scopes.
      scopes: event.scopes?.length ? event.scopes : undefined,
      consentVersion: event.consentVersion,
      trainerId: event.trainerId,
      reason: event.reason,
      at: new Date(),
    });
  } catch (error) {
    healthLogError('consent_event_failed', error, { type: event.type });
  }
}

/**
 * Stores the user's acceptance of the consent text. `false` when `version` is
 * not the text the server currently asks for: the client showed an outdated
 * screen and has to show the current one.
 */
export async function acceptConsent(userId: string, version: string): Promise<boolean> {
  if (version !== HEALTH_CONSENT_VERSION) return false;

  await connectToDatabase();
  await HealthProfile.updateOne(
    { userId },
    { $set: { consent: { version, acceptedAt: new Date() } } },
    { upsert: true }
  );
  await recordConsentEvent({ userId, type: 'consent', consentVersion: version });
  return true;
}

/** `true` when the profile carries an acceptance of the current consent text. */
export function hasCurrentConsent(profile: { consent?: { version?: string } } | null | undefined): boolean {
  return profile?.consent?.version === HEALTH_CONSENT_VERSION;
}

/**
 * Switches sharing with the trainer on or off. The consent is given to one
 * person: it is stored together with the trainer the user has right now, and
 * `resolveHealthSubject` honours it only for that trainer.
 */
export async function setSharing(userId: string, enabled: boolean): Promise<{ enabled: boolean; trainerId?: string }> {
  await connectToDatabase();

  if (!enabled) {
    await HealthProfile.updateOne(
      { userId },
      { $set: { 'sharing.enabled': false }, $unset: { 'sharing.trainerId': '', 'sharing.grantedAt': '' } }
    );
    await recordConsentEvent({ userId, type: 'share_off' });
    return { enabled: false };
  }

  const user = await User.findById(userId).select('trainerId').lean();
  const trainerId = user?.trainerId ? String(user.trainerId) : undefined;
  // Without a trainer there is nobody to share with.
  if (!trainerId) throw new HealthAccessError('invalid_request', 400);

  await HealthProfile.updateOne(
    { userId },
    { $set: { sharing: { enabled: true, trainerId, grantedAt: new Date() } } },
    { upsert: true }
  );
  await recordConsentEvent({ userId, type: 'share_on', trainerId });
  return { enabled: true, trainerId };
}
