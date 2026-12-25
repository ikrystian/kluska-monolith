'use client';

import { useCallback, useState } from 'react';
import useSWR from 'swr';
import { CalendarDays, ChevronLeft, ChevronRight, Share2, TrendingDown, TrendingUp } from 'lucide-react';
import { ShareStoryDialog } from '@/components/shared/ShareStoryDialog';
import { Button } from '@/components/ui/button';
import { BigNumber, EmptyState, SectionHeader } from '@/components/ui/section';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { jsonFetcher, useUser } from '@/lib/db-hooks';
import { getExerciseName } from '@/lib/exercise-localization';
import { haptic } from '@/lib/haptics';
import {
  RECAP_MAX_OFFSET,
  isEmptyRecap,
  recapDuration,
  recapRangeLabel,
  recapVolume,
  type Recap,
  type RecapPeriod,
} from '@/lib/recap';
import { renderRecapShareImage } from '@/lib/recap-share-image';
import { cn } from '@/lib/utils';
import { formatNumber, t } from '@/i18n';

/** Change against the previous period; nothing to say when that one was empty. */
function Change({ now, before }: { now: number; before: number }) {
  if (before <= 0 || now === before) return null;
  const percent = Math.round(((now - before) / before) * 100);
  if (percent === 0) return null;
  const Icon = percent > 0 ? TrendingUp : TrendingDown;
  return (
    <span className={cn('inline-flex items-center gap-0.5 text-xs font-semibold tabular-nums', percent > 0 ? 'text-volt' : 'text-muted-foreground')}>
      <Icon className="h-3 w-3" aria-hidden />
      {percent > 0 ? '+' : ''}
      {percent}%
    </span>
  );
}

function Tile({ label, value, unit, now, before }: { label: string; value: string; unit?: string; now: number; before: number }) {
  return (
    <div className="min-w-0 rounded-2xl bg-card p-4">
      <p className="eyebrow truncate">{label}</p>
      <BigNumber value={value} unit={unit} className="mt-2 block truncate text-[2rem]" />
      <div className="mt-1 h-4">
        <Change now={now} before={before} />
      </div>
    </div>
  );
}

export default function RecapPage() {
  const { user } = useUser();
  const [period, setPeriod] = useState<RecapPeriod>('week');
  const [offset, setOffset] = useState(0);
  const [shareOpen, setShareOpen] = useState(false);
  const { data, error, isLoading, mutate } = useSWR<Recap>(
    user ? `/api/athlete/recap?period=${period}&offset=${offset}` : null,
    jsonFetcher
  );
  const renderImage = useCallback(
    () => (data ? renderRecapShareImage(data) : Promise.reject(new Error('Recap not loaded'))),
    [data]
  );

  const move = (delta: number) => {
    haptic('tap');
    setOffset(current => Math.min(RECAP_MAX_OFFSET, Math.max(0, current + delta)));
  };

  const totals = data?.totals;
  const before = data?.previousTotals;
  const volume = recapVolume(totals?.volume ?? 0);

  return (
    <div className="page space-y-5">
      <Tabs
        value={period}
        onValueChange={value => {
          setPeriod(value as RecapPeriod);
          setOffset(0);
        }}
      >
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="week">{t('Tydzień')}</TabsTrigger>
          <TabsTrigger value="month">{t('Miesiąc')}</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="flex items-center justify-between gap-2">
        <Button type="button" variant="ghost" size="icon" aria-label={t('Poprzedni okres')} disabled={offset >= RECAP_MAX_OFFSET} onClick={() => move(1)}>
          <ChevronLeft className="!size-5" />
        </Button>
        <h2 className="min-w-0 flex-1 text-center font-display text-2xl font-extrabold uppercase leading-none" aria-live="polite">
          {data ? recapRangeLabel(data) : <Skeleton className="mx-auto h-6 w-40" />}
        </h2>
        <Button type="button" variant="ghost" size="icon" aria-label={t('Następny okres')} disabled={offset === 0} onClick={() => move(-1)}>
          <ChevronRight className="!size-5" />
        </Button>
      </div>

      {error && !data ? (
        <EmptyState
          title={t('Błąd ładowania')}
          description={t('Nie udało się pobrać podsumowania.')}
          action={
            <Button type="button" variant="outline" onClick={() => void mutate()}>
              {t('Spróbuj ponownie')}
            </Button>
          }
        />
      ) : isLoading || !data || !totals || !before ? (
        <div className="grid grid-cols-2 gap-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
      ) : isEmptyRecap(totals) ? (
        <EmptyState
          icon={CalendarDays}
          title={t('Brak aktywności')}
          description={data.ongoing ? t('Pierwszy trening w tym okresie pojawi się tutaj.') : t('W tym okresie nie ma zapisanych treningów.')}
        />
      ) : (
        <>
          <div className="stagger-rise grid grid-cols-2 gap-3">
            <Tile label={t('Treningi')} value={String(totals.workouts)} now={totals.workouts} before={before.workouts} />
            <Tile label={t('Czas')} value={recapDuration(totals.minutes)} now={totals.minutes} before={before.minutes} />
            <Tile label={t('Tonaż')} value={volume.value} unit={volume.unit} now={totals.volume} before={before.volume} />
            <Tile label={t('Serie')} value={String(totals.sets)} now={totals.sets} before={before.sets} />
            {(totals.runs > 0 || before.runs > 0) && (
              <Tile label={t('Bieganie')} value={formatNumber(totals.runKm)} unit="km" now={totals.runKm} before={before.runKm} />
            )}
            {(totals.rides > 0 || before.rides > 0) && (
              <Tile label={t('Rower')} value={formatNumber(totals.rideKm)} unit="km" now={totals.rideKm} before={before.rideKm} />
            )}
            <Tile label={t('Rekordy')} value={String(totals.records)} now={totals.records} before={before.records} />
            <Tile label={t('Aktywne dni')} value={String(totals.activeDays)} now={totals.activeDays} before={before.activeDays} />
          </div>
          <p className="text-center text-xs text-muted-foreground">
            {data.ongoing ? t('Porównanie z tą samą częścią poprzedniego okresu.') : t('Porównanie z poprzednim okresem.')}
          </p>

          {data.topExercises.length > 0 && (
            <section>
              <SectionHeader title={t('Najwięcej kilogramów')} />
              <ol className="divide-y divide-border">
                {data.topExercises.map((exercise, i) => {
                  const lifted = recapVolume(exercise.volume);
                  return (
                    <li key={exercise.exerciseId} className="flex items-center gap-3 py-3">
                      <span className="num w-6 shrink-0 text-center text-xl text-muted-foreground">{i + 1}</span>
                      <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{getExerciseName(exercise)}</span>
                      <BigNumber value={lifted.value} unit={lifted.unit} className="shrink-0 text-xl" />
                    </li>
                  );
                })}
              </ol>
            </section>
          )}

          <Button type="button" className="w-full" onClick={() => setShareOpen(true)}>
            <Share2 /> {t('Udostępnij')}
          </Button>
          <ShareStoryDialog
            open={shareOpen}
            onClose={() => setShareOpen(false)}
            description={t('Twoje liczby z tego okresu na jednym obrazku.')}
            name={recapRangeLabel(data)}
            render={renderImage}
          />
        </>
      )}
    </div>
  );
}
