import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bike, Flame, Map as MapIcon, Plus, Route, Timer } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, SectionHeader } from '@/components/ui/section';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { RIDE_LIST_OMIT, useCollection, useUser } from '@/lib/db-hooks';
import type { CyclingSession } from '@/lib/types';
import { ManualRideSheet } from '@/components/cycling/ManualRideSheet';
import {
  RIDE_COLOR,
  fromCyclingSession,
  rideDetails,
  rideHeadline,
  rideTitle,
  type RideActivity,
} from '@/components/cycling/cycling-format';
import { formatHours, formatKm } from '@/components/running/running-format';
import { AdSlot } from '@/components/ads/AdSlot';
import { StatTile } from '@/components/ui/stat';
import { RowChevron } from '@/components/ui/pill';
import { formatDate, formatNumber, t } from '@/i18n';
import { photos } from '@/lib/photos';
import { failedReads, ScreenLoadError, LoadMore } from '@/components/ui/states';
import { PhotoStart } from '@/components/ui/photo-start';

const PAGE_SIZE = 20;

function RideRow({ ride }: { ride: RideActivity }) {
  const headline = rideHeadline(ride);
  return (
    <Link
      to={ride.href}
      state={{ title: rideTitle(ride) }}
      className="flex items-center gap-3 px-4 py-3.5 transition-colors active:bg-secondary"
    >
      <span className="grid h-12 w-12 shrink-0 place-items-center" style={{ color: RIDE_COLOR }}>
        <Bike className="h-6 w-6" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{rideTitle(ride)}</p>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">
          {formatDate(ride.date, 'EEEE, d MMM · HH:mm')}
          {ride.notes && !ride.title ? ` · ${ride.notes}` : ''}
        </p>
        <p className="mt-1 truncate text-xs tabular-nums text-muted-foreground">{rideDetails(ride)}</p>
      </div>
      <div className="shrink-0 text-right">
        <p className="num text-xl">{headline.value}</p>
        <p className="mt-1 text-xs font-semibold text-muted-foreground">{headline.unit}</p>
      </div>
      <RowChevron />
    </Link>
  );
}

export default function CyclingPage() {
  const { user } = useUser();
  const [manualOpen, setManualOpen] = useState(false);
  const [limit, setLimit] = useState(PAGE_SIZE);

  const { data: sessions, isLoading, error, refetch } = useCollection<CyclingSession>(
    user ? 'cyclingSessions' : null,
    { ownerId: user?.uid },
    { sort: { date: -1 }, omit: RIDE_LIST_OMIT }
  );

  const rides = useMemo(
    () => (sessions ?? []).map(fromCyclingSession).sort((a, b) => b.date.getTime() - a.date.getTime()),
    [sessions]
  );

  const stats = useMemo(
    () => ({
      count: rides.length,
      duration: rides.reduce((acc, r) => acc + r.durationMin, 0),
      distance: rides.reduce((acc, r) => acc + (r.distanceKm ?? 0), 0),
      calories: rides.reduce((acc, r) => acc + (r.calories ?? 0), 0),
    }),
    [rides]
  );

  const openManual = () => {
    haptic('tap');
    setManualOpen(true);
  };

  const retry = failedReads({ data: sessions, error, refetch });
  if (retry) return <ScreenLoadError onRetry={retry} />;

  return (
    <div className="page space-y-6">
      <PhotoStart
        tour="cycling-start"
        photo={photos.ride}
        eyebrow={t('Rower stacjonarny')}
        title={t('Dodaj jazdę')}
        icon={Plus}
        onClick={openManual}
      >
        {/* The outdoor tracker is not there yet; the next step is visible already. */}
        <p className="flex items-center gap-2 text-sm text-foreground/85">
          <MapIcon className="h-4 w-4 shrink-0" />
          {t('Teren z GPS — wkrótce')}
        </p>
      </PhotoStart>

      {(isLoading || rides.length > 0) && (
        <section data-tour="cycling-totals">
          <SectionHeader title={t('Łącznie')} />
          <div className="grid grid-cols-2 gap-2.5">
            <StatTile color={RIDE_COLOR} icon={Bike} label={t('Jazdy')} value={String(stats.count)} isLoading={isLoading} />
            <StatTile color={RIDE_COLOR} icon={Timer} label={t('Czas')} value={formatHours(stats.duration)} isLoading={isLoading} />
            <StatTile color={RIDE_COLOR} icon={Route} label={t('Dystans')} value={formatKm(stats.distance, 1)} unit="km" isLoading={isLoading} />
            <StatTile
              color={RIDE_COLOR}
              icon={Flame}
              label={t('Spalone kalorie')}
              value={formatNumber(Math.round(stats.calories))}
              unit="kcal"
              isLoading={isLoading}
            />
          </div>
        </section>
      )}

      <section data-tour="cycling-history">
        <SectionHeader title={t('Historia')} />
        {isLoading ? (
          <div className="space-y-px overflow-hidden rounded-2xl bg-card">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 px-4 py-3.5">
                <Skeleton className="h-12 w-12 rounded-2xl" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
              </div>
            ))}
          </div>
        ) : rides.length > 0 ? (
          <>
            <div className={cn('stagger-rise divide-y divide-border/60 overflow-hidden rounded-2xl bg-card')}>
              {rides.slice(0, limit).map(ride => (
                <RideRow key={ride.id} ride={ride} />
              ))}
            </div>
            {rides.length > limit && (
              <LoadMore onClick={() => setLimit(l => l + PAGE_SIZE)} count={rides.length - limit} />
            )}
          </>
        ) : (
          <EmptyState photo={photos.ride}
            icon={Bike}
            title={t('Brak jazd')}
            description={t('Zapisz pierwszą jazdę na rowerze stacjonarnym — czas, dystans, moc i tętno.')}
            action={
              <Button size="sm" onClick={openManual}>
                {t('Dodaj jazdę')}
              </Button>
            }
          />
        )}
      </section>

      <AdSlot placement="running" />

      <ManualRideSheet open={manualOpen} onOpenChange={setManualOpen} onSaved={refetch} />
    </div>
  );
}
