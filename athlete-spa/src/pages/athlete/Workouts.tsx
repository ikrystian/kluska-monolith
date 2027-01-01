import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ArrowUpDown, Dumbbell, Flame, LayoutGrid, List, Play, Plus, Search } from 'lucide-react';
import { useCollection, useUser, useCreateDoc, useDeleteDoc } from '@/lib/db-hooks';
import type { Workout, WorkoutLog } from '@/lib/types';
import { useActiveWorkout } from '@/hooks/useActiveWorkout';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/section';
import { cn } from '@/lib/utils';
import { haptic } from '@/lib/haptics';
import { useToast } from '@/hooks/use-toast';
import { WorkoutGridCard, WorkoutListRow } from '@/components/workouts/WorkoutCard';
import { ScheduleWorkoutDialog } from '@/components/workouts/ScheduleWorkoutDialog';
import { FOCUS_META, FOCUS_ORDER, templateFocus, lastSessionOf, type TemplateFocus } from '@/components/workout/template-meta';
import { pluralForm } from '@/lib/plural';
import { localeTag, t, tx } from '@/i18n';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SegmentedControl } from '@/components/ui/segmented';
import { SearchField } from '@/components/ui/search-field';
import { FilterChips } from '@/components/ui/filter-chips';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

type ScopeFilter = 'all' | 'mine' | 'public';
type SortOption = 'recent' | 'name-asc' | 'duration-asc' | 'duration-desc' | 'exercises-desc';
type ViewMode = 'grid' | 'list';

const SCOPE_TABS: { id: ScopeFilter; label: string }[] = [
  { id: 'all', label: t('Wszystkie') },
  { id: 'mine', label: t('Moje') },
  { id: 'public', label: t('Publiczne') },
];

const SORT_OPTIONS: { id: SortOption; label: string }[] = [
  { id: 'recent', label: t('Ostatnio wykonane') },
  { id: 'name-asc', label: t('Nazwa (A-Z)') },
  { id: 'duration-asc', label: t('Czas trwania: najkrótsze') },
  { id: 'duration-desc', label: t('Czas trwania: najdłuższe') },
  { id: 'exercises-desc', label: t('Najwięcej ćwiczeń') },
];

export default function AthleteWorkoutsPage() {
  const { hasActiveWorkout, activeWorkout } = useActiveWorkout();
  const navigate = useNavigate();
  const { user } = useUser();
  const { toast } = useToast();
  const { createDoc } = useCreateDoc();
  const { deleteDoc } = useDeleteDoc();

  // Filters & State
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>('all');
  const [focusFilter, setFocusFilter] = useState<TemplateFocus | 'all'>('all');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('recent');

  // View mode with persistence
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      return (localStorage.getItem('athlete-workouts-view') as ViewMode) || 'grid';
    } catch {
      return 'grid';
    }
  });

  const handleViewChange = (mode: ViewMode) => {
    setViewMode(mode);
    haptic('tap');
    try {
      localStorage.setItem('athlete-workouts-view', mode);
    } catch {
      // ignore storage errors
    }
  };

  // Modals
  const [schedulingWorkout, setSchedulingWorkout] = useState<Workout | null>(null);
  const [deletingWorkout, setDeletingWorkout] = useState<Workout | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Fetch Workouts
  const { data: workouts, isLoading, refetch } = useCollection<Workout>(
    user ? 'workouts' : null,
    user ? { $or: [{ ownerId: 'public' }, { ownerId: user.uid }] } : undefined
  );

  // Fetch Logs to know last completed session per template
  const { data: historyLogs } = useCollection<WorkoutLog>(
    user ? 'workoutLogs' : null,
    user ? { athleteId: user.uid, status: 'completed' } : undefined
  );

  // Counts
  const myCount = useMemo(
    () => (workouts ?? []).filter(w => w.ownerId && w.ownerId !== 'public' && w.ownerId === user?.uid).length,
    [workouts, user?.uid]
  );
  const publicCount = useMemo(
    () => (workouts ?? []).filter(w => w.ownerId === 'public').length,
    [workouts]
  );

  // Filtering & Sorting
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (workouts ?? []).filter(w => {
      // 1. Scope filter
      if (scopeFilter === 'mine') {
        if (w.ownerId === 'public' || w.ownerId !== user?.uid) return false;
      } else if (scopeFilter === 'public') {
        if (w.ownerId !== 'public') return false;
      }

      // 2. Muscle focus filter
      if (focusFilter !== 'all') {
        const focus = templateFocus(w.exerciseSeries);
        if (focus !== focusFilter) return false;
      }

      // 3. Search query: matches workout name, description, or exercise names
      if (q) {
        const matchName = w.name.toLowerCase().includes(q);
        const matchDesc = Boolean(w.description && w.description.toLowerCase().includes(q));
        const matchExercise = (w.exerciseSeries ?? []).some(s =>
          s.exercise?.name?.toLowerCase().includes(q)
        );
        if (!matchName && !matchDesc && !matchExercise) return false;
      }

      return true;
    });

    // Sorting
    return list.sort((a, b) => {
      if (sortBy === 'name-asc') {
        return a.name.localeCompare(b.name, localeTag());
      }
      if (sortBy === 'duration-asc') {
        return (a.durationMinutes || 0) - (b.durationMinutes || 0);
      }
      if (sortBy === 'duration-desc') {
        return (b.durationMinutes || 0) - (a.durationMinutes || 0);
      }
      if (sortBy === 'exercises-desc') {
        return (b.exerciseSeries?.length || 0) - (a.exerciseSeries?.length || 0);
      }

      // 'recent' default: most recently logged workouts first
      const lastA = lastSessionOf(a, historyLogs);
      const lastB = lastSessionOf(b, historyLogs);
      if (lastA && lastB) {
        return new Date(lastB.endTime).getTime() - new Date(lastA.endTime).getTime();
      }
      if (lastA) return -1;
      if (lastB) return 1;

      // Fallback: own templates first, then alphabetical
      return Number(a.ownerId === 'public') - Number(b.ownerId === 'public') || a.name.localeCompare(b.name, localeTag());
    });
  }, [workouts, scopeFilter, focusFilter, query, sortBy, user?.uid, historyLogs]);

  const hasFilters = scopeFilter !== 'all' || focusFilter !== 'all' || query.trim() !== '';

  // "Moje" with nothing else narrowing the list: there are no own templates, rather than no matches.
  const onlyMine = scopeFilter === 'mine' && focusFilter === 'all' && query.trim() === '';
  const noMatches = hasFilters && !onlyMine;

  const handleResetFilters = () => {
    setScopeFilter('all');
    setFocusFilter('all');
    setQuery('');
    haptic('tap');
  };

  // Actions
  const handleStartWorkout = (workout: Workout) => {
    haptic('tap');
    if (hasActiveWorkout) {
      navigate(`/athlete/log?logId=${activeWorkout?.id}`);
    } else {
      navigate(`/athlete/log?workoutId=${workout.id}`);
    }
  };

  const handleDuplicateWorkout = async (w: Workout) => {
    if (!user) return;
    try {
      const copy: Omit<Workout, 'id'> = {
        ...w,
        name: t('{name} (kopia)', { name: w.name }),
        ownerId: user.uid,
        sourceWorkoutId: w.id,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      delete (copy as any).id;
      delete (copy as any)._id;

      await createDoc('workouts', copy);
      toast({
        title: t('Szablon skopiowany'),
        description: t('Utworzono „{name}” w Twoich szablonach.', { name: copy.name }),
      });
      refetch();
    } catch {
      toast({
        title: t('Błąd'),
        description: t('Nie udało się skopiować szablonu.'),
        variant: 'destructive',
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingWorkout) return;
    setIsDeleting(true);
    try {
      await deleteDoc('workouts', deletingWorkout.id);
      toast({
        title: t('Szablon usunięty'),
        description: t('Szablon „{name}” został usunięty.', { name: deletingWorkout.name }),
      });
      setDeletingWorkout(null);
      refetch();
    } catch {
      toast({
        title: t('Błąd'),
        description: t('Nie udało się usunąć szablonu.'),
        variant: 'destructive',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="page stagger-rise space-y-4">
      <div data-tour="workouts-actions" className="grid grid-cols-2 gap-2.5">
        <Button asChild variant="secondary">
          <Link to="/athlete/log">
            <Play className="fill-primary text-primary" /> {t('Pusty trening')}
          </Link>
        </Button>
        <Button asChild>
          <Link to="/athlete/workouts/create">
            <Plus /> {t('Nowy szablon')}
          </Link>
        </Button>
      </div>

      {/* Active Workout Banner */}
      {hasActiveWorkout && (
        <button
          type="button"
          data-tour="workouts-active"
          onClick={() => navigate(`/athlete/log?logId=${activeWorkout?.id}`)}
          className="group relative flex w-full items-center justify-between gap-4 overflow-hidden rounded-2xl bg-primary p-4 text-left text-primary-foreground ring-1 ring-inset ring-white/10 transition-all press-card"
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-foreground/15 text-primary-foreground">
              <Flame className="h-6 w-6 animate-pulse" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 eyebrow !text-primary-foreground/80">
                <span className="inline-block h-2 w-2 animate-ping rounded-full bg-emerald-400" />
                <span>{t('Trening w toku')}</span>
              </div>
              <p className="truncate font-display text-2xl font-bold uppercase leading-tight sm:text-3xl">
                {activeWorkout?.workoutName ?? t('Aktywny trening')}
              </p>
            </div>
          </div>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary-foreground text-primary transition-transform group-hover:scale-105">
            <ArrowRight className="h-5 w-5" />
          </span>
        </button>
      )}

      {/* Search & Filter Controls */}
      <div data-tour="workouts-filters" className="space-y-2.5">
        {/* Search Input */}
        <SearchField value={query} onChange={setQuery} placeholder={t('Szukaj szablonu lub ćwiczenia…')} />

        {/* Scope Tabs (Wszystkie / Moje / Publiczne) */}
        <SegmentedControl
          label={t('Czyje szablony')}
          options={SCOPE_TABS.map(tab => ({
            value: tab.id,
            label: tab.label,
            count: tab.id === 'all' ? workouts?.length : tab.id === 'mine' ? myCount : publicCount,
          }))}
          value={scopeFilter}
          onChange={scope => {
            setScopeFilter(scope);
            haptic('tap');
          }}
        />

        {/* Muscle Focus Pills Carousel */}
        <FilterChips
          label={t('Filtr partii mięśniowych')}
          chips={[
            { id: 'all' as const, label: t('Wszystkie partie') },
            ...FOCUS_ORDER.map(id => ({ id, label: FOCUS_META[id].label, dot: FOCUS_META[id].accent })),
          ]}
          value={focusFilter}
          onChange={focus => {
            setFocusFilter(focus);
            haptic('tap');
          }}
        />

        {/* Sub-toolbar: Count + Sort + View mode switcher */}
        <div data-tour="workouts-toolbar" className="flex items-center justify-between px-0.5 pt-1 text-xs">
          <span className="font-medium text-muted-foreground">
            {isLoading ? (
              t('Szukanie…')
            ) : (
              <span>
                {tx('Znaleziono <b>{count}</b> {templates}', {
                  count: visible.length,
                  templates: pluralForm(visible.length, 'szablon', 'szablony', 'szablonów'),
                  b: (children) => <strong className="text-foreground">{children}</strong>,
                })}
              </span>
            )}
          </span>

          <div className="flex items-center gap-2">
            {/* Sort Dropdown */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="press inline-flex h-8 items-center gap-1.5 rounded-lg bg-card px-2.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
                >
                  <ArrowUpDown className="h-3 w-3" />
                  <span className="hidden sm:inline">
                    {SORT_OPTIONS.find(s => s.id === sortBy)?.label}
                  </span>
                  <span className="sm:hidden">{t('Sortuj')}</span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                {SORT_OPTIONS.map(opt => (
                  <DropdownMenuItem
                    key={opt.id}
                    onClick={() => {
                      setSortBy(opt.id);
                      haptic('tap');
                    }}
                    className={cn(
                      'text-xs font-medium',
                      sortBy === opt.id && 'font-bold text-primary'
                    )}
                  >
                    {opt.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* View Mode Switcher */}
            <SegmentedControl
              size="sm"
              label={t('Przełącznik widoku')}
              options={[
                { value: 'grid', label: null, icon: LayoutGrid, ariaLabel: t('Widok siatki') },
                { value: 'list', label: null, icon: List, ariaLabel: t('Widok listy') },
              ]}
              value={viewMode}
              onChange={handleViewChange}
            />
          </div>
        </div>
      </div>

      {/* Main List / Grid Display */}
      {isLoading ? (
        viewMode === 'grid' ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-1">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="overflow-hidden rounded-2xl bg-card"
              >
                <Skeleton className="aspect-[16/10] w-full" />
                <div className="space-y-2 p-3.5">
                  <Skeleton className="h-6 w-3/4 rounded-md" />
                  <Skeleton className="h-4 w-1/2 rounded-md" />
                  <div className="flex gap-1.5 pt-2">
                    <Skeleton className="h-5 w-16 rounded-md" />
                    <Skeleton className="h-5 w-16 rounded-md" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-2.5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="flex items-center gap-3.5 rounded-2xl bg-card p-3"
              >
                <Skeleton className="h-16 w-16 shrink-0 rounded-xl" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-5 w-3/4 rounded-md" />
                  <Skeleton className="h-3.5 w-1/2 rounded-md" />
                </div>
                <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
              </div>
            ))}
          </div>
        )
      ) : visible.length > 0 ? (
        viewMode === 'grid' ? (
          <div data-tour="workouts-list" className="grid grid-cols-1 gap-3 sm:grid-cols-1">
            {visible.map(w => (
              <WorkoutGridCard
                key={w.id}
                className="lazy-row [--row-height:22rem]"
                workout={w}
                to={`/athlete/workouts/${w.id}`}
                logs={historyLogs}
                isOwner={Boolean(user && w.ownerId === user.uid)}
                onStart={handleStartWorkout}
                onSchedule={setSchedulingWorkout}
                onDuplicate={handleDuplicateWorkout}
                onDelete={setDeletingWorkout}
              />
            ))}
          </div>
        ) : (
          <div data-tour="workouts-list" className="space-y-2.5">
            {visible.map(w => (
              <WorkoutListRow
                key={w.id}
                className="lazy-row [--row-height:5.75rem]"
                workout={w}
                to={`/athlete/workouts/${w.id}`}
                logs={historyLogs}
                isOwner={Boolean(user && w.ownerId === user.uid)}
                onStart={handleStartWorkout}
                onSchedule={setSchedulingWorkout}
                onDuplicate={handleDuplicateWorkout}
                onDelete={setDeletingWorkout}
              />
            ))}
          </div>
        )
      ) : (
        <EmptyState
          icon={noMatches ? Search : Dumbbell}
          title={noMatches ? t('Nic nie znaleziono') : t('Brak szablonów')}
          description={
            noMatches
              ? t('Nie znaleziono treningów pasujących do Twoich filtrów lub szukanej frazy.')
              : onlyMine
                ? t('Nie utworzyłeś jeszcze żadnych własnych szablonów treningowych.')
                : t('Brak dostępnych szablonów w tej kategorii.')
          }
          action={
            noMatches ? (
              <Button variant="secondary" size="sm" onClick={handleResetFilters}>
                {t('Wyczyść filtry')}
              </Button>
            ) : onlyMine ? (
              <div className="flex justify-center gap-2">
                <Button asChild size="sm">
                  <Link to="/athlete/workouts/create">
                    <Plus className="h-4 w-4" /> {t('Stwórz pierwszy szablon')}
                  </Link>
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setScopeFilter('public')}
                >
                  {t('Przeglądaj publiczne')}
                </Button>
              </div>
            ) : (
              <Button asChild size="sm">
                <Link to="/athlete/workouts/create">
                  <Plus className="h-4 w-4" /> {t('Utwórz szablon')}
                </Link>
              </Button>
            )
          }
        />
      )}

      {/* Schedule Workout Dialog */}
      {schedulingWorkout && (
        <ScheduleWorkoutDialog
          workout={schedulingWorkout}
          open={Boolean(schedulingWorkout)}
          onOpenChange={open => !open && setSchedulingWorkout(null)}
        />
      )}

      {/* Delete Confirmation Alert Dialog */}
      <ConfirmDialog
        open={Boolean(deletingWorkout)}
        onOpenChange={open => !open && setDeletingWorkout(null)}
        title={t('Usunąć szablon?')}
        description={t('Czy na pewno chcesz usunąć szablon „{name}”? Tej operacji nie można cofnąć.', {
          name: deletingWorkout?.name ?? '',
        })}
        confirmLabel={isDeleting ? t('Usuwanie…') : t('Usuń szablon')}
        busy={isDeleting}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
