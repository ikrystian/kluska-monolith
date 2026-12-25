import { useMemo, useState, type ReactNode } from 'react';
import { Heart, Mountain, Sparkles, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PhotoBanner } from '@/components/ui/photo-banner';
import { SectionHeader } from '@/components/ui/section';
import { Skeleton } from '@/components/ui/skeleton';
import { formatClock, formatKm } from '@/components/running/running-format';
import type { RunSplit } from '@/lib/geo';
import { photos, PHOTO_FOCUS } from '@/lib/photos';
import { fastestSplit, isFullSplit, type ElevationProfile } from '@/lib/run-insights';
import { formatPaceSec, type KmSegment } from '@/lib/run-pace';
import { cn } from '@/lib/utils';
import { formatDate, formatNumber, t } from '@/i18n';

/** What the detail sections need to know about a run, whichever source it came from. */
export interface RunOverview {
  date: string;
  distanceKm: number;
  durationMin: number;
  /** min/km */
  avgPace: number;
  notes?: string;
}

/** A split with the heart rate Strava adds to it. */
export type RunDetailSplit = RunSplit & { heartRate?: number };

/** The hero shows the light the run was run in. */
function photoForHour(hour: number): string {
  if (hour >= 5 && hour < 11) return photos.runPark;
  if (hour >= 11 && hour < 17) return photos.runStreet;
  if (hour >= 17 && hour < 22) return photos.runSunset;
  return photos.startDark;
}

function HeroStat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="min-w-0">
      <dt className="eyebrow truncate">{label}</dt>
      <dd className="num mt-1.5 text-[2rem]">
        {value}
        {unit && <span className="font-body ml-1 text-xs font-semibold text-muted-foreground">{unit}</span>}
      </dd>
    </div>
  );
}

/** Photo, the distance as the headline and the three numbers a runner looks for first. */
export function RunHero({
  run,
  badge,
  athleteName,
  elevationGain,
}: {
  run: RunOverview;
  /** Where the run came from, above the date. */
  badge?: ReactNode;
  /** Set when a trainer views an athlete's run. */
  athleteName?: string;
  /** `null` when the run has no altitude data. */
  elevationGain: number | null;
}) {
  const date = new Date(run.date);
  const photo = photoForHour(date.getHours());
  return (
    <section className="on-photo relative isolate -mx-4 -mt-2 overflow-hidden bg-neutral-900">
      <img
        src={photo}
        alt=""
        aria-hidden
        className="absolute inset-0 -z-10 h-full w-full object-cover"
        style={{ objectPosition: PHOTO_FOCUS[photo] ?? '50% 30%' }}
      />
      <span aria-hidden className="photo-scrim absolute inset-0 -z-10" />
      <div className="flex min-h-[27rem] flex-col justify-end px-5 pb-6 pt-16">
        {badge && <div className="mb-3">{badge}</div>}
        {athleteName && <p className="mb-1.5 text-[15px] font-semibold">{athleteName}</p>}
        <p className="eyebrow">{formatDate(date, 'EEEE, d MMMM yyyy, HH:mm')}</p>
        <h2 className="font-poster mt-3 text-[6rem]">
          {formatKm(run.distanceKm)}
          <span className="ml-2 text-[2rem]">km</span>
        </h2>
        {run.notes && (
          <p className="font-deck mt-3 whitespace-pre-line text-[1.1875rem] leading-snug text-foreground/90">{run.notes}</p>
        )}
        <dl className={cn('mt-6 grid gap-4 border-t border-white/25 pt-4', elevationGain === null ? 'grid-cols-2' : 'grid-cols-3')}>
          <HeroStat label={t('Czas')} value={formatClock(run.durationMin)} />
          <HeroStat label={t('Śr. tempo')} value={formatPaceSec(run.avgPace * 60)} unit="/km" />
          {elevationGain !== null && <HeroStat label={t('Podbiegi')} value={formatNumber(Math.round(elevationGain))} unit="m" />}
        </dl>
      </div>
    </section>
  );
}

function InsightTile({ label, value, unit, note, good }: { label: string; value: string; unit?: string; note: string; good?: boolean }) {
  return (
    <div className="rounded-2xl bg-card p-4">
      <p className="text-xs font-semibold text-muted-foreground">{label}</p>
      <p className={cn('num mt-3 text-[2.25rem]', good && 'text-volt')}>
        {value}
        {unit && <span className="font-body ml-1 text-xs font-semibold text-muted-foreground">{unit}</span>}
      </p>
      <p className="mt-1.5 text-[13px] leading-snug text-muted-foreground">{note}</p>
    </div>
  );
}

/** Differences below this are GPS noise, not pacing. */
const EVEN_PACE_S = 2;
const RECENT_RUNS = 10;
/** Fewer earlier runs than this don't make a "usual" run. */
const MIN_RECENT_RUNS = 3;

/** What stands out in this run, on its own and against the runs before it. */
export function RunInsights({
  run,
  splits,
  halfDelta,
  recent,
}: {
  run: RunOverview;
  splits: RunSplit[];
  /** s/km the second half was slower (+) or faster (−); `null` when unknown. */
  halfDelta: number | null;
  /** The athlete's runs, newest first; only those before this one count. */
  recent: Pick<RunOverview, 'date' | 'distanceKm' | 'durationMin'>[] | null;
}) {
  const usual = useMemo(() => {
    const before = (recent ?? [])
      .filter(r => new Date(r.date) < new Date(run.date) && r.distanceKm > 0 && r.durationMin > 0)
      .slice(0, RECENT_RUNS);
    if (before.length < MIN_RECENT_RUNS) return null;
    const distance = before.reduce((sum, r) => sum + r.distanceKm, 0);
    const duration = before.reduce((sum, r) => sum + r.durationMin, 0);
    return { distanceKm: distance / before.length, paceS: (duration / distance) * 60 };
  }, [recent, run.date]);

  const fastest = useMemo(() => fastestSplit(splits), [splits]);

  const tiles: ReactNode[] = [];
  if (fastest) {
    tiles.push(
      <InsightTile
        key="fastest"
        label={t('Najszybszy kilometr')}
        value={formatPaceSec(fastest.avgPaceMinPerKm * 60)}
        unit="/km"
        note={t('Kilometr {km}', { km: fastest.km })}
      />
    );
  }
  if (halfDelta !== null) {
    const even = Math.abs(halfDelta) < EVEN_PACE_S;
    tiles.push(
      <InsightTile
        key="halves"
        label={t('Druga połowa')}
        value={even ? t('Równo') : String(Math.round(Math.abs(halfDelta)))}
        unit={even ? undefined : 's/km'}
        note={even ? t('w tym samym tempie co pierwsza') : halfDelta < 0 ? t('szybciej niż pierwsza') : t('wolniej niż pierwsza')}
        good={!even && halfDelta < 0}
      />
    );
  }
  if (usual) {
    const km = run.distanceKm - usual.distanceKm;
    const pace = run.avgPace * 60 - usual.paceS;
    const evenKm = Math.abs(km) < 0.1;
    const evenPace = Math.abs(pace) < EVEN_PACE_S;
    tiles.push(
      <InsightTile
        key="distance"
        label={t('Dystans')}
        value={evenKm ? t('Równo') : formatKm(Math.abs(km), 1)}
        unit={evenKm ? undefined : 'km'}
        note={evenKm ? t('tyle co zwykle') : km > 0 ? t('dłużej niż zwykle') : t('krócej niż zwykle')}
        good={!evenKm && km > 0}
      />,
      <InsightTile
        key="pace"
        label={t('Tempo')}
        value={evenPace ? t('Równo') : formatPaceSec(Math.abs(pace))}
        unit={evenPace ? undefined : 'min/km'}
        note={evenPace ? t('tyle co zwykle') : pace < 0 ? t('szybciej niż zwykle') : t('wolniej niż zwykle')}
        good={!evenPace && pace < 0}
      />
    );
  }
  if (tiles.length === 0) return null;

  return (
    <section>
      <SectionHeader title={t('W tym biegu')} />
      <div className="grid grid-cols-2 gap-3">{tiles}</div>
      {usual && (
        <p className="mt-2.5 text-xs text-muted-foreground">{t('„Zwykle” to średnia z biegów zapisanych przed tym (do 10 ostatnich).')}</p>
      )}
    </section>
  );
}

/** Way into the coach's written summary of the run. */
export function CoachSummaryBanner({ onOpen }: { onOpen: () => void }) {
  return (
    <PhotoBanner
      src={photos.restTrack}
      title={t('Co na to trener?')}
      deck={t('Krótki komentarz do Twojego biegu.')}
      heightClassName="min-h-[17rem]"
      // Cropped higher than the shared focus, so the face stays in the wide frame.
      className="[&>img]:object-[50%_8%]!"
    >
      <Button className="mt-4 self-start" onClick={onOpen}>
        <Sparkles /> {t('Zobacz podsumowanie')}
      </Button>
    </PhotoBanner>
  );
}

const COLLAPSED_SPLITS = 8;
/** Runs steadier than this keep bars of similar length instead of magnifying a second or two. */
const MIN_SPREAD_S = 30;

/** One roomy row per kilometre: the longer the bar, the faster the kilometre. Colours match the map. */
export function RunSplits({ splits, segments }: { splits: RunDetailSplit[]; segments: KmSegment[] }) {
  const [expanded, setExpanded] = useState(false);
  if (splits.length === 0) return null;

  const paces = splits.map(split => split.avgPaceMinPerKm * 60);
  const fastestPace = Math.min(...paces);
  const spread = Math.max(MIN_SPREAD_S, Math.max(...paces) - fastestPace);
  const best = fastestSplit(splits);
  const colors = new Map(segments.map(segment => [segment.km, segment.color]));
  // One or two leftover rows aren't worth a button.
  const collapsible = splits.length > COLLAPSED_SPLITS + 2;
  const visible = collapsible && !expanded ? splits.slice(0, COLLAPSED_SPLITS) : splits;

  return (
    <section>
      <SectionHeader title={t('Kilometry')} />
      <p className="-mt-1 mb-4 text-[13px] text-muted-foreground">{t('Im dłuższy pasek, tym szybszy kilometr.')}</p>
      <ol className="space-y-5">
        {visible.map((split, index) => (
          <li key={split.km} className="flex items-center gap-4">
            <span className="num w-8 shrink-0 text-center text-[1.75rem] text-muted-foreground">{split.km}</span>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-3">
                <span className="num text-[1.5rem]">
                  {formatPaceSec(paces[index])}
                  <span className="font-body ml-1 text-xs font-semibold text-muted-foreground">/km</span>
                </span>
                <span className="flex items-center gap-3 text-[13px] text-muted-foreground">
                  {split === best && (
                    <span className="flex items-center gap-1 font-semibold text-volt">
                      <Trophy className="h-3.5 w-3.5" /> {t('Najszybszy')}
                    </span>
                  )}
                  {!!split.heartRate && (
                    <span className="flex items-center gap-1 tabular-nums">
                      <Heart className="h-3.5 w-3.5 text-destructive" /> {Math.round(split.heartRate)}
                    </span>
                  )}
                  {!isFullSplit(split) && <span>{Math.round(split.distanceM)} m</span>}
                  {split.elevationGainM > 1 && (
                    <span className="flex items-center gap-1 tabular-nums">
                      <Mountain className="h-3.5 w-3.5" /> {Math.round(split.elevationGainM)} m
                    </span>
                  )}
                </span>
              </div>
              <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-secondary">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${100 - ((paces[index] - fastestPace) / spread) * 65}%`,
                    background: `var(--surface-shade), ${colors.get(split.km) ?? 'hsl(var(--run))'}`,
                  }}
                />
              </div>
            </div>
          </li>
        ))}
      </ol>
      {collapsible && (
        <Button variant="secondary" className="mt-5 w-full" onClick={() => setExpanded(open => !open)}>
          {expanded ? t('Pokaż mniej') : t('Pokaż wszystkie')}
        </Button>
      )}
    </section>
  );
}

/** Flat routes are drawn flat: the chart never spans less than this. */
const MIN_ELEVATION_RANGE_M = 20;

export function RunElevation({ profile }: { profile: ElevationProfile }) {
  const { samples, min, max, totalKm } = profile;
  const range = Math.max(MIN_ELEVATION_RANGE_M, max - min);
  const line = samples
    .map(({ km, alt }, i) => `${i ? 'L' : 'M'}${((km / (totalKm || 1)) * 100).toFixed(2)} ${(96 - ((alt - min) / range) * 88).toFixed(2)}`)
    .join('');
  const x0 = ((samples[0].km / (totalKm || 1)) * 100).toFixed(2);

  return (
    <section>
      <SectionHeader title={t('Profil trasy')} />
      <div className="rounded-2xl bg-card p-4">
        <dl className="flex gap-8">
          <div>
            <dt className="text-xs font-semibold text-muted-foreground">{t('Najniżej')}</dt>
            <dd className="num mt-1 text-[1.5rem]">{formatNumber(Math.round(min))} m</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-muted-foreground">{t('Najwyżej')}</dt>
            <dd className="num mt-1 text-[1.5rem]">{formatNumber(Math.round(max))} m</dd>
          </div>
        </dl>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="mt-4 h-32 w-full text-run" role="img" aria-label={t('Profil trasy')}>
          <defs>
            <linearGradient id="run-elevation" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="currentColor" stopOpacity="0.45" />
              <stop offset="1" stopColor="currentColor" stopOpacity="0.05" />
            </linearGradient>
          </defs>
          <path d={`${line}L100 100L${x0} 100Z`} fill="url(#run-elevation)" />
          <path d={line} fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <div className="mt-2 flex justify-between text-xs tabular-nums text-muted-foreground">
          <span>{t('Start')}</span>
          <span>{formatKm(totalKm, 1)} km</span>
        </div>
      </div>
    </section>
  );
}

/** Extra numbers a source reports (heart rate, calories…), two per row. */
export function RunExtras({ items }: { items: { label: string; value: string; unit?: string }[] }) {
  if (items.length === 0) return null;
  return (
    <section>
      <SectionHeader title={t('Więcej danych')} />
      <dl className="grid grid-cols-2 gap-x-6 gap-y-6">
        {items.map(item => (
          <div key={item.label}>
            <dt className="text-xs font-semibold text-muted-foreground">{item.label}</dt>
            <dd className="num mt-1.5 text-[1.75rem]">
              {item.value}
              {item.unit && <span className="font-body ml-1 text-xs font-semibold text-muted-foreground">{item.unit}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function RunDetailSkeleton() {
  return (
    <div className="page space-y-8">
      <Skeleton className="-mx-4 -mt-2 h-[27rem] w-auto rounded-none" />
      <Skeleton className="h-[340px] rounded-2xl" />
      <div className="grid grid-cols-2 gap-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-32 rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
