import mongoose, { Schema, Model, Document } from 'mongoose';
import bcrypt from 'bcryptjs';
import { attachHealthSharingReset } from './health-sharing-hook';

export type Gender = 'male' | 'female' | 'other';
export type TrainingLevelType = 'beginner' | 'intermediate' | 'advanced';
export const PROFILE_VISIBILITIES = ['everyone', 'friends', 'nobody'] as const;
export type ProfileVisibility = (typeof PROFILE_VISIBILITIES)[number];

export interface ITrainerCard {
  published?: boolean;
  headline?: string;
  bio?: string;
  coverImageUrl?: string;
  specializations?: string[];
  experienceYears?: number;
  languages?: string[];
  cooperationMode?: 'gym' | 'online' | 'both';
  certifications?: { name: string; year?: number }[];
  services?: { title: string; description?: string; price?: string; highlighted?: boolean }[];
  gallery?: string[];
  testimonials?: { author: string; text: string }[];
  ctaText?: string;
  availability?: 'open' | 'limited' | 'closed';
  responseTime?: 'hour' | 'day' | 'few_days';
  achievements?: string[];
  faq?: { question: string; answer: string }[];
}

export interface IUser extends Document {
  _id: string;
  name: string;
  email: string;
  password: string;
  role: 'athlete' | 'trainer' | 'admin';
  // Guest accounts (Capacitor devices without registration): one user per
  // device, looked up by the device identifier instead of credentials.
  isGuest?: boolean;
  guestDeviceId?: string;
  googleId?: string;
  // Only accounts created through public registration carry `false` here;
  // documents without the field (legacy, seeded, guests) are not gated.
  emailVerified?: boolean;
  emailVerifiedAt?: Date;
  emailVerificationTokenHash?: string;
  emailVerificationExpires?: Date;
  emailVerificationSentAt?: Date;
  passwordResetTokenHash?: string;
  passwordResetExpires?: Date;
  passwordResetSentAt?: Date;
  // E-mail change waiting for the link sent to the new address (lib/account).
  pendingEmail?: string;
  pendingEmailTokenHash?: string;
  pendingEmailExpires?: Date;
  pendingEmailSentAt?: Date;
  termsAcceptedAt?: Date;
  termsVersion?: string;
  // Welcome chat message from the admin (lib/welcome-message): due an hour
  // after registration, then replaced by the time it was actually sent.
  welcomeMessageDueAt?: Date;
  welcomeMessageSentAt?: Date;
  /** Last activity of the break the trainer was already alerted about (lib/trainer-alerts). */
  idleAlertedFor?: Date;
  avatarUrl?: string;
  location?: string;
  socialLinks?: {
    instagram?: string;
    facebook?: string;
    twitter?: string;
  };
  trainerId?: string;
  /** Who sees the athlete's training (lib/profile-visibility); absent means everyone. */
  profileVisibility?: ProfileVisibility;
  favoriteGymIds?: string[];
  /** Exercises the athlete starred; listed first in the exercise library and picker. */
  favoriteExerciseIds?: string[];
  /** Tour id → version already shown; see athlete-spa `lib/tours/storage.ts`. */
  seenTours?: Record<string, number>;
  toursDisabled?: boolean;
  /** Language the app runs in (reported by the app); picks the language of notifications and e-mails. */
  language?: 'pl' | 'en' | 'de';
  /** Everything published up to this moment has been seen in „Co nowego” (lib/product-updates-server). */
  productUpdatesSeenAt?: Date;
  /** Feature-announcement e-mails; on unless explicitly `false`, so existing accounts need no migration. */
  emailProductUpdates?: boolean;
  trainerCard?: ITrainerCard;
  assignedDietPlanId?: string;
  // Onboarding fields
  onboardingCompleted?: boolean;
  gender?: Gender;
  dateOfBirth?: Date;
  height?: number; // w cm
  weight?: number; // w kg
  /** „Nawodnienie”: the athlete's own daily goal (absent — the one suggested by the app) and quick portions. */
  hydration?: { goalMl?: number; portionsMl?: number[] };
  trainingLevel?: TrainingLevelType;
  // Strava integration
  stravaAccessToken?: string;
  stravaRefreshToken?: string;
  stravaTokenExpiresAt?: Date;
  stravaAthleteId?: string;
  createdAt: Date;
  updatedAt: Date;
  comparePassword(candidatePassword: string): Promise<boolean>;
}

// `select: false` — credentials are loaded only by code that asks for them by name (`+password`).
const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true, select: false },
    role: { type: String, enum: ['athlete', 'trainer', 'admin'], required: true },
    isGuest: { type: Boolean, default: false },
    guestDeviceId: { type: String, unique: true, sparse: true },
    googleId: { type: String, unique: true, sparse: true },
    // No defaults on purpose: Mongoose would apply them to existing documents
    // on read and lock every legacy account out.
    emailVerified: { type: Boolean },
    emailVerifiedAt: { type: Date },
    emailVerificationTokenHash: { type: String, index: { sparse: true }, select: false },
    emailVerificationExpires: { type: Date },
    emailVerificationSentAt: { type: Date },
    passwordResetTokenHash: { type: String, index: { sparse: true }, select: false },
    passwordResetExpires: { type: Date },
    passwordResetSentAt: { type: Date },
    pendingEmail: { type: String },
    pendingEmailTokenHash: { type: String, index: { sparse: true }, select: false },
    pendingEmailExpires: { type: Date },
    pendingEmailSentAt: { type: Date },
    termsAcceptedAt: { type: Date },
    termsVersion: { type: String },
    welcomeMessageDueAt: { type: Date },
    welcomeMessageSentAt: { type: Date },
    idleAlertedFor: { type: Date },
    avatarUrl: { type: String },
    location: { type: String },
    socialLinks: {
      instagram: { type: String },
      facebook: { type: String },
      twitter: { type: String },
    },
    trainerId: { type: String },
    profileVisibility: { type: String, enum: PROFILE_VISIBILITIES },
    favoriteGymIds: [{ type: String }],
    favoriteExerciseIds: [{ type: String }],
    seenTours: { type: Schema.Types.Mixed },
    toursDisabled: { type: Boolean },
    language: { type: String, enum: ['pl', 'en', 'de'] },
    productUpdatesSeenAt: { type: Date },
    // No default on purpose: absent means "on" (see the interface).
    emailProductUpdates: { type: Boolean },
    trainerCard: {
      type: new Schema(
        {
          published: { type: Boolean, default: false },
          headline: { type: String, maxlength: 100 },
          bio: { type: String, maxlength: 1500 },
          coverImageUrl: { type: String },
          specializations: [{ type: String, maxlength: 40 }],
          experienceYears: { type: Number, min: 0, max: 80 },
          languages: [{ type: String, maxlength: 30 }],
          cooperationMode: { type: String, enum: ['gym', 'online', 'both'] },
          certifications: [{ name: { type: String, required: true, maxlength: 120 }, year: { type: Number }, _id: false }],
          services: [
            {
              title: { type: String, required: true, maxlength: 80 },
              description: { type: String, maxlength: 400 },
              price: { type: String, maxlength: 60 },
              highlighted: { type: Boolean, default: false },
              _id: false,
            },
          ],
          gallery: [{ type: String }],
          testimonials: [{ author: { type: String, required: true, maxlength: 60 }, text: { type: String, required: true, maxlength: 500 }, _id: false }],
          ctaText: { type: String, maxlength: 40 },
          availability: { type: String, enum: ['open', 'limited', 'closed'] },
          responseTime: { type: String, enum: ['hour', 'day', 'few_days'] },
          achievements: [{ type: String, maxlength: 80 }],
          faq: [{ question: { type: String, required: true, maxlength: 140 }, answer: { type: String, required: true, maxlength: 600 }, _id: false }],
        },
        { _id: false }
      ),
    },
    assignedDietPlanId: { type: String },
    // Onboarding fields
    onboardingCompleted: { type: Boolean, default: false },
    gender: { type: String, enum: ['male', 'female', 'other'] },
    dateOfBirth: { type: Date },
    height: { type: Number }, // w cm
    weight: { type: Number }, // w kg
    hydration: {
      type: new Schema({ goalMl: { type: Number }, portionsMl: { type: [Number], default: undefined } }, { _id: false }),
      default: undefined,
    },
    trainingLevel: { type: String, enum: ['beginner', 'intermediate', 'advanced'] },
    // Strava integration
    stravaAccessToken: { type: String, select: false },
    stravaRefreshToken: { type: String, select: false },
    stravaTokenExpiresAt: { type: Date },
    stravaAthleteId: { type: String },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_, ret: Record<string, any>) => {
        ret.id = ret._id.toString();
        delete ret.__v;
        // Credentials never leave the server; clients only need to know
        // whether Strava is linked (the athlete id is saved and removed together with the tokens).
        ret.stravaConnected = Boolean(ret.stravaAthleteId);
        // Signed up with Google: the e-mail is Google's, so the app won't change it.
        ret.googleLinked = Boolean(ret.googleId);
        delete ret.password;
        // The device id signs the guest in, so it is as good as a password.
        delete ret.guestDeviceId;
        delete ret.googleId;
        delete ret.stravaAccessToken;
        delete ret.stravaRefreshToken;
        delete ret.emailVerificationTokenHash;
        delete ret.emailVerificationExpires;
        delete ret.passwordResetTokenHash;
        delete ret.passwordResetExpires;
        delete ret.pendingEmailTokenHash;
        delete ret.pendingEmailExpires;
        delete ret.welcomeMessageDueAt;
        delete ret.welcomeMessageSentAt;
        delete ret.idleAlertedFor;
        return ret;
      },
    },
  }
);


UserSchema.index({ role: 1 });
UserSchema.index({ trainerId: 1 });
// "Who trains at this gym" — otherwise a scan of every account.
UserSchema.index({ favoriteGymIds: 1 });
// Lists leave out the few accounts that narrowed their profile (lib/profile-visibility).
UserSchema.index({ profileVisibility: 1 }, { sparse: true });
// The welcome-message job looks for due accounts every minute; only the few
// accounts still waiting carry the field.
UserSchema.index({ welcomeMessageDueAt: 1 }, { sparse: true });

// Pre-save middleware to hash password
UserSchema.pre('save', async function () {
  if (!this.isModified('password')) {
    return;
  }

  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

// Sharing health data is consented to per trainer: any change of trainerId
// switches the share off (see health-sharing-hook).
attachHealthSharingReset(UserSchema);

// Method to compare password
UserSchema.methods.comparePassword = async function (candidatePassword: string): Promise<boolean> {
  return bcrypt.compare(candidatePassword, this.password);
};

export const User: Model<IUser> = mongoose.models.User || mongoose.model<IUser>('User', UserSchema);

