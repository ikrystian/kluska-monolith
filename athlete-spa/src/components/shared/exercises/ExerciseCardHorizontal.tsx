'use client';

import { RowChevron } from '@/components/ui/pill';
import { Badge } from '@/components/ui/badge';
import { motion, springPress } from '@/components/motion';
import { ExerciseCardProps } from './types';
import { t, tv } from '@/i18n';
import { getExerciseName } from '@/lib/exercise-localization';
import {
  ExerciseActionsMenu,
  ExerciseThumb,
  FavoriteButton,
  exerciseTypeMeta,
  getMainMuscleNames,
  getOwnerLabel,
} from './ExerciseCardParts';

export function ExerciseCardHorizontal({
  exercise,
  userId,
  canEdit,
  canDelete,
  showProgress,
  showOwnerBadge,
  allowNonOwnerEdit = true,
  allowNonOwnerDelete = true,
  onEdit,
  onDelete,
  onShowProgress,
  onClick,
  isFavorite = false,
  onToggleFavorite,
}: ExerciseCardProps) {
  const isOwner = exercise.ownerId === userId;
  const canEditThis = canEdit && (isOwner || allowNonOwnerEdit);
  const canDeleteThis = canDelete && (isOwner || allowNonOwnerDelete);
  const muscles = getMainMuscleNames(exercise);
  const typeMeta = exercise.type ? exerciseTypeMeta[exercise.type] : null;
  const ownerLabel = getOwnerLabel(exercise, userId, showOwnerBadge);

  return (
    <motion.div
      whileTap={{ scale: 0.98 }}
      transition={springPress}
      className="group flex h-[7.625rem] cursor-pointer overflow-hidden items-center gap-3 rounded-2xl bg-card p-2 pr-1 transition-colors active:bg-secondary"
      onClick={() => onClick?.(exercise)}
    >
      {/* Miniatura */}
      <div className="relative aspect-square h-full flex-shrink-0 overflow-hidden rounded-xl bg-muted">
        <ExerciseThumb exercise={exercise} iconClassName="h-6 w-6" />
      </div>

      {/* Treść */}
      <div className="min-w-0 flex-1 py-1">
        <h3 className="line-clamp-2 break-words text-sm font-semibold leading-snug">{getExerciseName(exercise)}</h3>
        <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
          {muscles.length ? muscles.map((name) => tv(name)).join(' · ') : t('Brak partii')}
        </p>
        <div className="mt-1.5 flex items-center gap-1.5">
          {typeMeta && (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-foreground">
              <typeMeta.icon className="h-2.5 w-2.5" />
              {typeMeta.short}
            </span>
          )}
          {ownerLabel && (
            <Badge variant="outline" className="h-[18px] px-1.5 text-[11px] font-medium">
              {ownerLabel}
            </Badge>
          )}
          {onClick && <RowChevron className="ml-auto" />}
        </div>
      </div>

      {/* Akcje */}
      <div className="flex flex-shrink-0 items-center">
        {onToggleFavorite && <FavoriteButton active={isFavorite} onToggle={() => onToggleFavorite(exercise)} />}
        <ExerciseActionsMenu
          exercise={exercise}
          canEdit={canEditThis}
          canDelete={canDeleteThis}
          showProgress={showProgress}
          onEdit={onEdit}
          onDelete={onDelete}
          onShowProgress={onShowProgress}
        />
      </div>
    </motion.div>
  );
}
