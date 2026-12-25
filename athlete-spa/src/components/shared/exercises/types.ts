// Types for the shared ExercisesListView component
import type { ReactNode } from 'react';
import { Exercise, MuscleGroup, MuscleGroupName, WorkoutLog } from '@/lib/types';
import type { ExerciseLibraryFilters, ExerciseSort } from '@/hooks/useExerciseLibrary';
import { t } from '@/i18n';

export type ExercisesRole = 'athlete' | 'trainer' | 'admin';

export interface ExercisesListViewProps {
  /** Role determines permissions and display options */
  role: ExercisesRole;

  /** Whether user can create new exercises (default: based on role) */
  canCreate?: boolean;

  /** Whether user can edit exercises (default: based on role) */
  canEdit?: boolean;

  /** Whether user can delete exercises (default: based on role) */
  canDelete?: boolean;

  /** Show progress charts - athlete feature (default: true for athlete) */
  showProgress?: boolean;

  /** Show owner badges - admin feature (default: true for admin) */
  showOwnerBadge?: boolean;

  /** Show bulk delete button - admin feature (default: false) */
  showBulkDelete?: boolean;

  /** Group variants under main exercises with "Pokaż warianty" toggle (default: false) */
  groupVariants?: boolean;

  /** Custom title */
  title?: string;

  /** Custom empty state message */
  emptyMessage?: string;
}

export interface ExerciseCardProps {
  exercise: Exercise;
  userId?: string;
  canEdit: boolean;
  canDelete: boolean;
  showProgress: boolean;
  showOwnerBadge: boolean;
  allowNonOwnerEdit?: boolean;
  allowNonOwnerDelete?: boolean;
  onEdit: (exercise: Exercise) => void;
  onDelete: (exercise: Exercise) => void;
  onShowProgress: (exercise: Exercise) => void;
  onClick?: (exercise: Exercise) => void;
  /** Pokazuje gwiazdkę ulubionych, gdy podane */
  isFavorite?: boolean;
  onToggleFavorite?: (exercise: Exercise) => void;
}

export interface ExerciseFormProps {
  exercise: Exercise | null;
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: ExerciseFormData) => Promise<void>;
  isSubmitting: boolean;
  muscleGroupOptions: { label: string; value: string }[];
}

export interface ExerciseFormData {
  name: string;
  mainMuscleGroups: string[];
  secondaryMuscleGroups?: string[];
  instructions?: string;
  mediaUrl?: string;
  type?: 'weight' | 'duration' | 'reps';
  description?: string;
}

export interface ExerciseFiltersProps {
  filters: ExerciseLibraryFilters;
  onChange: (filters: ExerciseLibraryFilters) => void;
  muscleGroupOptions: { label: string; value: string }[];
  /** Liczba wyników dla bieżących filtrów (pokazywana w pasku szukania i na przycisku arkusza). */
  resultCount?: number;
  /** Pokazuje liczbę wyników w placeholderze; plakietka w polu zostaje wtedy tylko przy wpisanej frazie. */
  countInPlaceholder?: boolean;
  /** Aktywne sortowanie listy (opcjonalne — gdy podane, w pasku pojawia się chip sortowania). */
  sort?: ExerciseSort;
  onSortChange?: (sort: ExerciseSort) => void;
  /** Dodatkowy element po prawej stronie pola wyszukiwania (np. przełącznik lista/siatka). */
  trailing?: ReactNode;
}

export interface ProgressDialogProps {
  exercise: Exercise | null;
  userId: string | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

// Default configurations by role
export const roleDefaults: Record<ExercisesRole, Partial<ExercisesListViewProps>> = {
  athlete: {
    canCreate: true,
    canEdit: true,  // Only own exercises
    canDelete: true, // Only own exercises
    showProgress: true,
    showOwnerBadge: false,
    title: t('Biblioteka Ćwiczeń'),
    emptyMessage: t('Nie znaleziono żadnych ćwiczeń. Dodaj swoje pierwsze ćwiczenie, aby zacząć.'),
  },
  trainer: {
    canCreate: true,
    canEdit: true,
    canDelete: true,
    showProgress: false,
    showOwnerBadge: false,
    title: t('Biblioteka Ćwiczeń'),
    emptyMessage: t('Nie znaleziono żadnych ćwiczeń. Dodaj swoje pierwsze ćwiczenie, aby zacząć.'),
  },
  admin: {
    canCreate: true,
    canEdit: true,
    canDelete: true,
    showProgress: false,
    showOwnerBadge: true,
    showBulkDelete: true,
    title: t('Wszystkie Ćwiczenia'),
    emptyMessage: t('Brak ćwiczeń spełniających kryteria.'),
  },
};