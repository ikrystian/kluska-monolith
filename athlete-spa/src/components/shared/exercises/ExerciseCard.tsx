'use client';

import { Exercise } from '@/lib/types';
import { resolveMediaUrl } from '@/lib/api-client';
import { isOfflineVideoUrl } from '@/lib/offline-media';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import {
  Dumbbell,
  MoreVertical,
  Edit,
  Trash2,
  LineChart as ChartIcon,
  PlayCircle,
  Repeat,
  Timer,
} from 'lucide-react';
import { ExerciseCardProps } from './types';
import { t, tv } from '@/i18n';
import { getExerciseDescription, getExerciseInstructions, getExerciseName } from '@/lib/exercise-localization';

export function ExerciseCard({
  exercise,
  userId,
  canEdit,
  canDelete,
  showProgress,
  showOwnerBadge,
  onEdit,
  onDelete,
  onShowProgress,
}: ExerciseCardProps) {
  const isOwner = exercise.ownerId === userId;
  const canEditThis = canEdit && isOwner;
  const canDeleteThis = canDelete && isOwner;
  const showActions = canEditThis || canDeleteThis;

  const isVideoUrl = (url: string | undefined) => {
    if (!url) return false;
    if (isOfflineVideoUrl(url)) return true;
    return url.includes('youtube.com') || url.includes('youtu.be') || url.includes('.mp4') || url.includes('.webm');
  };

  const getOwnerBadge = (ownerId: string | undefined) => {
    if (ownerId === 'public' || !ownerId) {
      return <Badge variant="secondary" className="text-[11px]">{t('Publiczne')}</Badge>;
    }
    if (ownerId === userId) {
      return <Badge variant="outline" className="text-[11px]">{t('Własne')}</Badge>;
    }
    return <Badge variant="outline" className="text-[11px]">{t('Użytkownika')}</Badge>;
  };

  return (
    <Card className="overflow-hidden transition-all flex flex-col">
      <div className="relative h-48 w-full bg-muted flex items-center justify-center group">
        {(exercise.mediaUrl || exercise.image) ? (
          isVideoUrl(resolveMediaUrl(exercise.mediaUrl || exercise.image)) ? (
            <div className="relative w-full h-full bg-black flex items-center justify-center">
              <PlayCircle className="h-12 w-12 text-white opacity-80" />
              <span className="absolute bottom-2 right-2 text-xs text-white bg-black/50 px-1 rounded">{t('Wideo')}</span>
            </div>
          ) : (
            <img
              src={resolveMediaUrl(exercise.mediaUrl || exercise.image || '')}
              alt={exercise.name}
              loading="lazy"
              decoding="async"
              className="absolute inset-0 w-full h-full object-cover"
            />
          )
        ) : (
          <Dumbbell className="h-12 w-12 text-muted-foreground opacity-20" />
        )}
      </div>
      <CardHeader>
        <div className="flex justify-between items-start">
          <CardTitle className="font-headline line-clamp-1">{getExerciseName(exercise)}</CardTitle>
          {showActions && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8 -mt-2 -mr-2">
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {canEditThis && (
                  <DropdownMenuItem onClick={() => onEdit(exercise)}>
                    <Edit className="mr-2 h-4 w-4" />
                    <span>{t('Edytuj')}</span>
                  </DropdownMenuItem>
                )}
                {canDeleteThis && (
                  <AlertDialogTrigger asChild>
                    <DropdownMenuItem onSelect={(e) => e.preventDefault()} onClick={() => onDelete(exercise)}>
                      <Trash2 className="mr-2 h-4 w-4 text-destructive" />
                      <span className="text-destructive">{t('Usuń')}</span>
                    </DropdownMenuItem>
                  </AlertDialogTrigger>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
        <div className="flex flex-wrap gap-1 pt-1">
          {exercise.mainMuscleGroups?.map((mg, idx) => (
            <Badge key={idx} variant="secondary" className="text-[11px]">{tv(mg.name)}</Badge>
          ))}
          {!exercise.mainMuscleGroups?.length && exercise.muscleGroup && (
            <Badge variant="secondary" className="text-[11px]">{tv(exercise.muscleGroup)}</Badge>
          )}
          {/* Exercise type badge */}
          {exercise.type && (
            <Badge variant="outline" className="text-[11px] gap-1">
              {exercise.type === 'weight' && <Dumbbell className="h-2.5 w-2.5" />}
              {exercise.type === 'reps' && <Repeat className="h-2.5 w-2.5" />}
              {exercise.type === 'duration' && <Timer className="h-2.5 w-2.5" />}
              {exercise.type === 'weight' ? t('Ciężar') : exercise.type === 'reps' ? t('Powt.') : t('Czas')}
            </Badge>
          )}
          {showOwnerBadge && getOwnerBadge(exercise.ownerId)}
          {!showOwnerBadge && isOwner && <Badge variant="outline" className="text-[11px]">{t('Własne')}</Badge>}
        </div>
      </CardHeader>
      <CardContent className="flex-grow">
        <CardDescription className="line-clamp-2">
          {getExerciseDescription(exercise) || getExerciseInstructions(exercise)}
        </CardDescription>
      </CardContent>
      {showProgress && (
        <CardFooter>
          <Button variant="ghost" className="w-full" onClick={() => onShowProgress(exercise)}>
            <ChartIcon className="mr-2 h-4 w-4" />
            {t('Zobacz Postęp')}
          </Button>
        </CardFooter>
      )}
    </Card>
  );
}