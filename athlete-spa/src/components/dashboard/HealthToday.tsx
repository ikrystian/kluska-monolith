import type { JSX, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BigNumber, SectionHeader } from '@/components/ui/section';
import { Skeleton } from '@/components/ui/skeleton';
import { NO_VALUE, formatCount } from '@/components/health/health-ui';
import { hasHealthSource, useHealthStatus, useHealthSummary } from '@/hooks/useHealth';
import { t } from '@/i18n';

const HEALTH_PATH = '/athlete/health';

/** `7:32` — hours and minutes in the width of a dashboard cell. */
function sleepClock(minutes: number): string {
  const total = Math.round(minutes);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function Cell({ label, value, unit, isLoading }: { label: string; value: ReactNode; unit?: string; isLoading: boolean }) {
  return (
    <div className="min-w-0 p-3.5">
      <p className="truncate text-xs font-medium text-muted-foreground">{label}</p>
      {isLoading ? (
        <Skeleton className="mt-1.5 h-7 w-14" />
      ) : (
        <BigNumber value={value} unit={unit} className="mt-1 block truncate text-[1.875rem]" />
      )}
    </div>
  );
}

/**
 * Dashboard card: today's steps, last night's sleep and the latest resting
 * heart rate. Renders nothing until a health source is connected (or while the
 * feature is off), so a dashboard without one stays exactly as it was.
 */
export function HealthToday(): JSX.Element | null {
  const { data: status } = useHealthStatus();
  const connected = hasHealthSource(status);
  const { data: summary, isLoading } = useHealthSummary({ enabled: connected });

  if (!connected) return null;

  const loading = isLoading && !summary;
  const steps = summary?.day.steps;
  const sleep = summary?.lastSleep;
  // Resting heart rate is often worked out a day late: take the newest one of the week.
  const restingHr = [...(summary?.week ?? [])].reverse().find(day => day.restingHr)?.restingHr;

  return (
    <section>
      <SectionHeader title={t('Zdrowie')} href={HEALTH_PATH} />
      <Link to={HEALTH_PATH} className="row-tap grid grid-cols-3 divide-x divide-border/50 overflow-hidden rounded-2xl border border-border/50 bg-card shadow-[inset_0_1px_0_0_hsl(0_0%_100%/0.04)]">
        <Cell label={t('Kroki')} value={steps ? formatCount(steps.value) : NO_VALUE} isLoading={loading} />
        <Cell
          label={t('Sen')}
          value={sleep ? sleepClock(sleep.minutesAsleep) : NO_VALUE}
          unit={sleep ? 'h' : undefined}
          isLoading={loading}
        />
        <Cell
          label={t('Tętno spocz.')}
          value={restingHr ? formatCount(restingHr.value) : NO_VALUE}
          unit={restingHr ? 'bpm' : undefined}
          isLoading={loading}
        />
      </Link>
    </section>
  );
}
