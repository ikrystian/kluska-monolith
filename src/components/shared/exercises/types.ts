// Types for the shared ExercisesListView component
import { Exercise, MuscleGroup, MuscleGroupName, WorkoutLog } from '@/lib/types';
import type { ExerciseLibraryFilters, ExerciseNonVariantFacets, ExerciseSort } from '@/hooks/useExerciseLibrary';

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

  /** Show the "Importuj ćwiczenia" button - admin feature (default: false) */
  showImport?: boolean;

  /** Show the sort selector (name / recently edited) - admin feature (default: false) */
  showSort?: boolean;

  /** Show the "Najczęściej w treningach" sort option - admin feature (default: false) */
  showUsageSort?: boolean;

  /** Show workout usage count badge on exercise cards - admin feature (default: false) */
  showUsageCount?: boolean;

  /** Show non-variant counts in summary and filter badges - admin feature (default: false) */
  showNonVariantCounts?: boolean;

  /** Show the "Niekompletne" / "Kompletne" / "Tylko opublikowane" filter chips - admin feature (default: false) */
  showStatusFilters?: boolean;

  /** Show the QR code for the public exercise page in the details - admin feature (default: false) */
  showQr?: boolean;

  /** Ćwiczenia główne z rozwijanymi wariantami, jak w oknie wyboru ćwiczenia w logu (default: false) */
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
  showUsageCount?: boolean;
  showZeroUsage?: boolean;
  allowNonOwnerEdit?: boolean;
  allowNonOwnerDelete?: boolean;
  onEdit: (exercise: Exercise) => void;
  onDelete: (exercise: Exercise) => void;
  onShowProgress: (exercise: Exercise) => void;
  onClick?: (exercise: Exercise) => void;
  /** Odznaka publikacji i akcja „Opublikuj / Cofnij publikację” (panel admina). */
  onTogglePublished?: (exercise: Exercise) => void;
  /** Odznaka i szybki przycisk „Oznacz jako kompletne” (panel admina). */
  onToggleCompleted?: (exercise: Exercise) => void;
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
  /** Wartości zapisywane w `setup` (grupy "Część ciała", "Sprzęt", "Kategoria", "Animacja") */
  bodyPart?: string;
  equipment?: string;
  category?: string;
  /** URL animacji (MP4/WebM/GIF) */
  animationUrl?: string;
  type?: 'weight' | 'duration' | 'reps';
  description?: string;
  /** ID ćwiczenia głównego, gdy to ćwiczenie jest wariantem (`null` = ćwiczenie główne). */
  variantOf?: string | null;
  /** Widoczne dla użytkowników w API (ustawia tylko admin). */
  published?: boolean;
  /** Sprawdzone przez admina (ustawia tylko admin). */
  completed?: boolean;
  /** Docelowe ID wariantów przypisanych do tego ćwiczenia głównego. */
  variantIds?: string[];
  /** Początkowe ID wariantów przed edycją (do zapisu samej różnicy). */
  initialVariantIds?: string[];
}

export interface ExerciseFiltersProps {
  filters: ExerciseLibraryFilters;
  onChange: (filters: ExerciseLibraryFilters) => void;
  muscleGroupOptions: { label: string; value: string }[];
  resultCount?: number;
  nonVariantCount?: number;
  nonVariantFacets?: ExerciseNonVariantFacets;
  sort?: ExerciseSort;
  onSortChange?: (sort: ExerciseSort) => void;
  showUsageSort?: boolean;
  /** Chipy „Niekompletne”, „Kompletne” i „Tylko opublikowane” (panel admina). */
  showStatusFilters?: boolean;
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
    title: 'Biblioteka Ćwiczeń',
    emptyMessage: 'Nie znaleziono żadnych ćwiczeń. Dodaj swoje pierwsze ćwiczenie, aby zacząć.',
  },
  trainer: {
    canCreate: true,
    canEdit: true,
    canDelete: true,
    showProgress: false,
    showOwnerBadge: false,
    title: 'Biblioteka Ćwiczeń',
    emptyMessage: 'Nie znaleziono żadnych ćwiczeń. Dodaj swoje pierwsze ćwiczenie, aby zacząć.',
  },
  admin: {
    canCreate: true,
    canEdit: true,
    canDelete: true,
    showProgress: false,
    showOwnerBadge: true,
    showBulkDelete: true,
    showImport: true,
    showSort: true,
    showUsageSort: true,
    showUsageCount: true,
    showNonVariantCounts: true,
    showStatusFilters: true,
    showQr: true,
    title: 'Wszystkie Ćwiczenia',
    emptyMessage: 'Brak ćwiczeń spełniających kryteria.',
  },
};