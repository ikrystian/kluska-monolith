'use client';

import type { ReactNode } from 'react';
import { Edit, LineChart as ChartIcon, MoreVertical, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { Exercise } from '@/lib/types';

export interface ExerciseListRowOptions {
  /** Wariant ćwiczenia głównego — mniejszy, przerywany obrys jak w oknie wyboru w logu. */
  variant?: boolean;
  /** Wariant pasujący do wpisanego tekstu. */
  highlight?: boolean;
  /** Dodatek pod nazwą (np. przycisk "Pokaż warianty"). */
  toggle?: ReactNode;
}

interface ExerciseListRowProps extends ExerciseListRowOptions {
  exercise: Exercise;
  userId?: string;
  canEdit: boolean;
  canDelete: boolean;
  showProgress: boolean;
  allowNonOwnerEdit?: boolean;
  allowNonOwnerDelete?: boolean;
  onEdit: (exercise: Exercise) => void;
  onDelete: (exercise: Exercise) => void;
  onShowProgress: (exercise: Exercise) => void;
  onClick: (exercise: Exercise) => void;
}

/**
 * Zwarty wiersz ćwiczenia w bibliotece z tym samym wyglądem co okno wyboru
 * ćwiczenia w logu treningu. Akcje (postęp, edycja, usunięcie) są w menu "⋮".
 */
export function ExerciseListRow({
  exercise,
  variant = false,
  highlight = false,
  toggle,
  userId,
  canEdit,
  canDelete,
  showProgress,
  allowNonOwnerEdit = true,
  allowNonOwnerDelete = true,
  onEdit,
  onDelete,
  onShowProgress,
  onClick,
}: ExerciseListRowProps) {
  const isOwner = exercise.ownerId === userId;
  const canEditThis = canEdit && (isOwner || allowNonOwnerEdit);
  const canDeleteThis = canDelete && (isOwner || allowNonOwnerDelete);
  const showActions = canEditThis || canDeleteThis || showProgress;
  const muscles = exercise.mainMuscleGroups?.map(mg => mg.name).join(', ') || exercise.muscleGroup || 'Ogólnorozwojowe';

  return (
    <div
      onClick={() => onClick(exercise)}
      className={cn(
        'flex items-center justify-between gap-2 rounded-md border cursor-pointer hover:bg-secondary',
        variant ? 'p-2.5 border-dashed' : 'p-3',
      )}
    >
      <div className="min-w-0">
        <p
          className={cn(
            'truncate',
            variant ? 'text-sm' : 'font-semibold',
            highlight ? 'font-semibold text-primary' : variant && 'font-medium',
          )}
        >
          {exercise.name}
        </p>
        <p className="truncate text-sm text-muted-foreground">{muscles}</p>
        {toggle}
      </div>

      {showActions && (
        <div onClick={e => e.stopPropagation()} className="shrink-0">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Akcje">
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {showProgress && (
                <DropdownMenuItem onClick={() => onShowProgress(exercise)}>
                  <ChartIcon className="mr-2 h-4 w-4" />
                  <span>Zobacz Postęp</span>
                </DropdownMenuItem>
              )}
              {canEditThis && (
                <DropdownMenuItem onClick={() => onEdit(exercise)}>
                  <Edit className="mr-2 h-4 w-4" />
                  <span>Edytuj</span>
                </DropdownMenuItem>
              )}
              {canDeleteThis && (
                <DropdownMenuItem onClick={() => onDelete(exercise)}>
                  <Trash2 className="mr-2 h-4 w-4 text-destructive" />
                  <span className="text-destructive">Usuń</span>
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
    </div>
  );
}
