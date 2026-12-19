import type { ReactNode } from 'react';
import { Ruler, Target } from 'lucide-react';
import {
  ActivitySection,
  RecordsSection,
  RunningSection,
  StatsGrid,
  TopExercisesSection,
  VolumeSection,
  type AthleteProfileData,
} from '@/components/social/AthleteProfileSections';
import { Progress } from '@/components/ui/progress';
import { SectionHeader } from '@/components/ui/section';
import { useCollection } from '@/lib/db-hooks';
import type { BodyMeasurement, Goal } from '@/lib/types';
import { formatDate, formatDecimal, formatNumber, t, tv } from '@/i18n';

type AthleteGoal = Goal & { direction?: 'up' | 'down'; startValue?: number };

const MEASUREMENTS_SHOWN = 5;

const CIRCUMFERENCES: { key: keyof BodyMeasurement['circumferences']; label: string }[] = [
  { key: 'neck', label: t('Szyja') },
  { key: 'chest', label: t('Klatka') },
  { key: 'biceps', label: t('Biceps') },
  { key: 'waist', label: t('Talia') },
  { key: 'hips', label: t('Biodra') },
  { key: 'thigh', label: t('Udo') },
  { key: 'calf', label: t('Łydka') },
];

/** 0–100; a "down" goal (e.g. body weight) is measured from its starting value. */
function goalPercent({ current, target, direction, startValue = 0 }: AthleteGoal): number {
  const from = direction === 'down' ? startValue : 0;
  if (target === from) return current === target ? 100 : 0;
  return Math.min(100, Math.max(0, ((current - from) / (target - from)) * 100));
}

function Empty({ icon: Icon, children }: { icon: typeof Target; children: ReactNode }) {
  return (
    <p className="flex items-center gap-3 rounded-2xl bg-card p-4 text-sm text-muted-foreground">
      <Icon className="h-4 w-4 shrink-0" />
      {children}
    </p>
  );
}

function GoalsSection({ athleteId }: { athleteId: string }) {
  const { data: goals } = useCollection<AthleteGoal>('goals', { ownerId: athleteId, status: 'active' }, { sort: { createdAt: -1 } });
  if (!goals) return null;

  return (
    <section>
      <SectionHeader title={t('Aktywne cele')} />
      {goals.length === 0 ? (
        <Empty icon={Target}>{t('Brak aktywnych celów.')}</Empty>
      ) : (
        <ul className="stagger-rise divide-y divide-border/60 overflow-hidden rounded-2xl bg-card">
          {goals.map(goal => (
            <li key={goal.id} className="px-4 py-3">
              <div className="flex items-baseline justify-between gap-3">
                <p className="min-w-0 truncate text-sm font-semibold">{goal.title}</p>
                <span className="shrink-0 text-xs font-semibold tabular-nums text-muted-foreground">
                  {`${formatNumber(goal.current, { maximumFractionDigits: 1 })} / ${formatNumber(goal.target, { maximumFractionDigits: 1 })} ${tv(goal.unit)}`}
                </span>
              </div>
              <Progress value={goalPercent(goal)} className="mt-2 h-1.5" />
              {goal.deadline && (
                <p className="mt-1.5 text-xs text-muted-foreground">
                  {t('Termin: {date}', { date: formatDate(new Date(goal.deadline), 'd MMM yyyy') })}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Only what the athlete chose to share with the trainer. */
function MeasurementsSection({ athleteId }: { athleteId: string }) {
  const { data: entries } = useCollection<BodyMeasurement>(
    'bodyMeasurements',
    { ownerId: athleteId, sharedWithTrainer: true },
    { sort: { date: -1 }, limit: MEASUREMENTS_SHOWN }
  );
  if (!entries) return null;

  return (
    <section>
      <SectionHeader title={t('Pomiary')} />
      {entries.length === 0 ? (
        <Empty icon={Ruler}>{t('Brak udostępnionych pomiarów.')}</Empty>
      ) : (
        <ul className="stagger-rise divide-y divide-border/60 overflow-hidden rounded-2xl bg-card">
          {entries.map(entry => {
            const details = CIRCUMFERENCES.flatMap(({ key, label }) => {
              const value = entry.circumferences?.[key];
              return value ? [`${label} ${formatDecimal(value, 1)} cm`] : [];
            });
            return (
              <li key={entry.id} className="px-4 py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-sm font-semibold">{formatDate(new Date(entry.date), 'd MMM yyyy')}</p>
                  <span className="font-headline text-lg font-bold tabular-nums">{`${formatDecimal(entry.weight, 1)} kg`}</span>
                </div>
                {details.length > 0 && <p className="mt-0.5 text-xs text-muted-foreground">{details.join(' · ')}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Activity, statistics, goals and measurements of one athlete. */
export function AthleteOverviewTab({ athleteId, profile, fallback }: { athleteId: string; profile?: AthleteProfileData; fallback: ReactNode }) {
  return (
    <div className="space-y-6">
      {profile ? (
        <>
          <StatsGrid data={profile} />
          <ActivitySection days={profile.activityCalendar} />
          <VolumeSection trend={profile.volumeTrends} />
        </>
      ) : (
        fallback
      )}
      <GoalsSection athleteId={athleteId} />
      <MeasurementsSection athleteId={athleteId} />
      {profile && (
        <>
          <RecordsSection records={profile.personalRecords} />
          <TopExercisesSection exercises={profile.topExercises} />
          <RunningSection km={profile.stats.totalRunningKm} />
        </>
      )}
    </div>
  );
}
