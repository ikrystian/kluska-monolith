import { Link } from 'react-router-dom';
import { Flame } from 'lucide-react';
import { cn } from '@/lib/utils';
import { pluralForm, t, tx } from '@/i18n';
import { useSnow } from '@/hooks/useSnow';
import { FrostSparkle, SnowflakeMark } from '@/components/winter/WinterAccents';

export interface WeekDay {
  label: string;
  day: number;
  isToday: boolean;
  done: boolean;
  planned: boolean;
}

/** The week as seven dates: filled once trained, ringed when planned. Opens the calendar. */
export function WeekStrip({ days, doneCount, target, streak }: { days: WeekDay[]; doneCount: number; target: number; streak?: number }) {
  const snow = useSnow();

  return (
    <Link to="/athlete/calendar" className="block active:opacity-80" aria-label={t('Otwórz kalendarz')}>
      <div className="grid grid-cols-7">
        {days.map(day => (
          <div key={day.label} className="flex flex-col items-center gap-1.5">
            <span className={cn('text-xs font-medium', day.isToday ? 'text-foreground' : 'text-muted-foreground')}>{day.label}</span>
            <span
              className={cn(
                'relative grid h-10 w-10 place-items-center rounded-full font-display text-xl font-bold leading-none tabular-nums',
                day.done
                  ? 'bg-lime text-lime-foreground'
                  : day.isToday
                    ? 'bg-foreground text-background'
                    : day.planned
                      ? 'text-foreground ring-[1.5px] ring-inset ring-primary'
                      : 'text-muted-foreground',
                snow && (day.done || day.isToday) && 'ring-2 ring-sky-300/60 ring-offset-1 ring-offset-background dark:ring-sky-200/45'
              )}
            >
              {day.day}
              {snow && day.done && (
                <FrostSparkle className="absolute -right-1 -top-1 h-3 w-3 text-sky-400 dark:text-sky-200" />
              )}
            </span>
          </div>
        ))}
      </div>
      <p className="mt-2.5 flex items-center justify-between px-1 text-[13px] text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          {snow && <SnowflakeMark className="h-3.5 w-3.5 shrink-0 text-sky-400 dark:text-sky-300" />}
          <span>
            {tx('W tym tygodniu {progress}', {
              progress: <span className="font-semibold text-volt tabular-nums">{doneCount}/{target}</span>,
            })}
          </span>
        </span>
        {streak ? (
          <span className="flex items-center gap-1">
            <Flame className="h-4 w-4 text-primary" />
            <span className="font-semibold text-foreground tabular-nums">{streak}</span> {pluralForm(streak, 'dzień serii', 'dni serii', 'dni serii')}
          </span>
        ) : null}
      </p>
    </Link>
  );
}
