'use client';

import { apiFetch } from '@/lib/api-client';
import { lazy, Suspense, useState, useEffect, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { ExternalLink, MessageCircle, ThumbsUp, Users, Footprints } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { SectionHeader } from '@/components/ui/section';
import { Skeleton } from '@/components/ui/skeleton';
import * as polyline from 'polyline-encoded';
import {
  buildKmSegments,
  cumulativeDistances,
  samplesFromStreams,
  formatPaceSec,
  type LatLngTuple,
  type PaceSample,
} from '@/lib/run-pace';
import { useThresholdPace } from '@/hooks/useThresholdPace';
import { ActivityRecords } from '@/components/records/ActivityRecords';
import { runRecordItem, useRunRecords } from '@/components/records/activity-records';
import {
  RunDetailSkeleton,
  RunElevation,
  RunExtras,
  RunHero,
  RunInsights,
  RunSplits,
  type RunDetailSplit,
  type RunOverview,
} from '@/components/running/RunDetailSections';
import { STRAVA_COLOR } from '@/components/running/RunHistoryList';
import { useCollection, useUser } from '@/lib/db-hooks';
import { elevationProfile, secondHalfDelta, trackFromStreams } from '@/lib/run-insights';
import type { StravaActivity } from '@/lib/types';
import { PaceDistribution } from '@/components/running/PaceDistribution';
import { NotFound, ScreenLoadError } from '@/components/ui/states';
import { useHeaderTitle } from '@/contexts/HeaderTitleContext';
import { formatNumber, plural, t } from '@/i18n';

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
  altitude?: number[];
}

/**
 * Dedicated page for a synced Strava activity, replacing the dialog that used
 * to show this inline on /athlete/running — a real route gives it a
 * shareable URL and back-navigation instead of modal state. Same sections as
 * RunDetail, plus what only Strava knows (heart rate, calories, kudos).
 */
export default function RunDetailStravaPage() {
  const { activityId } = useParams();
  const [activity, setActivity] = useState<StravaDetailedActivity | null>(null);
  const [streams, setStreams] = useState<StravaStreams | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const retry = () => setAttempt(count => count + 1);

  useHeaderTitle(activity?.name);
  const { data: records } = useRunRecords(activityId ?? null, 'strava');

  useEffect(() => {
    if (!activityId) return;

    const fetchActivityDetails = async () => {
      setIsLoading(true);
      setNotFound(false);
      try {
        const response = await apiFetch(`/api/strava/activity/${activityId}`);
        if (!response.ok) {
          setNotFound(response.status === 404);
          throw new Error(`Failed to fetch: ${response.status}`);
        }
        const data = await response.json();
        setActivity(data.data);
        setStreams(data.streams ?? null);
      } catch (err) {
        console.error('Error fetching activity:', err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchActivityDetails();
  }, [activityId, attempt]);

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

  const splits = useMemo<RunDetailSplit[]>(
    () =>
      (activity?.splits_metric ?? [])
        .filter((s) => s.average_speed > 0)
        .map((s) => ({
          km: s.split,
          distanceM: s.distance,
          elapsedS: s.moving_time,
          avgPaceMinPerKm: 1000 / s.average_speed / 60,
          elevationGainM: Math.max(0, s.elevation_difference ?? 0),
          heartRate: s.average_heartrate,
        })),
    [activity]
  );

  const halfDelta = useMemo(
    () => (streams?.distance && streams.time ? secondHalfDelta(trackFromStreams(streams.distance, streams.time, streams.moving)) : null),
    [streams]
  );
  const profile = useMemo(
    () => (streams?.distance && streams.altitude ? elevationProfile(streams.distance, streams.altitude) : null),
    [streams]
  );

  const { user } = useUser();
  const { data: latest } = useCollection<StravaActivity>(
    user ? 'stravaActivities' : null,
    { ownerId: user?.uid },
    { sort: { date: -1 }, limit: 50 }
  );
  const recent = useMemo(
    () => latest?.map((a) => ({ date: a.date, distanceKm: a.distance / 1000, durationMin: a.movingTime / 60 })) ?? null,
    [latest]
  );

  if (isLoading) return <RunDetailSkeleton />;

  if (!activity && !notFound) return <ScreenLoadError onRetry={retry} />;

  if (!activity) {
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

  const run: RunOverview = {
    date: activity.start_date,
    distanceKm: activity.distance / 1000,
    durationMin: activity.moving_time / 60,
    avgPace: activity.average_speed ? 1000 / activity.average_speed / 60 : 0,
    notes: activity.description,
  };

  const extras = [
    ...(activity.average_heartrate ? [{ label: t('Śr. tętno'), value: String(Math.round(activity.average_heartrate)), unit: t('ud./min') }] : []),
    ...(activity.max_heartrate ? [{ label: t('Maks. tętno'), value: String(Math.round(activity.max_heartrate)), unit: t('ud./min') }] : []),
    ...(activity.calories ? [{ label: t('Kalorie'), value: formatNumber(Math.round(activity.calories)), unit: 'kcal' }] : []),
    ...(activity.max_speed ? [{ label: t('Maks. tempo'), value: formatPaceSec(1000 / activity.max_speed), unit: '/km' }] : []),
    // i18n-ignore
    ...(activity.average_cadence ? [{ label: t('Kadencja'), value: String(Math.round(activity.average_cadence)), unit: 'spm' }] : []),
  ];

  const social = [
    ...(activity.kudos_count ? [{ icon: ThumbsUp, text: plural(activity.kudos_count, 'polubienie', 'polubienia', 'polubień') }] : []),
    ...(activity.comment_count ? [{ icon: MessageCircle, text: plural(activity.comment_count, 'komentarz', 'komentarze', 'komentarzy') }] : []),
    ...((activity.athlete_count ?? 0) > 1
      ? [{ icon: Users, text: plural(activity.athlete_count!, 'uczestnik', 'uczestników', 'uczestników') }]
      : []),
  ];

  return (
    <div className="page space-y-6">
      <div data-tour="run-hero"><RunHero
        run={run}
        elevationGain={activity.total_elevation_gain ?? null}
        badge={
          <span
            className="inline-block rounded-full px-2.5 py-1 text-xs font-bold text-black"
            style={{ background: `var(--surface-shade), ${STRAVA_COLOR}` }}
          >
            Strava
          </span>
        }
      /></div>

      <ActivityRecords items={(records ?? []).map(runRecordItem)} />

      {routePolyline && (
        <section data-tour="run-route">
          <SectionHeader title={t('Trasa')} />
          <div className="-mx-4 overflow-hidden">
            <Suspense fallback={<Skeleton className="h-[340px] w-full rounded-none" />}>
              <RouteMap polyline={routePolyline} segments={kmSegments} lanes3d className="h-[340px]" />
            </Suspense>
          </div>
        </section>
      )}

      <RunInsights run={run} splits={splits} halfDelta={halfDelta} recent={recent} />

      <RunExtras items={extras} />

      <RunSplits splits={splits} segments={kmSegments} />

      {profile && <RunElevation profile={profile} />}

      {paceSamples.length > 0 && (
        <PaceDistribution
          samples={paceSamples}
          thresholdSecPerKm={thresholdSecPerKm}
          thresholdSource={thresholdSource}
          onThresholdChange={setThresholdPace}
        />
      )}

      <section data-tour="run-strava-extra" className="rule space-y-4 pt-4">
        {social.length > 0 && (
          <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {social.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-1.5">
                <Icon className="h-4 w-4 text-muted-foreground" /> {text}
              </li>
            ))}
          </ul>
        )}
        <Button asChild variant="secondary" className="w-full">
          <a href={`https://www.strava.com/activities/${activity.id}`} target="_blank" rel="noopener noreferrer">
            {t('Zobacz w Stravie')} <ExternalLink />
          </a>
        </Button>
      </section>
    </div>
  );
}
