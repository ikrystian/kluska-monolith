'use client';

import { lazy, Suspense, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Skeleton } from '@/components/ui/skeleton';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { RUN_LIST_OMIT, useCollection, useDoc, useUpdateDoc, useUser } from '@/lib/db-hooks';
import { ActivityRecords } from '@/components/records/ActivityRecords';
import { runRecordItem, useRunRecords } from '@/components/records/activity-records';
import { PetCheer } from '@/components/pet/PetCheer';
import { apiFetch } from '@/lib/api-client';
import { SectionHeader } from '@/components/ui/section';
import { computeElevationGain, computeRunSplits } from '@/lib/geo';
import { buildKmSegments, cumulativeDistances, samplesFromPoints, type LatLngTuple, type PaceSample } from '@/lib/run-pace';
import { profileFromPoints, secondHalfDelta, trackFromPoints } from '@/lib/run-insights';
import { useThresholdPace } from '@/hooks/useThresholdPace';
import { PaceDistribution } from '@/components/running/PaceDistribution';
import { useHeaderTitle } from '@/contexts/HeaderTitleContext';
import { CoachSummaryBanner, RunDetailSkeleton, RunElevation, RunHero, RunInsights, RunSplits, type RunOverview } from '@/components/running/RunDetailSections';
import { getRunningSessionName } from '@/components/running/running-format';
import { NotFound } from '@/components/ui/states';
import { Check, Download, Footprints, Loader2, Route } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSaveFile } from '@/hooks/useSaveFile';
import { useToast } from '@/hooks/use-toast';
import { buildGpx } from '@/lib/gpx';
import { canCorrectRoutes, correctRunRoute, useIsCorrectingRoute, type CorrectionOutcome } from '@/lib/run-route-correction';
import type { RunningSession, UserProfile } from '@/lib/types';
import { formatNumber, t } from '@/i18n';

// Mapbox GL + its CSS only load when a run with a saved route is opened.
const RouteMap = lazy(() =>
  import('@/components/running/RouteMap').then((m) => ({ default: m.RouteMap }))
);

const toOverview = (session: RunningSession): RunOverview => ({
  date: session.date,
  distanceKm: session.distance,
  durationMin: session.duration,
  avgPace: session.avgPace,
  notes: session.notes,
});

/**
 * Dedicated page for a manually-logged or GPS-tracked run.
 *
 * Laid out like a magazine story: photo with the key numbers, the route, what
 * stood out, then kilometres, elevation and pace zones, each in its own section.
 * Everything is computed from our own stored GPS points; manually logged runs
 * have none, so they only show the sections their data supports.
 */
export default function RunDetailPage() {
  const { sessionId } = useParams();

  const { data: session, isLoading } = useDoc<RunningSession>('runningSessions', sessionId ?? null);

  // A trainer opens an athlete's run from the feed or a notification: same details, minus the owner's own actions.
  const { user } = useUser();
  const isOwn = !session || !user || session.ownerId === user.uid;
  const { data: athlete } = useDoc<UserProfile>('users', isOwn ? null : session.ownerId);

  const runName = useMemo(() => (session ? getRunningSessionName(session) : null), [session]);
  useHeaderTitle(runName);

  const { save: saveFile, isSaving: isExporting } = useSaveFile();

  const { toast } = useToast();
  const { updateDoc } = useUpdateDoc();
  const isCorrecting = useIsCorrectingRoute(session?.id);

  const handleCorrectRoute = async (run: RunningSession) => {
    const messages: Record<CorrectionOutcome, string> = {
      corrected: t('Trasa dopasowana do mapy'),
      unchanged: t('Trasa już zgadza się z mapą'),
      'off-path': t('W pobliżu trasy nie ma ścieżek z mapy, więc zostaje bez zmian.'),
      failed: t('Nie udało się dopasować trasy. Sprawdź internet i spróbuj ponownie.'),
    };
    try {
      // The save refreshes this screen, map included.
      const outcome = await correctRunRoute(run, updateDoc);
      toast({ title: messages[outcome], variant: outcome === 'failed' ? 'destructive' : 'default' });
    } catch {
      toast({ title: t('Nie udało się zapisać dopasowanej trasy.'), variant: 'destructive' });
    }
  };

  const { data: records } = useRunRecords(session?.id ?? null);

  const [isSummaryOpen, setIsSummaryOpen] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const [isSummaryLoading, setIsSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const splits = useMemo(() => (session?.points ? computeRunSplits(session.points) : []), [session?.points]);
  const elevationGain = useMemo(
    () => (session?.points?.some(p => p.alt != null) ? computeElevationGain(session.points) : null),
    [session?.points]
  );

  const halfDelta = useMemo(() => (session?.points ? secondHalfDelta(trackFromPoints(session.points)) : null), [session?.points]);
  const profile = useMemo(() => (session?.points ? profileFromPoints(session.points) : null), [session?.points]);

  const { data: latest } = useCollection<RunningSession>(
    session ? 'runningSessions' : null,
    { ownerId: session?.ownerId },
    { sort: { date: -1 }, limit: 50, omit: RUN_LIST_OMIT }
  );
  const recent = useMemo(() => latest?.map(toOverview) ?? null, [latest]);

  // Fetched once per run; reopening the dialog reuses the saved summary
  const handleOpenSummary = async () => {
    setIsSummaryOpen(true);
    if (summary || isSummaryLoading) return;

    setIsSummaryLoading(true);
    setSummaryError(null);
    try {
      const response = await apiFetch(`/api/athlete/running/${sessionId}/summary`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ elevationGainM: elevationGain ?? 0, splits }),
      });
      if (!response.ok) throw new Error(`Status ${response.status}`);
      const data = await response.json();
      setSummary(data.summary);
    } catch {
      setSummaryError(t('Trener chwilowo nie odpowiada. Spróbuj ponownie za chwilę.'));
    } finally {
      setIsSummaryLoading(false);
    }
  };

  // Route cut into kilometres, each coloured by its split pace
  const kmSegments = useMemo(() => {
    if (!session?.points || splits.length === 0) return [];
    const coords: LatLngTuple[] = session.points.map((p) => [p.lat, p.lng]);
    return buildKmSegments(coords, cumulativeDistances(coords), splits.map((s) => s.avgPaceMinPerKm * 60));
  }, [session?.points, splits]);

  // GPS runs give a real distribution; manually logged ones only have the average pace
  const paceSamples = useMemo<PaceSample[]>(() => {
    if (!session) return [];
    if (session.points && session.points.length > 1) return samplesFromPoints(session.points);
    const seconds = session.duration * 60;
    return seconds > 0 && session.distance > 0 ? [{ durationS: seconds, speedMs: (session.distance * 1000) / seconds }] : [];
  }, [session]);

  const { thresholdSecPerKm, source: thresholdSource, setThresholdPace } = useThresholdPace(
    session?.avgPace ? (session.avgPace * 60) / 1.15 : 300,
    session?.ownerId
  );

  if (isLoading) {
    return <RunDetailSkeleton />;
  }

  if (!session) {
    return (
      <NotFound
        icon={Footprints}
        title={t('Nie znaleziono biegu')}
        description={t('Nie można załadować szczegółów tego biegu.')}
        backTo="/athlete/running"
        backLabel={t('Wróć do biegów')}
      />
    );
  }

  const run = toOverview(session);
  const rewardDistance = session.rewards ? formatNumber(session.rewards.distanceKm, { maximumFractionDigits: 1 }) : '';

  return (
    <div className="page space-y-6">
      <div data-tour="run-hero"><RunHero run={run} athleteName={isOwn ? undefined : athlete?.name} elevationGain={elevationGain} /></div>

      {isOwn && session.rewards && (
        <PetCheer
          pet={session.rewards.pet}
          coins={session.rewards.coins}
          multiplier={session.rewards.multiplier}
          weekStreak={session.rewards.weekStreak}
          chest={session.rewards.chest}
          effort={
            session.rewards.longestRun
              ? t('{distance} km — Twój najdłuższy bieg', { distance: rewardDistance })
              : `${rewardDistance} km`
          }
        />
      )}
      <div data-tour="run-records"><ActivityRecords items={(records ?? []).map(runRecordItem)} /></div>

      {session.polyline && (
        <section data-tour="run-route">
          <SectionHeader title={t('Trasa')} />
          <div className="-mx-4 overflow-hidden">
            <Suspense fallback={<Skeleton className="h-[340px] w-full rounded-none" />}>
              <RouteMap polyline={session.polyline} segments={kmSegments} lanes3d className="h-[340px]" />
            </Suspense>
          </div>
          {isOwn && session.points && session.points.length > 1 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {canCorrectRoutes && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isCorrecting || Boolean(session.routeMatchedAt)}
                  onClick={() => void handleCorrectRoute(session)}
                >
                  {isCorrecting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : session.routeMatchedAt ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <Route className="h-4 w-4" />
                  )}
                  {isCorrecting
                    ? t('Dopasowuję trasę…')
                    : session.routeMatchedAt
                      ? t('Trasa dopasowana do mapy')
                      : t('Dopasuj trasę do mapy')}
                </Button>
              )}
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isExporting}
                onClick={() => {
                  const points = session.points ?? [];
                  void saveFile(async () => ({
                    name: `bieg-${session.date.slice(0, 10)}.gpx`,
                    text: buildGpx(points, runName ?? t('Bieg')),
                    type: 'application/gpx+xml',
                  }));
                }}
              >
                {isExporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                {t('Eksportuj GPX')}
              </Button>
            </div>
          )}
        </section>
      )}

      <div data-tour="run-insights"><RunInsights run={run} splits={splits} halfDelta={halfDelta} recent={recent} /></div>

      {isOwn && <CoachSummaryBanner onOpen={handleOpenSummary} />}

      <div data-tour="run-splits"><RunSplits splits={splits} segments={kmSegments} /></div>

      {profile && <RunElevation profile={profile} />}

      {paceSamples.length > 0 && (
        <PaceDistribution
          samples={paceSamples}
          thresholdSecPerKm={thresholdSecPerKm}
          thresholdSource={thresholdSource}
          onThresholdChange={setThresholdPace}
          isOwn={isOwn}
        />
      )}

      <Dialog open={isSummaryOpen} onOpenChange={setIsSummaryOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t('Podsumowanie biegu')}</DialogTitle>
          </DialogHeader>
          <div className="flex items-start gap-4">
            <Avatar className="h-16 w-16 shrink-0 ring-4 ring-primary/20">
              <AvatarFallback className="bg-primary/10 text-3xl">🏋️</AvatarFallback>
            </Avatar>
            <div className="flex-1 rounded-2xl rounded-tl-none bg-muted p-4 text-sm leading-relaxed">
              {isSummaryLoading ? (
                <div className="space-y-2">
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-5/6" />
                  <Skeleton className="h-4 w-2/3" />
                </div>
              ) : summaryError ? (
                <p className="text-lg">{summaryError}</p>
              ) : (
                <p>{summary}</p>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
