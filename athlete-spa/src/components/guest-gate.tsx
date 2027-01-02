import { Link, Outlet } from 'react-router-dom';
import { UserPlus } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { PhotoBackdrop } from '@/components/ui/photo-banner';
import { photos } from '@/lib/photos';
import { RUN_LIST_OMIT, useCollection, useUser } from '@/lib/db-hooks';
import type { RunningSession, WorkoutLog } from '@/lib/types';
import { plural, t, tx } from '@/i18n';
import { ScreenTitle } from '@/components/ui/section';

/**
 * Layout route guard for features that need a full account (trainer chat,
 * check-ins, social). Guests get an upgrade prompt instead of the page;
 * registering keeps all data created on this device.
 *
 * The prompt leads with what the guest has already built (endowment effect)
 * and frames registration as keeping it, not as a paywall.
 */
export function RequireFullAccount() {
  const { user } = useUser();
  const isGuest = Boolean(user?.isGuest);

  const { data: workoutLogs } = useCollection<WorkoutLog>(
    isGuest && user?.uid ? 'workoutLogs' : null,
    isGuest && user?.uid ? { athleteId: user.uid } : undefined,
    { limit: 50 }
  );

  const { data: runs } = useCollection<RunningSession>(
    isGuest && user?.uid ? 'runningSessions' : null,
    isGuest && user?.uid ? { ownerId: user.uid } : undefined,
    { limit: 50, omit: RUN_LIST_OMIT }
  );

  if (!user?.isGuest) {
    return <Outlet />;
  }

  const workoutCount = (workoutLogs?.length ?? 0) + (runs?.length ?? 0);
  const hasProgress = workoutCount > 0;

  return (
    <div className="on-photo relative isolate flex h-full min-h-[calc(100dvh-var(--app-top)-var(--app-bottom))] flex-col justify-end gap-4 overflow-hidden bg-neutral-900 px-5 pb-8 pt-24">
      <PhotoBackdrop src={photos.crewCheer} eager />
      <p className="eyebrow flex items-center gap-1.5">
        <UserPlus className="h-3.5 w-3.5" /> {t('Załóż konto')}
      </p>
      <ScreenTitle>
        {hasProgress ? t('Nie zostawiaj swoich postępów') : t('Ta funkcja wymaga konta')}
      </ScreenTitle>
      <p className="font-deck max-w-sm text-[1.125rem] leading-snug text-foreground/85">
        {hasProgress ? (
          tx(
            'Masz już <b>{workouts}</b> zapisane na tym urządzeniu. Załóż darmowe konto, aby odblokować tę funkcję — cały Twój dorobek zostaje z Tobą.',
            {
              workouts: plural(workoutCount, 'trening', 'treningi', 'treningów'),
              b: (children) => <span className="font-semibold text-foreground">{children}</span>,
            },
          )
        ) : (
          t('Korzystasz z aplikacji jako gość. Załóż darmowe konto, aby odblokować tę funkcję — wszystkie dotychczasowe dane z tego urządzenia zostaną zachowane.')
        )}
      </p>
      <Button asChild className="w-full">
        <Link to="/register">
          {hasProgress ? t('Zachowaj postępy i odblokuj') : t('Załóż konto')}
        </Link>
      </Button>
    </div>
  );
}
