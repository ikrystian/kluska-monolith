import { connectToDatabase } from '@/lib/mongodb';
import { AppSettings, APP_SETTINGS_KEY } from '@/models/AppSettings';
import { cached, cacheKeys } from '@/lib/server-cache';

/** Admin-managed settings that apply to every user of the app. */
export interface AppSettingsData {
  halloweenEnabled: boolean;
  snowEnabled: boolean;
  /** Athletes may switch their account to a trainer account. */
  trainerSignupEnabled: boolean;
  /** The featured trainer section on the athlete app's trainers screen. */
  featuredTrainerEnabled: boolean;
  /** The AI coach's summary of a finished workout. */
  workoutSummaryEnabled: boolean;
}

const SETTINGS_TTL_MS = 5 * 60_000;

const DEFAULTS: AppSettingsData = {
  halloweenEnabled: true,
  snowEnabled: false,
  // Chwilowo zablokowane; admin włącza w /admin/settings.
  trainerSignupEnabled: false,
  featuredTrainerEnabled: false,
  workoutSummaryEnabled: true,
};

function toSettingsData(doc: Partial<AppSettingsData> | null): AppSettingsData {
  return {
    halloweenEnabled: doc?.halloweenEnabled ?? DEFAULTS.halloweenEnabled,
    snowEnabled: doc?.snowEnabled ?? DEFAULTS.snowEnabled,
    trainerSignupEnabled: doc?.trainerSignupEnabled ?? DEFAULTS.trainerSignupEnabled,
    featuredTrainerEnabled: doc?.featuredTrainerEnabled ?? DEFAULTS.featuredTrainerEnabled,
    workoutSummaryEnabled: doc?.workoutSummaryEnabled ?? DEFAULTS.workoutSummaryEnabled,
  };
}

/** Returns the stored settings, falling back to defaults while none have been saved yet. */
export async function getAppSettings(): Promise<AppSettingsData> {
  // Read by every client on every start (before login); saving settings drops it.
  return cached(cacheKeys.appSettings, { ttlMs: SETTINGS_TTL_MS }, async () => {
    await connectToDatabase();
    const doc = await AppSettings.findOne({ key: APP_SETTINGS_KEY }).lean();
    return toSettingsData(doc);
  });
}

export async function updateAppSettings(patch: Partial<AppSettingsData>): Promise<AppSettingsData> {
  await connectToDatabase();
  const doc = await AppSettings.findOneAndUpdate(
    { key: APP_SETTINGS_KEY },
    { $set: patch },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  ).lean();
  return toSettingsData(doc);
}
