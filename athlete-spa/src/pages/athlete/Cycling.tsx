import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bike, ChevronRight, Flame, Map as MapIcon, Plus, Route, Timer, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/section';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { RIDE_LIST_OMIT, useCollection, useUser } from '@/lib/db-hooks';
import type { CyclingSession } from '@/lib/types';
import { tint } from '@/components/profile/profile-ui';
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
import { formatDate, formatNumber, t } from '@/i18n';

const PAGE_SIZE = 20;

function StatTile({ icon: Icon, label, value, isLoading }: { icon: LucideIcon; label: string; value: string; isLoading: boolean }) {
  return (
    <div className="rounded-2xl bg-card p-4">
      <span className="grid h-9 w-9 place-items-center rounded-xl" style={{ backgroundColor: tint(RIDE_COLOR, 15), color: RIDE_COLOR }}>
        <Icon className="h-[18px] w-[18px]" />
      </span>
      <p className="mt-3 text-xs font-semibold text-muted-foreground">{label}</p>
      {isLoading ? (
        <Skeleton className="mt-1 h-7 w-20" />
      ) : (
        <p className="mt-0.5 truncate font-display text-2xl font-bold tabular-nums">{value}</p>
      )}
    </div>
  );
}

function RideRow({ ride }: { ride: RideActivity }) {
  const headline = rideHeadline(ride);
  return (
    <Link
      to={ride.href}
      state={{ title: rideTitle(ride) }}
      className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-secondary/50 active:bg-secondary"
    >
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl" style={{ backgroundColor: tint(RIDE_COLOR, 15), color: RIDE_COLOR }}>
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
        <p className="font-display text-xl font-bold leading-none tabular-nums">{headline.value}</p>
        <p className="mt-1 text-xs font-semibold text-muted-foreground">{headline.unit}</p>
      </div>
      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/70" />
    </Link>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-2 px-1 text-[15px] font-semibold leading-tight">{children}</h2>;
}

export default function CyclingPage() {
  const { user } = useUser();
  const [manualOpen, setManualOpen] = useState(false);
  const [limit, setLimit] = useState(PAGE_SIZE);

  const { data: sessions, isLoading, refetch } = useCollection<CyclingSession>(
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

  return (
    <div className="page space-y-5">
      <section className="grid grid-cols-[1fr_auto] gap-2.5">
        <button
          type="button"
          onClick={openManual}
          className="tile-gradient-accent group flex min-w-0 items-center justify-between gap-3 rounded-2xl p-4 text-left text-white ring-1 ring-inset ring-white/10 transition-transform active:scale-[0.98]"
          style={{ backgroundColor: RIDE_COLOR }}
        >
          <span className="min-w-0">
            <span className="block text-[13px] font-semibold opacity-80">{t('Rower stacjonarny')}</span>
            <span className="mt-0.5 block font-display text-[2.25rem] font-bold uppercase leading-none">{t('Dodaj jazdę')}</span>
          </span>
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white" style={{ color: RIDE_COLOR }}>
            <Plus className="h-5 w-5" />
          </span>
        </button>
        {/* Placeholder for the outdoor GPS tracker, so the next step is visible already. */}
        <div
          aria-disabled
          className="flex w-[4.5rem] flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-border/70 bg-card px-1 text-center text-muted-foreground"
        >
          <MapIcon className="h-5 w-5" />
          <span className="text-[10px] font-semibold leading-tight">{t('Teren z GPS — wkrótce')}</span>
        </div>
      </section>

      {(isLoading || rides.length > 0) && (
        <section>
          <SectionTitle>{t('Łącznie')}</SectionTitle>
          <div className="grid grid-cols-2 gap-3">
            <StatTile icon={Bike} label={t('Jazdy')} value={String(stats.count)} isLoading={isLoading} />
            <StatTile icon={Timer} label={t('Czas')} value={formatHours(stats.duration)} isLoading={isLoading} />
            <StatTile icon={Route} label={t('Dystans')} value={`${formatKm(stats.distance, 1)} km`} isLoading={isLoading} />
            <StatTile
              icon={Flame}
              label={t('Spalone kalorie')}
              value={`${formatNumber(Math.round(stats.calories))} kcal`}
              isLoading={isLoading}
            />
          </div>
        </section>
      )}

      <section>
        <SectionTitle>{t('Historia')}</SectionTitle>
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
            <div className={cn('divide-y divide-border/60 overflow-hidden rounded-2xl bg-card')}>
              {rides.slice(0, limit).map(ride => (
                <RideRow key={ride.id} ride={ride} />
              ))}
            </div>
            {rides.length > limit && (
              <Button variant="outline" className="mt-3 w-full" onClick={() => setLimit(l => l + PAGE_SIZE)}>
                {t('Pokaż starsze ({count})', { count: rides.length - limit })}
              </Button>
            )}
          </>
        ) : (
          <EmptyState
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
