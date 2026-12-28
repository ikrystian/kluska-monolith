// Workout-related types
import { TrainingLevel } from './enums';
import { Exercise, ExerciseSeries } from './exercise';

export interface Workout {
  id: string;
  name: string;
  imageUrl?: string;
  level: TrainingLevel;
  durationMinutes: number;
  exerciseSeries: ExerciseSeries[];
  ownerId?: string;
  description?: string;
  sourceWorkoutId?: string; // Track the original workout when copied
  /** @deprecated Challenge jest oznaczany na poziomie planu (`TrainingPlan.isChallenge`). Zostaje tylko do odczytu starych planów. */
  isChallenge?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type DayPlan = Workout | 'Rest Day';

/** Położenie dnia w planie: etap, tydzień i dzień tygodnia (indeksy od 0). */
export interface PlanDayRef {
  planId: string;
  stage: number;
  week: number;
  day: number;
}

export interface TrainingWeek {
  days: [DayPlan, DayPlan, DayPlan, DayPlan, DayPlan, DayPlan, DayPlan];
}

export interface TrainingStage {
  name: string;
  weeks: TrainingWeek[];
}

export interface TrainingPlan {
  id: string;
  name: string;
  level: TrainingLevel;
  description?: string;
  imageUrl?: string;
  /** Cały plan jest challenge — każdy dzień treningowy liczy się do postępu. Brak wartości = stary plan. */
  isChallenge?: boolean;
  stages: TrainingStage[];
  trainerId?: string;
  assignedAthleteIds?: string[];
  /** Plan publiczny: jeden etap z jednym tygodniem, dostępny dla wszystkich sportowców. */
  isPublic?: boolean;
  /** Kopia sportowca zrobiona z planu publicznego lub przypisanego przez trenera — id oryginału. */
  sourcePlanId?: string;
  /** ID trenera, gdy jest to osobista kopia planu przypisanego przez trenera. */
  assignedFromTrainerId?: string;
  /** Data rozpoczęcia kopii planu publicznego. */
  startedAt?: string;
  /** Aktywna kopia planu publicznego. */
  isActive?: boolean;
  /** Data zakończenia/przeniesienia planu do archiwum. */
  completedAt?: string;
  /** Kolejność dni: `dayOrder[i]` = indeks dnia oryginału na pozycji `i`. */
  dayOrder?: number[];
  updatedAt?: string;
}

/** Same structure as ExerciseSeries; older logs may carry the id next to the exercise snapshot. */
export type WorkoutExerciseLog = ExerciseSeries & { exerciseId?: string };

export interface PersonalRecord {
  id: string;
  athleteId: string;
  exerciseId: string;
  exerciseName: string;
  type: 'max_weight' | 'max_reps' | 'max_duration';
  value: number;
  reps?: number;
  achievedAt: string;
  workoutLogId: string;
}

export interface WorkoutLog {
  id: string;
  endTime: string;
  workoutName: string;
  duration?: number;
  exercises: WorkoutExerciseLog[];
  photoURL?: string;
  /** Gym the workout was done at, detected from the athlete's position when it finished. */
  gymId?: string;
  gymName?: string;
  athleteId: string;
  /** `cancelled` — closed by the server without a single set done. */
  status?: 'in-progress' | 'completed' | 'cancelled';
  startTime?: string;
  /** How long it may run, once the athlete chose to go on past the limit (lib/workout-time-limit). */
  autoFinishAt?: string;
  /** Closed by the server: it ran past the limit with nobody in the app. */
  autoFinished?: boolean;
  feedback?: string;
  /** AI coach summary, generated once on demand and reused afterwards. */
  aiSummary?: string;
  newRecords?: PersonalRecord[];
  /** Nagrody przyznane przez serwer przy zakończeniu treningu. */
  rewards?: import('@/hooks/useRewards').RewardSummary;
  sourceWorkoutId?: string; // Track the original workout template used
  /** Dzień planu, z którego zaczęto trening. */
  planDay?: PlanDayRef;
  /** `quick` — dzień planu oznaczony jako wykonany bez prowadzenia sesji. */
  entryType?: 'session' | 'quick';
  /** Sesja stopera interwałowego (wtedy `exercises` jest puste). */
  interval?: import('./common').IntervalLogData;
}

export interface WorkoutDayExercise {
  exerciseId: string;
  sets: {
    reps?: number;
    weight?: number;
    duration?: number;
    completed?: boolean;
  }[];
  duration?: number;
}

export interface WorkoutDay {
  dayName: string;
  exercises: WorkoutDayExercise[];
}

export interface WorkoutPlan {
  id: string;
  name: string;
  description: string;
  trainerId: string;
  assignedAthleteIds: string[];
  workoutDays: WorkoutDay[];
}

export interface PlannedWorkout {
  id: string;
  date: string;
  workoutName: string;
  exercises: {
    name: string;
    sets?: string;
    reps?: string;
    rest?: string;
    duration?: string;
  }[];
  ownerId: string;
}

export interface AiWorkoutPlan {
  id: string;
  planName: string;
  description: string;
  workoutDays: {
    day: string;
    name: string;
    exercises: {
      name: string;
      sets: string;
      reps: string;
      rest: string;
    }[];
  }[];
}
