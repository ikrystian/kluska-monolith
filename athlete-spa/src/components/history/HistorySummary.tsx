import { useMemo } from 'react';
import { isSameDay, isSameMonth } from 'date-fns';
import { CalendarDays, Columns3, Dumbbell, Footprints, Layers } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { formatKm } from '@/components/running/running-format';
import { DayStrip } from '@/components/schedule/DayStrip';
import { KIND_COLOR, KIND_LABEL } from '@/components/schedule/agenda';
import { SegmentedControl } from '@/components/ui/segmented';
import { Stat, Trend } from '@/components/ui/stat';
import { PeriodNav } from '@/components/ui/period-nav';
import { pluralForm } from '@/lib/plural';
import { formatDate, localeTag, t, tc } from '@/i18n';
import {
  monthCalendarGrid,
  monthStatsWithDelta,
  toCalendarEvents,
  type CalendarDay,
  type CalendarViewMode,
  type HistoryItem,
} from './history-model';

// Monday first; the one-letter forms repeat in Polish (P, S), so each day gets its own context.
const WEEKDAYS = [
  tc('poniedziałek', 'P'),
  tc('wtorek', 'W'),
  tc('środa', 'Ś'),
  tc('czwartek', 'C'),
  tc('piątek', 'P'),
  tc('sobota', 'S'),
  tc('niedziela', 'N'),
];

/** Orange for a gym day, blue for a run, teal for a ride, an outline for days that are only scheduled. */
function dayClasses(day: CalendarDay): string {
  if (day.workout) return 'bg-strength text-white dark:text-lime-foreground';
  if (day.run) return 'bg-run text-white dark:text-lime-foreground';
  if (day.ride) return 'bg-ride text-white dark:text-lime-foreground';
  if (day.trainer) return 'border-[1.5px] border-social text-foreground';
  if (day.planned) return 'border-[1.5px] border-dashed border-primary text-foreground';
  return 'bg-secondary/50 text-muted-foreground';
}

interface HistorySummaryProps {
  items: HistoryItem[];
  isLoading: boolean;
  calendarView: CalendarViewMode;
  onCalendarViewChange: (view: CalendarViewMode) => void;
  visibleMonth: Date;
  onMonthChange: (month: Date) => void;
  selectedDay: Date | null;
  onSelectDay: (day: Date | null) => void;
  stripDate: Date;
  onStripDateSelect: (date: Date) => void;
  onGoToday: () => void;
}

/** Month stats + switchable calendar (month grid with month navigation or DayStrip). */
export function HistorySummary({
  items,
  isLoading,
  calendarView,
  onCalendarViewChange,
  visibleMonth,
  onMonthChange,
  selectedDay,
  onSelectDay,
  stripDate,
  onStripDateSelect,
  onGoToday,
}: HistorySummaryProps) {
  const today = useMemo(() => new Date(), []);

  const { totals, delta, days, calendarEvents } = useMemo(() => {
    const stats = monthStatsWithDelta(items, visibleMonth);
    return {
      totals: stats.totals,
      delta: stats.delta,
      days: monthCalendarGrid(items, visibleMonth, today),
      calendarEvents: toCalendarEvents(items),
    };
  }, [items, visibleMonth, today]);

  if (isLoading) {
    return (
      <div className="rounded-2xl bg-card p-4">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-8 w-40 rounded-xl" />
        </div>
        <div className="mt-3 grid grid-cols-3 gap-3">
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
        </div>
        <Skeleton className="mt-4 h-40" />
      </div>
    );
  }

  const sessions = totals.workouts + totals.runs + totals.rides;
  const isCurrentMonth = isSameMonth(visibleMonth, today);
  const showTodayButton = !isCurrentMonth || selectedDay !== null;

  const shiftMonth = (offset: number) => {
    const next = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + offset, 1);
    onMonthChange(next);
  };

  const handleDayClick = (day: CalendarDay) => {
    if (selectedDay && isSameDay(selectedDay, day.date)) {
      onSelectDay(null);
      return;
    }
    if (!day.isCurrentMonth) {
      onMonthChange(new Date(day.date.getFullYear(), day.date.getMonth(), 1));
    }
    onSelectDay(day.date);
  };

  return (
    <section
      data-tour="calendar-strip"
      className="rounded-2xl bg-card p-4"
      aria-label={t('Historia i kalendarz')}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SegmentedControl
          size="sm"
          label={t('Widok kalendarza')}
          options={[
            { value: 'month', label: t('Miesiąc'), icon: CalendarDays },
            { value: 'strip', label: t('Pasek dni'), icon: Columns3 },
          ]}
          value={calendarView}
          onChange={onCalendarViewChange}
        />

        {calendarView === 'month' && showTodayButton && (
          <Button variant="secondary" size="sm" className="h-8 px-2.5 text-xs" onClick={onGoToday}>
            {t('Dziś')}
          </Button>
        )}
      </div>

      {calendarView === 'strip' ? (
        <div className="mt-3">
          <DayStrip
            events={calendarEvents}
            selectedDate={stripDate}
            onDateSelect={onStripDateSelect}
            monthsBack={12}
            monthsForward={12}
          />
        </div>
      ) : (
        <>
          <div className="mt-3 flex items-center justify-between gap-2">
            <PeriodNav
              className="min-w-[13rem]"
              onPrevious={() => shiftMonth(-1)}
              onNext={() => shiftMonth(1)}
              previousLabel={t('Poprzedni miesiąc')}
              nextLabel={t('Następny miesiąc')}
            >
              {formatDate(visibleMonth, 'LLLL yyyy')}
            </PeriodNav>

            <span className="text-xs">
              <Trend value={delta}>{t('{count} vs poprzedni', { count: Math.abs(delta) })}</Trend>
            </span>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-3">
            <Stat
              size="sm"
              icon={Layers}
              value={String(sessions)}
              label={pluralForm(sessions, 'sesja', 'sesje', 'sesji')}
            />
            <Stat size="sm" icon={Dumbbell} color={KIND_COLOR.completed} value={Math.round(totals.volume).toLocaleString(localeTag())} unit="kg" label={t('objętość')} />
            <Stat size="sm" icon={Footprints} color={KIND_COLOR.run} value={formatKm(totals.km, 1)} unit="km" label={t('biegi')} />
          </div>

          <div className="mt-4 border-t border-border/60 pt-3">
            <div className="grid grid-cols-7 gap-1.5" role="grid" aria-label={t('Kalendarz miesiąca')}>
              {WEEKDAYS.map((label, i) => (
                <span key={i} className="text-center text-[10px] font-semibold text-muted-foreground/70">
                  {label}
                </span>
              ))}
              {days.map(day => {
                const isSelected = selectedDay !== null && isSameDay(day.date, selectedDay);
                const showRunDot = day.workout && day.run;
                // A ride on a day already coloured by a workout or a run gets its own dot.
                const showRideDot = day.ride && (day.workout || day.run);
                const isDone = day.workout || day.run || day.ride;
                // A day that is only scheduled already shows it with its outline.
                const showPlannedDot = day.planned && (isDone || day.trainer);
                const showTrainerDot = day.trainer && isDone;
                const hasDots = showRunDot || showRideDot || showPlannedDot || showTrainerDot;

                return (
                  <button
                    key={day.key}
                    type="button"
                    onClick={() => handleDayClick(day)}
                    aria-label={formatDate(day.date, 'd MMMM yyyy')}
                    aria-pressed={isSelected}
                    className={cn(
                      'relative grid h-9 place-items-center rounded-lg text-[11px] font-bold tabular-nums press',
                      dayClasses(day),
                      !day.isCurrentMonth && 'opacity-35',
                      day.isToday && !isSelected && 'ring-2 ring-foreground/70 ring-offset-1 ring-offset-card',
                      isSelected && 'ring-2 ring-primary ring-offset-2 ring-offset-card'
                    )}
                  >
                    <span className={cn(hasDots && '-translate-y-0.5')}>{day.date.getDate()}</span>
                    {hasDots && (
                      <span className="absolute bottom-1 flex items-center gap-0.5">
                        {showRunDot && <span className="h-1.5 w-1.5 rounded-full bg-run ring-1 ring-card" />}
                        {showRideDot && <span className="h-1.5 w-1.5 rounded-full bg-ride ring-1 ring-card" />}
                        {showPlannedDot && (
                          <span
                            className="h-1.5 w-1.5 rounded-full border-[1.5px] bg-card ring-1 ring-card"
                            style={{ borderColor: KIND_COLOR.planned }}
                          />
                        )}
                        {showTrainerDot && (
                          <span
                            className="h-1.5 w-1.5 rounded-full ring-1 ring-card"
                            style={{ backgroundColor: KIND_COLOR.trainer }}
                          />
                        )}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}

      <div className="no-scrollbar mt-3 flex gap-x-4 gap-y-1 overflow-x-auto border-t border-border/60 pt-3 text-xs font-medium text-muted-foreground">
        <span className="inline-flex shrink-0 items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-strength" />
          {t('Siłownia')}
        </span>
        <span className="inline-flex shrink-0 items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-run" />
          {KIND_LABEL.run}
        </span>
        <span className="inline-flex shrink-0 items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-ride" />
          {KIND_LABEL.ride}
        </span>
        <span className="inline-flex shrink-0 items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm border-[1.5px] border-dashed" style={{ borderColor: KIND_COLOR.planned }} />
          {KIND_LABEL.planned}
        </span>
        <span className="inline-flex shrink-0 items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm border-[1.5px]" style={{ borderColor: KIND_COLOR.trainer }} />
          {KIND_LABEL.trainer}
        </span>
      </div>
    </section>
  );
}
