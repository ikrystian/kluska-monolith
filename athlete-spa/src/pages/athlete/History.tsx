'use client';

import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { format, isSameDay, isSameMonth, isValid, parse, startOfMonth } from 'date-fns';
import { CalendarDays, History as HistoryIcon, X } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button, buttonVariants } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/section';
import { Skeleton } from '@/components/ui/skeleton';
import { RIDE_LIST_OMIT, RUN_LIST_OMIT, useCollection, useUser, WORKOUT_LOG_LIST_OMIT } from '@/lib/db-hooks';
import { apiFetch } from '@/lib/api-client';
import type { CyclingSession, PlannedWorkout, RunningSession, StravaActivity, WorkoutLog } from '@/lib/types';
import { fromCyclingSession } from '@/components/cycling/cycling-format';
import { useToast } from '@/hooks/use-toast';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { AnimatePresence, motion } from '@/components/motion';
import { formatKm, fromSession, fromStrava } from '@/components/running/running-format';
import { HistorySummary } from '@/components/history/HistorySummary';
import { HistoryRow } from '@/components/history/HistoryRow';
import { AgendaCard } from '@/components/schedule/AgendaCard';
import { EventSheet } from '@/components/schedule/EventSheet';
import { SessionDetailsDialog, type TrainingSessionData } from '@/components/schedule/SessionDetailsDialog';
import type { AgendaEvent } from '@/components/schedule/agenda';
import {
  groupByMonth,
  matchesFilter,
  plannedItem,
  rideItem,
  runItem,
  toAgendaEvent,
  totalsOf,
  trainerItem,
  workoutItem,
  type CalendarViewMode,
  type HistoryFilter,
  type HistoryItem,
  type WorkoutHistoryItem,
} from '@/components/history/history-model';
import { AdSlot } from '@/components/ads/AdSlot';
import { formatDate, localeTag, plural, t } from '@/i18n';
import { photos } from '@/lib/photos';

const PAGE_SIZE = 20;
const CALENDAR_VIEW_STORAGE_KEY = 'kluska:history-calendar-view';

const FILTERS: { value: HistoryFilter; label: string }[] = [
  { value: 'all', label: t('Wszystko') },
  { value: 'planned', label: t('Zaplanowane') },
  { value: 'trainer', label: t('Z trenerem') },
  { value: 'workout', label: t('Siłownia') },
  { value: 'interval', label: t('Interwały') },
  { value: 'run', label: t('Biegi') },
  { value: 'ride', label: t('Rower') },
];

const EMPTY_COPY: Record<HistoryFilter, { title: string; description: string }> = {
  all: {
    title: t('Jeszcze pusto'),
    description: t('Ukończone i zaplanowane treningi, biegi oraz sesje z trenerem pojawią się tu w jednej osi czasu.'),
  },
  planned: {
    title: t('Brak zaplanowanych treningów'),
    description: t('Zaplanuj trening z poziomu szablonów, a zobaczysz go w kalendarzu i na liście.'),
  },
  trainer: {
    title: t('Brak sesji z trenerem'),
    description: t('Sesje umówione z trenerem pojawią się tutaj po ich zaplanowaniu.'),
  },
  workout: {
    title: t('Brak treningów siłowych'),
    description: t('Zakończ pierwszy trening, a zobaczysz go na liście.'),
  },
  interval: {
    title: t('Brak interwałów'),
    description: t('Zapisane sesje stopera interwałowego (Tabata, EMOM, HIIT…) trafią tutaj.'),
  },
  run: {
    title: t('Brak biegów'),
    description: t('Biegi zapisane w aplikacji i zaimportowane ze Stravy trafią tutaj.'),
  },
  ride: {
    title: t('Brak jazd na rowerze'),
    description: t('Jazdy na rowerze stacjonarnym zapisane w aplikacji trafią tutaj.'),
  },
};

const parseDateParam = (value: string | null): Date | null => {
  if (!value) return null;
  const date = parse(value, 'yyyy-MM-dd', new Date());
  return isValid(date) ? date : null;
};

function readInitialView(viewParam: string | null): CalendarViewMode {
  if (viewParam === 'month' || viewParam === 'strip') return viewParam;
  try {
    const saved = localStorage.getItem(CALENDAR_VIEW_STORAGE_KEY);
    if (saved === 'month' || saved === 'strip') return saved;
  } catch {
    // Ignore storage errors (e.g. private mode).
  }
  return 'month';
}

export default function HistoryPage() {
  const { user } = useUser();
  const { toast } = useToast();
  const [searchParams] = useSearchParams();
  const dateParam = searchParams.get('date');
  const viewParam = searchParams.get('view');

  const [calendarView, setCalendarView] = useState<CalendarViewMode>(() => readInitialView(viewParam));
  const [visibleMonth, setVisibleMonth] = useState<Date>(() => parseDateParam(dateParam) ?? new Date());
  const [selectedDay, setSelectedDay] = useState<Date | null>(() => parseDateParam(dateParam));
  const [stripDate, setStripDate] = useState<Date>(() => parseDateParam(dateParam) ?? new Date());

  // Sync deep links (?date=yyyy-MM-dd or ?view=month|strip) even when already mounted.
  useEffect(() => {
    const parsed = parseDateParam(dateParam);
    if (parsed) {
      setVisibleMonth(parsed);
      setSelectedDay(parsed);
      setStripDate(parsed);
    }
  }, [dateParam]);

  useEffect(() => {
    if (viewParam === 'month' || viewParam === 'strip') {
      setCalendarView(viewParam);
    }
  }, [viewParam]);

  const filterParam = searchParams.get('filter');
  const [filter, setFilter] = useState<HistoryFilter>(() =>
    FILTERS.some(option => option.value === filterParam) ? (filterParam as HistoryFilter) : 'all'
  );
  const [editMode, setEditMode] = useState(false);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [pendingDelete, setPendingDelete] = useState<WorkoutHistoryItem | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  // Hidden right after a confirmed delete so the row leaves before the refetch lands.
  const [removedIds, setRemovedIds] = useState<ReadonlySet<string>>(new Set());

  const [openEvent, setOpenEvent] = useState<AgendaEvent | null>(null);
  const [selectedSession, setSelectedSession] = useState<TrainingSessionData | null>(null);
  const [isDetailsDialogOpen, setIsDetailsDialogOpen] = useState(false);

  const { data: workoutLogs, isLoading, refetch } = useCollection<WorkoutLog>(
    user?.uid ? 'workoutLogs' : null,
    user?.uid ? { athleteId: user.uid } : undefined,
    { sort: { endTime: -1 }, omit: WORKOUT_LOG_LIST_OMIT }
  );

  const { data: plannedWorkouts, isLoading: plannedLoading } = useCollection<PlannedWorkout>(
    user?.uid ? 'plannedWorkouts' : null,
    user?.uid ? { ownerId: user.uid } : undefined
  );

  const { data: trainingSessions, isLoading: trainingSessionsLoading, refetch: refetchSessions } = useCollection<TrainingSessionData>(
    user?.uid ? 'trainingSessions' : null,
    user?.uid ? { athleteId: user.uid } : undefined
  );

  // Running sessions tracked in-app, plus activities imported from Strava —
  // both show up in the same timeline as the strength workout logs.
  const { data: runningSessions, isLoading: runningLoading } = useCollection<RunningSession>(
    user?.uid ? 'runningSessions' : null,
    user?.uid ? { ownerId: user.uid } : undefined,
    { sort: { date: -1 }, omit: RUN_LIST_OMIT }
  );
  const { data: stravaActivities, isLoading: stravaLoading } = useCollection<StravaActivity>(
    user?.uid ? 'stravaActivities' : null,
    user?.uid ? { ownerId: user.uid } : undefined,
    { sort: { date: -1 } }
  );

  const { data: cyclingSessions, isLoading: cyclingLoading } = useCollection<CyclingSession>(
    user?.uid ? 'cyclingSessions' : null,
    user?.uid ? { ownerId: user.uid } : undefined,
    { sort: { date: -1 }, omit: RIDE_LIST_OMIT }
  );

  const isHistoryLoading =
    isLoading || plannedLoading || trainingSessionsLoading || runningLoading || stravaLoading || cyclingLoading;

  const allItems = useMemo(() => {
    const items: HistoryItem[] = [];
    workoutLogs?.forEach(log => {
      if (log.status === 'in-progress' || removedIds.has(log.id)) return;
      items.push(workoutItem(log));
    });
    runningSessions?.forEach(session => items.push(runItem(fromSession(session))));
    stravaActivities?.forEach(activity => items.push(runItem(fromStrava(activity))));
    cyclingSessions?.forEach(session => items.push(rideItem(fromCyclingSession(session))));
    plannedWorkouts?.forEach(plan => items.push(plannedItem(plan)));
    trainingSessions
      ?.filter(ts => ts.status !== 'cancelled')
      .forEach(session => items.push(trainerItem(session)));
    return items.sort((a, b) => b.date.getTime() - a.date.getTime());
  }, [workoutLogs, runningSessions, stravaActivities, cyclingSessions, plannedWorkouts, trainingSessions, removedIds]);

  const filtered = useMemo(
    () => (filter === 'all' ? allItems : allItems.filter(item => matchesFilter(item, filter))),
    [allItems, filter]
  );

  const today = useMemo(() => new Date(), []);
  const isViewingCurrentMonth = isSameMonth(visibleMonth, today);
  const isDayAgendaMode = calendarView === 'strip' || selectedDay !== null;
  const activeDay = calendarView === 'strip' ? stripDate : selectedDay;

  const dayAgendaItems = useMemo(() => {
    if (!activeDay) return [];
    return filtered
      .filter(item => isSameDay(item.date, activeDay))
      .sort((a, b) => a.date.getTime() - b.date.getTime());
  }, [filtered, activeDay]);

  // When browsing a non-current month (without a selected day), show only that month's entries.
  const monthScopedItems = useMemo(() => {
    if (isDayAgendaMode) return [];
    if (isViewingCurrentMonth) return filtered;
    const targetKey = format(visibleMonth, 'yyyy-MM');
    return filtered.filter(item => format(item.date, 'yyyy-MM') === targetKey);
  }, [filtered, isDayAgendaMode, isViewingCurrentMonth, visibleMonth]);

  const visible = isViewingCurrentMonth ? monthScopedItems.slice(0, limit) : monthScopedItems;
  const groups = useMemo(() => groupByMonth(visible), [visible]);

  // Month totals come from every loaded item, so a month cut off by paging still shows its full sum.
  const monthTotals = useMemo(() => {
    const byMonth = new Map<string, ReturnType<typeof totalsOf>>();
    for (const group of groupByMonth(filtered)) byMonth.set(group.key, totalsOf(group.items));
    return byMonth;
  }, [filtered]);

  const canEdit = calendarView === 'month' && (isDayAgendaMode ? dayAgendaItems : monthScopedItems).some(item => item.kind === 'workout');
  const editing = editMode && canEdit;

  const handleCalendarViewChange = (next: CalendarViewMode) => {
    if (next === calendarView) return;
    if (next === 'strip') {
      const target = selectedDay ?? (isViewingCurrentMonth ? new Date() : startOfMonth(visibleMonth));
      setStripDate(target);
    } else {
      setVisibleMonth(stripDate);
    }
    setCalendarView(next);
    try {
      localStorage.setItem(CALENDAR_VIEW_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors.
    }
  };

  const handleMonthChange = (nextMonth: Date) => {
    setVisibleMonth(nextMonth);
    setSelectedDay(prev => (prev && isSameMonth(prev, nextMonth) ? prev : null));
    setLimit(PAGE_SIZE);
  };

  const handleGoToday = () => {
    const now = new Date();
    setVisibleMonth(now);
    setSelectedDay(null);
    setStripDate(now);
    setLimit(PAGE_SIZE);
  };

  const handleDelete = async (target: WorkoutHistoryItem) => {
    if (!user) return;
    setDeletingId(target.id);

    try {
      const response = await apiFetch(`/api/db/workoutLogs/${target.id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!response.ok) throw new Error('Failed to delete workout log');

      haptic('impact');
      setRemovedIds(prev => new Set(prev).add(target.id));
      toast({
        title: t('Trening usunięty'),
        description: t('Wybrana sesja treningowa została pomyślnie usunięta.'),
        variant: 'destructive',
      });
      refetch();
    } catch (error) {
      console.error('Error deleting workout log:', error);
      haptic('warning');
      toast({
        title: t('Błąd'),
        description: t('Nie udało się usunąć treningu.'),
        variant: 'destructive',
      });
    } finally {
      setDeletingId(null);
    }
  };

  const handleOpenItemEvent = (item: HistoryItem) => {
    setOpenEvent(toAgendaEvent(item));
  };

  const openSessionDialog = (event: Extract<AgendaEvent, { kind: 'trainer' }>) => {
    setOpenEvent(null);
    setSelectedSession(event.session);
    setIsDetailsDialogOpen(true);
  };

  const selectFilter = (next: HistoryFilter) => {
    setFilter(next);
    setLimit(PAGE_SIZE);
  };

  const emptyAction = (
    <Link
      to={
        filter === 'run'
          ? '/athlete/running'
          : filter === 'ride'
            ? '/athlete/cycling'
            : filter === 'trainer'
              ? '/athlete/trainers'
              : filter === 'interval'
                ? '/athlete/log'
                : '/athlete/workouts'
      }
      className={buttonVariants({ size: 'sm' })}
    >
      {filter === 'run'
        ? t('Zacznij bieg')
        : filter === 'ride'
          ? t('Dodaj jazdę')
          : filter === 'trainer'
            ? t('Znajdź trenera')
            : filter === 'interval'
              ? t('Wybierz interwał')
              : t('Wybierz trening')}
    </Link>
  );

  return (
    <div className="page space-y-4">
      <HistorySummary
        items={allItems}
        isLoading={isHistoryLoading}
        calendarView={calendarView}
        onCalendarViewChange={handleCalendarViewChange}
        visibleMonth={visibleMonth}
        onMonthChange={handleMonthChange}
        selectedDay={selectedDay}
        onSelectDay={setSelectedDay}
        stripDate={stripDate}
        onStripDateSelect={setStripDate}
        onGoToday={handleGoToday}
      />

      <AdSlot placement="history" />

      <div className="flex items-center gap-2">
        <div className="no-scrollbar -ml-0.5 flex min-w-0 flex-1 gap-1.5 overflow-x-auto pl-0.5" role="tablist" aria-label={t('Rodzaj aktywności')}>
          {FILTERS.map(f => (
            <button
              key={f.value}
              type="button"
              role="tab"
              aria-selected={filter === f.value}
              onClick={() => selectFilter(f.value)}
              className={cn(
                'press h-9 shrink-0 rounded-full px-3.5 text-sm font-semibold transition-colors',
                filter === f.value ? 'bg-foreground text-background' : 'bg-card text-muted-foreground'
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
        {canEdit && !isHistoryLoading && (
          <button
            type="button"
            onClick={() => setEditMode(value => !value)}
            className={cn(
              'press -my-2 shrink-0 py-2 pl-2 text-sm font-semibold transition-colors',
              editing ? 'text-volt' : 'text-muted-foreground active:text-foreground'
            )}
          >
            {editing ? t('Gotowe') : t('Edytuj')}
          </button>
        )}
      </div>

      <div data-tour="history-list" className="space-y-5">
        {isHistoryLoading ? (
          <div className="divide-y divide-border/60 overflow-hidden rounded-2xl bg-card">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 px-4 py-3.5">
                <Skeleton className="h-9 w-9" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-3/5" />
                  <Skeleton className="h-3 w-2/5" />
                </div>
                <Skeleton className="h-8 w-14" />
              </div>
            ))}
          </div>
        ) : isDayAgendaMode && activeDay ? (
          <section data-tour="calendar-agenda" className="space-y-3">
            <div className="flex items-center justify-between gap-2 px-1">
              <h2 className="text-lg font-bold first-letter:uppercase">
                {formatDate(activeDay, 'EEEE, d MMMM')}
              </h2>
              <div className="flex items-center gap-2">
                {dayAgendaItems.length > 0 && (
                  <span className="text-[13px] text-muted-foreground">
                    {plural(dayAgendaItems.length, 'wpis', 'wpisy', 'wpisów')}
                  </span>
                )}
                {calendarView === 'month' && selectedDay && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="h-7 gap-1 px-2 text-xs"
                    onClick={() => setSelectedDay(null)}
                  >
                    <X className="h-3 w-3" />
                    {t('Cały miesiąc')}
                  </Button>
                )}
              </div>
            </div>

            {dayAgendaItems.length === 0 ? (
              <EmptyState
                icon={CalendarDays}
                title={t('Wolny dzień')}
                description={t('Brak treningów. Czas na odpoczynek albo zaplanowanie czegoś.')}
              />
            ) : calendarView === 'strip' ? (
              <ul className="stagger-rise space-y-2">
                {dayAgendaItems.map(item => {
                  const event = toAgendaEvent(item);
                  return (
                    <AgendaCard
                      key={`${item.kind}-${item.id}`}
                      event={event}
                      onOpen={() => setOpenEvent(event)}
                    />
                  );
                })}
              </ul>
            ) : (
              <div className="divide-y divide-border/60 overflow-hidden rounded-2xl bg-card">
                <AnimatePresence initial={false}>
                  {dayAgendaItems.map(item => (
                    <motion.div
                      key={`${item.kind}-${item.id}`}
                      layout
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden"
                    >
                      <HistoryRow
                        item={item}
                        editing={editing}
                        deleting={deletingId === item.id}
                        onDelete={setPendingDelete}
                        onOpenEvent={handleOpenItemEvent}
                      />
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            )}
          </section>
        ) : monthScopedItems.length === 0 ? (
          <EmptyState photo={photos.stairs}
            icon={HistoryIcon}
            title={!isViewingCurrentMonth ? t('Brak wpisów w tym miesiącu') : EMPTY_COPY[filter].title}
            description={
              !isViewingCurrentMonth
                ? t('W wybranym miesiącu nie ma jeszcze ukończonych ani zaplanowanych aktywności.')
                : EMPTY_COPY[filter].description
            }
            action={
              !isViewingCurrentMonth ? (
                <Button size="sm" variant="secondary" onClick={handleGoToday}>
                  {t('Wróć do bieżącego miesiąca')}
                </Button>
              ) : (
                emptyAction
              )
            }
          />
        ) : (
          <>
            {groups.map(group => {
              const totals = monthTotals.get(group.key);
              const summary = [
                totals && totals.volume > 0 ? `${Math.round(totals.volume).toLocaleString(localeTag())} kg` : null,
                totals && totals.km > 0 ? `${formatKm(totals.km, 1)} km` : null,
              ]
                .filter(Boolean)
                .join(' · ');

              return (
                <section key={group.key}>
                  <div className="mb-2 flex items-baseline justify-between gap-3 px-1">
                    <h2 className="text-[15px] font-semibold capitalize leading-tight">{group.label}</h2>
                    {summary && <span className="text-xs font-semibold tabular-nums text-muted-foreground">{summary}</span>}
                  </div>
                  <div className="stagger-rise divide-y divide-border/60 overflow-hidden rounded-2xl bg-card">
                    <AnimatePresence initial={false}>
                      {group.items.map(item => (
                        <motion.div
                          key={`${item.kind}-${item.id}`}
                          layout
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.2, ease: 'easeOut' }}
                          className="lazy-row overflow-hidden"
                        >
                          <HistoryRow
                            item={item}
                            editing={editing}
                            deleting={deletingId === item.id}
                            onDelete={setPendingDelete}
                            onOpenEvent={handleOpenItemEvent}
                          />
                        </motion.div>
                      ))}
                    </AnimatePresence>
                  </div>
                </section>
              );
            })}

            {isViewingCurrentMonth && monthScopedItems.length > limit && (
              <Button variant="outline" className="w-full" onClick={() => setLimit(l => l + PAGE_SIZE)}>
                {t('Pokaż starsze ({count})', { count: monthScopedItems.length - limit })}
              </Button>
            )}
          </>
        )}
      </div>

      <EventSheet
        event={openEvent}
        onOpenChange={open => !open && setOpenEvent(null)}
        onOpenSession={openSessionDialog}
      />

      {/* Dialog zarządzania sesją z trenerem (potwierdzenie / anulowanie) */}
      <SessionDetailsDialog
        session={selectedSession}
        open={isDetailsDialogOpen}
        onOpenChange={setIsDetailsDialogOpen}
        onUpdate={refetchSessions}
        isTrainer={false}
      />

      <AlertDialog open={pendingDelete !== null} onOpenChange={open => !open && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('Czy na pewno chcesz usunąć ten trening?')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('Tej operacji nie można cofnąć. To spowoduje trwałe usunięcie treningu „{name}” z dnia {date}.', {
                name: pendingDelete?.log.workoutName ?? '',
                date: pendingDelete ? formatDate(pendingDelete.date, 'd.MM.yyyy') : '',
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('Anuluj')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => pendingDelete && handleDelete(pendingDelete)}
              className="bg-destructive hover:bg-destructive/90"
            >
              {t('Usuń')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
