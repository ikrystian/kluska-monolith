'use client';

import { useMemo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import useSWR from 'swr';
import { format, startOfWeek, endOfWeek, endOfDay, isSameDay, isWithinInterval, startOfDay, subDays } from 'date-fns';
import { Reorder, useDragControls } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { BigNumber, SectionHeader } from '@/components/ui/section';
import { cn } from '@/lib/utils';
import { RUN_LIST_OMIT, jsonFetcher, useCollection, useDoc, useUser } from '@/lib/db-hooks';
import type { WorkoutLog, Goal, BodyMeasurement, RunningSession, StravaActivity, PlannedWorkout, UserProfile, TrainingPlan } from '@/lib/types';
import { Target, Droplets, Calendar as CalendarIcon, Award, CheckSquare, Check, GripVertical, Eye, EyeOff, RotateCcw, LayoutGrid, Trophy, SlidersHorizontal, Users, Activity, UtensilsCrossed, BookOpen, PawPrint, type AnimatedIcon } from '@/components/animated-icons';
import type { TrainingSessionData } from '@/components/schedule/SessionSheet';
import { ActiveChallenges } from '@/components/challenges/ActiveChallenges';
import { FriendsActivityFeed } from '@/components/social/FriendsActivityFeed';
import { useDashboardLayout, type DashboardSectionId, type DashboardSectionState } from '@/hooks/useDashboardLayout';
import { useActiveWorkout } from '@/hooks/useActiveWorkout';
import { useGamificationProfile } from '@/hooks/useGamification';
import { useTodayHabits } from '@/hooks/useTodayHabits';
import { DailyGoals, type DailyGoal } from '@/components/dashboard/DailyGoals';
import { DashboardPromos } from '@/components/dashboard/DashboardPromos';
import { WeekStrip, type WeekDay } from '@/components/dashboard/WeekStrip';
import { TodayHero } from '@/components/dashboard/TodayHero';
import { CompleteProfileCard } from '@/components/dashboard/CompleteProfileCard';
import { PendingSurveys } from '@/components/dashboard/PendingSurveys';
import { HabitsToday } from '@/components/dashboard/HabitsToday';
import { HydrationToday } from '@/components/dashboard/HydrationToday';
import { NutritionToday } from '@/components/dashboard/NutritionToday';
import { PetCard } from '@/components/pet/PetCard';
import { KnowledgeSlider } from '@/components/dashboard/KnowledgeSlider';
import { RowChevron } from '@/components/ui/pill';
import { todayISO, type DiaryResponse } from '@/lib/nutrition';
import { exercisesLabel } from '@/lib/plural';
import { dateLocale, formatDate, localeTag, plural, t } from '@/i18n';
import { LoadError } from '@/components/ui/states';
import { PlanThumb } from '@/components/workout/start/PlanCovers';
import { weekdayLabel } from '@/lib/weekdays';

/* ---------- Editable dashboard sections ---------- */

const SECTION_META: Record<DashboardSectionId, { title: string; icon: AnimatedIcon }> = {
  'daily-goals': { title: t('Cele dnia'), icon: CheckSquare },
  pet: { title: t('Zwierzak'), icon: PawPrint },
  habits: { title: t('Nawyki'), icon: CheckSquare },
  nutrition: { title: t('Jedzenie'), icon: UtensilsCrossed },
  hydration: { title: t('Nawodnienie'), icon: Droplets },
  upcoming: { title: t('Nadchodzące'), icon: CalendarIcon },
  knowledge: { title: t('Baza wiedzy'), icon: BookOpen },
  'week-stats': { title: t('Ten tydzień'), icon: Activity },
  plans: { title: t('Program od trenera'), icon: Award },
  challenges: { title: t('Wyzwania biegowe'), icon: Trophy },
  recent: { title: t('Ostatnie treningi'), icon: LayoutGrid },
  goals: { title: t('Cele'), icon: Target },
  'friends-activity': { title: t('Ekipa'), icon: Users },
};

/** Compact, draggable representation of a section shown in layout edit mode. */
function DashboardSectionEditRow({
  section,
  onToggle,
}: {
  section: DashboardSectionState;
  onToggle: (id: DashboardSectionId) => void;
}) {
  const controls = useDragControls();
  const meta = SECTION_META[section.id];
  const Icon = meta.icon;

  return (
    <Reorder.Item
      as="div"
      value={section.id}
      dragListener={false}
      dragControls={controls}
      whileDrag={{ scale: 1.02 }}
      className={cn('flex items-center gap-2 rounded-2xl bg-card p-2', !section.visible && 'opacity-60')}
    >
      <button
        type="button"
        aria-label={t('Przeciągnij sekcję „{title}”', { title: meta.title })}
        onPointerDown={e => controls.start(e)}
        className="grid h-11 w-9 shrink-0 cursor-grab touch-none place-items-center text-muted-foreground active:cursor-grabbing"
      >
        <GripVertical className="h-5 w-5" />
      </button>
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-md text-muted-foreground border border-border">
        <Icon className="h-4 w-4" />
      </span>
      <p className="min-w-0 flex-1 truncate text-[15px] font-semibold">{meta.title}</p>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={section.visible ? t('Ukryj sekcję „{title}”', { title: meta.title }) : t('Pokaż sekcję „{title}”', { title: meta.title })}
        onClick={() => onToggle(section.id)}
        className="shrink-0"
      >
        {section.visible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4 text-muted-foreground" />}
      </Button>
    </Reorder.Item>
  );
}

/** Date block + title row, shared by planned workouts and trainer sessions. */
function AgendaRow({ date, title, meta, href }: { date: Date; title: string; meta: string; href: string }) {
  return (
    <Link to={href} className="row-tap flex items-center gap-4 py-3">
      <span className="w-9 shrink-0 text-center">
        <span className="font-label block text-[11px] font-semibold text-muted-foreground">{weekdayLabel(date)}</span>
        <span className="num block text-[1.75rem]">{format(date, 'd')}</span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold leading-tight">{title}</span>
        <span className="block truncate text-xs text-muted-foreground">{meta}</span>
      </span>
      <RowChevron />
    </Link>
  );
}

function WeekStat({ to, label, value, unit, sub, isLoading }: { to: string; label: string; value: ReactNode; unit?: string; sub?: string; isLoading?: boolean }) {
  return (
    <Link to={to} className="row-tap min-w-0 py-3.5 pl-3 first:pl-0">
      <span className="flex items-center justify-between gap-1 pr-1.5">
        <span className="eyebrow min-w-0 truncate">{label}</span>
        <RowChevron className="h-3.5 w-3.5" />
      </span>
      {isLoading ? <Skeleton className="mt-1.5 h-7 w-14" /> : <BigNumber value={value} unit={unit} className="mt-1 block truncate text-[1.875rem]" />}
      {sub && <p className="mt-1 truncate text-xs text-muted-foreground">{sub}</p>}
    </Link>
  );
}

const logVolume = (log: WorkoutLog) =>
  log.exercises.reduce(
    (sum, ex) => (ex.exercise?.type === 'weight' ? sum + ex.sets.reduce((acc, set) => acc + (set.reps || 0) * (set.weight || 0), 0) : sum),
    0
  );

export default function AthleteDashboardPage() {
  const { user } = useUser();
  const { layout, isEditing, setIsEditing, toggleSection, reorderSections, resetLayout } = useDashboardLayout();
  const { activeWorkout } = useActiveWorkout();
  const { stats: gamification } = useGamificationProfile();
  const { habits: todayHabits, isDone, toggle: toggleHabit, doneCount: habitsDone } = useTodayHabits();

  // User profile
  const { data: userProfile } = useDoc<UserProfile>(user ? 'users' : null, user?.uid || null);

  // Date ranges
  const { weekStart, weekEnd, thirtyDaysAgo } = useMemo(() => {
    const now = new Date();
    const weekStart = startOfWeek(now, { locale: dateLocale() });
    const weekEnd = endOfWeek(now, { locale: dateLocale() });

    // Whole days: these dates end up in request keys, and a key that changes
    // every millisecond can never be served from the cache.
    const thirtyDaysAgo = startOfDay(subDays(now, 30));

    return { weekStart, weekEnd, thirtyDaysAgo };
  }, []);

  // Recent workouts: enough to cover the week strip and compare with the last session
  const { data: recentWorkouts, isLoading: workoutsLoading, error: workoutsError, refetch: refetchWorkouts } = useCollection<WorkoutLog>(
    user ? 'workoutLogs' : null,
    { athleteId: user?.uid, status: 'completed' },
    { sort: { endTime: -1 }, limit: 12 }
  );

  // Active goals
  const { data: goals, isLoading: goalsLoading } = useCollection<Goal>(
    user ? 'goals' : null,
    { ownerId: user?.uid }
  );

  // Latest body measurement
  const { data: latestMeasurements, isLoading: measurementsLoading } = useCollection<BodyMeasurement>(
    user ? 'bodyMeasurements' : null,
    { ownerId: user?.uid },
    { sort: { date: -1 }, limit: 2 }
  );

  // Recent running sessions (last 30 days)
  const { data: runningSessions, isLoading: runningLoading, error: runsError } = useCollection<RunningSession>(
    user ? 'runningSessions' : null,
    { ownerId: user?.uid, date: { $gte: thirtyDaysAgo.toISOString() } },
    { sort: { date: -1 }, omit: RUN_LIST_OMIT }
  );

  // Recent Strava activities (last 30 days)
  const { data: stravaActivities, isLoading: stravaLoading } = useCollection<StravaActivity>(
    user ? 'stravaActivities' : null,
    { ownerId: user?.uid, date: { $gte: thirtyDaysAgo.toISOString() } },
    { sort: { date: -1 } }
  );

  // Today's food diary, with the daily targets it is measured against
  const { data: diary, isLoading: diaryLoading, error: diaryError, mutate: refetchDiary } = useSWR<DiaryResponse>(
    user ? `/api/athlete/nutrition/diary?date=${todayISO()}` : null,
    jsonFetcher
  );

  // Assigned workout plans
  const { data: assignedPlans } = useCollection<TrainingPlan>(
    user ? 'workoutPlans' : null,
    { assignedAthleteIds: user?.uid }
  );

  // Osobiste kopie planów przypisanych przez trenera — potrzebne, żeby ukryć zarchiwizowane
  const { data: trainerPlanCopies, isLoading: copiesLoading } = useCollection<TrainingPlan>(
    user ? 'workoutPlans' : null,
    { trainerId: user?.uid, assignedFromTrainerId: { $exists: true } },
    { omit: ['stages'] }
  );

  const activeAssignedPlans = useMemo(() => {
    if (!assignedPlans || assignedPlans.length === 0) return [];
    if (copiesLoading && !trainerPlanCopies) return [];
    const archivedSourceIds = new Set(
      (trainerPlanCopies ?? [])
        .filter(copy => copy.isActive === false && copy.sourcePlanId)
        .map(copy => copy.sourcePlanId!)
    );
    return assignedPlans.filter(plan => plan.isActive !== false && !archivedSourceIds.has(plan.id));
  }, [assignedPlans, trainerPlanCopies, copiesLoading]);

  // Aktywna kopia planu publicznego, prowadzona przez samego sportowca
  const { data: activePlans } = useCollection<TrainingPlan>(
    user ? 'workoutPlans' : null,
    { trainerId: user?.uid, isActive: true, sourcePlanId: { $exists: true }, assignedFromTrainerId: { $exists: false } }
  );
  const activePlan = activePlans?.[0];

  // Upcoming trainer sessions
  const { data: trainerSessions } = useCollection<TrainingSessionData>(
    user ? 'trainingSessions' : null,
    { athleteId: user?.uid }
  );

  // Planned workouts: one request covering both the current week and the next
  // 7 days; the views below are derived from it instead of fetching twice.
  const plannedRange = useMemo(() => {
    const now = new Date();
    const sevenDaysLater = new Date(now);
    sevenDaysLater.setDate(now.getDate() + 7);
    return {
      now,
      sevenDaysLater,
      // End of that day, so the request key stays the same all day (see above).
      to: new Date(Math.max(weekEnd.getTime(), endOfDay(sevenDaysLater).getTime())).toISOString(),
    };
  }, [weekEnd]);

  const { data: allPlannedWorkouts } = useCollection<PlannedWorkout>(
    user ? 'plannedWorkouts' : null,
    { ownerId: user?.uid, date: { $gte: weekStart.toISOString(), $lte: plannedRange.to } },
    { sort: { date: 1 } }
  );

  const today = plannedRange.now;

  const plannedThisWeek = useMemo(
    () => (allPlannedWorkouts ?? []).filter(p => isWithinInterval(new Date(p.date), { start: weekStart, end: weekEnd })),
    [allPlannedWorkouts, weekStart, weekEnd]
  );
  const plannedToday = useMemo(() => plannedThisWeek.find(p => isSameDay(new Date(p.date), today)), [plannedThisWeek, today]);

  const doneThisWeek = useMemo(
    () => (recentWorkouts ?? []).filter(w => isWithinInterval(new Date(w.endTime), { start: weekStart, end: weekEnd })),
    [recentWorkouts, weekStart, weekEnd]
  );
  const doneToday = useMemo(() => doneThisWeek.find(w => isSameDay(new Date(w.endTime), today)), [doneThisWeek, today]);

  // Agenda: planned workouts and trainer sessions in one list, soonest first
  const upcoming = useMemo(() => {
    const planned = (allPlannedWorkouts ?? [])
      .filter(p => new Date(p.date) > today && new Date(p.date) <= plannedRange.sevenDaysLater && !isSameDay(new Date(p.date), today))
      .map(p => {
        const workoutId = (p as PlannedWorkout & { workoutId?: string }).workoutId;
        return {
          id: `planned-${p.id}`,
          date: new Date(p.date),
          title: p.workoutName,
          meta: `${format(new Date(p.date), 'HH:mm')} · ${exercisesLabel(p.exercises.length)}`,
          href: workoutId ? `/athlete/workouts/${workoutId}` : '/athlete/history',
        };
      });
    const sessions = (trainerSessions ?? [])
      .filter(session => {
        const date = new Date(session.date);
        return date >= today && date <= plannedRange.sevenDaysLater && session.status !== 'cancelled';
      })
      .map(session => ({
        id: `session-${session.id}`,
        date: new Date(session.date),
        title: session.title,
        meta: `${format(new Date(session.date), 'HH:mm')} · ${session.trainerName}`,
        href: '/athlete/history',
      }));
    return [...planned, ...sessions].sort((a, b) => a.date.getTime() - b.date.getTime());
  }, [allPlannedWorkouts, trainerSessions, today, plannedRange]);

  const weekRunningKm = useMemo(() => {
    const inWeek = (date: string) => isWithinInterval(new Date(date), { start: weekStart, end: weekEnd });
    const manual = (runningSessions ?? []).filter(s => inWeek(s.date)).reduce((sum, s) => sum + s.distance, 0);
    const strava = (stravaActivities ?? []).filter(a => inWeek(a.date)).reduce((sum, a) => sum + a.distance / 1000, 0);
    return manual + strava;
  }, [runningSessions, stravaActivities, weekStart, weekEnd]);

  // A run is a workout like any other in the week's numbers.
  const runDates = useMemo(
    () => [...(runningSessions ?? []), ...(stravaActivities ?? [])].map(run => new Date(run.date)),
    [runningSessions, stravaActivities]
  );
  const ranToday = runDates.some(date => isSameDay(date, today));
  const trainedThisWeek = doneThisWeek.length + runDates.filter(date => isWithinInterval(date, { start: weekStart, end: weekEnd })).length;

  const weekVolume = doneThisWeek.reduce((sum, w) => sum + logVolume(w), 0);
  const currentWeight = latestMeasurements?.[0]?.weight;
  const previousWeight = latestMeasurements?.[1]?.weight;
  const weightDelta = currentWeight && previousWeight ? currentWeight - previousWeight : null;

  const isLoading = workoutsLoading || goalsLoading || measurementsLoading || runningLoading || stravaLoading;
  // Until the week is known, zeros would claim nothing was done.
  const weekPending = (workoutsLoading && !recentWorkouts) || (runningLoading && !runningSessions);
  const retryWeek = workoutsError && !recentWorkouts ? () => void refetchWorkouts() : null;
  const retryDiary = diaryError && !diary ? () => void refetchDiary() : null;

  const weeklyTarget = Math.max(plannedThisWeek.length, trainedThisWeek, 3);

  // Current week, day by day: completed / planned / rest
  const weekDays = useMemo<WeekDay[]>(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(weekStart);
      d.setDate(d.getDate() + i);
      return {
        label: weekdayLabel(d),
        day: d.getDate(),
        isToday: isSameDay(d, today),
        done: Boolean(recentWorkouts?.some(w => isSameDay(new Date(w.endTime), d))) || runDates.some(date => isSameDay(date, d)),
        planned: plannedThisWeek.some(p => isSameDay(new Date(p.date), d)),
      };
    });
  }, [recentWorkouts, runDates, plannedThisWeek, weekStart, today]);

  /* ---------- Cele dnia ---------- */

  const dailyGoals = useMemo<DailyGoal[]>(() => {
    const totals = diary?.totals ?? { calories: 0, protein: 0, carbs: 0, fat: 0 };
    const goal = diary?.goal ?? null;
    const mealsLogged = diary?.entries.length ?? 0;
    const proteinTarget = goal?.dailyProtein ?? Math.round((currentWeight ?? userProfile?.weight ?? 75) * 1.6);
    const kcal = (value: number) => Math.round(value).toLocaleString(localeTag());

    // A week with a plan makes today's empty slot a deliberate rest day, and rest counts.
    const trained = Boolean(doneToday) || ranToday;
    const restDay = !trained && !plannedToday && plannedThisWeek.length > 0;

    const goals: DailyGoal[] = [
      {
        id: 'training',
        label: t('Trening'),
        value: trained
          ? t('Zrobiony')
          : restDay
            ? t('Wolne')
            : plannedToday
              ? format(new Date(plannedToday.date), 'HH:mm')
              : t('Czeka'),
        detail: trained
          ? (doneToday?.workoutName ?? t('Bieg'))
          : restDay
            ? t('dzień wolny, liczy się')
            : plannedToday
              ? plannedToday.workoutName
              : t('jeszcze przed Tobą'),
        progress: trained || restDay ? 1 : 0,
        tone: 'primary',
        href: doneToday ? `/athlete/history/${doneToday.id}` : '/athlete/log',
        state: doneToday ? { title: doneToday.workoutName } : undefined,
      },
      goal
        ? {
          id: 'calories',
          label: t('Kalorie'),
          value: kcal(totals.calories),
          detail: t('z {total} kcal', { total: kcal(goal.dailyCalories) }),
          progress: goal.dailyCalories > 0 ? totals.calories / goal.dailyCalories : 0,
          tone: 'food',
          href: '/athlete/nutrition',
        }
        : {
          // No calorie target yet, so "ate properly" means three logged meals.
          id: 'meals',
          label: t('Posiłki'),
          value: String(Math.min(mealsLogged, 3)),
          detail: t('z {total} zapisanych', { total: 3 }),
          steps: 3,
          progress: mealsLogged / 3,
          tone: 'food',
          href: '/athlete/nutrition',
        },
      {
        id: 'protein',
        label: t('Białko'),
        value: String(Math.round(totals.protein)),
        detail: t('z {total} g', { total: proteinTarget }),
        progress: proteinTarget > 0 ? totals.protein / proteinTarget : 0,
        tone: 'protein',
        href: '/athlete/nutrition',
      },
    ];

    // A goal that cannot be met is just noise, so habits only show up once there are some.
    if (todayHabits.length > 0) {
      goals.push({
        id: 'habits',
        label: t('Nawyki'),
        value: String(habitsDone),
        detail: t('z {total} odhaczonych', { total: todayHabits.length }),
        steps: todayHabits.length,
        progress: habitsDone / todayHabits.length,
        tone: 'volt',
        href: '/athlete/habits',
      });
    }

    return goals;
  }, [diary, currentWeight, userProfile, doneToday, ranToday, plannedToday, plannedThisWeek, todayHabits, habitsDone]);

  /* ---------- Section registry ---------- */

  const sectionContent: Record<DashboardSectionId, ReactNode> = {
    'daily-goals': retryDiary ? (
      <section>
        <SectionHeader title={t('Cele dnia')} />
        <LoadError inline onRetry={retryDiary} />
      </section>
    ) : weekPending || (diaryLoading && !diary) ? (
      <section>
        <SectionHeader title={t('Cele dnia')} />
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="col-span-2 h-32 rounded-2xl" />
          <Skeleton className="h-32 rounded-2xl" />
          <Skeleton className="h-32 rounded-2xl" />
        </div>
      </section>
    ) : (
      <DailyGoals goals={dailyGoals} />
    ),

    pet: <PetCard />,

    habits: todayHabits.length > 0 ? (
      <HabitsToday habits={todayHabits} isDone={isDone} onToggle={toggleHabit} doneCount={habitsDone} />
    ) : null,

    nutrition: retryDiary ? null : diaryLoading && !diary ? <Skeleton className="h-44 w-full rounded-2xl" /> : <NutritionToday totals={diary?.totals ?? { calories: 0, protein: 0, carbs: 0, fat: 0 }} goal={diary?.goal ?? null} />,

    hydration: <HydrationToday />,

    upcoming: upcoming.length > 0 ? (
      <section>
        <SectionHeader title={t('Nadchodzące')} href="/athlete/history" linkLabel={t('Kalendarz')} />
        <div className="stagger-rise divide-y divide-border border-y border-border">
          {upcoming.slice(0, 4).map(item => (
            <AgendaRow key={item.id} date={item.date} title={item.title} meta={item.meta} href={item.href} />
          ))}
        </div>
      </section>
    ) : null,

    knowledge: <KnowledgeSlider />,

    'week-stats': (
      <section>
        <SectionHeader title={t('Ten tydzień')} href="/athlete/recap" linkLabel={t('Podsumowanie')} />
        {retryWeek && <LoadError inline onRetry={retryWeek} className="mb-3" />}
        <div className="grid grid-cols-3 divide-x divide-border border-y border-border">
          <WeekStat
            to="/athlete/history"
            label={t('Objętość')}
            value={retryWeek ? '–' : weekVolume >= 10000 ? (weekVolume / 1000).toLocaleString(localeTag(), { maximumFractionDigits: 1 }) : Math.round(weekVolume).toLocaleString(localeTag())}
            unit={retryWeek ? undefined : weekVolume >= 10000 ? 't' : 'kg'}
            isLoading={isLoading && !recentWorkouts}
          />
          <WeekStat
            to="/athlete/running"
            label={t('Bieganie')}
            value={runsError && !runningSessions ? '–' : weekRunningKm.toLocaleString(localeTag(), { maximumFractionDigits: 1 })}
            unit={runsError && !runningSessions ? undefined : 'km'}
            isLoading={isLoading && !runningSessions}
          />
          <WeekStat
            to="/athlete/measurements"
            label={t('Waga')}
            value={currentWeight ? currentWeight.toLocaleString(localeTag(), { minimumFractionDigits: 1 }) : '–'}
            unit={currentWeight ? 'kg' : undefined}
            sub={weightDelta !== null ? `${weightDelta > 0 ? '+' : weightDelta < 0 ? '−' : ''}${Math.abs(weightDelta).toLocaleString(localeTag(), { maximumFractionDigits: 1 })} kg` : undefined}
            isLoading={isLoading && !latestMeasurements}
          />
        </div>
      </section>
    ),

    plans: activeAssignedPlans.length > 0 || activePlan ? (
      <section>
        <SectionHeader title={activeAssignedPlans.length > 0 ? t('Program od trenera') : t('Twój aktywny plan')} />
        <div className="stagger-rise divide-y divide-border border-y border-border">
          {activePlan && (
            <Link to="/athlete/log" className="row-tap flex items-center gap-3 py-3">
              <PlanThumb plan={activePlan} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold leading-tight">{activePlan.name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {t('Twój aktywny plan')} · {plural(activePlan.stages?.[0]?.weeks?.length ?? 0, 'tydzień', 'tygodnie', 'tygodni')}
                </span>
              </span>
              <RowChevron />
            </Link>
          )}
          {activeAssignedPlans.slice(0, 2).map(plan => {
            const totalWeeks = plan.stages.reduce((acc, stage) => acc + stage.weeks.length, 0);
            return (
              <Link key={plan.id} to="/athlete/workout-plans" className="row-tap flex items-center gap-3 py-3">
                <PlanThumb plan={plan} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold leading-tight">{plan.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {plural(plan.stages.length, 'etap', 'etapy', 'etapów')} · {plural(totalWeeks, 'tydzień', 'tygodnie', 'tygodni')}
                  </span>
                </span>
                <RowChevron />
              </Link>
            );
          })}
        </div>
      </section>
    ) : null,

    challenges: <ActiveChallenges variant="feature" />,

    recent: recentWorkouts && recentWorkouts.length > 0 ? (
      <section>
        <SectionHeader title={t('Ostatnie treningi')} href="/athlete/history" linkLabel={t('Historia')} />
        <div className="stagger-rise divide-y divide-border border-y border-border">
          {recentWorkouts.slice(0, 3).map(workout => (
            <Link
              key={workout.id}
              to={`/athlete/history/${workout.id}`}
              state={{ title: workout.workoutName }}
              className="row-tap flex items-center gap-3 py-3"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold leading-tight">{workout.workoutName}</span>
                <span className="block truncate text-xs text-muted-foreground first-letter:uppercase">
                  {formatDate(new Date(workout.endTime), 'EEEE, d MMM')}
                  {workout.duration ? ` · ${workout.duration} min` : ''}
                </span>
              </span>
              <BigNumber value={Math.round(logVolume(workout)).toLocaleString(localeTag())} unit="kg" className="shrink-0 text-[1.375rem]" />
              <RowChevron />
            </Link>
          ))}
        </div>
      </section>
    ) : null,

    goals: goals && goals.some(goal => goal.current < goal.target) ? (
      <section>
        <SectionHeader title={t('Cele')} href="/athlete/goals" />
        <div className="space-y-4">
          {goals
            .filter(goal => goal.current < goal.target)
            .slice(0, 3)
            .map(goal => {
              const progress = Math.min((goal.current / goal.target) * 100, 100);
              return (
                <div key={goal.id}>
                  <div className="mb-1.5 flex items-baseline justify-between gap-2">
                    <p className="truncate text-sm font-semibold">{goal.title}</p>
                    <p className="shrink-0 text-xs tabular-nums text-muted-foreground">
                      {goal.current.toLocaleString(localeTag())} / {goal.target.toLocaleString(localeTag())} {goal.unit}
                    </p>
                  </div>
                  <Progress value={progress} />
                </div>
              );
            })}
        </div>
      </section>
    ) : null,

    // Friends need a full account (social is gated for guests).
    'friends-activity': user && !user.isGuest ? (
      <section>
        <SectionHeader title={t('Ekipa')} href="/athlete/social" />
        <FriendsActivityFeed limit={3} />
      </section>
    ) : null,
  };

  if (isEditing) {
    return (
      <div className="page">
        <SectionHeader
          title={t('Układ ekranu')}
          note={t('Przeciągnij lub ukryj sekcje.')}
          action={
            <Button size="sm" onClick={() => setIsEditing(false)} className="shrink-0">
              <Check />
              {t('Gotowe')}
            </Button>
          }
        />

        <Reorder.Group
          as="div"
          axis="y"
          values={layout.map(s => s.id)}
          onReorder={reorderSections}
          className="space-y-2"
        >
          {layout.map(section => (
            <DashboardSectionEditRow key={section.id} section={section} onToggle={toggleSection} />
          ))}
        </Reorder.Group>

        <Button variant="ghost" size="sm" onClick={resetLayout} className="mt-3 w-full text-muted-foreground">
          <RotateCcw className="h-3.5 w-3.5" />
          {t('Przywróć domyślny układ')}
        </Button>
      </div>
    );
  }

  return (
    <div className="page space-y-6">
      <div data-tour="week-strip" className="pt-1">
        {weekPending ? (
          <Skeleton className="h-[7.25rem] w-full rounded-md" />
        ) : (
        <WeekStrip days={weekDays} doneCount={workoutsError && !recentWorkouts ? null : trainedThisWeek} target={weeklyTarget} streak={gamification?.streaks.workout} />
        )}
      </div>

      <div data-tour="today-hero">
        {weekPending && !activeWorkout ? (
          <Skeleton className="h-64 w-full rounded-2xl" />
        ) : (
        <TodayHero
          active={activeWorkout}
          planned={plannedToday}
          doneToday={doneToday}
          lastWorkout={recentWorkouts?.[0]}
        />
        )}
      </div>

      <PendingSurveys />

      <CompleteProfileCard profile={userProfile} />

      <DashboardPromos />

      {layout
        .filter(s => s.visible)
        .map(s => {
          const content = sectionContent[s.id];
          return content ? <div key={s.id} data-tour={`dashboard-${s.id}`}>{content}</div> : null;
        })}

      <button
        type="button"
        onClick={() => setIsEditing(true)}
        data-tour="dashboard-customize"
        className="press mx-auto flex h-11 items-center gap-2 px-4 text-sm font-medium text-muted-foreground active:text-foreground"
      >
        <SlidersHorizontal className="h-4 w-4" />
        {t('Dostosuj ekran')}
      </button>
    </div>
  );
}
