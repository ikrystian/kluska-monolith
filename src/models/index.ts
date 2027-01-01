// Export all Mongoose models
export * from './User';
export * from './Article';
export * from './ArticleCategory';
export * from './Exercise';
export * from './WorkoutLog';
export * from './WorkoutPlan';
export * from './Conversation';
export * from './Message';
export * from './BodyMeasurement';
export * from './RunningSession';
export * from './RunningProgram';
export * from './CyclingSession';
export * from './PushupSession';
export * from './IntervalTimer';
export * from './WaterEntry';
export * from './ConsentRecord';
export * from './FeedbackReport';
export * from './Goal';
export * from './MuscleGroup';
export * from './Gym';
export * from './Meal';
export * from './NutritionGoal';
export * from './PlannedWorkout';
export * from './TrainerRequest';
export * from './TrainerReview';
export * from './Achievement';
export * from './Workout';
export * from './PersonalRecord';
export * from './SocialProfile';
export * from './SocialPost';
export * from './SocialStatus';
export * from './SocialLike';
export * from './Friendship';
export * from './CustomProduct';
export * from './FoodDiaryEntry';
export * from './DietPlan';
export * from './SavedMeal';
export * from './TrainingSession';
// Gamification models
export * from './GamificationProfile';
export * from './Reward';
export * from './AchievementBadge';
export * from './AchievementTrack';
export * from './Notification';
// Habits models
export * from './Habit';
export * from './HabitLog';
// Shopping list
export * from './ShoppingItem';
// Survey models
export * from './Survey';
export * from './SurveyResponse';
// Strava models
export * from './StravaActivity';
// Spotify models
export * from './SpotifyAccount';
// Push notification models
export * from './PushSubscription';
// Challenge models
export * from './Challenge';
// Virtual pet models
export * from './Pet';
export * from './PetProfile';
// Global app settings
export * from './AppSettings';
// Admin-defined content on the athlete's home screen
export * from './DashboardPromo';
// Announcements of new features ("Nowości")
export * from './ProductUpdate';
// Ads shown in the athlete app's ad slots
export * from './Ad';
// Trail of changes made in the admin panel
export * from './AuditLog';
// Health sync models (never in the /api/db modelMap; reachable only via /api/health/*)
export * from './HealthProfile';
export * from './HealthConnection';
export * from './HealthDailyMetric';
export * from './HealthBodySample';
export * from './HealthSleepSession';
export * from './HealthWorkout';
export * from './HealthConsentEvent';
export * from './HealthGrantLedger';

// Export enums from types (no conflicts)
export { MuscleGroupName, TrainingLevel, SetType } from './types/enums';

// Export frontend types with explicit names to avoid conflicts with Mongoose models
// These are the types used in the frontend, while I* interfaces are for Mongoose
export type {
  // Exercise types
  MuscleGroup as MuscleGroupType,
  Exercise as ExerciseType,
  WorkoutSet,
  ExerciseSeries,
  // Workout types
  Workout as WorkoutType,
  DayPlan,
  TrainingWeek,
  TrainingStage,
  TrainingPlan,
  WorkoutExerciseLog,
  PersonalRecord as PersonalRecordType,
  WorkoutLog as WorkoutLogType,
  WorkoutDayExercise,
  WorkoutDay,
  WorkoutPlan as WorkoutPlanType,
  PlannedWorkout as PlannedWorkoutType,
  AiWorkoutPlan,
  // User types
  UserProfile,
  AthleteProfile,
  // Nutrition types
  FoodItem,
  MealType,
  Meal as MealFrontendType,
  LoggedMeal,
  DietPlan as DietPlanType,
  // Social types
  SocialProfile as SocialProfileType,
  SocialPost as SocialPostType,
  PublicProfileData,
  // Common types
  Article as ArticleType,
  ArticleCategory as ArticleCategoryType,
  Goal as GoalType,
  Achievement as AchievementType,
  RunningSession as RunningSessionType,
  TrainerRequest as TrainerRequestType,
  BodyMeasurement as BodyMeasurementType,
  Gym as GymType,
  Conversation as ConversationType,
  Message as MessageType,
  Habit as HabitType,
  HabitLog as HabitLogType,
  Challenge as ChallengeType,
} from './types';
