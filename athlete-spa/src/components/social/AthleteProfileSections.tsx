import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { addDays, format, isAfter, startOfDay, startOfWeek, subMonths } from 'date-fns';
import { Area, AreaChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowRight, CalendarCheck, CalendarDays, Dumbbell, Flame, Heart, MapPin, Medal, Star, Target, Trophy, Weight, Zap, type LucideIcon } from 'lucide-react';
import { ChartContainer, type ChartConfig } from '@/components/ui/chart';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { SectionHeader } from '@/components/ui/section';
import { CountUp, EquatorCard, fmtNumber } from '@/components/dashboard/summary-visuals';
import { rarityOf, rewardIcon, tint } from '@/components/rewards/reward-meta';
import { ImageLightbox } from '@/components/shared/ImageLightbox';
import { Progress } from '@/components/ui/progress';
import { ChartTooltipBox } from '@/components/ui/chart-tooltip';
import { StatTile } from '@/components/ui/stat';
import { PostMedia, PostThumbnail } from './PostMedia';
import { resolveMediaUrl } from '@/lib/api-client';
import { resolveStoredImageUrl } from '@/lib/upload';
import { cn } from '@/lib/utils';
import { formatDate, formatDecimal, plural, pluralForm, t, tv } from '@/i18n';
import type { ProfileWorkoutSession } from '@/lib/opengym-stats/types';

/** Response of GET /api/public/profile/:id (loaded through `useAthleteProfile`). */
export interface AthleteProfileData {
  user: {
    id: string;
    name: string;
    avatarUrl?: string;
    location?: string;
    bio?: string;
    nickname?: string;
    socialLinks?: { instagram?: string; facebook?: string; twitter?: string };
    trainingLevel?: string;
    gender?: 'male' | 'female' | 'other';
    bodyweightKg?: number;
    memberSince: string;
    daysInApp: number;
  };
  stats: {
    totalWorkouts: number;
    totalTonnage: number;
    currentStreak: number;
    personalRecordsCount: number;
    avgWorkoutsPerWeek: number;
    bestWorkoutTonnage: number;
    longestStreak: number;
    totalRunningKm: number;
  };
  gamification: {
    level: number;
    experiencePoints: number;
    experienceToNextLevel: number;
    /** Missing on backends from before this screen was extended. */
    achievementBadges?: { id: string; name: string; icon?: string; iconUrl?: string; rarity: string }[];
    totalPointsEarned: number;
    currentFitCoins: number;
  };
  personalRecords: ProfileRecord[];
  favoriteGyms: { id: string; name: string; address: string; rating?: number; photoUrl?: string }[];
  volumeTrends: { date: string; volume: number }[];
  topExercises: { name: string; volume: number }[];
  activityCalendar: string[];
  recentWorkouts: { name: string; date: string; duration?: number; exerciseCount: number }[];
  socialPhotos: { id: string; imageUrl?: string; videoUrl?: string; description?: string; likesCount?: number; createdAt: string }[];
  workoutSessions?: ProfileWorkoutSession[];
  plannedMuscleLoad?: Record<string, number>;
}

export interface ProfileRecord {
  exerciseName: string;
  type: string;
  value: number;
  reps?: number;
  achievedAt: string;
}

/** Local midnight of a `yyyy-MM-dd` day, so it doesn't slip to the previous one west of UTC. */
const dayDate = (day: string) => new Date(`${day}T00:00:00`);

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <SectionHeader title={title} />
      {children}
    </section>
  );
}

/* ---------- Level ---------- */

export function LevelCard({ gamification }: { gamification: AthleteProfileData['gamification'] }) {
  const { level, experiencePoints: xp, experienceToNextLevel: needed } = gamification;
  // Older backends send the all-time total here, which says nothing about this level.
  const known = needed > 0 && xp < needed;
  const percent = known ? (xp / needed) * 100 : 0;

  return (
    <div className="rounded-2xl bg-card p-4">
      <p className="num text-[2rem] uppercase">
        {t('Poziom')} <span className="text-volt">{level}</span>
      </p>
      {known && (
        <>
          <Progress className="mt-3" size="lg" value={Math.max(percent, percent > 0 ? 3 : 0)} aria-label={t('Postęp poziomu')} />
          <div className="mt-2 flex items-center justify-between gap-3 text-xs tabular-nums">
            <span className="text-muted-foreground">{`${fmtNumber(xp)} / ${fmtNumber(needed)} XP`}</span>
            <span className="font-semibold">{t('{xp} XP do poziomu {level}', { xp: fmtNumber(needed - xp), level: level + 1 })}</span>
          </div>
        </>
      )}
    </div>
  );
}

/* ---------- Numbers ---------- */

interface StatDef {
  icon: LucideIcon;
  color: string;
  value: number;
  digits?: number;
  unit?: string;
  label: string;
}

export function StatsGrid({ data }: { data: AthleteProfileData }) {
  const { stats, user } = data;
  const days = (n: number) => pluralForm(n, 'dzień', 'dni', 'dni');
  const items: StatDef[] = [
    { icon: Dumbbell, color: 'hsl(var(--chart-1))', value: stats.totalWorkouts, label: pluralForm(stats.totalWorkouts, 'Trening', 'Treningi', 'Treningów') },
    { icon: Weight, color: 'hsl(var(--chart-2))', value: stats.totalTonnage / 1000, digits: 1, unit: 't', label: t('Podniesiony ciężar') },
    { icon: Flame, color: 'hsl(var(--primary))', value: stats.currentStreak, unit: days(stats.currentStreak), label: t('Aktualna seria') },
    { icon: Trophy, color: 'hsl(var(--chart-3))', value: stats.longestStreak, unit: days(stats.longestStreak), label: t('Najdłuższa seria') },
    { icon: Target, color: 'hsl(var(--chart-1))', value: stats.avgWorkoutsPerWeek, digits: 1, label: t('Treningi na tydzień') },
    { icon: Zap, color: 'hsl(var(--food))', value: stats.bestWorkoutTonnage / 1000, digits: 2, unit: 't', label: t('Najlepszy trening') },
    { icon: Medal, color: 'hsl(var(--social))', value: stats.personalRecordsCount, label: pluralForm(stats.personalRecordsCount, 'Rekord', 'Rekordy', 'Rekordów') },
    { icon: CalendarDays, color: 'hsl(var(--chart-2))', value: user.daysInApp, unit: days(user.daysInApp), label: t('W aplikacji') },
  ];

  return (
    <Section title={t('Statystyki')}>
      <div className="grid grid-cols-2 gap-2.5">
        {items.map(({ value, digits, ...stat }, i) => (
          <StatTile key={i} {...stat} value={<CountUp value={value} digits={digits} />} />
        ))}
      </div>
    </Section>
  );
}

export function RunningSection({ km }: { km: number }) {
  if (km <= 0) return null;
  return (
    <Section title={t('Bieganie')}>
      <StatTile className="mb-2.5" label={t('Łącznie')} value={<CountUp value={km} digits={1} />} unit="km" />
      <EquatorCard km={km} isLoading={false} />
    </Section>
  );
}

/* ---------- Activity ---------- */

/** Training days of the last six months, one column per week. */
export function ActivitySection({ days }: { days: string[] }) {
  const weeks = useMemo(() => {
    const today = startOfDay(new Date());
    const result: Date[][] = [];
    for (let start = startOfWeek(subMonths(today, 6), { weekStartsOn: 1 }); !isAfter(start, today); start = addDays(start, 7)) {
      result.push(Array.from({ length: 7 }, (_, i) => addDays(start, i)).filter(day => !isAfter(day, today)));
    }
    return result;
  }, []);
  const active = useMemo(() => new Set(days), [days]);
  const count = weeks.flat().filter(day => active.has(format(day, 'yyyy-MM-dd'))).length;

  if (days.length === 0) return null;

  const summary = t('Ostatnie 6 miesięcy: {days}', { days: plural(count, 'dzień treningowy', 'dni treningowe', 'dni treningowych') });
  return (
    <Section title={t('Aktywność')}>
      <div className="rounded-2xl bg-card p-4">
        <div className="flex gap-[3px]" role="img" aria-label={summary}>
          {weeks.map(week => (
            <div key={week[0].getTime()} className="flex min-w-0 max-w-5 flex-1 flex-col gap-[3px]">
              {week.map(day => (
                <span
                  key={day.getTime()}
                  title={formatDate(day, 'd MMMM yyyy')}
                  className={cn('aspect-square rounded-[3px]', active.has(format(day, 'yyyy-MM-dd')) ? 'bg-primary' : 'bg-foreground/10')}
                />
              ))}
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground" aria-hidden>{summary}</p>
      </div>
    </Section>
  );
}

const volumeConfig = { volume: { label: t('Objętość'), color: 'hsl(var(--primary))' } } satisfies ChartConfig;

function VolumeTip({ active, payload }: { active?: boolean; payload?: { payload: { date: string; volume: number } }[] }) {
  if (!active || !payload?.length) return null;
  const { date, volume } = payload[0].payload;
  return (
    <ChartTooltipBox>
      <p className="font-semibold first-letter:uppercase">{formatDate(dayDate(date), 'd MMMM yyyy')}</p>
      <p className="mt-0.5 tabular-nums text-muted-foreground">
        {fmtNumber(volume)} kg
      </p>
    </ChartTooltipBox>
  );
}

export function VolumeSection({ trend }: { trend: AthleteProfileData['volumeTrends'] }) {
  if (trend.length < 2) return null;
  return (
    <Section title={t('Objętość: ostatnie 90 dni')}>
      <div className="rounded-2xl bg-card p-4">
        <ChartContainer config={volumeConfig} className="aspect-auto h-52 w-full">
          <AreaChart data={trend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="profile-volume" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--color-volume)" stopOpacity={0.35} />
                <stop offset="100%" stopColor="var(--color-volume)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis
              dataKey="date"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              minTickGap={32}
              tickFormatter={(day: string) => formatDate(dayDate(day), 'd MMM')}
            />
            <YAxis tickLine={false} axisLine={false} width={40} tickFormatter={(kg: number) => `${formatDecimal(kg / 1000, 1)} t`} />
            <Tooltip content={<VolumeTip />} />
            <Area type="monotone" dataKey="volume" stroke="var(--color-volume)" strokeWidth={2.5} fill="url(#profile-volume)" />
          </AreaChart>
        </ChartContainer>
      </div>
    </Section>
  );
}

/* ---------- Lists ---------- */

function formatRecordValue(record: ProfileRecord): string {
  switch (record.type) {
    case 'max_weight':
      return `${record.value} kg${record.reps ? ` × ${record.reps}` : ''}`;
    case 'max_reps':
      return t('{count} powt.', { count: record.value });
    case 'max_duration':
      return `${record.value} s`;
    default:
      return String(record.value);
  }
}

const LIST = 'stagger-rise divide-y divide-border/60 overflow-hidden rounded-2xl bg-card';

export function RecordsSection({ records }: { records: ProfileRecord[] }) {
  if (records.length === 0) return null;
  return (
    <Section title={t('Rekordy osobiste')}>
      <ul className={LIST}>
        {records.map((record, i) => (
          <li key={i} className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{record.exerciseName}</p>
              <p className="text-xs text-muted-foreground">{formatDate(new Date(record.achievedAt), 'd MMM yyyy')}</p>
            </div>
            <span className="shrink-0 font-headline text-lg font-bold tabular-nums">{formatRecordValue(record)}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function RecentWorkoutsSection({ workouts }: { workouts: AthleteProfileData['recentWorkouts'] }) {
  if (workouts.length === 0) return null;
  return (
    <Section title={t('Ostatnie treningi')}>
      <ul className={LIST}>
        {workouts.map((workout, i) => (
          <li key={i} className="flex items-center gap-3 px-4 py-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-md text-primary border border-border">
              <CalendarCheck className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{workout.name}</p>
              <p className="text-xs text-muted-foreground">
                {plural(workout.exerciseCount, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')}
                {!!workout.duration && ` · ${Math.round(workout.duration)} min`}
              </p>
            </div>
            {workout.date && (
              <span className="shrink-0 text-xs font-semibold text-muted-foreground">{formatDate(dayDate(workout.date), 'd MMM')}</span>
            )}
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function TopExercisesSection({ exercises }: { exercises: AthleteProfileData['topExercises'] }) {
  if (exercises.length === 0) return null;
  const max = exercises[0].volume || 1;
  return (
    <Section title={t('Top ćwiczenia')}>
      <ol className="space-y-3.5 rounded-2xl bg-card p-4">
        {exercises.map((exercise, i) => (
          <li key={exercise.name} className="flex items-center gap-3">
            <span
              className={cn(
                'grid h-8 w-8 shrink-0 place-items-center rounded-lg font-display text-base font-bold',
                i === 0 ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground'
              )}
            >
              {i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-3">
                <p className="truncate text-sm font-semibold">{exercise.name}</p>
                <span className="shrink-0 text-xs font-semibold tabular-nums text-muted-foreground">{`${fmtNumber(exercise.volume / 1000, 1)} t`}</span>
              </div>
              <Progress aria-hidden className="mt-1.5" size="sm" color="hsl(var(--primary))" value={(exercise.volume / max) * 100} />
            </div>
          </li>
        ))}
      </ol>
    </Section>
  );
}

/** Ile osiągnięć pokazuje profil; reszta ląduje na osobnej stronie. */
export const ACHIEVEMENTS_PREVIEW = 10;

type AchievementBadge = NonNullable<AthleteProfileData['gamification']['achievementBadges']>[number];

/** Unlock order is kept by the backend, so the newest are last. */
export const newestFirst = (badges: AchievementBadge[]) => [...badges].reverse();

export function AchievementTiles({ badges }: { badges: AchievementBadge[] }) {
  return (
    <ul className="stagger-rise grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5">
      {badges.map(badge => (
        <AchievementTile key={badge.id} badge={badge} />
      ))}
    </ul>
  );
}

function AchievementTile({ badge }: { badge: AchievementBadge }) {
  const Icon = rewardIcon(badge.icon);
  const rarity = rarityOf(badge.rarity);
  return (
    <li className="flex flex-col items-center gap-2 rounded-2xl bg-card p-3 text-center">
      {badge.iconUrl ? (
        <img src={resolveMediaUrl(badge.iconUrl)} alt="" loading="lazy" className="h-12 w-12 rounded-full object-cover" />
      ) : (
        <span className="grid h-12 w-12 place-items-center rounded-full" style={{ backgroundColor: tint(rarity.color, 15) }}>
          <Icon className="h-6 w-6" style={{ color: rarity.color }} />
        </span>
      )}
      <p className="line-clamp-2 text-sm font-semibold leading-tight">{tv(badge.name)}</p>
      <p className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: rarity.color }}>
        {rarity.label}
      </p>
    </li>
  );
}

/** Without `moreHref` every badge is shown; with it, only the newest ones and a link to the rest. */
export function AchievementsSection({ badges, moreHref }: { badges: AchievementBadge[]; moreHref?: string }) {
  if (badges.length === 0) return null;
  const newest = newestFirst(badges);
  const previewed = moreHref ? newest.slice(0, ACHIEVEMENTS_PREVIEW) : newest;

  return (
    <Section title={t('Osiągnięcia: {count}', { count: badges.length })}>
      <AchievementTiles badges={previewed} />
      {moreHref && badges.length > ACHIEVEMENTS_PREVIEW && (
        <Link
          to={moreHref}
          className="press mt-3 flex items-center justify-center gap-1.5 rounded-2xl bg-secondary py-3 text-sm font-semibold"
        >
          {t('Zobacz wszystkie ({count})', { count: badges.length })}
          <ArrowRight className="h-4 w-4" />
        </Link>
      )}
    </Section>
  );
}

export function FavoriteGymsSection({ gyms }: { gyms: AthleteProfileData['favoriteGyms'] }) {
  if (gyms.length === 0) return null;
  return (
    <Section title={t('Ulubione siłownie')}>
      <ul className="stagger-rise grid gap-2.5 sm:grid-cols-2">
        {gyms.map(gym => (
          <li key={gym.id} className="overflow-hidden rounded-2xl bg-card">
            {gym.photoUrl && <img src={resolveMediaUrl(gym.photoUrl)} alt="" loading="lazy" className="h-32 w-full object-cover" />}
            <div className="flex items-start justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{gym.name}</p>
                <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                  <MapPin className="h-3 w-3 shrink-0" />
                  <span className="truncate">{gym.address}</span>
                </p>
              </div>
              {!!gym.rating && (
                <span className="flex shrink-0 items-center gap-1 text-sm font-semibold tabular-nums">
                  <Star className="h-3.5 w-3.5 fill-current text-primary" />
                  {formatDecimal(gym.rating, 1)}
                </span>
              )}
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/* ---------- Photos ---------- */

export function PhotoGrid({ photos, name }: { photos: { id: string; imageUrl?: string; videoUrl?: string; description?: string; likesCount?: number }[]; name: string }) {
  const [index, setIndex] = useState<number | null>(null);
  const [video, setVideo] = useState<(typeof photos)[number] | null>(null);
  // The lightbox shows photos only; videos open in their own player.
  const stills = useMemo(() => photos.filter(photo => !photo.videoUrl), [photos]);
  const images = useMemo(() => stills.map(photo => resolveStoredImageUrl(photo.imageUrl)), [stills]);

  return (
    <>
      <ul className="grid grid-cols-3 gap-1.5">
        {photos.map((photo, i) => (
          <li key={photo.id}>
            <button
              type="button"
              onClick={() => (photo.videoUrl ? setVideo(photo) : setIndex(stills.indexOf(photo)))}
              aria-label={
                photo.videoUrl
                  ? t('Odtwórz film {index} z {total}', { index: i + 1, total: photos.length })
                  : t('Powiększ zdjęcie {index} z {total}', { index: i + 1, total: photos.length })
              }
              className="relative block aspect-square w-full overflow-hidden rounded-xl bg-muted press"
            >
              <PostThumbnail post={photo} className="h-full w-full" />
              {!!photo.likesCount && (
                <span className="absolute bottom-1.5 left-1.5 flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-xs font-semibold text-white">
                  <Heart className="h-3 w-3 fill-current" />
                  {photo.likesCount}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
      <ImageLightbox images={images} index={index} onIndexChange={setIndex} title={t('Zdjęcia: {name}', { name })} />
      <Dialog open={!!video} onOpenChange={open => !open && setVideo(null)}>
        <DialogContent className="max-w-lg">
          <DialogTitle className="pr-8 text-base">{video?.description || t('Film z treningu')}</DialogTitle>
          {video && <PostMedia post={video} className="max-h-[70vh] w-full rounded-lg" />}
        </DialogContent>
      </Dialog>
    </>
  );
}
