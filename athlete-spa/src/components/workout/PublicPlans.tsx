import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, ArrowDown, ArrowUp, CalendarRange, CheckCircle2, ChevronRight, Loader2, Minus, Play, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useCreateDoc, useUser } from '@/lib/db-hooks';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { t } from '@/i18n';
import { exercisesLabel, pluralForm, workoutsLabel } from '@/lib/plural';
import { cn } from '@/lib/utils';
import { apiFetch } from '@/lib/api-client';
import { SetType, type DayPlan, type PlanDayRef, type TrainingPlan, type Workout } from '@/lib/types';
import { PlanImageBanner, PlanImageThumb } from '@/components/workout/PlanImage';
import {
  DEFAULT_PLAN_WEEKS,
  MAX_PLAN_WEEKS,
  MIN_PLAN_WEEKS,
  buildPlanCopy,
  clampPlanWeeks,
  identityDayOrder,
  isTrainingDay,
  moveDay,
  publicPlanWeek,
  reorderDays,
} from '@/lib/public-plan';

export const WEEKDAY_LABELS = () => [
  t('Poniedziałek'),
  t('Wtorek'),
  t('Środa'),
  t('Czwartek'),
  t('Piątek'),
  t('Sobota'),
  t('Niedziela'),
];

/** Ile dni treningowych ma tydzień. */
export const trainingDaysCount = (days: readonly DayPlan[] | undefined) => (days ?? []).filter(isTrainingDay).length;

/**
 * Siedem dni tygodnia w kolejności `positions` (na pozycji `i` stoi `days[positions[i]]`);
 * strzałki zamieniają dzień z sąsiadem, więc treningi i dni wolne przesuwają się razem.
 */
export function DayOrderEditor({ days, positions, onChange, disabled }: {
  days: readonly DayPlan[];
  positions: number[];
  onChange: (positions: number[]) => void;
  disabled?: boolean;
}) {
  const weekdays = WEEKDAY_LABELS();
  const arranged = reorderDays(days, positions);
  return (
    <ol className="divide-y divide-border/50 overflow-hidden rounded-xl bg-secondary/50">
      {arranged.map((day, index) => (
        <li key={`${positions[index]}`} className="flex items-center gap-3 px-3 py-2">
          <span className="w-24 shrink-0 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{weekdays[index]}</span>
          <span className={cn('min-w-0 flex-1 truncate text-sm', isTrainingDay(day) ? 'font-semibold' : 'text-muted-foreground')}>
            {isTrainingDay(day) ? day.name : t('Odpoczynek')}
          </span>
          <span className="flex shrink-0 gap-1">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-8 w-8"
              aria-label={t('Przesuń wyżej')}
              disabled={disabled || index === 0}
              onClick={() => onChange(moveDay(positions, index, index - 1))}
            >
              <ArrowUp className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-8 w-8"
              aria-label={t('Przesuń niżej')}
              disabled={disabled || index === arranged.length - 1}
              onClick={() => onChange(moveDay(positions, index, index + 1))}
            >
              <ArrowDown className="h-4 w-4" />
            </Button>
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Rozpoczęcie planu publicznego: liczba tygodni i kolejność dni, potem własna kopia planu. */
export function StartPublicPlanSheet({ plan, activePlan, open, onOpenChange, onStarted, playGifOnce = false }: {
  plan: TrainingPlan | null;
  activePlan?: TrainingPlan | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onStarted?: (copy: TrainingPlan) => void;
  playGifOnce?: boolean;
}) {
  const { user } = useUser();
  const { toast } = useToast();
  const { createDoc } = useCreateDoc();
  const [weeks, setWeeks] = useState(DEFAULT_PLAN_WEEKS);
  const [positions, setPositions] = useState(identityDayOrder);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setWeeks(DEFAULT_PLAN_WEEKS);
    setPositions(identityDayOrder());
  }, [open, plan?.id]);

  const week = plan ? publicPlanWeek(plan) : undefined;
  const days = week?.days ?? [];
  const perWeek = trainingDaysCount(days);

  const handleStart = async () => {
    if (!plan || !user?.uid) return;
    if (activePlan) {
      toast({
        title: t('Masz już aktywny plan'),
        description: t('Możesz prowadzić tylko jeden plan naraz. Najpierw zakończ lub porzuć poprzedni plan „{name}”.', { name: activePlan.name }),
        variant: 'destructive',
      });
      return;
    }
    setSaving(true);
    try {
      const copy = await createDoc('workoutPlans', buildPlanCopy(plan, { weeks, dayOrder: positions, athleteId: user.uid }));
      toast({ title: t('Plan rozpoczęty'), description: t('Powodzenia! Treningi znajdziesz na górze ekranu.') });
      onOpenChange(false);
      onStarted?.(copy);
    } catch (error) {
      console.error('Failed to start public plan:', error);
      const description = error instanceof Error && error.message
        ? error.message
        : t('Nie udało się rozpocząć planu.');
      toast({ title: t('Błąd'), description, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="flex h-[90dvh] flex-col">
        <SheetHeader>
          <SheetTitle className="font-display text-[2rem] font-bold uppercase leading-none">{plan?.name}</SheetTitle>
          <SheetDescription>
            {plan?.description || t('Ułóż tydzień po swojemu i wybierz, jak długo chcesz prowadzić plan.')}
          </SheetDescription>
        </SheetHeader>

        <div className="no-scrollbar min-h-0 flex-1 space-y-5 overflow-y-auto pt-2">
          <PlanImageBanner imageUrl={plan?.imageUrl} planName={plan?.name ?? ''} className="rounded-xl" playGifOnce={playGifOnce} />
          <section>
            <h3 className="eyebrow mb-1.5">{t('Liczba tygodni')}</h3>
            <div className="flex items-center gap-3 rounded-xl bg-secondary/50 p-2">
              <Button type="button" size="icon" variant="secondary" aria-label={t('Mniej tygodni')} disabled={weeks <= MIN_PLAN_WEEKS || saving || !!activePlan} onClick={() => setWeeks(w => clampPlanWeeks(w - 1))}>
                <Minus className="h-4 w-4" />
              </Button>
              <div className="flex-1 text-center">
                <span className="block font-display text-3xl font-bold leading-none">{weeks}</span>
                <span className="text-xs text-muted-foreground">{pluralForm(weeks, 'tydzień', 'tygodnie', 'tygodni')}</span>
              </div>
              <Button type="button" size="icon" variant="secondary" aria-label={t('Więcej tygodni')} disabled={weeks >= MAX_PLAN_WEEKS || saving || !!activePlan} onClick={() => setWeeks(w => clampPlanWeeks(w + 1))}>
                <Plus className="h-4 w-4" />
              </Button>
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">
              {t('Razem: {workouts}, {perWeek} w tygodniu.', { workouts: workoutsLabel(perWeek * weeks), perWeek })}
            </p>
          </section>

          <section>
            <h3 className="eyebrow mb-1.5">{t('Kolejność dni')}</h3>
            <p className="mb-2 text-xs text-muted-foreground">{t('Przesuń treningi na dni, które Ci pasują. Ta kolejność obowiązuje w każdym tygodniu.')}</p>
            <DayOrderEditor days={days} positions={positions} onChange={setPositions} disabled={saving || !!activePlan} />
          </section>
        </div>

        {activePlan && (
          <div
            role="alert"
            className="mt-3 flex shrink-0 items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              {t('Możesz prowadzić tylko jeden plan naraz. Najpierw zakończ lub porzuć poprzedni plan „{name}”.', { name: activePlan.name })}
            </p>
          </div>
        )}

        <Button size="lg" className="mt-3 w-full shrink-0" onClick={handleStart} disabled={saving || !plan || perWeek === 0 || !!activePlan}>
          {saving ? <Loader2 className="animate-spin" /> : <Play className="fill-current" />} {t('Rozpocznij plan')}
        </Button>
      </SheetContent>
    </Sheet>
  );
}

/** Zmiana kolejności dni w trwającym planie — dotyczy tygodni bez wykonanych treningów. */
export function ReorderPlanDaysSheet({ days, open, onOpenChange, onSave, lockedWeeks, description }: {
  /** Tydzień wzorcowy w obecnym układzie. */
  days: readonly DayPlan[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (positions: number[]) => Promise<void>;
  /** Ile tygodni ma już wykonane treningi i zostanie bez zmian. */
  lockedWeeks: number;
  /** Opcjonalny opis zamiast domyślnego komunikatu o zablokowanych tygodniach. */
  description?: string;
}) {
  const [positions, setPositions] = useState(identityDayOrder);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setPositions(identityDayOrder());
  }, [open]);

  const unchanged = positions.every((p, i) => p === i);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(positions);
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="flex max-h-[90dvh] flex-col">
        <SheetHeader>
          <SheetTitle>{t('Kolejność dni')}</SheetTitle>
          <SheetDescription>
            {description ?? (lockedWeeks > 0
              ? t('Zmiana obejmie tygodnie bez wykonanych treningów. Tygodnie z wykonanymi treningami zostaną bez zmian.')
              : t('Zmiana obejmie wszystkie tygodnie planu.'))}
          </SheetDescription>
        </SheetHeader>
        <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto pt-2">
          <DayOrderEditor days={days} positions={positions} onChange={setPositions} disabled={saving} />
        </div>
        <Button size="lg" className="mt-3 w-full shrink-0" onClick={handleSave} disabled={saving || unchanged}>
          {saving && <Loader2 className="animate-spin" />} {t('Zapisz')}
        </Button>
      </SheetContent>
    </Sheet>
  );
}

const exerciseIdOf = (exercise: unknown): string => {
  const source = exercise as { id?: unknown; _id?: unknown } | undefined;
  const id = source?.id ?? source?._id;
  return id ? String(id) : '';
};

const toDateInput = (date: Date) => format(date, 'yyyy-MM-dd');

/**
 * Oznaczenie dnia planu jako wykonanego bez prowadzenia sesji: zapisuje zakończony
 * trening z seriami z szablonu (`entryType: 'quick'`), więc dzień od razu ma ✓.
 */
export function QuickCompleteDialog({ workout, planDay, open, onOpenChange, onDone }: {
  workout: Workout | null;
  planDay: PlanDayRef | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone?: () => void;
}) {
  const { user } = useUser();
  const { toast } = useToast();
  const [date, setDate] = useState(() => toDateInput(new Date()));
  const [duration, setDuration] = useState(60);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDate(toDateInput(new Date()));
    setDuration(workout?.durationMinutes || 60);
  }, [open, workout]);

  const series = useMemo(
    () => (workout?.exerciseSeries ?? []).filter(item => exerciseIdOf(item.exercise)),
    [workout]
  );

  const handleConfirm = async () => {
    if (!workout || !planDay || !user?.uid) return;
    setSaving(true);
    try {
      const minutes = Math.max(1, Math.round(duration) || 1);
      const today = toDateInput(new Date());
      // Dziś: trening kończy się teraz. Inny dzień: umownie o 18:00.
      const endTime = date === today ? new Date() : new Date(`${date}T18:00:00`);
      const startTime = new Date(endTime.getTime() - minutes * 60_000);
      const response = await apiFetch('/api/db/workoutLogs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workoutName: workout.name,
          exercises: series.map(item => ({
            exerciseId: exerciseIdOf(item.exercise),
            exercise: item.exercise,
            tempo: item.tempo || '2-0-2-0',
            tip: item.tip,
            sets: item.sets.map((set, index) => ({
              number: index + 1,
              type: set.type || SetType.WorkingSet,
              reps: set.reps || 0,
              weight: set.weight || 0,
              restTimeSeconds: set.restTimeSeconds || 60,
              completed: true,
            })),
          })),
          status: 'completed',
          entryType: 'quick',
          startTime: startTime.toISOString(),
          endTime: endTime.toISOString(),
          duration: minutes,
          athleteId: user.uid,
          planDay,
          ...(workout.id && !workout.id.startsWith('plan-day-') && { sourceWorkoutId: workout.id }),
        }),
      });
      if (!response.ok) throw new Error(`Failed to mark plan day: ${response.status}`);
      const saved = await response.json().catch(() => null);
      const archivedPlan = saved?.data?.archivedPlan as { name?: string } | undefined;
      toast({
        title: archivedPlan ? t('Plan ukończony!') : t('Oznaczono jako wykonany'),
        description: archivedPlan
          ? t('Plan „{name}” trafił do archiwum w zakładce „Mój program”.', { name: archivedPlan.name ?? workout.name })
          : workout.name,
      });
      onOpenChange(false);
      onDone?.();
    } catch (error) {
      console.error('Failed to mark plan day as done:', error);
      toast({ title: t('Błąd'), description: t('Nie udało się oznaczyć treningu.'), variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('Oznacz jako wykonany')}</DialogTitle>
          <DialogDescription>
            {workout ? `${workout.name} · ${exercisesLabel(workout.exerciseSeries?.length || 0)}` : ''}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="quick-complete-date">{t('Data')}</Label>
            <Input id="quick-complete-date" type="date" value={date} max={toDateInput(new Date())} onChange={event => setDate(event.target.value)} disabled={saving} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="quick-complete-duration">{t('Czas trwania (min)')}</Label>
            <Input id="quick-complete-duration" type="number" inputMode="numeric" min={1} value={duration} onChange={event => setDuration(Number(event.target.value))} disabled={saving} />
          </div>
          <p className="text-xs text-muted-foreground">
            {t('Serie zostaną zapisane tak, jak w planie. Szybkie oznaczenie nie liczy się do rekordów życiowych.')}
          </p>
        </div>
        <DialogFooter>
          <Button onClick={handleConfirm} disabled={saving || !date}>
            {saving ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} {t('Oznacz jako wykonany')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Lista planów publicznych do rozpoczęcia. */
export function PublicPlansList({ plans, onSelect, playGifOnce = false }: { plans: TrainingPlan[]; onSelect: (plan: TrainingPlan) => void; playGifOnce?: boolean }) {
  return (
    <div className="stagger-rise divide-y divide-border/50 overflow-hidden rounded-2xl bg-card">
      {plans.map(plan => {
        const perWeek = trainingDaysCount(publicPlanWeek(plan)?.days);
        return (
          <button key={plan.id} type="button" onClick={() => onSelect(plan)} className="row-tap flex w-full items-center gap-3 px-3 py-3 text-left">
            <PlanImageThumb
              imageUrl={plan.imageUrl}
              className="h-12 w-12 rounded-lg"
              playGifOnce={playGifOnce}
              fallback={
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-md text-primary border border-border">
                  <CalendarRange className="h-5 w-5" />
                </span>
              }
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold leading-tight">{plan.name}</span>
              <span className="block text-xs text-muted-foreground">
                {t('{workouts} w tygodniu', { workouts: workoutsLabel(perWeek) })}
              </span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" />
          </button>
        );
      })}
    </div>
  );
}
