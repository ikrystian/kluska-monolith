'use client';

import { RowChevron } from '@/components/ui/pill';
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

export function ExerciseCardGrid({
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
      className="group flex h-full cursor-pointer flex-col overflow-hidden rounded-2xl bg-card"
      onClick={() => onClick?.(exercise)}
    >
      {/* Media */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted">
        <div className="absolute inset-0 transition-transform duration-300 group-hover:scale-105">
          <ExerciseThumb exercise={exercise} iconClassName="h-10 w-10" />
        </div>

        {typeMeta && (
          <span className="bg-card absolute left-2 top-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium">
            <typeMeta.icon className="h-2.5 w-2.5" />
            {typeMeta.short}
          </span>
        )}

        <div className="absolute right-1.5 top-1.5 flex flex-col gap-1">
          {onToggleFavorite && (
            <FavoriteButton
              active={isFavorite}
              onToggle={() => onToggleFavorite(exercise)}
              className="bg-card h-7 w-7 hover:bg-background/80"
              iconClassName="h-3.5 w-3.5"
            />
          )}
          <ExerciseActionsMenu
            exercise={exercise}
            canEdit={canEditThis}
            canDelete={canDeleteThis}
            showProgress={showProgress}
            onEdit={onEdit}
            onDelete={onDelete}
            onShowProgress={onShowProgress}
            triggerClassName="bg-card h-7 w-7 hover:bg-background/80"
          />
        </div>

        {ownerLabel && (
          <span className="absolute bottom-2 left-2 rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground">
            {ownerLabel}
          </span>
        )}
      </div>

      {/* Treść */}
      <div className="flex flex-1 flex-col gap-0.5 p-3">
        <h3 className="line-clamp-2 min-h-[2.5rem] text-sm font-semibold leading-snug">{getExerciseName(exercise)}</h3>
        <div className="flex items-center gap-1 text-xs text-muted-foreground">
          <p className="line-clamp-1 min-w-0 flex-1">
            {muscles.length ? muscles.map((name) => tv(name)).join(' · ') : t('Brak partii')}
          </p>
          {onClick && <RowChevron />}
        </div>
      </div>
    </motion.div>
  );
}
