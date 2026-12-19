import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Check, CheckCircle2, Flag, MessageSquare, RotateCcw, Timer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { WorkoutRewards } from '@/components/rewards/WorkoutRewards';
import { PetCheer } from '@/components/pet/PetCheer';
import { useCollection } from '@/lib/db-hooks';
import type { IntervalLogData, WorkoutLog } from '@/models/types';
import { buildTimeline, formatDuration, formatLength, intervalFormula } from '@/lib/intervals/timeline';
import { EFFORT_LABELS, intervalRepeatPath } from '@/lib/intervals/session-log';
import { cn } from '@/lib/utils';
import { formatDate, plural, t } from '@/i18n';
import { SEGMENT_FILL } from './interval-colors';
import { IntervalStructure } from './IntervalStructure';

/** Share of the work done, 0–1. */
const workRatio = (data: IntervalLogData) => (data.workTotal > 0 ? data.workDone / data.workTotal : 0);

/** The run as a strip: done segments in full colour, skipped or not reached faded. */
function RunStrip({ data }: { data: IntervalLogData }) {
  const segments = useMemo(() => buildTimeline(data.config, false), [data.config]);
  // Older entries carry no mask: the work count is all there is, so the strip fills that share.
  const mask = data.doneMask && data.doneMask.length === segments.length ? data.doneMask : null;
  const cut = mask ? -1 : Math.round(workRatio(data) * segments.length);
  return (
    <div aria-hidden className="flex h-3 gap-px overflow-hidden rounded-full">
      {segments.map((segment, index) => {
        const done = mask ? mask[index] === '1' : index < cut;
        return (
          <span
            key={index}
            className={cn(SEGMENT_FILL[segment.kind], !done && 'opacity-25')}
            style={{ flexGrow: segment.seconds, flexBasis: 0, minWidth: 1 }}
          />
        );
      })}
    </div>
  );
}

/** Work time of the latest sessions of the same timer, oldest on the left, this one highlighted. */
function ProgressBars({ logs, currentId }: { logs: WorkoutLog[]; currentId: string }) {
  const shown = logs.slice(0, 10).reverse();
  const max = Math.max(1, ...shown.map(log => log.interval?.workSec ?? 0));
  return (
    <div className="flex h-24 items-end gap-1.5">
      {shown.map(log => {
        const data = log.interval!;
        const height = Math.max(6, Math.round(((data.workSec ?? 0) / max) * 100));
        const current = log.id === currentId;
        return (
          <Link
            key={log.id}
            to={`/athlete/history/${log.id}`}
            replace
            state={{ title: log.workoutName }}
            aria-label={t('{date}: praca {time}', { date: formatDate(new Date(log.endTime), 'd MMM'), time: formatDuration(data.workSec) })}
            className="flex h-full min-w-0 flex-1 flex-col justify-end"
          >
            <span
              className={cn('block w-full rounded-t-sm', current ? 'bg-primary' : data.completed ? 'bg-volt/70' : 'bg-muted-foreground/30')}
              style={{ height: `${height}%` }}
            />
          </Link>
        );
      })}
    </div>
  );
}

/**
 * History entry of an interval session: how much of the timer was done, the
 * rewards, how it compares with the earlier sessions of the same timer, and
 * the timer itself — ready to be run again.
 */
export function IntervalLogDetail({ log, isOwn, athleteName }: { log: WorkoutLog & { interval: IntervalLogData }; isOwn: boolean; athleteName?: string }) {
  const data = log.interval;
  const completedAt = log.endTime ? new Date(log.endTime) : null;

  const { data: sameTimer } = useCollection<WorkoutLog>(
    data.timerKey ? 'workoutLogs' : null,
    data.timerKey ? { athleteId: log.athleteId, status: 'completed', 'interval.timerKey': data.timerKey } : undefined,
    { sort: { endTime: -1 }, limit: 30, omit: ['exercises'] }
  );
  const history = useMemo(() => (sameTimer ?? []).filter(item => item.interval), [sameTimer]);
  const previous = useMemo(() => {
    const end = completedAt?.getTime() ?? Infinity;
    return history.find(item => item.id !== log.id && new Date(item.endTime).getTime() < end) ?? null;
  }, [history, log.id, completedAt]);
  const workDelta = previous?.interval ? data.workSec - previous.interval.workSec : null;

  return (
    <div className="page space-y-4">
      <section className="rounded-2xl bg-card p-4">
        <p className={cn('flex items-center gap-1.5 text-[13px] font-semibold', data.completed ? 'text-volt' : 'text-muted-foreground')}>
          {data.completed ? <CheckCircle2 className="h-4 w-4" /> : <Flag className="h-4 w-4" />}
          {data.completed ? t('Ukończono w całości') : t('Zakończono wcześniej')}
          {!isOwn && athleteName ? ` · ${athleteName}` : ''}
        </p>
        {completedAt && <p className="mt-2 text-sm capitalize text-muted-foreground">{formatDate(completedAt, 'EEEE, d MMMM yyyy · HH:mm')}</p>}
        <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
          <Timer className="h-3.5 w-3.5 text-primary" /> {t('Interwały')} · {intervalFormula(data.config)}
        </p>

        <div className="mt-4 grid grid-cols-3 divide-x divide-border border-y border-border">
          {(
            [
              [t('Czas'), formatDuration(data.elapsedSec || (log.duration ?? 0) * 60)],
              [t('Praca'), formatDuration(data.workSec)],
              [t('Interwały'), `${data.workDone}/${data.workTotal}`],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="px-3 py-3 first:pl-0">
              <p className="eyebrow">{label}</p>
              <p className="num mt-1 text-[1.625rem]">{value}</p>
            </div>
          ))}
        </div>
        <div className="mt-4">
          <RunStrip data={data} />
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
          <dt className="text-muted-foreground">{t('Odpoczynek')}</dt>
          <dd className="num text-right">{formatDuration(data.restSec)}</dd>
          {!!data.pausedSec && data.pausedSec > 0 && (
            <>
              <dt className="text-muted-foreground">{t('Pauzy')}</dt>
              <dd className="num text-right">{formatDuration(data.pausedSec)}</dd>
            </>
          )}
          {!!data.skipped && data.skipped > 0 && (
            <>
              <dt className="text-muted-foreground">{t('Pominięte odcinki')}</dt>
              <dd className="num text-right">{data.skipped}</dd>
            </>
          )}
          {data.effort && (
            <>
              <dt className="text-muted-foreground">{t('Odczucie')}</dt>
              <dd className="text-right font-semibold">{EFFORT_LABELS[data.effort]}</dd>
            </>
          )}
        </dl>
      </section>

      {isOwn && log.rewards && log.rewards.xp > 0 && <WorkoutRewards rewards={log.rewards} />}
      {isOwn && log.rewards?.coins !== undefined && (
        <PetCheer pet={log.rewards.pet ?? null} coins={log.rewards.coins} multiplier={log.rewards.multiplier} weekStreak={log.rewards.weekStreak} chest={log.rewards.chest} />
      )}

      {log.feedback && (
        <section className="rounded-2xl bg-card p-4">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
            <MessageSquare className="h-3.5 w-3.5" /> {t('Notatka')}
          </h3>
          <p className="mt-2 whitespace-pre-line text-[15px]">{log.feedback}</p>
        </section>
      )}

      {history.length > 1 && (
        <section className="rounded-2xl bg-card p-4">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h3 className="text-[15px] font-bold">{t('Postęp w tym interwale')}</h3>
              <p className="text-xs text-muted-foreground">
                {t('{sessions} · praca łącznie {time}', {
                  sessions: plural(history.length, 'sesja', 'sesje', 'sesji'),
                  time: formatLength(history.reduce((sum, item) => sum + (item.interval?.workSec ?? 0), 0)),
                })}
              </p>
            </div>
            {workDelta !== null && workDelta !== 0 && (
              <span className={cn('num text-[1.125rem]', workDelta > 0 ? 'text-volt' : 'text-muted-foreground')}>
                {workDelta > 0 ? '+' : '−'}
                {formatDuration(Math.abs(workDelta))}
              </span>
            )}
          </div>
          <div className="mt-4">
            <ProgressBars logs={history} currentId={log.id} />
          </div>
          {previous?.interval && (
            <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
              <Check className="h-3.5 w-3.5" />
              {t('Poprzednio ({date}): {done}/{total} interwałów, praca {time}', {
                date: formatDate(new Date(previous.endTime), 'd MMM'),
                done: previous.interval.workDone,
                total: previous.interval.workTotal,
                time: formatDuration(previous.interval.workSec),
              })}
            </p>
          )}
        </section>
      )}

      <section className="rounded-2xl bg-card p-4">
        <h3 className="text-[15px] font-bold">{data.config.name}</h3>
        {data.config.description && <p className="mt-1 text-sm text-muted-foreground">{data.config.description}</p>}
        <IntervalStructure config={data.config} className="mt-2" />
      </section>

      {isOwn && (
        <Button asChild className="h-12 w-full gap-2 text-sm font-bold">
          <Link to={intervalRepeatPath(log)}>
            <RotateCcw className="h-4 w-4" /> {t('Powtórz interwały')}
          </Link>
        </Button>
      )}
    </div>
  );
}
