import { Link } from 'react-router-dom';
import { Flame } from 'lucide-react';
import { cn } from '@/lib/utils';
import { pluralForm, t } from '@/i18n';
import { useSnow } from '@/hooks/useSnow';
import { FrostSparkle, SnowflakeMark } from '@/components/winter/WinterAccents';

export interface WeekDay {
  label: string;
  day: number;
  isToday: boolean;
  done: boolean;
  planned: boolean;
}

/**
 * The week as a ledger: seven dates in condensed figures, a lime bar under each
 * trained day, an ember tick under each planned one. Opens the calendar.
 */
export function WeekStrip({ days, doneCount, target, streak }: { days: WeekDay[]; doneCount: number; target: number; streak?: number }) {
  const snow = useSnow();

  return (
    <Link to="/athlete/history" className="block active:opacity-80" aria-label={t('Otwórz kalendarz')}>
      <div className="flex items-end justify-between gap-3 pb-3">
        <p className="num text-[1.75rem]">
          <span className="text-volt">{doneCount}</span>
          <span className="text-muted-foreground">/{target}</span>
        </p>
        <div className="pb-1 text-right">
          <p className="eyebrow inline-flex items-center gap-1.5">
            {snow && <SnowflakeMark className="h-3 w-3 shrink-0 text-sky-400 dark:text-sky-300" />}
            {t('Ten tydzień')}
          </p>
          {streak ? (
            <p className="mt-0.5 flex items-center justify-end gap-1 text-[13px] text-muted-foreground">
              <Flame className="h-3.5 w-3.5 text-primary" />
              <span className="font-semibold text-foreground tabular-nums">{streak}</span> {pluralForm(streak, 'dzień serii', 'dni serii', 'dni serii')}
            </p>
          ) : null}
        </div>
      </div>
      <div className="grid grid-cols-7 border-y border-border">
        {days.map((day, index) => (
          <div
            key={day.label}
            className={cn(
              'relative flex flex-col items-center gap-1 pb-3 pt-2.5',
              index > 0 && 'border-l border-border',
              day.isToday && 'bg-foreground/[0.04]'
            )}
          >
            <span className={cn('font-label text-[10px] font-semibold', day.isToday ? 'text-foreground' : 'text-muted-foreground')}>{day.label}</span>
            <span
              className={cn(
                'num relative text-[1.625rem]',
                day.done ? 'text-foreground' : day.isToday ? 'text-primary' : day.planned ? 'text-foreground' : 'text-muted-foreground/70'
              )}
            >
              {day.day}
              {snow && day.done && <FrostSparkle className="absolute -right-2 -top-1 h-2.5 w-2.5 text-sky-400 dark:text-sky-200" />}
            </span>
            <span
              aria-hidden
              className={cn(
                'absolute inset-x-1.5 bottom-0 h-[3px]',
                day.done ? 'bg-lime' : day.planned ? 'bg-primary/80' : day.isToday ? 'bg-foreground/30' : 'bg-transparent'
              )}
            />
          </div>
        ))}
      </div>
    </Link>
  );
}
