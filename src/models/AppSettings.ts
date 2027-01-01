import mongoose, { Schema, Model, Document } from 'mongoose';
import { cacheKeys, invalidateOnWrite } from '../lib/server-cache';

/** Key of the single document that holds the global, admin-managed settings. */
export const APP_SETTINGS_KEY = 'global';

export interface IAppSettings extends Document {
  key: string;
  /**
   * Master switch for the Halloween overlay. The overlay is additionally
   * limited to its yearly date window (20.10 – 1.11) by the client.
   */
  halloweenEnabled: boolean;
  /** Global switch for the falling snow overlay in the athlete app. */
  snowEnabled: boolean;
  /**
   * Whether an athlete can turn their account into a trainer account
   * (athlete SPA → Ustawienia → Typ konta). Off until an admin enables it.
   */
  trainerSignupEnabled: boolean;
  /** Whether the athlete app's trainers screen shows the featured trainer section. */
  featuredTrainerEnabled: boolean;
  /** Whether the AI coach writes a summary of a finished workout (a paid OpenRouter call). */
  workoutSummaryEnabled: boolean;
  /** Kiedy ścieżki osiągnięć zostały skopiowane z kodu do bazy (jednorazowo). */
  achievementTracksSeededAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const AppSettingsSchema = new Schema<IAppSettings>(
  {
    key: { type: String, required: true, unique: true, default: APP_SETTINGS_KEY },
    halloweenEnabled: { type: Boolean, default: true },
    snowEnabled: { type: Boolean, default: false },
    trainerSignupEnabled: { type: Boolean, default: false },
    featuredTrainerEnabled: { type: Boolean, default: false },
    workoutSummaryEnabled: { type: Boolean, default: true },
    achievementTracksSeededAt: { type: Date },
  },
  { timestamps: true }
);

// Cached reads of this collection (lib/server-cache) are dropped on every write.
invalidateOnWrite(AppSettingsSchema, cacheKeys.appSettings);

export const AppSettings: Model<IAppSettings> =
  mongoose.models.AppSettings || mongoose.model<IAppSettings>('AppSettings', AppSettingsSchema);
