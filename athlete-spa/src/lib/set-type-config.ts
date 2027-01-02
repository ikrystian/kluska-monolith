import { SetType } from './types';
import { t } from '@/i18n';
import {
  Flame,
  Target,
  TrendingDown,
  Layers,
  AlertTriangle,
  type AppIcon
} from '@/components/icons';

export interface SetTypeConfig {
  type: SetType;
  name: string;
  shortName: string;
  description: string;
  icon: AppIcon;
  colorClass: string;
  bgColorClass: string;
  borderColorClass: string;
}

export const SET_TYPE_CONFIG: Record<SetType, SetTypeConfig> = {
  [SetType.WarmUpSet]: {
    type: SetType.WarmUpSet,
    name: t('Seria rozgrzewkowa'),
    shortName: t('Rozgrzewka'),
    description: t('Lekka seria przygotowująca mięśnie i stawy do wysiłku. Używaj 40-60% docelowego ciężaru.'),
    icon: Flame,
    colorClass: 'text-food',
    bgColorClass: 'bg-food/20',
    borderColorClass: 'border-food/30',
  },
  [SetType.WorkingSet]: {
    type: SetType.WorkingSet,
    name: t('Seria robocza'),
    shortName: t('Robocza'),
    description: t('Główna seria treningowa z docelowym obciążeniem. Tu budujesz siłę i masę mięśniową.'),
    icon: Target,
    colorClass: 'text-run',
    bgColorClass: 'bg-run/20',
    borderColorClass: 'border-run/30',
  },
  [SetType.BackOffSet]: {
    type: SetType.BackOffSet,
    name: t('Seria back-off'),
    shortName: t('Back-off'),
    description: t('Seria z obniżonym ciężarem po seriach roboczych. Pozwala na dodatkową objętość bez nadmiernego zmęczenia.'),
    icon: TrendingDown,
    colorClass: 'text-social',
    bgColorClass: 'bg-social/20',
    borderColorClass: 'border-social/30',
  },
  [SetType.DropSet]: {
    type: SetType.DropSet,
    name: t('Drop set'),
    shortName: t('Drop'),
    description: t('Seria z progresywnym obniżaniem ciężaru bez przerwy. Intensywna technika na pompę mięśniową.'),
    icon: Layers,
    colorClass: 'text-primary',
    bgColorClass: 'bg-primary/20',
    borderColorClass: 'border-primary/30',
  },
  [SetType.FailureSet]: {
    type: SetType.FailureSet,
    name: t('Seria do odmowy'),
    shortName: t('Do odmowy'),
    description: t('Seria wykonywana do momentu niemożności wykonania kolejnego powtórzenia. Maksymalna intensywność.'),
    icon: AlertTriangle,
    colorClass: 'text-destructive',
    bgColorClass: 'bg-destructive/20',
    borderColorClass: 'border-destructive/30',
  },
};

// Helper function to get config for a set type
export function getSetTypeConfig(type: SetType): SetTypeConfig {
  return SET_TYPE_CONFIG[type] || SET_TYPE_CONFIG[SetType.WorkingSet];
}

// Get all set types as array for iteration
export function getAllSetTypes(): SetTypeConfig[] {
  return Object.values(SET_TYPE_CONFIG);
}

// Exercise type configuration
export type ExerciseType = 'weight' | 'reps' | 'duration';

export interface ExerciseTypeConfig {
  type: ExerciseType;
  name: string;
  description: string;
  icon: AppIcon;
  fields: ('weight' | 'reps' | 'duration')[];
  unit: string;
}

import { Dumbbell, Repeat, Timer } from '@/components/icons';

export const EXERCISE_TYPE_CONFIG: Record<ExerciseType, ExerciseTypeConfig> = {
  weight: {
    type: 'weight',
    name: t('Na ciężar'),
    description: t('Ćwiczenie z obciążeniem zewnętrznym (sztanga, hantle, maszyna)'),
    icon: Dumbbell,
    fields: ['weight', 'reps'],
    unit: 'kg',
  },
  reps: {
    type: 'reps',
    name: t('Na powtórzenia'),
    description: t('Ćwiczenie z masą własnego ciała (pompki, podciąganie, dipy)'),
    icon: Repeat,
    fields: ['reps'],
    unit: t('powt.'),
  },
  duration: {
    type: 'duration',
    name: t('Na czas'),
    description: t('Ćwiczenie mierzone czasem (plank, izometria, cardio)'),
    icon: Timer,
    fields: ['duration'],
    unit: t('sek.'),
  },
};

export function getExerciseTypeConfig(type: ExerciseType): ExerciseTypeConfig {
  return EXERCISE_TYPE_CONFIG[type] || EXERCISE_TYPE_CONFIG.weight;
}

export function getAllExerciseTypes(): ExerciseTypeConfig[] {
  return Object.values(EXERCISE_TYPE_CONFIG);
}