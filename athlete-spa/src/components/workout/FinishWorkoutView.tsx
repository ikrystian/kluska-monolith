import { useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { Camera, Check, Image as ImageIcon, Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { PhotoBackdrop } from '@/components/ui/photo-banner';
import { SectionHeader } from '@/components/ui/section';
import { StatRow } from '@/components/ui/stat';
import { ImageCropDialog, STORY_ASPECT } from '@/components/shared/ImageCropDialog';
import { gymPhotoForName } from '@/lib/photos';
import { plural, setsLabel } from '@/lib/plural';
import { describeSet } from '@/lib/set-actions';
import type { ExerciseType } from '@/lib/set-type-config';
import type { WorkoutSet } from '@/lib/types';
import { cn } from '@/lib/utils';
import { localeTag, t, tc } from '@/i18n';

type FinishedSet = Pick<WorkoutSet, 'completed'> & { reps?: number; weight?: number; duration?: number };

export interface FinishedExercise {
  name: string;
  type: ExerciseType;
  sets: FinishedSet[];
}

interface FinishWorkoutViewProps {
  workoutName: string;
  minutes: number;
  exercises: FinishedExercise[];
  /** Which gym it was, when it is known. */
  gym?: ReactNode;
  photoPreview: string | null;
  /** The cropped photo, or null when it is taken off. */
  onPhotoChange: (photo: File | null) => void;
  isSaving: boolean;
  onSave: () => void;
  onBack: () => void;
  onDiscard: () => void;
}

const completedSets = (exercise: FinishedExercise) => exercise.sets.filter(set => set.completed);

/** The exercise's best completed set: the heaviest, then the longest. */
function bestSet(exercise: FinishedExercise): string {
  const rank = (set: FinishedSet) =>
    exercise.type === 'duration'
      ? [Number(set.duration) || 0, 0]
      : [exercise.type === 'weight' ? Number(set.weight) || 0 : 0, Number(set.reps) || 0];
  const [best] = completedSets(exercise).sort((a, b) => {
    const [a1, a2] = rank(a);
    const [b1, b2] = rank(b);
    return b1 - a1 || b2 - a2;
  });
  return best ? describeSet(best, exercise.type, t('powt.')) : '';
}

/** The end of a session: what was done, an optional photo, then save, go back or discard. */
export function FinishWorkoutView({
  workoutName,
  minutes,
  exercises,
  gym,
  photoPreview,
  onPhotoChange,
  isSaving,
  onSave,
  onBack,
  onDiscard,
}: FinishWorkoutViewProps) {
  // Picked file waiting for the 9:16 crop; it becomes the cover once the crop is confirmed.
  const [photoToCrop, setPhotoToCrop] = useState<File | null>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const total = exercises.reduce((sum, exercise) => sum + exercise.sets.length, 0);
  const done = exercises.reduce((sum, exercise) => sum + completedSets(exercise).length, 0);
  const volume = exercises.reduce(
    (sum, exercise) => sum + completedSets(exercise).reduce((acc, set) => acc + (Number(set.reps) || 0) * (Number(set.weight) || 0), 0),
    0
  );

  const handlePick = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) setPhotoToCrop(file);
    // Reset so picking / shooting the same file again still fires onChange.
    event.target.value = '';
  };

  return (
    // The cover runs to the screen's edges: past the page margin and under the status bar.
    <div className="-mx-2 -mt-[env(safe-area-inset-top)] flex h-[calc(100%+env(safe-area-inset-top))] flex-col">
      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto">
        <section
          className={cn(
            'on-photo relative isolate flex flex-col justify-end overflow-hidden bg-neutral-900 px-4 pb-5 pt-[calc(4rem+env(safe-area-inset-top))]',
            photoPreview ? 'min-h-[min(60svh,32rem)]' : 'min-h-[min(38svh,20rem)]'
          )}
        >
          <PhotoBackdrop key={photoPreview ?? 'default'} src={photoPreview ?? gymPhotoForName(workoutName)} eager />
          {photoPreview && (
            <button
              type="button"
              onClick={() => onPhotoChange(null)}
              disabled={isSaving}
              aria-label={t('Usuń zdjęcie')}
              className="press absolute right-3 top-[calc(0.75rem+env(safe-area-inset-top))] grid h-11 w-11 place-items-center rounded-full bg-black/55 text-white disabled:opacity-40"
            >
              <X className="h-5 w-5" />
            </button>
          )}
          <p className="eyebrow">{done > 0 ? t('Dobra robota!') : t('Podsumowanie')}</p>
          {/* The padding keeps the accents of capitals inside the clamp's clipping box. */}
          <h1 className="font-poster line-clamp-3 break-words pt-2 text-[3.25rem]">{workoutName}</h1>
          <p className="font-deck mt-2 text-[1.125rem] leading-snug text-foreground/85">
            {done === 0
              ? t('Żadna seria nie jest odhaczona.')
              : done === total
                ? t('Wszystkie serie odhaczone.')
                : t('Nieodhaczone serie: {count}.', { count: total - done })}
          </p>
        </section>

        <div className="space-y-5 px-4 pb-6">
          <StatRow
            className="border-t-0"
            items={[
              { label: t('Czas'), value: minutes, unit: 'min' },
              { label: t('Serie'), value: `${done}/${total}` },
              { label: t('Objętość'), value: Math.round(volume).toLocaleString(localeTag()), unit: 'kg' },
            ]}
          />

          {gym}

          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" className="px-3" disabled={isSaving} onClick={() => cameraInputRef.current?.click()}>
              <Camera /> {photoPreview ? t('Zrób nowe') : t('Zrób zdjęcie')}
            </Button>
            <Button variant="secondary" className="px-3" disabled={isSaving} onClick={() => galleryInputRef.current?.click()}>
              <ImageIcon /> {photoPreview ? t('Wybierz inne') : t('Z galerii')}
            </Button>
          </div>

          {exercises.length > 0 && (
            <section>
              <SectionHeader title={t('Ćwiczenia')} count={exercises.length} className="mb-1" />
              <ul className="divide-y divide-border">
                {exercises.map((exercise, index) => {
                  const completed = completedSets(exercise).length;
                  const isComplete = completed > 0 && completed === exercise.sets.length;
                  const best = bestSet(exercise);
                  return (
                    <li key={index} className="flex items-center gap-3 py-3">
                      <div className="min-w-0 flex-1">
                        <p className={cn('line-clamp-2 text-[15px] font-semibold leading-snug', completed === 0 && 'text-muted-foreground')}>
                          {exercise.name}
                        </p>
                        {best && <p className="mt-0.5 text-[13px] text-muted-foreground">{t('Najlepsza seria: {set}', { set: best })}</p>}
                      </div>
                      <span className={cn('flex shrink-0 items-center gap-1.5', isComplete ? 'text-volt' : 'text-muted-foreground')}>
                        {isComplete && <Check aria-hidden className="h-4 w-4" strokeWidth={3} />}
                        <span aria-hidden className="num text-[1.375rem]">{completed}/{exercise.sets.length}</span>
                        <span className="sr-only">{t('{done}/{total} serii', { done: completed, total: exercise.sets.length })}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      </div>

      <div className="grid shrink-0 gap-2 border-t border-border px-4 pb-3 pt-3">
        <Button size="lg" onClick={onSave} disabled={isSaving}>
          {isSaving ? <Loader2 className="animate-spin" /> : <Check />}
          {isSaving ? t('Zapisywanie…') : t('Zapisz trening')}
        </Button>
        <div className="grid grid-cols-[3fr_2fr] gap-2">
          <Button variant="outline" className="px-3" onClick={onBack} disabled={isSaving}>
            {t('Wróć do treningu')}
          </Button>
          <ConfirmDialog
            trigger={
              <Button variant="ghost" className="px-3 text-destructive active:text-destructive" disabled={isSaving}>
                {tc('odrzucenie treningu', 'Odrzuć')}
              </Button>
            }
            title={t('Odrzucić trening?')}
            description={
              done > 0
                ? t('Stracisz bezpowrotnie {sets} i {minutes} pracy. Tego nie da się cofnąć.', {
                    sets: setsLabel(done),
                    minutes: plural(minutes, 'minuta', 'minuty', 'minut'),
                  })
                : t('Sesja zostanie usunięta bez zapisu. Tego nie da się cofnąć.')
            }
            confirmLabel={done > 0 ? t('Zaryzykuję, odrzuć') : tc('odrzucenie treningu', 'Odrzuć')}
            cancelLabel={t('Anuluj')}
            onConfirm={onDiscard}
          />
        </div>
      </div>

      {/* `capture` opens the phone camera straight away; the plain input lets
          the athlete pick an existing shot from the gallery. */}
      <input type="file" ref={cameraInputRef} accept="image/*" capture="environment" onChange={handlePick} className="hidden" />
      <input type="file" ref={galleryInputRef} accept="image/*" onChange={handlePick} className="hidden" />
      <ImageCropDialog
        file={photoToCrop}
        aspect={STORY_ASPECT}
        title={t('Przytnij zdjęcie')}
        description={t('Ustaw ramkę w proporcjach 9:16, aby kadr pasował do relacji na telefonie.')}
        onCancel={() => setPhotoToCrop(null)}
        onConfirm={cropped => {
          onPhotoChange(cropped);
          setPhotoToCrop(null);
        }}
      />
    </div>
  );
}
