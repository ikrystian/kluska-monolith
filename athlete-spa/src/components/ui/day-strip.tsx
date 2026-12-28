import { parseISO } from 'date-fns';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { haptic } from '@/lib/haptics';
import { shiftISO, todayISO, weekOf } from '@/lib/iso-day';
import { cn } from '@/lib/utils';
import { formatDate, t } from '@/i18n';

const RING = 34;
const STROKE = 3;
const RADIUS = (RING - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** Monday first; date-fns' short Polish names ("nie" for Sunday) read oddly on their own. */
const WEEKDAYS = [t('pn'), t('wt'), t('śr'), t('czw'), t('pt'), t('sob'), t('nd')];

/** Two- or three-letter name of the weekday, as in the strip. */
export const weekdayShort = (date: string) => WEEKDAYS[(parseISO(date).getDay() + 6) % 7];

export interface DayRing {
  /** How much of the ring is drawn, 0–1. */
  share: number;
  color: string;
  /** The whole day for screen readers, date included. */
  label: string;
}

interface DayStripProps {
  date: string;
  onChange: (date: string) => void;
  /** What a day shows; `dayName` is its spelled-out date. */
  ringOf: (day: string, dayName: string) => DayRing;
  /** Follows the date in the line above the days. */
  note?: ReactNode;
  /** The last day that can be opened, for things that cannot be logged ahead. */
  max?: string;
  'data-tour'?: string;
}

/** The week around the open day: one tap per day, each with a ring for how much of its goal is done. */
export function DayStrip({ date, onChange, ringOf, note, max, 'data-tour': dataTour }: DayStripProps) {
  const today = todayISO();
  const week = weekOf(date);
  const nextWeek = shiftISO(date, 7);
  // Going forward from an old week can overshoot the limit by a few days; land on it instead.
  const forward = max && nextWeek > max ? max : nextWeek;

  const go = (next: string) => {
    if (next === date) return;
    haptic('tap');
    onChange(next);
  };

  const arrow = 'press grid h-11 w-11 place-items-center rounded-md text-muted-foreground disabled:opacity-30';

  return (
    <div data-tour={dataTour} className="space-y-2.5">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-deck truncate text-[1rem] text-muted-foreground">
            {formatDate(parseISO(date), 'd MMMM')}
            {note && <span className="tabular-nums"> · {note}</span>}
          </p>
        </div>
        {date !== today && (
          <button type="button" onClick={() => go(today)} className="press h-9 shrink-0 rounded-md border border-border px-3 text-[13px] font-semibold">
            {t('Dziś')}
          </button>
        )}
        <div className="-mr-2 flex shrink-0">
          <button type="button" onClick={() => go(shiftISO(date, -7))} aria-label={t('Poprzedni tydzień')} className={arrow}>
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button type="button" onClick={() => go(forward)} disabled={max !== undefined && week[6] >= max} aria-label={t('Następny tydzień')} className={arrow}>
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 border-y border-border" role="tablist" aria-label={t('Dni tygodnia')}>
        {week.map((day, index) => {
          const selected = day === date;
          const dayDate = parseISO(day);
          const { share, color, label } = ringOf(day, formatDate(dayDate, 'EEEE, d MMMM'));
          return (
            <button
              key={day}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-label={label}
              disabled={max !== undefined && day > max}
              onClick={() => go(day)}
              className={cn(
                'relative flex min-w-0 flex-col items-center gap-1.5 pb-2.5 pt-2.5 transition-colors disabled:opacity-50',
                selected ? 'bg-secondary after:absolute after:inset-x-2 after:bottom-0 after:h-[2px] after:bg-foreground' : 'active:bg-secondary/60'
              )}
            >
              <span
                className={cn(
                  'font-label text-[9.5px] font-bold leading-none',
                  day === today ? 'text-primary' : selected ? 'text-foreground' : 'text-muted-foreground'
                )}
              >
                {day === today ? t('dziś') : WEEKDAYS[index]}
              </span>
              <span className="relative grid place-items-center" style={{ width: RING, height: RING }}>
                <svg width={RING} height={RING} viewBox={`0 0 ${RING} ${RING}`} className="absolute inset-0 -rotate-90" aria-hidden>
                  <circle cx={RING / 2} cy={RING / 2} r={RADIUS} fill="none" stroke="hsl(var(--foreground) / 0.1)" strokeWidth={STROKE} />
                  {share > 0 && (
                    <circle
                      cx={RING / 2}
                      cy={RING / 2}
                      r={RADIUS}
                      fill="none"
                      stroke={color}
                      strokeWidth={STROKE}
                      strokeLinecap="butt"
                      strokeDasharray={CIRCUMFERENCE}
                      strokeDashoffset={CIRCUMFERENCE * (1 - share)}
                      className="transition-[stroke-dashoffset] duration-300"
                    />
                  )}
                </svg>
                <span className={cn('num text-[1.125rem]', !selected && day > today && 'text-muted-foreground')}>{dayDate.getDate()}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
