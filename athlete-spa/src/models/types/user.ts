// User-related types
import { TrainingPlan, Workout } from './workout';
import type { HydrationSettings } from './common';

export type Gender = 'male' | 'female' | 'other';
export type TrainingLevelType = 'beginner' | 'intermediate' | 'advanced';
export type ProfileVisibility = 'everyone' | 'friends' | 'nobody';

export interface TrainerCard {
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
  /** Whether the trainer is taking on new athletes. */
  availability?: 'open' | 'limited' | 'closed';
  /** Typical time to first reply. */
  responseTime?: 'hour' | 'day' | 'few_days';
  /** Short bullet-point accomplishments, e.g. "120+ przemian". */
  achievements?: string[];
  faq?: { question: string; answer: string }[];
}

/** Server-computed numbers shown on a trainer's public profile. */
export interface TrainerPublicStats {
  athletesCount: number;
  plansCount: number;
  memberSince: string;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  /** New address waiting for the confirmation link; `email` stays until it is opened. */
  pendingEmail?: string;
  /** Signed up with Google — the e-mail can't be changed. */
  googleLinked?: boolean;
  role: 'athlete' | 'trainer' | 'admin';
  avatarUrl?: string;
  location?: string;
  socialLinks?: {
    instagram?: string;
    facebook?: string;
    twitter?: string;
  };
  trainerId?: string;
  /** Who sees the athlete's training; absent means everyone. */
  profileVisibility?: ProfileVisibility;
  favoriteGymIds?: string[];
  /** Exercises the athlete starred; listed first in the exercise library and picker. */
  favoriteExerciseIds?: string[];
  /** Tour id → version already shown; see `lib/tours/storage.ts`. */
  seenTours?: Record<string, number>;
  toursDisabled?: boolean;
  /** Language the app runs in; picks the language of notifications and e-mails. */
  language?: 'pl' | 'en' | 'de';
  /** Feature-announcement e-mails; on unless explicitly `false`. */
  emailProductUpdates?: boolean;
  /** Marketing profile shown to athletes on the trainer's detail page. */
  trainerCard?: TrainerCard;
  // Onboarding fields
  onboardingCompleted?: boolean;
  gender?: Gender;
  dateOfBirth?: string;
  height?: number;
  weight?: number;
  /** Daily goal and quick portions of „Nawodnienie” (lib/hydration.ts). */
  hydration?: HydrationSettings;
  trainingLevel?: TrainingLevelType;
  // Strava integration
  /** Set by the API in place of the Strava tokens, which never leave the server. */
  stravaConnected?: boolean;
  stravaTokenExpiresAt?: string;
  stravaAthleteId?: string;
}


export interface AthleteProfile extends UserProfile {
  role: 'athlete';
  trainerId: string;
  currentPlan?: TrainingPlan;
  completedWorkouts?: {
    date: Date;
    workout: Workout;
    actualDurationMinutes?: number;
  }[];
}

// Onboarding data type
export interface OnboardingData {
  name: string;
  gender: Gender;
  dateOfBirth: string;
  height: number;
  weight: number;
  trainingLevel: TrainingLevelType;
}