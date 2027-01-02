import useSWR from 'swr';
import { Clock, Dumbbell } from '@/components/icons';
import { ZoomMark } from '@/components/ui/pill';
import { resolveMediaUrl } from '@/lib/api-client';
import { jsonFetcher } from '@/lib/db-hooks';
import { formatDate, t } from '@/i18n';
import { SocialAvatar } from '@/components/social/SocialAvatar';
import { Skeleton } from '@/components/ui/skeleton';

interface GymWorkout {
  id: string;
  workoutName: string;
  endTime?: string;
  durationMin?: number;
  exerciseCount: number;
  exerciseNames: string[];
  photoUrl?: string;
  user?: { userId: string; displayName: string; avatarUrl?: string };
}

/** Latest workouts logged at this gym by athletes, with their photos when they added one. */
export function GymRecentWorkouts({ gymId }: { gymId: string }) {
  const { data, isLoading } = useSWR<{ data: GymWorkout[] }>(
    gymId ? `/api/gyms/${gymId}/recent-workouts` : null,
    jsonFetcher
  );
  const workouts = data?.data ?? [];

  if (isLoading) return <Skeleton className="h-16 w-full rounded-xl" />;
  if (workouts.length === 0) return null;

  return (
    <div>
      <p className="mb-1.5 eyebrow">{t('Ostatnie treningi')}</p>
      <ul className="stagger-rise space-y-2">
        {workouts.map(workout => (
          <li key={workout.id} className="flex gap-3 rounded-xl bg-secondary p-2.5">
            <SocialAvatar user={workout.user} className="h-9 w-9" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">
                {workout.user?.displayName ?? t('Sportowiec')}
                <span className="font-normal text-muted-foreground"> · {workout.workoutName}</span>
              </p>
              <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                {workout.endTime && (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {formatDate(new Date(workout.endTime), 'd MMM, HH:mm')}
                  </span>
                )}
                {workout.durationMin ? <span>{workout.durationMin} min</span> : null}
                <span className="inline-flex items-center gap-1">
                  <Dumbbell className="h-3 w-3" />
                  {t('{count} ćw.', { count: workout.exerciseCount })}
                </span>
              </p>
              {workout.exerciseNames.length > 0 && (
                <p className="mt-0.5 truncate text-xs text-muted-foreground">{workout.exerciseNames.join(', ')}</p>
              )}
            </div>
            {workout.photoUrl && (
              <a href={resolveMediaUrl(workout.photoUrl)} target="_blank" rel="noopener noreferrer" className="relative shrink-0">
                <img
                  src={resolveMediaUrl(workout.photoUrl)}
                  alt={t('Zdjęcie z treningu: {name}', { name: workout.workoutName })}
                  loading="lazy"
                  className="h-14 w-14 rounded-lg object-cover"
                />
                <ZoomMark className="bottom-1 right-1 h-5 w-5" />
              </a>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
