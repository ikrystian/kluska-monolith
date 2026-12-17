'use client';

import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import { Bike, ChevronRight, Flame, Gauge, Plus, Route, Timer, Zap, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/section';
import { useCollection, useUser } from '@/lib/db-hooks';
import { haptic } from '@/lib/haptics';
import type { CyclingSession } from '@/lib/types';
import { tint } from '@/components/profile/profile-ui';
import { ManualRideSheet } from '@/components/cycling/ManualRideSheet';
import {
  environmentLabel,
  formatSpeed,
  fromCyclingSession,
  RIDE_COLOR,
  rideTitle,
  type RideActivity,
} from '@/components/cycling/cycling-format';
import { formatClock, formatHours, formatKm } from '@/components/running/running-format';
import { formatNumber, t } from '@/i18n';

/** GPS points are heavy and only needed on the detail screen. */
const RIDE_LIST_OMIT = ['points'];

function StatTile({
  icon: Icon,
  label,
  value,
  isLoading,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  isLoading: boolean;
}) {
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
  const title = rideTitle(ride);
  const details = [
    format(ride.date, 'd.MM'),
    formatClock(ride.durationMin),
    ride.avgSpeed ? formatSpeed(ride.avgSpeed) : null,
    ride.avgPower ? `${Math.round(ride.avgPower)} W` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Link to={ride.href} state={{ title }} className="row-tap flex items-center gap-3 px-4 py-3.5">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl" style={{ backgroundColor: tint(RIDE_COLOR, 15), color: RIDE_COLOR }}>
        <Bike className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold">{title}</p>
        <p className="mt-0.5 truncate text-xs tabular-nums text-muted-foreground">{details}</p>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">{environmentLabel(ride.environment)}</p>
      </div>
      <div className="shrink-0 text-right">
        <p className="font-display text-xl font-bold leading-none tabular-nums">
          {ride.distanceKm ? formatKm(ride.distanceKm, 1) : Math.round(ride.durationMin)}
        </p>
        <p className="mt-1 text-xs font-semibold text-muted-foreground">{ride.distanceKm ? 'km' : 'min'}</p>
      </div>
      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" />
    </Link>
  );
}

export default function CyclingPage() {
  const { user } = useUser();
  const [searchParams, setSearchParams] = useSearchParams();
  const [manualOpen, setManualOpen] = useState(false);

  // "+" shortcuts land here with ?add=1 and go straight to the form.
  useEffect(() => {
    if (searchParams.get('add') !== '1') return;
    setManualOpen(true);
    setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams]);

  const { data: sessions, isLoading, refetch } = useCollection<CyclingSession>(
    user ? 'cyclingSessions' : null,
    { ownerId: user?.uid },
    { sort: { date: -1 }, omit: RIDE_LIST_OMIT }
  );

  const rides = useMemo(
    () => (sessions ?? []).map(fromCyclingSession).sort((a, b) => b.date.getTime() - a.date.getTime()),
    [sessions]
  );

  const stats = useMemo(() => {
    const totalDuration = rides.reduce((acc, r) => acc + r.durationMin, 0);
    const totalDistance = rides.reduce((acc, r) => acc + (r.distanceKm ?? 0), 0);
    const totalCalories = rides.reduce((acc, r) => acc + (r.calories ?? 0), 0);
    // Average speed only over rides that know their distance, or the hours without one drag it down.
    const timedWithDistance = rides.filter(r => r.distanceKm).reduce((acc, r) => acc + r.durationMin, 0);
    return {
      count: rides.length,
      totalDuration,
      totalDistance,
      totalCalories,
      avgSpeed: timedWithDistance > 0 ? totalDistance / (timedWithDistance / 60) : undefined,
    };
  }, [rides]);

  const openManual = () => {
    haptic('tap');
    setManualOpen(true);
  };

  return (
    <div className="page space-y-5">
      <section className="grid grid-cols-1 gap-2.5">
        <button
          type="button"
          onClick={openManual}
          className="group flex min-w-0 items-center justify-between gap-3 rounded-2xl p-4 text-left text-white transition-transform active:scale-[0.98]"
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
      </section>

      {(isLoading || rides.length > 0) && (
        <section>
          <h2 className="mb-2 px-1 text-[15px] font-semibold leading-tight">{t('Łącznie')}</h2>
          <div className="grid grid-cols-2 gap-3">
            <StatTile icon={Bike} label={t('Jazdy')} value={String(stats.count)} isLoading={isLoading} />
            <StatTile icon={Timer} label={t('Czas')} value={formatHours(stats.totalDuration)} isLoading={isLoading} />
            <StatTile icon={Route} label={t('Dystans')} value={`${formatKm(stats.totalDistance, 1)} km`} isLoading={isLoading} />
            {stats.totalCalories > 0 ? (
              <StatTile icon={Flame} label={t('Kalorie')} value={`${formatNumber(Math.round(stats.totalCalories))} kcal`} isLoading={isLoading} />
            ) : (
              <StatTile icon={Gauge} label={t('Śr. prędkość')} value={formatSpeed(stats.avgSpeed)} isLoading={isLoading} />
            )}
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-2 px-1 text-[15px] font-semibold leading-tight">{t('Historia')}</h2>
        {isLoading ? (
          <div className="space-y-px overflow-hidden rounded-2xl bg-card">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 px-4 py-3.5">
                <Skeleton className="h-12 w-12 rounded-2xl" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-3 w-2/3" />
                </div>
              </div>
            ))}
          </div>
        ) : rides.length > 0 ? (
          <div className="divide-y divide-border/60 overflow-hidden rounded-2xl bg-card">
            {rides.map(ride => (
              <RideRow key={ride.id} ride={ride} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={Bike}
            title={t('Brak jazd')}
            description={t('Dodaj pierwszą jazdę na rowerze stacjonarnym — wystarczy czas, resztę wpiszesz, jeśli masz.')}
            action={
              <Button size="sm" onClick={openManual}>
                <Zap className="mr-1.5 h-4 w-4" />
                {t('Dodaj jazdę')}
              </Button>
            }
          />
        )}
      </section>

      <ManualRideSheet open={manualOpen} onOpenChange={setManualOpen} onSaved={refetch} />
    </div>
  );
}
