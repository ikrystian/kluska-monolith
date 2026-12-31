// Common types used across the application

export interface Article {
  id: string;
  title: string;
  content: string;
  authorId: string;
  authorName: string;
  category: string;
  createdAt: string;
  updatedAt?: string;
  status: 'published' | 'draft';
  coverImageUrl?: string;
  imageHint?: string;
  /** Per-serving nutrition of a recipe article — lets the athlete log the dish. */
  recipe?: ArticleRecipe | null;
}

/** Keep in sync with src/lib/article-recipe.ts in the backend. */
export interface ArticleRecipe {
  dishName?: string;
  servings: number;
  prepMinutes?: number;
  mealType?: 'Breakfast' | 'Lunch' | 'Dinner' | 'Snack';
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  /** Shopping-list items; amounts are for the whole recipe. */
  ingredients?: RecipeIngredient[];
}

export interface RecipeIngredient {
  name: string;
  amount?: number;
  unit?: string;
}

export interface ShoppingItem {
  id: string;
  ownerId: string;
  name: string;
  amount?: number;
  unit?: string;
  checked: boolean;
  /** Recipe article the item came from. */
  articleId?: string | null;
  articleTitle?: string | null;
  createdAt: string;
}

export interface ArticleCategory {
  id: string;
  name: string;
}

export interface Goal {
  id: string;
  title: string;
  target: number;
  current: number;
  unit: string;
  deadline: string;
  ownerId: string;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  date: string;
  photoURLs: string[];
  ownerId: string;
}

export interface RunningTrackPoint {
  lat: number;
  lng: number;
  /** Epoch ms when the fix was taken. */
  at: number;
  /** Altitude in metres, when the device/provider reports one. */
  alt?: number;
}

export interface RunningSession {
  id: string;
  date: string;
  distance: number;
  duration: number;
  avgPace: number;
  notes?: string;
  ownerId: string;
  /** Encoded route from the in-app GPS tracker; absent for manually entered runs. */
  polyline?: string;
  /** GPS samples backing `polyline`, moved onto the map's paths once `routeMatchedAt` is set. */
  points?: RunningTrackPoint[];
  /** When the route was corrected against the map (lib/run-route-correction). */
  routeMatchedAt?: string;
  /** Training selected for this run, if any. */
  programId?: string;
  /** Snapshot of the program's name at run time. */
  programName?: string;
  /** Custom name or title of the run, if saved. */
  name?: string;
  title?: string;
  /** Nagrody przyznane przez serwer przy zapisie biegu. */
  rewards?: import('./pet').RunRewardSummary;
}

/** `stationary` — indoor bike, entered by hand; `outdoor` — road/trail ride (GPS tracking later). */
export type CyclingRideType = 'stationary' | 'outdoor';
/** `gps` and `strava` are reserved for the outdoor tracker and imports. */
export type CyclingSource = 'manual' | 'gps' | 'strava';

export interface CyclingSession {
  id: string;
  ownerId: string;
  rideType: CyclingRideType;
  source: CyclingSource;
  date: string;
  /** Moving time in minutes. */
  duration: number;
  /** Kilometres; optional — not every stationary bike shows one. */
  distance?: number;
  /** km/h */
  avgSpeed?: number;
  maxSpeed?: number;
  /** Watts. */
  avgPower?: number;
  maxPower?: number;
  /** rpm */
  avgCadence?: number;
  avgHeartRate?: number;
  maxHeartRate?: number;
  calories?: number;
  /** Resistance level shown by the stationary bike. */
  resistance?: number;
  /** Metres climbed — outdoor rides. */
  elevationGain?: number;
  name?: string;
  notes?: string;
  /** Encoded GPS route — outdoor rides recorded in-app (future). */
  polyline?: string;
  points?: RunningTrackPoint[];
}

/** Entry of the push-ups trainer — see lib/pushups/plan.ts and the backend model. */
export type PushupSessionKind = 'test' | 'training' | 'free' | 'start';
/** `tap` — nose / chest touches the screen; `proximity` — the phone's proximity sensor; `manual` — typed in. */
export type PushupCountMode = 'tap' | 'proximity' | 'manual';
export type PushupFeedback = 'easy' | 'ok' | 'hard';

export interface PushupSession {
  id: string;
  ownerId: string;
  kind: PushupSessionKind;
  date: string;
  level?: number;
  day?: number;
  /** Planned reps per set; the last set of a training day is "at least". */
  plannedSets?: number[];
  sets: number[];
  total: number;
  /** Biggest single set — the result of a test. */
  maxSet: number;
  restSeconds?: number;
  durationSec?: number;
  completed?: boolean;
  feedback?: PushupFeedback;
  countMode?: PushupCountMode;
  /** Where the plan stands after this entry (absent on free sets). */
  nextLevel?: number;
  nextDay?: number;
  needsTest?: boolean;
  notes?: string;
  createdAt?: string;
  /** Set on a document created offline, until the queue replays it. */
  __offline?: boolean;
}

export type DrinkKind = 'water' | 'tea' | 'coffee' | 'isotonic' | 'juice' | 'milk' | 'other';

/** One drink — see lib/hydration.ts and the backend model. */
export interface WaterEntry {
  id: string;
  ownerId: string;
  /** Local day as YYYY-MM-DD. */
  date: string;
  at: string;
  amountMl: number;
  drink: DrinkKind;
  /** The daily goal at the moment of logging. */
  goalMl?: number;
  /** Set on a document created offline, until the queue replays it. */
  __offline?: boolean;
}

/** `UserProfile.hydration`. Without `goalMl` the athlete follows the suggested goal. */
export interface HydrationSettings {
  goalMl?: number;
  portionsMl?: number[];
}

/** Interval timer — see lib/intervals/ and the backend model. */
export type IntervalStepKind = 'work' | 'rest';

export interface IntervalStep {
  kind: IntervalStepKind;
  seconds: number;
  /** What to do in this step ("Pompki", "Sprint"); empty means just "Praca" / "Przerwa". */
  label?: string;
}

/** The shape every interval timer shares: warm-up → [steps × rounds] × sets → cool-down. */
export interface IntervalConfig {
  name: string;
  description?: string;
  warmupSec: number;
  /** One round. */
  steps: IntervalStep[];
  rounds: number;
  sets: number;
  /** Rest between sets (ignored with one set). */
  setRestSec: number;
  cooldownSec: number;
  /** Drop the trailing rest of a set's last round. */
  skipLastRest: boolean;
}

export interface IntervalTimer extends IntervalConfig {
  id: string;
  ownerId: string;
  /** Set when this document replaces one of the app's presets. */
  presetKey?: string;
  createdAt?: string;
  updatedAt?: string;
  __offline?: boolean;
}

export type IntervalEffort = 'easy' | 'ok' | 'hard';

/** What an interval session did — stored on its workout log (`WorkoutLog.interval`). */
export interface IntervalLogData {
  /** `preset:<key>` or `id:<timer id>` — groups the sessions of one timer. */
  timerKey?: string;
  timerId?: string;
  presetKey?: string;
  /** The timer as it was run. */
  config: IntervalConfig;
  plannedSec: number;
  /** Time run, pauses excluded. */
  elapsedSec: number;
  workSec: number;
  restSec: number;
  pausedSec?: number;
  workDone: number;
  workTotal: number;
  /** Every segment ran to the end. */
  completed: boolean;
  skipped?: number;
  /** One character per segment of the timeline (prepare excluded): `1` ran to its end. */
  doneMask?: string;
  effort?: IntervalEffort;
}

export type RunningCueTrigger = 'time' | 'distance';

export interface RunningCue {
  triggerType: RunningCueTrigger;
  /** Seconds of moving time (triggerType 'time') or metres covered (triggerType 'distance'). */
  value: number;
  audioUrl: string;
  label?: string;
}

export interface RunningProgram {
  id: string;
  name: string;
  targetDistanceKm: number;
  description?: string;
  isActive: boolean;
  cues: RunningCue[];
}

export interface TrainerRequest {
  id: string;
  athleteId: string;
  athleteName: string;
  trainerId: string;
  goal?: string;
  message?: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: string;
}

export interface BodyMeasurement {
  id: string;
  ownerId: string;
  date: string;
  weight: number;
  circumferences: {
    biceps?: number;
    chest?: number;
    waist?: number;
    hips?: number;
    thigh?: number;
    calf?: number;
    neck?: number;
  };
  photoURLs?: string[];
  sharedWithTrainer: boolean;
}

export interface Gym {
  id: string;
  name: string;
  address: string;
  location?: {
    lat: number;
    lng: number;
  };
  description?: string;
  amenities?: string[];
  rating?: number;
  ratingCount?: number;
  phoneNumber?: string;
  website?: string;
  cid?: string;
  /** Logo siłowni: ścieżka lokalna (`/upload-data/...`) albo adres zewnętrzny. */
  logoUrl?: string;
  photoUrls?: string[];
}

export interface Conversation {
  id: string;
  conversationId: string;
  participants: string[];
  trainerId: string;
  athleteId: string;
  trainerName: string;
  athleteName: string;
  lastMessage: {
    text: string;
    senderId: string;
    createdAt: string;
  } | null;
  updatedAt: string;
  unreadCount?: {
    [userId: string]: number;
  };
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  text: string;
  createdAt: string;
}

export type FrequencyType = 'daily' | 'specific_days' | 'every_x_days';

export interface HabitFrequency {
  type: FrequencyType;
  daysOfWeek?: number[]; // 0 = Sunday, 1 = Monday, etc.
  repeatEvery?: number; // For every_x_days
}

export interface Habit {
  id: string;
  ownerId: string;
  name: string;
  description?: string;
  icon?: string; // Emoji icon
  color?: string;
  frequency: HabitFrequency;
  duration?: number; // Optional goal in days
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface HabitLog {
  id: string;
  habitId: string;
  ownerId: string;
  date: string;
  completed: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ChallengeStatus = 'pending' | 'accepted' | 'declined' | 'completed' | 'cancelled' | 'expired';

export type ChallengeOutcome = 'target' | 'deadline' | 'forfeit';

export interface Challenge {
  id: string;
  challengerId: string;
  challengerName: string;
  challengerAvatarUrl?: string;
  challengedId: string;
  challengedName: string;
  challengedAvatarUrl?: string;
  targetKm: number;
  startDate?: string;
  endDate: string;
  status: ChallengeStatus;
  message?: string;
  challengerProgress: number;
  challengedProgress: number;
  challengerReachedAt?: string;
  challengedReachedAt?: string;
  /** The rival's progress is hidden until the challenge is settled. */
  hideProgress?: boolean;
  /** Set on a view while the rival's progress is hidden: their km are withheld (0). */
  opponentProgressHidden?: boolean;
  winnerId?: string;
  outcome?: ChallengeOutcome;
  completedAt?: string;
  rewardPoints?: number;
  createdAt: string;
  updatedAt: string;
}

