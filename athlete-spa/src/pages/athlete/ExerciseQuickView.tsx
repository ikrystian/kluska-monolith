import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Dumbbell, Plus } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { SETUP_GROUPS } from '@/components/shared/exercises/setup';
import { SectionHeader, ScreenTitle } from '@/components/ui/section';
import { NotFound, ScreenLoadError } from '@/components/ui/states';
import { useActiveWorkout } from '@/hooks/useActiveWorkout';
import { resolveMediaUrl } from '@/lib/api-client';
import { isOfflineVideoUrl } from '@/lib/offline-media';
import { useDoc } from '@/lib/db-hooks';
import { haptic } from '@/lib/haptics';
import type { Exercise } from '@/lib/types';
import { t, tv } from '@/i18n';
import { getExerciseInstructions, getExerciseName } from '@/lib/exercise-localization';

const isVideoFileUrl = (url: string | undefined) =>
  !!url && (isOfflineVideoUrl(url) || /\.(mp4|webm)(\?|#|$)/i.test(url));

/**
 * Ekran otwierany z kodu QR na maszynie. Trening trwa → ćwiczenie trafia od razu
 * do niego. Brak treningu → podgląd z propozycją rozpoczęcia nowego.
 */
export default function ExerciseQuickViewPage() {
  const { exerciseId } = useParams<{ exerciseId: string }>();
  const navigate = useNavigate();
  const { activeWorkout, isLoading: isLoadingWorkout } = useActiveWorkout();
  const { data: exercise, isLoading: isLoadingExercise, error, refetch } = useDoc<Exercise>('exercises', exerciseId ?? null);

  useEffect(() => {
    if (isLoadingWorkout || !activeWorkout || !exercise) return;
    haptic('tap');
    navigate(`/athlete/log?logId=${activeWorkout.id}&addExercise=${exercise.id}`, { replace: true });
  }, [activeWorkout, exercise, isLoadingWorkout, navigate]);

  if (isLoadingExercise || isLoadingWorkout) {
    return (
      <div className="page space-y-6">
        <Skeleton className="aspect-[4/3] w-full rounded-2xl" />
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="h-24 w-full rounded-2xl" />
      </div>
    );
  }

  if (error && !exercise) return <ScreenLoadError onRetry={refetch} />;

  if (!exercise) {
    return (
      <NotFound
        icon={Dumbbell}
        title={t('Nie znaleziono tego ćwiczenia')}
        backTo="/athlete/exercises"
        backLabel={t('Biblioteka ćwiczeń')}
      />
    );
  }

  // Animacja z importu openGym ma pierwszeństwo przed obrazkiem, tak jak w ExerciseDetailDialog.
  const animationUrl = exercise.setup?.find(s => s.group === SETUP_GROUPS.animation)?.value;
  const mediaUrl = resolveMediaUrl(animationUrl || exercise.mediaUrl || exercise.image);
  const isVideo = isVideoFileUrl(mediaUrl);
  const displayName = getExerciseName(exercise);
  const steps = getExerciseInstructions(exercise);

  return (
    <div className="page space-y-6">
      <div data-tour="exercise-media" className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-secondary">
        {mediaUrl &&
          (isVideo ? (
            <video src={mediaUrl} className="h-full w-full object-contain" autoPlay loop muted playsInline controls />
          ) : (
            <img src={mediaUrl} alt={displayName} className="h-full w-full object-contain" />
          ))}
      </div>

      <div data-tour="exercise-title" className="space-y-3">
        <p className="eyebrow">{t('Ćwiczenie z maszyny')}</p>
        <ScreenTitle as="h1">{displayName}</ScreenTitle>
        <div className="flex flex-wrap gap-2">
          {exercise.mainMuscleGroups?.map(mg => (
            <Badge key={mg.name} variant="default">
              {tv(mg.name)}
            </Badge>
          ))}
        </div>
      </div>

      <div data-tour="exercise-actions" className="space-y-3">
        {!activeWorkout && (
          <Button
            size="lg"
            className="w-full gap-2"
            onClick={() => navigate(`/athlete/log?addExercise=${exercise.id}`)}
          >
            <Plus className="h-4 w-4" />
            {t('Rozpocznij trening z tym ćwiczeniem')}
          </Button>
        )}
        <Button
          size="lg"
          variant="outline"
          className="w-full"
          onClick={() => navigate('/athlete/exercises')}
        >
          {t('Więcej w bibliotece')}
        </Button>
      </div>

      {steps && (
        <section data-tour="exercise-steps">
          <SectionHeader title={t('Instrukcje')} />
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{steps}</p>
        </section>
      )}
    </div>
  );
}
