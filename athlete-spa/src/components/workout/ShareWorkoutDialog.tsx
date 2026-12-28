'use client';

import { useCallback } from 'react';
import { ShareStoryDialog } from '@/components/shared/ShareStoryDialog';
import { renderWorkoutShareImage, type WorkoutShareData } from '@/lib/workout-share-image';
import { t } from '@/i18n';

interface ShareWorkoutDialogProps {
  open: boolean;
  onClose: () => void;
  /** Resolved URL of the workout photo that becomes the story's background. */
  photoUrl: string;
  workout: WorkoutShareData;
}

export function ShareWorkoutDialog({ open, onClose, photoUrl, workout }: ShareWorkoutDialogProps) {
  const render = useCallback(() => renderWorkoutShareImage(photoUrl, workout), [photoUrl, workout]);
  return (
    <ShareStoryDialog
      open={open}
      onClose={onClose}
      description={t('Zdjęcie z treningu w ramce aplikacji, ze statystykami na wierzchu.')}
      name={workout.workoutName}
      render={render}
    />
  );
}
