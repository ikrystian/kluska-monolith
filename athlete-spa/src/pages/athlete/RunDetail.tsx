'use client';

import { lazy, Suspense, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Footprints, Calendar, Clock, Route, TrendingUp, Mountain, Sparkles } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useDoc, useUser } from '@/lib/db-hooks';
import { ActivityRecords } from '@/components/records/ActivityRecords';
import { runRecordItem, useRunRecords } from '@/components/records/activity-records';
import { PetCheer } from '@/components/pet/PetCheer';
import { apiFetch } from '@/lib/api-client';
import { computeElevationGain, computeRunSplits } from '@/lib/geo';
import { buildKmSegments, cumulativeDistances, samplesFromPoints, type LatLngTuple, type PaceSample } from '@/lib/run-pace';
import { useThresholdPace } from '@/hooks/useThresholdPace';
import { PaceDistribution } from '@/components/running/PaceDistribution';
import { useHeaderTitle } from '@/contexts/HeaderTitleContext';
import { getRunningSessionName } from '@/components/running/running-format';
import type { RunningSession, UserProfile } from '@/lib/types';
import { formatDate, formatDecimal, formatNumber, t } from '@/i18n';

// Mapbox GL + its CSS only load when a run with a saved route is opened.
const RouteMap = lazy(() =>
  import('@/components/running/RouteMap').then((m) => ({ default: m.RouteMap }))
);

function formatPace(pace: number) {
  if (!pace || !Number.isFinite(pace)) return '-';
  const minutes = Math.floor(pace);
  const seconds = Math.round((pace - minutes) * 60);
  return `${minutes}:${seconds.toString().padStart(2, '0')}/km`;
}

function formatTime(totalSeconds: number) {
  const seconds = Math.round(totalSeconds);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hours > 0) return `${hours}h ${minutes}m ${secs}s`;
  return `${minutes}m ${secs}s`;
}

/**
 * Dedicated page for a manually-logged or GPS-tracked run.
 *
 * Mirrors RunDetailStrava's layout (stat grid + per-km splits) so a run
 * recorded in-app reads the same way as one synced from Strava — built from
 * our own stored GPS points (incl. altitude) instead of a third-party API,
 * so heart-rate/cadence/kudos sections Strava has don't apply here.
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

  const { data: records } = useRunRecords(session?.id ?? null);

  const [isSummaryOpen, setIsSummaryOpen] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const [isSummaryLoading, setIsSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const splits = useMemo(() => (session?.points ? computeRunSplits(session.points) : []), [session?.points]);
  const elevationGain = useMemo(
    () => (session?.points ? computeElevationGain(session.points) : 0),
    [session?.points]
  );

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
        body: JSON.stringify({ elevationGainM: elevationGain, splits }),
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
    return (
      <div className="page">
        <Card>
          <CardHeader>
            <Skeleton className="h-7 w-3/4 mb-2" />
            <Skeleton className="h-4 w-1/2" />
          </CardHeader>
          <CardContent className="space-y-6">
            <Skeleton className="h-[400px] w-full" />
            <div className="grid grid-cols-2 gap-4">
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="page text-center">
        <h2 className="text-xl font-semibold">{t('Nie znaleziono biegu')}</h2>
        <p className="text-muted-foreground">{t('Nie można załadować szczegółów tego biegu.')}</p>
      </div>
    );
  }

  const rewardDistance = session.rewards ? formatNumber(session.rewards.distanceKm, { maximumFractionDigits: 1 }) : '';

  return (
    <div className="page space-y-4">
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
      <ActivityRecords items={(records ?? []).map(runRecordItem)} />
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {formatDate(new Date(session.date), 'EEEE, d MMMM yyyy, HH:mm')}
            {isOwn && (
              <Button variant="outline" size="sm" className="ml-auto" onClick={handleOpenSummary}>
                <Sparkles className="mr-2 h-4 w-4" /> {t('Zobacz podsumowanie')}
              </Button>
            )}
          </CardTitle>
          {!isOwn && athlete?.name && <p className="text-sm text-muted-foreground">{athlete.name}</p>}
        </CardHeader>
        <CardContent>
          <div className="space-y-6">

            {session.notes && <p className="text-sm text-muted-foreground">{session.notes}</p>}

            {session.polyline && (
              <div className="rounded-lg border overflow-hidden">
                <Suspense fallback={<Skeleton className="h-[400px] w-full" />}>
                  <RouteMap polyline={session.polyline} segments={kmSegments} />
                </Suspense>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-lg border p-4">
                <div className="flex items-center gap-2 text-muted-foreground mb-1">
                  <Route className="h-4 w-4" />
                  <span className="text-xs">{t('Dystans')}</span>
                </div>
                <p className="text-2xl font-bold">{formatDecimal(session.distance, 2)} km</p>
              </div>

              <div className="rounded-lg border p-4">
                <div className="flex items-center gap-2 text-muted-foreground mb-1">
                  <Clock className="h-4 w-4" />
                  <span className="text-xs">{t('Czas ruchu')}</span>
                </div>
                <p className="text-2xl font-bold">{formatTime(session.duration * 60)}</p>
              </div>

              <div className="rounded-lg border p-4">
                <div className="flex items-center gap-2 text-muted-foreground mb-1">
                  <TrendingUp className="h-4 w-4" />
                  <span className="text-xs">{t('Średnie tempo')}</span>
                </div>
                <p className="text-2xl font-bold">{formatPace(session.avgPace)}</p>
              </div>

              <div className="rounded-lg border p-4">
                <div className="flex items-center gap-2 text-muted-foreground mb-1">
                  <Mountain className="h-4 w-4" />
                  <span className="text-xs">{t('Przewyższenie')}</span>
                </div>
                <p className="text-2xl font-bold">{Math.round(elevationGain)} m</p>
              </div>
            </div>

            {paceSamples.length > 0 && (
              <>
                <Separator />
                <PaceDistribution
                  samples={paceSamples}
                  thresholdSecPerKm={thresholdSecPerKm}
                  thresholdSource={thresholdSource}
                  onThresholdChange={setThresholdPace}
                  isOwn={isOwn}
                />
              </>
            )}

            {splits.length > 0 && (
              <>
                <Separator />
                <div>
                  <h3 className="font-semibold mb-3">{t('Podziały na kilometry')}</h3>
                  <div className="space-y-2">
                    {splits.map((split, index) => (
                      <div
                        key={split.km}
                        className="flex items-center justify-between text-sm border-l-4 border-primary pl-3 py-1"
                        style={kmSegments[index] ? { borderLeftColor: kmSegments[index].color } : undefined}
                      >
                        <span className="font-medium">
                          {t('Km {km}', { km: split.km })}
                          {split.distanceM < 950 && ` (${Math.round(split.distanceM)} m)`}
                        </span>
                        <div className="flex gap-6">
                          <span>{formatTime(split.elapsedS)}</span>
                          <span className="text-muted-foreground">{formatPace(split.avgPaceMinPerKm)}</span>
                          {split.elevationGainM > 1 && (
                            <span className="flex items-center gap-1 text-muted-foreground">
                              <Mountain className="h-3 w-3" />
                              {Math.round(split.elevationGainM)}m
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </CardContent>
      </Card>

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
