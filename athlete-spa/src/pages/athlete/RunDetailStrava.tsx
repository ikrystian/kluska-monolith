'use client';

import { apiFetch } from '@/lib/api-client';
import { lazy, Suspense, useState, useEffect, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';
import { Activity, Calendar, Clock, Route, TrendingUp, Heart, Mountain, Zap, Trophy, User } from 'lucide-react';
import * as polyline from 'polyline-encoded';
import {
  buildKmSegments,
  cumulativeDistances,
  samplesFromStreams,
  type LatLngTuple,
  type PaceSample,
} from '@/lib/run-pace';
import { useThresholdPace } from '@/hooks/useThresholdPace';
import { ActivityRecords } from '@/components/records/ActivityRecords';
import { runRecordItem, useRunRecords } from '@/components/records/activity-records';
import { PaceDistribution } from '@/components/running/PaceDistribution';
import { useHeaderTitle } from '@/contexts/HeaderTitleContext';
import { formatDate, formatDecimal, plural, t } from '@/i18n';

// Mapbox GL + its CSS only load when an activity that actually has a route is opened.
const RouteMap = lazy(() =>
  import('@/components/running/RouteMap').then((m) => ({ default: m.RouteMap }))
);

interface StravaDetailedActivity {
  id: number;
  name: string;
  type: string;
  start_date: string;
  distance: number;
  moving_time: number;
  elapsed_time: number;
  total_elevation_gain?: number;
  elev_high?: number;
  elev_low?: number;
  average_speed?: number;
  max_speed?: number;
  average_heartrate?: number;
  max_heartrate?: number;
  average_cadence?: number;
  calories?: number;
  kudos_count?: number;
  comment_count?: number;
  athlete_count?: number;
  description?: string;
  splits_metric?: Array<{
    distance: number;
    elapsed_time: number;
    elevation_difference: number;
    moving_time: number;
    split: number;
    average_speed: number;
    average_heartrate?: number;
  }>;
  map?: {
    polyline?: string;
    summary_polyline?: string;
  };
}

/** Per-second Strava streams, flattened server-side to `{ key: data[] }`. */
interface StravaStreams {
  time?: number[];
  distance?: number[];
  latlng?: LatLngTuple[];
  velocity_smooth?: number[];
  moving?: boolean[];
}

function formatPace(speedMs: number) {
  if (!speedMs || speedMs === 0) return '-';
  const paceMinPerKm = 1000 / (speedMs * 60);
  const minutes = Math.floor(paceMinPerKm);
  const seconds = Math.round((paceMinPerKm - minutes) * 60);
  return `${minutes}:${seconds.toString().padStart(2, '0')}/km`;
}

function formatTime(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hours > 0) return `${hours}h ${minutes}m ${secs}s`;
  return `${minutes}m ${secs}s`;
}

/**
 * Dedicated page for a synced Strava activity, replacing the dialog that used
 * to show this inline on /athlete/running — a real route gives it a
 * shareable URL and back-navigation instead of modal state.
 */
export default function RunDetailStravaPage() {
  const { activityId } = useParams();
  const [activity, setActivity] = useState<StravaDetailedActivity | null>(null);
  const [streams, setStreams] = useState<StravaStreams | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useHeaderTitle(activity?.name);
  const { data: records } = useRunRecords(activityId ?? null, 'strava');

  useEffect(() => {
    if (!activityId) return;

    const fetchActivityDetails = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const response = await apiFetch(`/api/strava/activity/${activityId}`);
        if (!response.ok) {
          throw new Error(t('Nie udało się pobrać szczegółów aktywności: {status}', { status: response.status }));
        }
        const data = await response.json();
        setActivity(data.data);
        setStreams(data.streams ?? null);
      } catch (err) {
        console.error('Error fetching activity:', err);
        setError(err instanceof Error ? err.message : t('Nieznany błąd'));
      } finally {
        setIsLoading(false);
      }
    };

    fetchActivityDetails();
  }, [activityId]);

  const routePolyline = activity?.map?.polyline || activity?.map?.summary_polyline;

  // Route cut into kilometres, each coloured by Strava's own split pace
  const kmSegments = useMemo(() => {
    const splits = activity?.splits_metric;
    if (!activity || !splits?.length) return [];
    const splitPaces = splits.map((s) => (s.average_speed > 0 ? 1000 / s.average_speed : 0));

    // Full-resolution GPS stream with matching distances — exact kilometre boundaries
    if (streams?.latlng && streams.distance && streams.latlng.length === streams.distance.length) {
      return buildKmSegments(streams.latlng, streams.distance, splitPaces);
    }

    // Fallback: the (simplified) polyline, its length stretched to the recorded distance
    if (!routePolyline) return [];
    const coords = polyline.decode(routePolyline);
    const cumDist = cumulativeDistances(coords);
    const scale = cumDist[cumDist.length - 1] > 0 ? activity.distance / cumDist[cumDist.length - 1] : 1;
    return buildKmSegments(coords, cumDist.map((d) => d * scale), splitPaces);
  }, [activity, streams, routePolyline]);

  // Per-second velocity when streams are available, otherwise one sample per kilometre split
  const paceSamples = useMemo<PaceSample[]>(() => {
    if (streams?.time && streams.velocity_smooth) {
      const samples = samplesFromStreams(streams.time, streams.velocity_smooth, streams.moving);
      if (samples.length > 0) return samples;
    }
    return (activity?.splits_metric ?? [])
      .filter((s) => s.average_speed > 0 && s.moving_time > 0)
      .map((s) => ({ durationS: s.moving_time, speedMs: s.average_speed }));
  }, [activity, streams]);

  const { thresholdSecPerKm, source: thresholdSource, setThresholdPace } = useThresholdPace(
    activity?.average_speed ? 1000 / activity.average_speed / 1.15 : 300
  );

  return (
    <div className="page space-y-4">
      <ActivityRecords items={(records ?? []).map(runRecordItem)} />
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-[#FC4C02]" />
            {isLoading ? t('Ładowanie...') : activity?.name || t('Szczegóły aktywności')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {error && (
            <div className="rounded-lg bg-destructive/10 p-4 text-destructive">
              <p className="font-medium">{t('Błąd podczas ładowania')}</p>
              <p className="text-sm">{error}</p>
            </div>
          )}

          {isLoading ? (
            <div className="space-y-4">
              <Skeleton className="h-48 w-full" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-32 w-full" />
            </div>
          ) : activity ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary" className="bg-[#FC4C02]/10 text-[#FC4C02]">
                  {activity.type}
                </Badge>
                <span className="text-sm text-muted-foreground">
                  <Calendar className="inline h-4 w-4 mr-1" />
                  {formatDate(new Date(activity.start_date), 'EEEE, d MMMM yyyy, HH:mm')}
                </span>
              </div>

              {activity.description && (
                <p className="text-sm text-muted-foreground">{activity.description}</p>
              )}

              {routePolyline && (
                <div className="rounded-lg border overflow-hidden">
                  <Suspense fallback={<Skeleton className="h-[400px] w-full" />}>
                    <RouteMap polyline={routePolyline} segments={kmSegments} />
                  </Suspense>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-lg border p-4">
                  <div className="flex items-center gap-2 text-muted-foreground mb-1">
                    <Route className="h-4 w-4" />
                    <span className="text-xs">{t('Dystans')}</span>
                  </div>
                  <p className="text-2xl font-bold">{formatDecimal(activity.distance / 1000, 2)} km</p>
                </div>

                <div className="rounded-lg border p-4">
                  <div className="flex items-center gap-2 text-muted-foreground mb-1">
                    <Clock className="h-4 w-4" />
                    <span className="text-xs">{t('Czas ruchu')}</span>
                  </div>
                  <p className="text-2xl font-bold">{formatTime(activity.moving_time)}</p>
                </div>

                <div className="rounded-lg border p-4">
                  <div className="flex items-center gap-2 text-muted-foreground mb-1">
                    <TrendingUp className="h-4 w-4" />
                    <span className="text-xs">{t('Średnie tempo')}</span>
                  </div>
                  <p className="text-2xl font-bold">{formatPace(activity.average_speed || 0)}</p>
                </div>

                <div className="rounded-lg border p-4">
                  <div className="flex items-center gap-2 text-muted-foreground mb-1">
                    <Mountain className="h-4 w-4" />
                    <span className="text-xs">{t('Przewyższenie')}</span>
                  </div>
                  <p className="text-2xl font-bold">{Math.round(activity.total_elevation_gain || 0)} m</p>
                </div>
              </div>

              {(activity.average_heartrate || activity.calories || activity.max_speed) && (
                <>
                  <Separator />
                  <div className="grid grid-cols-2 gap-4">
                    {activity.average_heartrate && (
                      <div className="flex items-center gap-3">
                        <Heart className="h-5 w-5 text-destructive" />
                        <div>
                          <p className="text-xs text-muted-foreground">{t('Puls średni')}</p>
                          <p className="font-semibold">{Math.round(activity.average_heartrate)} bpm</p>
                        </div>
                      </div>
                    )}

                    {activity.max_heartrate && (
                      <div className="flex items-center gap-3">
                        <Heart className="h-5 w-5 text-destructive" />
                        <div>
                          <p className="text-xs text-muted-foreground">{t('Puls maks.')}</p>
                          <p className="font-semibold">{Math.round(activity.max_heartrate)} bpm</p>
                        </div>
                      </div>
                    )}

                    {activity.calories && (
                      <div className="flex items-center gap-3">
                        <Zap className="h-5 w-5 text-primary" />
                        <div>
                          <p className="text-xs text-muted-foreground">{t('Kalorie')}</p>
                          <p className="font-semibold">{activity.calories} kcal</p>
                        </div>
                      </div>
                    )}

                    {activity.max_speed && (
                      <div className="flex items-center gap-3">
                        <TrendingUp className="h-5 w-5 text-volt" />
                        <div>
                          <p className="text-xs text-muted-foreground">{t('Maks. tempo')}</p>
                          <p className="font-semibold">{formatPace(activity.max_speed)}</p>
                        </div>
                      </div>
                    )}

                    {activity.average_cadence && (
                      <div className="flex items-center gap-3">
                        <Activity className="h-5 w-5 text-run" />
                        <div>
                          <p className="text-xs text-muted-foreground">{t('Kadencja')}</p>
                          {/* i18n-ignore */}
                          <p className="font-semibold">{Math.round(activity.average_cadence)} spm</p>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}

              {(activity.kudos_count || activity.comment_count) && (
                <>
                  <Separator />
                  <div className="flex gap-6">
                    {activity.kudos_count !== undefined && activity.kudos_count > 0 && (
                      <div className="flex items-center gap-2">
                        <Trophy className="h-4 w-4 text-food" />
                        <span className="text-sm">{plural(activity.kudos_count, 'polubienie', 'polubienia', 'polubień')}</span>
                      </div>
                    )}
                    {activity.comment_count !== undefined && activity.comment_count > 0 && (
                      <div className="flex items-center gap-2">
                        <span className="text-sm">💬 {plural(activity.comment_count, 'komentarz', 'komentarze', 'komentarzy')}</span>
                      </div>
                    )}
                    {activity.athlete_count !== undefined && activity.athlete_count > 1 && (
                      <div className="flex items-center gap-2">
                        <User className="h-4 w-4" />
                        <span className="text-sm">{plural(activity.athlete_count, 'uczestnik', 'uczestników', 'uczestników')}</span>
                      </div>
                    )}
                  </div>
                </>
              )}

              {paceSamples.length > 0 && (
                <>
                  <Separator />
                  <PaceDistribution
                    samples={paceSamples}
                    thresholdSecPerKm={thresholdSecPerKm}
                    thresholdSource={thresholdSource}
                    onThresholdChange={setThresholdPace}
                  />
                </>
              )}

              {activity.splits_metric && activity.splits_metric.length > 0 && (
                <>
                  <Separator />
                  <div>
                    <h3 className="font-semibold mb-3">{t('Podziały na kilometry')}</h3>
                    <div className="space-y-2">
                      {activity.splits_metric.map((split, index) => (
                        <div
                          key={index}
                          className="flex items-center justify-between text-sm border-l-4 border-[#FC4C02] pl-3 py-1"
                          style={kmSegments[index] ? { borderLeftColor: kmSegments[index].color } : undefined}
                        >
                          <span className="font-medium">{t('Km {km}', { km: split.split })}</span>
                          <div className="flex gap-6">
                            <span>{formatTime(split.elapsed_time)}</span>
                            <span className="text-muted-foreground">{formatPace(split.average_speed)}</span>
                            {split.average_heartrate && (
                              <span className="text-destructive">{Math.round(split.average_heartrate)} bpm</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}

              <div className="flex justify-end">
                <a
                  href={`https://www.strava.com/activities/${activity.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 text-sm text-[#FC4C02] hover:underline"
                >
                  {t('Zobacz na Strava')}
                  <Activity className="h-4 w-4" />
                </a>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
