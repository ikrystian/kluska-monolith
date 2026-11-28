import { connectToDatabase } from '@/lib/mongodb';
import { HealthConnection, type HealthConnectionRow } from '@/models/HealthConnection';
import { HealthProfile } from '@/models/HealthProfile';
import { User } from '@/models/User';
import type { HealthUser } from './access';
import { addDays, compareDateKeys, dateKeyInZone, DEFAULT_TIME_ZONE, isValidTimeZone } from './civil';
import { getHealthConfig, HEALTH_CONSENT_VERSION } from './config';
import { isGoogleCapacityFull } from './google/connect';
import {
  GOOGLE_DATA_TYPES,
  GOOGLE_DATA_TYPE_KEYS,
  GOOGLE_HEALTH_PROVIDER,
  HEALTH_ERROR_CODES,
  HEALTH_SCOPE_KEYS,
  SYNC_WINDOWS,
  type HealthErrorCode,
  type HealthGoogleStatus,
  type HealthStatus,
} from './types';

/**
 * What the settings screen and the sync bridge need to know: which sources
 * are connected, what is missing, and whether a trainer can see the data.
 * Carries no health values.
 */

const iso = (date: Date | undefined | null) => (date ? date.toISOString() : undefined);

function isErrorCode(code: string | undefined): code is HealthErrorCode {
  return (HEALTH_ERROR_CODES as readonly string[]).includes(code ?? '');
}

async function googleStatus(connection: HealthConnectionRow | undefined, userId: string, today: string): Promise<HealthGoogleStatus> {
  const configured = getHealthConfig().google.configured;
  // A connection that is only waiting for the app's confirmation shows nothing yet.
  if (!connection || connection.status === 'pending') {
    return {
      configured,
      connected: false,
      capacityFull: configured ? await isGoogleCapacityFull(userId) : false,
      missingScopes: [],
      syncing: false,
      backfilling: false,
    };
  }

  const granted = new Set(connection.grantedScopes);
  const historyLimit = addDays(today, -SYNC_WINDOWS.backfillLimitDays);
  const backfilling =
    connection.status === 'active' &&
    GOOGLE_DATA_TYPE_KEYS.some(type => {
      if (!granted.has(GOOGLE_DATA_TYPES[type].scope)) return false;
      const reached = connection.types?.[type]?.backfilledThrough;
      return !reached || compareDateKeys(reached, historyLimit) > 0;
    });

  return {
    configured,
    connected: true,
    status: connection.status,
    capacityFull: false,
    missingScopes: HEALTH_SCOPE_KEYS.filter(key => !granted.has(key)),
    lastSyncAt: iso(connection.lastSyncAt),
    lastSuccessAt: iso(connection.lastSuccessAt),
    ...(isErrorCode(connection.lastErrorCode) ? { lastErrorCode: connection.lastErrorCode } : {}),
    syncing: Boolean(connection.leaseUntil && connection.leaseUntil.getTime() > Date.now()),
    backfilling,
  };
}

export async function buildHealthStatus(user: HealthUser): Promise<HealthStatus> {
  await connectToDatabase();
  const [profile, connections, account] = await Promise.all([
    HealthProfile.findOne({ userId: user.id }).select('consent sharing timeZone').lean(),
    HealthConnection.find({ userId: user.id }).lean<HealthConnectionRow[]>(),
    User.findById(user.id).select('trainerId').lean(),
  ]);

  const timeZone = isValidTimeZone(profile?.timeZone) ? profile.timeZone : DEFAULT_TIME_ZONE;
  const today = dateKeyInZone(new Date(), timeZone);
  const google = connections.find(connection => connection.provider === GOOGLE_HEALTH_PROVIDER);
  const healthConnect = connections.find(connection => connection.provider === 'health-connect');

  const trainerId = (account as { trainerId?: string | null } | null)?.trainerId || undefined;
  // Consent is given to one trainer: after a change of trainer the old grant counts for nothing.
  const sharingOn = Boolean(trainerId && profile?.sharing?.enabled && profile.sharing.trainerId === trainerId);
  const trainer = trainerId ? await User.findById(trainerId).select('name').lean() : null;

  const accepted = profile?.consent?.version;
  return {
    available: true,
    consent: {
      current: HEALTH_CONSENT_VERSION,
      ...(accepted ? { accepted } : {}),
      required: accepted !== HEALTH_CONSENT_VERSION,
    },
    google: await googleStatus(google, user.id, today),
    healthConnect: {
      enabled: Boolean(healthConnect),
      devices: (healthConnect?.devices ?? []).map(device => ({
        deviceKey: device.deviceKey,
        ...(device.model ? { model: device.model } : {}),
        grantedPermissions: device.grantedPermissions ?? [],
        ...(device.lastUploadAt ? { lastUploadAt: device.lastUploadAt.toISOString() } : {}),
        completeThrough: device.completeThrough ?? {},
      })),
    },
    sharing: {
      enabled: sharingOn,
      hasTrainer: Boolean(trainerId),
      ...(trainer && (trainer as { name?: string }).name ? { trainerName: (trainer as { name?: string }).name } : {}),
    },
  };
}
