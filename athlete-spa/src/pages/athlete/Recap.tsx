'use client';

import { useCallback, useState } from 'react';
import useSWR from 'swr';
import { CalendarDays, Share2 } from 'lucide-react';
import { ShareStoryDialog } from '@/components/shared/ShareStoryDialog';
import { Button } from '@/components/ui/button';
import { BigNumber, EmptyState, SectionHeader } from '@/components/ui/section';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { StatTile, Trend } from '@/components/ui/stat';
import { PeriodNav } from '@/components/ui/period-nav';
import { LoadError } from '@/components/ui/states';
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
import { formatNumber, t } from '@/i18n';

/** Change against the previous period, in percent; nothing to say when that one was empty. */
function change(now: number, before: number): number {
  return before > 0 ? Math.round(((now - before) / before) * 100) : 0;
}

function RecapTile({ label, value, unit, now, before }: { label: string; value: string; unit?: string; now: number; before: number }) {
  const percent = change(now, before);
  // The blank line keeps tiles without a change as tall as their neighbours.
  const hint = percent === 0 ? '\u00a0' : <Trend value={percent}>{Math.abs(percent)}%</Trend>;
  return <StatTile label={label} value={value} unit={unit} hint={hint} />;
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
    <div className="page space-y-6">
      <Tabs
        value={period}
        onValueChange={value => {
          setPeriod(value as RecapPeriod);
          setOffset(0);
        }}
      >
        <TabsList data-tour="recap-period" className="grid w-full grid-cols-2">
          <TabsTrigger value="week">{t('Tydzień')}</TabsTrigger>
          <TabsTrigger value="month">{t('Miesiąc')}</TabsTrigger>
        </TabsList>
      </Tabs>

      <div data-tour="recap-nav">
      <PeriodNav
        onPrevious={() => move(1)}
        onNext={() => move(-1)}
        previousLabel={t('Poprzedni okres')}
        nextLabel={t('Następny okres')}
        previousDisabled={offset >= RECAP_MAX_OFFSET}
        nextDisabled={offset === 0}
      >
        {data ? recapRangeLabel(data) : <Skeleton className="mx-auto h-6 w-40" />}
      </PeriodNav>
      </div>

      {error && !data ? (
        <LoadError onRetry={() => void mutate()} description={t('Nie udało się pobrać podsumowania.')} />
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
          <div data-tour="recap-tiles" className="stagger-rise grid grid-cols-2 gap-2.5">
            <RecapTile label={t('Treningi')} value={String(totals.workouts)} now={totals.workouts} before={before.workouts} />
            <RecapTile label={t('Czas')} value={recapDuration(totals.minutes)} now={totals.minutes} before={before.minutes} />
            <RecapTile label={t('Tonaż')} value={volume.value} unit={volume.unit} now={totals.volume} before={before.volume} />
            <RecapTile label={t('Serie')} value={String(totals.sets)} now={totals.sets} before={before.sets} />
            {(totals.runs > 0 || before.runs > 0) && (
              <RecapTile label={t('Bieganie')} value={formatNumber(totals.runKm)} unit="km" now={totals.runKm} before={before.runKm} />
            )}
            {(totals.rides > 0 || before.rides > 0) && (
              <RecapTile label={t('Rower')} value={formatNumber(totals.rideKm)} unit="km" now={totals.rideKm} before={before.rideKm} />
            )}
            <RecapTile label={t('Rekordy')} value={String(totals.records)} now={totals.records} before={before.records} />
            <RecapTile label={t('Aktywne dni')} value={String(totals.activeDays)} now={totals.activeDays} before={before.activeDays} />
          </div>
          <p className="text-center text-xs text-muted-foreground">
            {data.ongoing ? t('Porównanie z tą samą częścią poprzedniego okresu.') : t('Porównanie z poprzednim okresem.')}
          </p>

          {data.topExercises.length > 0 && (
            <section data-tour="recap-lifted">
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

          <Button data-tour="recap-share" type="button" className="w-full" onClick={() => setShareOpen(true)}>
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
