import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { X, Plus } from 'lucide-react';
import { Exercise } from '@/lib/types';
import { resolveMediaUrl } from '@/lib/api-client';
import { t, tv } from '@/i18n';
import { getExerciseInstructions, getExerciseName } from '@/lib/exercise-localization';

interface ExercisePreviewCardProps {
    exercise: Exercise;
    onClose: () => void;
    onSelect: () => void;
}

export function ExercisePreviewCard({ exercise, onClose, onSelect }: ExercisePreviewCardProps) {
    const mediaUrl = resolveMediaUrl(exercise.mediaUrl);
    const displayName = getExerciseName(exercise);
    const displayInstructions = getExerciseInstructions(exercise);

    return (
        <div className="flex flex-col">
            {mediaUrl && (
                <div className="aspect-video w-full overflow-hidden rounded-t-2xl bg-muted">
                    <img
                        src={mediaUrl}
                        alt={displayName}
                        className="h-full w-full object-cover"
                    />
                </div>
            )}

            <div className="space-y-4 p-4">
                <div className="flex items-start justify-between gap-2">
                    <h3 className="text-lg font-bold leading-tight">{displayName}</h3>
                    <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0 -mr-1 -mt-1" onClick={onClose} aria-label={t('Zamknij podgląd')}>
                        <X className="h-4 w-4" />
                    </Button>
                </div>

                <div className="space-y-3">
                    {(exercise.mainMuscleGroups?.length ?? 0) > 0 && (
                        <div>
                            <Label className="text-xs text-muted-foreground">{t('Główne mięśnie')}</Label>
                            <div className="mt-1 flex flex-wrap gap-1">
                                {exercise.mainMuscleGroups?.map(mg => (
                                    <Badge key={mg.name}>{tv(mg.name)}</Badge>
                                ))}
                            </div>
                        </div>
                    )}
                    {(exercise.secondaryMuscleGroups?.length ?? 0) > 0 && (
                        <div>
                            <Label className="text-xs text-muted-foreground">{t('Pomocnicze mięśnie')}</Label>
                            <div className="mt-1 flex flex-wrap gap-1">
                                {exercise.secondaryMuscleGroups?.map(mg => (
                                    <Badge key={mg.name} variant="outline">{tv(mg.name)}</Badge>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {displayInstructions && (
                    <div>
                        <Label className="text-xs text-muted-foreground">{t('Instrukcje')}</Label>
                        <p className="mt-1 whitespace-pre-wrap text-sm">{displayInstructions}</p>
                    </div>
                )}

                <Button onClick={onSelect} className="h-12 w-full text-base">
                    <Plus className="mr-2 h-5 w-5" />
                    {t('Dodaj do treningu')}
                </Button>
            </div>
        </div>
    );
}
