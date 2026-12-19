'use client';

import { apiFetch } from '@/lib/api-client';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ChevronRight,
  Footprints,
  Gauge,
  Loader2,
  Music,
  Play,
  Plus,
  RefreshCw,
  Route,
  Timer,
  Trophy,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/section';
import { useToast } from '@/hooks/use-toast';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { RUN_LIST_OMIT, useCollection, useUser, useDoc } from '@/lib/db-hooks';
import type { RunningProgram, RunningSession, StravaActivity, UserProfile } from '@/lib/types';
import { tint } from '@/components/profile/profile-ui';
import { StartRunDialog } from '@/components/running/StartRunDialog';
import { ManualRunSheet } from '@/components/running/ManualRunSheet';
import { WeeklySummary } from '@/components/running/WeeklySummary';
import { RunHistoryList, STRAVA_COLOR } from '@/components/running/RunHistoryList';
import { ActiveChallenges } from '@/components/challenges/ActiveChallenges';
import {
  formatHours,
  formatKm,
  formatPace,
  fromSession,
  fromStrava,
  runTitle,
  type RunActivity,
} from '@/components/running/running-format';
import { TourAnchor } from '@/components/tour/TourAnchor';
import { AdSlot } from '@/components/ads/AdSlot';
import { plural, t } from '@/i18n';
import { photos, PHOTO_FOCUS } from '@/lib/photos';

type SourceFilter = 'all' | 'app' | 'strava';

const SOURCE_FILTERS: { id: SourceFilter; label: string }[] = [
  { id: 'all', label: t('Wszystkie') },
  { id: 'app', label: t('Aplikacja') },
  { id: 'strava', label: 'Strava' },
];

/** Shortest run that counts towards the fastest-pace record, so a 200 m sprint doesn't win. */
const PACE_RECORD_MIN_KM = 1;

function StatTile({
  icon: Icon,
  color,
  label,
  value,
  isLoading,
}: {
  icon: LucideIcon;
  color: string;
  label: string;
  value: string;
  isLoading: boolean;
}) {
  return (
    <div className="rounded-2xl bg-card p-4">
      <span className="grid h-9 w-9 place-items-center" style={{ color }}>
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

function RecordRow({ icon: Icon, label, run, value }: { icon: LucideIcon; label: string; run: RunActivity; value: string }) {
  const content = (
    <>
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[hsl(var(--chart-5)/0.15)] text-[hsl(var(--chart-5))]">
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="truncate text-sm font-semibold">{runTitle(run)}</p>
      </div>
      <span className="shrink-0 font-display text-xl font-bold tabular-nums">{value}</span>
      {run.href && <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/70" />}
    </>
  );
  const className = 'flex items-center gap-3 px-4 py-3';
  return run.href ? (
    <Link
      to={run.href}
      state={{ title: runTitle(run) }}
      className={cn(className, 'transition-colors hover:bg-secondary/50 active:bg-secondary')}
    >
      {content}
    </Link>
  ) : (
    <div className={className}>{content}</div>
  );
}

function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between gap-3 px-1">
      <h2 className="text-[15px] font-semibold leading-tight">{children}</h2>
      {action}
    </div>
  );
}

export default function RunningPage() {
  const navigate = useNavigate();
  const { user } = useUser();
  const { toast } = useToast();
  const [manualOpen, setManualOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [quickRunDialogOpen, setQuickRunDialogOpen] = useState(false);
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');

  // Recording needs the device's GPS; browsers without it keep the manual form.
  const supportsGeolocation = typeof navigator !== 'undefined' && 'geolocation' in navigator;

  const { data: userProfile } = useDoc<UserProfile>('users', user?.uid || null);
  const isStravaConnected = !!userProfile?.stravaConnected;

  const { data: runningSessions, isLoading: isLoadingManual, refetch: refetchManual } = useCollection<RunningSession>(
    user ? 'runningSessions' : null,
    { ownerId: user?.uid },
    { sort: { date: -1 }, omit: RUN_LIST_OMIT }
  );

  const { data: stravaActivities, isLoading: isLoadingStrava, refetch: refetchStrava } = useCollection<StravaActivity>(
    user ? 'stravaActivities' : null,
    { ownerId: user?.uid },
    { sort: { date: -1 } }
  );

  const { data: runningPrograms } = useCollection<RunningProgram>(
    supportsGeolocation ? 'runningPrograms' : null,
    { isActive: true }
  );

  const isLoading = isLoadingManual || isLoadingStrava;

  const runs = useMemo(
    () =>
      [...(runningSessions ?? []).map(fromSession), ...(stravaActivities ?? []).map(fromStrava)].sort(
        (a, b) => b.date.getTime() - a.date.getTime()
      ),
    [runningSessions, stravaActivities]
  );

  const stats = useMemo(() => {
    const totalDistance = runs.reduce((acc, r) => acc + r.distanceKm, 0);
    const totalDuration = runs.reduce((acc, r) => acc + r.durationMin, 0);
    const longest = runs.reduce<RunActivity | null>((best, r) => (!best || r.distanceKm > best.distanceKm ? r : best), null);
    const fastest = runs
      .filter(r => r.distanceKm >= PACE_RECORD_MIN_KM && r.avgPace > 0)
      .reduce<RunActivity | null>((best, r) => (!best || r.avgPace < best.avgPace ? r : best), null);
    return {
      totalRuns: runs.length,
      totalDistance,
      totalDuration,
      avgPace: totalDistance > 0 ? totalDuration / totalDistance : 0,
      longest,
      fastest,
    };
  }, [runs]);

  const hasStrava = (stravaActivities?.length ?? 0) > 0;
  const filteredRuns = sourceFilter === 'all' ? runs : runs.filter(r => r.source === sourceFilter);

  const startRecording = (programId: string) => {
    haptic('tap');
    navigate(`/athlete/running/record?programId=${programId}`);
  };

  const handleSyncStrava = async () => {
    setIsSyncing(true);
    try {
      const response = await apiFetch('/api/strava/sync', { method: 'POST' });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || t('Nie udało się zsynchronizować ze Strava.'));
      }

      const data = await response.json();
      haptic('success');
      toast({
        title: t('Zsynchronizowano'),
        description: t('Pobrano {activities} ze Strava.', {
          activities: plural(data.syncedCount, 'aktywność', 'aktywności', 'aktywności'),
        }),
      });
      refetchStrava();
    } catch (error) {
      toast({
        title: t('Błąd synchronizacji'),
        description: error instanceof Error ? error.message : t('Nie udało się zsynchronizować ze Strava.'),
        variant: 'destructive',
      });
    } finally {
      setIsSyncing(false);
    }
  };

  const openPrimary = () => {
    haptic('tap');
    if (supportsGeolocation) setQuickRunDialogOpen(true);
    else setManualOpen(true);
  };

  return (
    <div className="page space-y-5">
      <section data-tour="running-start" className="on-photo relative isolate -mx-4 -mt-2 overflow-hidden bg-neutral-900">
        <img
          src={photos.runSunset}
          alt=""
          aria-hidden
          className="absolute inset-0 -z-10 h-full w-full object-cover"
          style={{ objectPosition: PHOTO_FOCUS[photos.runSunset] }}
        />
        <span aria-hidden className="photo-scrim absolute inset-0 -z-10" />
        <div className="flex min-h-[20rem] flex-col justify-end px-5 pb-5 pt-16">
          <button type="button" onClick={openPrimary} className="group flex min-w-0 items-end justify-between gap-4 text-left">
            <span className="min-w-0">
              <span className="eyebrow block">{supportsGeolocation ? t('Trasa z GPS') : t('Bez GPS')}</span>
              <span className="font-poster mt-2 block text-[4rem]">{supportsGeolocation ? t('Biegnij') : t('Dodaj bieg')}</span>
            </span>
            <span className="mb-2 grid h-14 w-14 shrink-0 place-items-center rounded-md bg-lime text-lime-foreground transition-transform group-active:scale-[0.96]">
              {supportsGeolocation ? <Play className="h-6 w-6 fill-current" /> : <Plus className="h-6 w-6" />}
            </span>
          </button>
          {(supportsGeolocation || isStravaConnected) && (
            <div className="mt-4 flex gap-2 border-t border-white/25 pt-4">
              {supportsGeolocation && (
                <button
                  type="button"
                  onClick={() => setManualOpen(true)}
                  className="press inline-flex h-10 items-center gap-1.5 rounded-md border border-white/35 bg-white/10 px-3 text-sm font-semibold backdrop-blur-sm active:bg-white/20"
                >
                  <Plus className="h-4 w-4" /> {t('Dodaj bieg ręcznie')}
                </button>
              )}
              {isStravaConnected && (
                <button
                  type="button"
                  onClick={handleSyncStrava}
                  disabled={isSyncing}
                  aria-label={t('Pobierz biegi ze Strava')}
                  className="press grid h-10 w-10 place-items-center rounded-md border border-white/35 bg-white/10 backdrop-blur-sm active:bg-white/20"
                >
                  {isSyncing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      <TourAnchor name="running-week">
        <WeeklySummary runs={runs} isLoading={isLoading} />
      </TourAnchor>

      {/* Races with friends: live ones, or a way in for people who haven't tried. */}
      {user && !user.isGuest && (
        <ActiveChallenges
          title={t('Wyzwania')}
          emptyFallback={
            <Link to="/athlete/challenges" className="row-tap flex items-center gap-3 rounded-2xl bg-card px-4 py-3.5">
              <span
                className="grid h-10 w-10 shrink-0 place-items-center rounded-xl"
                style={{ backgroundColor: tint('hsl(var(--run))', 15), color: 'hsl(var(--run))' }}
              >
                <Trophy className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold leading-tight">{t('Ścigaj się ze znajomymi')}</span>
                <span className="block truncate text-xs text-muted-foreground">{t('Kto pierwszy przebiegnie 50 km? Rzuć wyzwanie.')}</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" />
            </Link>
          }
        />
      )}

      {supportsGeolocation && runningPrograms && runningPrograms.length > 0 && (
        <section>
          <SectionTitle>{t('Treningi od trenera')}</SectionTitle>
          <div className="no-scrollbar -mx-4 flex snap-x scroll-pl-4 gap-2.5 overflow-x-auto px-4">
            {runningPrograms.map(program => (
              <button
                key={program.id}
                type="button"
                onClick={() => startRecording(program.id)}
                className="group flex w-52 shrink-0 snap-start flex-col rounded-2xl bg-card p-3.5 text-left press-card"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-display text-5xl font-bold leading-none tabular-nums">
                    {formatKm(program.targetDistanceKm, program.targetDistanceKm % 1 ? 1 : 0)}
                    <span className="ml-1 font-body text-sm font-semibold text-muted-foreground">km</span>
                  </span>
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-lime text-lime-foreground">
                    <Play className="h-4 w-4 fill-current" />
                  </span>
                </div>
                <p className="mt-3 line-clamp-2 text-sm font-semibold leading-snug">{program.name}</p>
                {program.description && (
                  <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{program.description}</p>
                )}
                {program.cues.length > 0 && (
                  <p className="mt-auto flex items-center gap-1 pt-3 text-xs font-medium text-muted-foreground">
                    <Music className="h-3 w-3" />
                    {plural(program.cues.length, 'sygnał audio', 'sygnały audio', 'sygnałów audio')}
                  </p>
                )}
              </button>
            ))}
          </div>
        </section>
      )}

      {(isLoading || runs.length > 0) && (
        <section>
          <SectionTitle>{t('Łącznie')}</SectionTitle>
          <div className="grid grid-cols-2 gap-3">
            <StatTile icon={Route} color="hsl(var(--run))" label={t('Dystans')} value={`${formatKm(stats.totalDistance, 1)} km`} isLoading={isLoading} />
            <StatTile icon={Footprints} color="hsl(var(--run))" label={t('Biegi')} value={String(stats.totalRuns)} isLoading={isLoading} />
            <StatTile icon={Timer} color="hsl(var(--run))" label={t('Czas')} value={formatHours(stats.totalDuration)} isLoading={isLoading} />
            <StatTile icon={Gauge} color="hsl(var(--run))" label={t('Śr. tempo')} value={formatPace(stats.avgPace)} isLoading={isLoading} />
          </div>

          {!isLoading && (stats.longest || stats.fastest) && (
            <div className="stagger-rise mt-3 divide-y divide-border/60 overflow-hidden rounded-2xl bg-card">
              {stats.longest && (
                <RecordRow icon={Trophy} label={t('Najdłuższy bieg')} run={stats.longest} value={`${formatKm(stats.longest.distanceKm)} km`} />
              )}
              {stats.fastest && (
                <RecordRow icon={Zap} label={t('Najszybsze tempo (≥ {distance} km)', { distance: PACE_RECORD_MIN_KM })} run={stats.fastest} value={formatPace(stats.fastest.avgPace)} />
              )}
            </div>
          )}
        </section>
      )}

      <section data-tour="running-history">
        <SectionTitle
          action={
            hasStrava && runs.length > 0 ? (
              <div className="flex gap-1 segmented rounded-md border border-border p-0.5" role="tablist" aria-label={t('Źródło biegów')}>
                {SOURCE_FILTERS.map(f => (
                  <button
                    key={f.id}
                    type="button"
                    role="tab"
                    aria-selected={sourceFilter === f.id}
                    onClick={() => setSourceFilter(f.id)}
                    className={cn(
                      'press h-7 rounded-full px-3 text-xs font-semibold transition-colors',
                      sourceFilter === f.id ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            ) : undefined
          }
        >
          {t('Historia')}
        </SectionTitle>

        {isLoading ? (
          <div className="space-y-px overflow-hidden rounded-2xl bg-card">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 px-4 py-3.5">
                <Skeleton className="h-14 w-14 rounded-2xl" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-3 w-1/3" />
                  <Skeleton className="h-4 w-2/3" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredRuns.length > 0 ? (
          <RunHistoryList key={sourceFilter} runs={filteredRuns} />
        ) : runs.length > 0 ? (
          <EmptyState title={t('Brak biegów z tego źródła')} />
        ) : (
          <EmptyState photo={photos.runStreet}
            icon={Footprints}
            title={t('Brak biegów')}
            description={supportsGeolocation ? t('Nagraj pierwszy bieg z GPS albo dodaj go ręcznie.') : t('Dodaj swój pierwszy bieg.')}
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button size="sm" onClick={openPrimary}>
                  {supportsGeolocation ? t('Rozpocznij bieg') : t('Dodaj bieg')}
                </Button>
                {isStravaConnected && (
                  <Button size="sm" variant="secondary" style={{ color: STRAVA_COLOR }} onClick={handleSyncStrava} disabled={isSyncing}>
                    {t('Pobierz ze Strava')}
                  </Button>
                )}
              </div>
            }
          />
        )}
      </section>

      <AdSlot placement="running" />

      <StartRunDialog open={quickRunDialogOpen} onOpenChange={setQuickRunDialogOpen} />
      <ManualRunSheet open={manualOpen} onOpenChange={setManualOpen} onSaved={refetchManual} />
    </div>
  );
}
