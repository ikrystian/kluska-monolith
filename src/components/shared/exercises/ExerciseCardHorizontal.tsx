'use client';

import Image from '@/components/ui/app-image';
import { Exercise } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dumbbell,
  MoreVertical,
  Edit,
  Trash2,
  LineChart as ChartIcon,
  PlayCircle,
  Repeat,
  Timer,
  Activity,
  Eye,
  EyeOff,
  CheckCircle2,
  Circle,
} from 'lucide-react';
import { ExerciseCardProps } from './types';

export function ExerciseCardHorizontal({
  exercise,
  userId,
  canEdit,
  canDelete,
  showProgress,
  showOwnerBadge,
  showUsageCount = false,
  showZeroUsage = false,
  allowNonOwnerEdit = true,
  allowNonOwnerDelete = true,
  onEdit,
  onDelete,
  onShowProgress,
  onClick,
  onTogglePublished,
  onToggleCompleted,
}: ExerciseCardProps) {
  const isOwner = exercise.ownerId === userId;
  const canEditThis = canEdit && (isOwner || allowNonOwnerEdit);
  const canDeleteThis = canDelete && (isOwner || allowNonOwnerDelete);
  const showActions = canEditThis || canDeleteThis || showProgress || Boolean(onTogglePublished);

  const isVideoUrl = (url: string | undefined) => {
    if (!url) return false;
    return url.includes('youtube.com') || url.includes('youtu.be') || url.includes('.mp4') || url.includes('.webm');
  };

  const getOwnerBadge = (ownerId: string | undefined) => {
    if (ownerId === 'public' || !ownerId) {
      return <Badge variant="secondary" className="text-[10px]">Publiczne</Badge>;
    }
    if (ownerId === userId) {
      return <Badge variant="outline" className="text-[10px]">Własne</Badge>;
    }
    return <Badge variant="outline" className="text-[10px]">Użytkownika</Badge>;
  };

  return (
    <div
      className="flex items-stretch bg-card border rounded-lg overflow-hidden transition-all hover:shadow-md h-[120px] md:h-[120px] sm:h-[100px] cursor-pointer"
      onClick={() => onClick?.(exercise)}
    >
      {/* Image Section */}
      <div className="relative aspect-square h-full  flex-shrink-0 bg-muted flex items-center justify-center">
        {/* Na liście pokazujemy obrazek (still) zamiast animacji/video. */}
        {(() => {
          const candidates = [exercise.image, exercise.mediaUrl];
          const thumb = candidates.find((u) => u && !isVideoUrl(u));
          const video = candidates.find((u) => u && isVideoUrl(u));
          const src = thumb || video;

          if (src && isVideoUrl(src)) {
            return (
              <div className="relative w-full h-full bg-black flex items-center justify-center">
                <PlayCircle className="h-8 w-8 text-white opacity-80" />
              </div>
            );
          }

          if (src) {
            return (
              <Image
                src={src}
                alt={exercise.name}
                fill
                className="object-cover"
                sizes="160px"
              />
            );
          }

          return <Dumbbell className="h-8 w-8 text-muted-foreground opacity-20" />;
        })()}
      </div>

      {/* Content Section */}
      <div className="flex-1 flex flex-col justify-center px-4 py-2 min-w-0 overflow-hidden">
        {/* Title Row */}
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-semibold text-sm md:text-base line-clamp-1 flex-1">{exercise.name}</h3>

          {/* Szybkie oznaczanie: przy filtrze „Niekompletne” ćwiczenie od razu znika z listy. */}
          {onToggleCompleted && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className={exercise.completed ? 'h-7 w-7 flex-shrink-0 text-emerald-600' : 'h-7 w-7 flex-shrink-0 text-muted-foreground'}
              title={exercise.completed ? 'Kompletne — kliknij, aby cofnąć' : 'Oznacz jako kompletne'}
              aria-label={exercise.completed ? 'Cofnij oznaczenie jako kompletne' : 'Oznacz jako kompletne'}
              aria-pressed={Boolean(exercise.completed)}
              onClick={(e) => {
                e.stopPropagation();
                onToggleCompleted(exercise);
              }}
            >
              {exercise.completed ? <CheckCircle2 className="h-4 w-4" /> : <Circle className="h-4 w-4" />}
            </Button>
          )}

          {/* Actions Dropdown */}
          {showActions && (
            <div onClick={(e) => e.stopPropagation()}>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-7 w-7 flex-shrink-0">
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
                  {onTogglePublished && (
                    <DropdownMenuItem onClick={() => onTogglePublished(exercise)}>
                      {exercise.published ? <EyeOff className="mr-2 h-4 w-4" /> : <Eye className="mr-2 h-4 w-4" />}
                      <span>{exercise.published ? 'Cofnij publikację' : 'Opublikuj'}</span>
                    </DropdownMenuItem>
                  )}
                  {onToggleCompleted && (
                    <DropdownMenuItem onClick={() => onToggleCompleted(exercise)}>
                      {exercise.completed ? <Circle className="mr-2 h-4 w-4" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
                      <span>{exercise.completed ? 'Oznacz jako niekompletne' : 'Oznacz jako kompletne'}</span>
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

        {/* Badges Row */}
        <div className="flex flex-wrap gap-1 mt-1">
          {exercise.mainMuscleGroups?.slice(0, 2).map((mg, idx) => (
            <Badge key={idx} variant="secondary" className="text-[10px]">{mg.name}</Badge>
          ))}
          {exercise.mainMuscleGroups && exercise.mainMuscleGroups.length > 2 && (
            <Badge variant="secondary" className="text-[10px]">+{exercise.mainMuscleGroups.length - 2}</Badge>
          )}
          {!exercise.mainMuscleGroups?.length && exercise.muscleGroup && (
            <Badge variant="secondary" className="text-[10px]">{exercise.muscleGroup}</Badge>
          )}
          {/* Exercise type badge */}
          {exercise.type && (
            <Badge variant="outline" className="text-[10px] gap-1">
              {exercise.type === 'weight' && <Dumbbell className="h-2.5 w-2.5" />}
              {exercise.type === 'reps' && <Repeat className="h-2.5 w-2.5" />}
              {exercise.type === 'duration' && <Timer className="h-2.5 w-2.5" />}
              {exercise.type === 'weight' ? 'Ciężar' : exercise.type === 'reps' ? 'Powt.' : 'Czas'}
            </Badge>
          )}
          {onTogglePublished &&
            (exercise.published ? (
              <Badge className="text-[10px] gap-1 bg-emerald-600 hover:bg-emerald-600 text-white">
                <Eye className="h-2.5 w-2.5" />
                Opublikowane
              </Badge>
            ) : (
              <Badge variant="outline" className="text-[10px] gap-1 border-amber-500 text-amber-600">
                <EyeOff className="h-2.5 w-2.5" />
                Nieopublikowane
              </Badge>
            ))}
          {onToggleCompleted && exercise.completed && (
            <Badge variant="outline" className="text-[10px] gap-1 border-emerald-600 text-emerald-600">
              <CheckCircle2 className="h-2.5 w-2.5" />
              Kompletne
            </Badge>
          )}
          {showOwnerBadge && getOwnerBadge(exercise.ownerId)}
          {!showOwnerBadge && isOwner && <Badge variant="outline" className="text-[10px]">Własne</Badge>}
          {showUsageCount &&
            exercise.workoutUsageCount !== undefined &&
            (exercise.workoutUsageCount > 0 || (exercise.variantWorkoutUsageCount ?? 0) > 0 || showZeroUsage) && (
              <Badge variant="outline" className="text-[10px] gap-1 tabular-nums">
                <Activity className="h-2.5 w-2.5" />
                <span>W treningach: {exercise.workoutUsageCount}</span>
                {(exercise.variantWorkoutUsageCount ?? 0) > 0 && (
                  <span className="text-muted-foreground">(+{exercise.variantWorkoutUsageCount} war.)</span>
                )}
              </Badge>
            )}
        </div>

        {/* Description Row */}
        <p className="text-xs text-muted-foreground line-clamp-2 mt-1">
          {exercise.instructions || exercise.description || 'Brak opisu'}
        </p>
      </div>
    </div>
  );
}