import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import useSWR from 'swr';
import { isToday, isYesterday } from 'date-fns';
import {
  ArrowUpRight,
  Bike,
  Check,
  ChevronRight,
  Circle,
  Dumbbell,
  Footprints,
  Loader2,
  MessageSquarePlus,
  Minus,
  Plus,
  Ruler,
  SquareCheck,
  Target,
  UtensilsCrossed,
  Weight,
  type LucideIcon,
} from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { StartRunDialog } from '@/components/running/StartRunDialog';
import { ManualRideSheet } from '@/components/cycling/ManualRideSheet';
import { useActiveWorkout } from '@/hooks/useActiveWorkout';
import { useTodayHabits } from '@/hooks/useTodayHabits';
import { jsonFetcher, useCollection, useCreateDoc, useUser } from '@/lib/db-hooks';
import { useToast } from '@/hooks/use-toast';
import { haptic } from '@/lib/haptics';
import { MEAL_TYPE_LABELS, formatKcal, mealForNow, todayISO, type DiaryResponse } from '@/lib/nutrition';
import { cn } from '@/lib/utils';
import type { BodyMeasurement, RunningProgram } from '@/lib/types';
import { formatDate, localeTag, t, tc } from '@/i18n';
import { useSnow } from '@/hooks/useSnow';
import { CardFrostHighlight, SnowflakeMark } from '@/components/winter/WinterAccents';

function formatKg(value: number) {
  return value.toLocaleString(localeTag(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

/** "dziś", "wczoraj" or a short date — when the last weigh-in was. */
function whenLabel(date: string): string {
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return '';
  if (isToday(parsed)) return t('dziś');
  if (isYesterday(parsed)) return t('wczoraj');
  return formatDate(parsed, 'd MMM');
}

/* ───────────────────────── Building blocks ───────────────────────── */

/** The two things the app is for, as big coloured tiles. */
function HeroTile({ className, icon: Icon, title, hint, onClick, snow }: { className: string; icon: LucideIcon; title: string; hint: ReactNode; onClick: () => void; snow?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'tile-gradient-accent relative flex h-24 min-w-0 flex-col justify-between overflow-hidden rounded-2xl p-3.5 text-left ring-1 ring-inset ring-white/10 transition-transform active:scale-[0.97]',
        snow && 'ring-sky-200/35',
        className
      )}
    >
      {snow && (
        <>
          <CardFrostHighlight />
          <SnowflakeMark className="absolute -bottom-4 -right-4 h-20 w-20 text-primary-foreground/15" />
        </>
      )}
      <Icon className="relative h-6 w-6" />
      <ArrowUpRight aria-hidden className="absolute right-3 top-3 h-4 w-4 opacity-60" />
      <span className="relative min-w-0">
        <span className="block font-display text-[1.625rem] font-bold uppercase leading-none">{title}</span>
        <span className="mt-1 block truncate text-xs font-medium opacity-80">{hint}</span>
      </span>
    </button>
  );
}

function RowIcon({ icon: Icon, className }: { icon: LucideIcon; className: string }) {
  return (
    <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-background/60', className)}>
      <Icon className="h-[18px] w-[18px]" />
    </span>
  );
}

/** Title and a line of live status inside the "today" card. */
function RowText({ title, detail }: { title: string; detail: ReactNode }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block text-[15px] font-semibold leading-tight">{title}</span>
      <span className="block truncate text-xs tabular-nums text-muted-foreground">{detail}</span>
    </span>
  );
}

function SectionLabel({ children }: { children: ReactNode }) {
  return <p className="eyebrow mb-2 uppercase tracking-wide">{children}</p>;
}

/* ───────────────────────── Today card ───────────────────────── */

/** Straight into the food diary, with what is left of today's calories. */
function MealRow({ enabled, onOpen }: { enabled: boolean; onOpen: () => void }) {
  const { user } = useUser();
  // Same key as the dashboard and the diary screen, so this is usually answered from the cache.
  const { data: diary } = useSWR<DiaryResponse>(enabled && user ? `/api/athlete/nutrition/diary?date=${todayISO()}` : null, jsonFetcher);

  const eaten = diary?.totals?.calories ?? 0;
  const goal = diary?.goal?.dailyCalories ?? 0;
  const left = Math.round(goal - eaten);
  const status = !diary
    ? t('Dzienniczek kalorii i skaner')
    : goal > 0
      ? left >= 0
        ? t('zostało {kcal} kcal', { kcal: formatKcal(left) })
        : t('ponad cel o {kcal} kcal', { kcal: formatKcal(-left) })
      : eaten > 0
        ? t('{kcal} kcal dziś', { kcal: formatKcal(eaten) })
        : t('Nic jeszcze dziś nie dodano');

  return (
    <button type="button" onClick={onOpen} className="row-tap flex w-full items-center gap-3 px-3 py-3 text-left">
      <RowIcon icon={UtensilsCrossed} className="text-food" />
      <RowText
        title={t('Posiłek')}
        detail={
          <>
            {MEAL_TYPE_LABELS[mealForNow()]} · <span className={cn(goal > 0 && left < 0 && 'text-destructive')}>{status}</span>
          </>
        }
      />
      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" />
    </button>
  );
}

/** Today's habits, ticked off right here; the header row leads to the full screen. */
function HabitsBlock({ onOpen }: { onOpen: () => void }) {
  const { habits, isLoading, isDone, toggle, doneCount } = useTodayHabits();
  const allDone = habits.length > 0 && doneCount === habits.length;

  return (
    <div>
      <button type="button" onClick={onOpen} className="row-tap flex w-full items-center gap-3 px-3 py-3 text-left">
        <RowIcon icon={SquareCheck} className="text-volt" />
        <RowText
          title={t('Nawyki')}
          detail={
            isLoading && habits.length === 0
              ? t('Wczytuję…')
              : habits.length === 0
                ? t('Dodaj pierwszy nawyk')
                : allDone
                  ? t('Wszystkie na dziś odhaczone')
                  : t('{done} z {total} na dziś', { done: doneCount, total: habits.length })
          }
        />
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" />
      </button>

      {habits.length > 0 && (
        // w-0 + min-w-full keeps the scroll row from widening the sheet to fit every chip
        <div className="no-scrollbar flex w-0 min-w-full gap-1.5 overflow-x-auto px-3 pb-3">
          {habits.map((habit) => {
            const done = isDone(habit.id);
            return (
              <button
                key={habit.id}
                type="button"
                role="checkbox"
                aria-checked={done}
                onClick={() => void toggle(habit.id)}
                className={cn(
                  'pressable-sm flex h-9 shrink-0 items-center gap-1.5 rounded-full pl-2.5 pr-3 text-[13px] font-semibold transition-colors',
                  done ? 'bg-lime text-lime-foreground' : 'bg-background/60 text-foreground'
                )}
              >
                {done ? <Check className="h-4 w-4" strokeWidth={2.6} /> : <Circle className="h-4 w-4 text-muted-foreground/70" />}
                <span className="max-w-[9rem] truncate">
                  {habit.icon ? `${habit.icon} ` : ''}
                  {habit.name}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Weigh-in without leaving the sheet: starts from the last entry, so it's usually two taps. */
function WeightBlock() {
  const { user } = useUser();
  const { toast } = useToast();
  const { createDoc, isLoading } = useCreateDoc();
  const { data: latest } = useCollection<BodyMeasurement>(
    user ? 'bodyMeasurements' : null,
    { ownerId: user?.uid },
    { sort: { date: -1 }, limit: 1 }
  );
  const last = latest?.[0];
  const [weight, setWeight] = useState<number | null>(null);
  /** The value saved from this sheet; the button rests until it is changed again. */
  const [saved, setSaved] = useState<number | null>(null);
  const shown = weight ?? last?.weight ?? 75;
  const justSaved = saved !== null && saved === shown;

  const nudge = (delta: number) => {
    haptic('tap');
    setWeight(Math.max(20, Math.round((shown + delta) * 10) / 10));
  };

  const save = async () => {
    if (!user) return;
    try {
      await createDoc('bodyMeasurements', {
        ownerId: user.uid,
        date: new Date().toISOString(),
        weight: shown,
        circumferences: {},
        photoURLs: [],
        sharedWithTrainer: false,
      });
      haptic('success');
      setSaved(shown);
      toast({ title: t('Waga zapisana'), description: `${formatKg(shown)} kg` });
    } catch {
      toast({ title: t('Nie udało się zapisać wagi'), variant: 'destructive' });
    }
  };

  const stepButton = 'grid h-10 w-10 shrink-0 place-items-center rounded-full bg-background/60 transition-transform active:scale-90';

  return (
    <div className="px-3 py-3">
      <div className="flex items-center gap-3">
        <RowIcon icon={Weight} className="text-primary" />
        <RowText
          title={t('Waga')}
          detail={justSaved ? t('Zapisano na dziś') : last ? t('ostatnio {weight} kg · {when}', { weight: formatKg(last.weight), when: whenLabel(last.date) }) : t('Zapisz pierwszy pomiar')}
        />
      </div>
      <div className="mt-2.5 flex items-center gap-2">
        <button type="button" onClick={() => nudge(-0.1)} aria-label={t('Zmniejsz o 0,1 kg')} className={stepButton}>
          <Minus className="h-4 w-4" />
        </button>
        <p className="min-w-0 flex-1 text-center">
          <span className="font-display text-[2rem] font-bold leading-none tabular-nums">{formatKg(shown)}</span>
          <span className="ml-1 text-sm font-semibold text-muted-foreground">kg</span>
        </p>
        <button type="button" onClick={() => nudge(0.1)} aria-label={t('Zwiększ o 0,1 kg')} className={stepButton}>
          <Plus className="h-4 w-4" />
        </button>
        <Button
          onClick={save}
          disabled={isLoading || justSaved}
          aria-label={justSaved ? t('Zapisano') : undefined}
          className={cn('h-10 w-[5.5rem] shrink-0 rounded-full px-0 text-sm', justSaved && 'bg-lime text-lime-foreground disabled:opacity-100')}
        >
          {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : justSaved ? <Check className="h-4 w-4" strokeWidth={2.6} /> : t('Zapisz')}
        </Button>
      </div>
    </div>
  );
}

/* ───────────────────────── Sheet ───────────────────────── */

const MORE_ACTIONS = [
  { href: '/athlete/measurements?add=1', icon: Ruler, color: 'text-primary', label: t('Pomiary') },
  { href: '/athlete/goals?add=1', icon: Target, color: 'text-primary', label: t('Nowy cel') },
  { href: '/athlete/social', icon: MessageSquarePlus, color: 'text-social', label: t('Status') },
] as const;

/**
 * The "+" in the tab bar: everything an athlete logs in a day, one tap away,
 * so nobody has to remember which screen each thing lives on. Training,
 * running and cycling lead; the daily log (meal, habits, weight) shows where the day
 * stands and takes input in place; the rarer entries sit below.
 */
export function QuickAddSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const navigate = useNavigate();
  const { activeWorkout, hasActiveWorkout } = useActiveWorkout();
  const snow = useSnow();
  const [runOpen, setRunOpen] = useState(false);
  const [rideOpen, setRideOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  const { data: programs } = useCollection<RunningProgram>(open || runOpen ? 'runningPrograms' : null, { isActive: true });

  // The daily log fetches on mount; hold it back until the sheet is first opened.
  useEffect(() => {
    if (open) setMounted(true);
  }, [open]);

  const go = (href: string) => {
    haptic('tap');
    onOpenChange(false);
    navigate(href);
  };

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="bottom" onOpenAutoFocus={(event) => event.preventDefault()}>
          <SheetHeader className="space-y-0.5">
            <SheetTitle>{t('Dodaj')}</SheetTitle>
            <SheetDescription className="text-[13px] first-letter:uppercase">{formatDate(new Date(), 'EEEE, d MMMM')}</SheetDescription>
          </SheetHeader>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <HeroTile
              className="bg-primary text-primary-foreground"
              icon={Dumbbell}
              title={hasActiveWorkout ? tc('powrót do treningu', 'Wróć') : t('Trening')}
              hint={hasActiveWorkout ? activeWorkout?.workoutName ?? t('Trwa sesja') : t('Szablon albo od zera')}
              snow={snow}
              onClick={() => go(hasActiveWorkout ? `/athlete/log?logId=${activeWorkout?.id}` : '/athlete/log')}
            />
            <HeroTile
              className="bg-run text-primary-foreground"
              icon={Footprints}
              title={t('Bieg')}
              hint={t('Trasa z GPS')}
              snow={snow}
              onClick={() => {
                haptic('tap');
                onOpenChange(false);
                setRunOpen(true);
              }}
            />
          </div>
          <button
            type="button"
            onClick={() => {
              haptic('tap');
              onOpenChange(false);
              setRideOpen(true);
            }}
            className="tile-gradient-accent relative mt-2 flex w-full items-center gap-3 overflow-hidden rounded-2xl bg-ride px-3.5 py-3 text-left text-white ring-1 ring-inset ring-white/10 transition-transform active:scale-[0.98]"
          >
            <Bike className="h-6 w-6 shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block font-display text-[1.375rem] font-bold uppercase leading-none">{t('Rower')}</span>
              <span className="mt-0.5 block truncate text-xs font-medium opacity-80">{t('Stacjonarny — wpisz dane z licznika')}</span>
            </span>
            <ArrowUpRight aria-hidden className="h-4 w-4 shrink-0 opacity-60" />
          </button>

          <section className="mt-5">
            <SectionLabel>{t('Dziennik dnia')}</SectionLabel>
            <div className="tile-gradient divide-y divide-border/50 overflow-hidden rounded-2xl border border-border/50 bg-secondary/55">
              <MealRow enabled={mounted} onOpen={() => go('/athlete/nutrition?add=1')} />
              {mounted && <HabitsBlock onOpen={() => go('/athlete/habits')} />}
              {mounted && <WeightBlock />}
            </div>
          </section>

          <section className="mt-5">
            <SectionLabel>{t('Więcej')}</SectionLabel>
            <div className="grid grid-cols-3 gap-2">
              {MORE_ACTIONS.map(({ href, icon: Icon, color, label }) => (
                <button
                  key={href}
                  type="button"
                  onClick={() => go(href)}
                  className="tile-gradient pressable-sm flex min-w-0 flex-col items-center gap-1.5 rounded-2xl border border-border/50 bg-secondary/55 px-1 py-2.5"
                >
                  <Icon className={cn('h-5 w-5', color)} />
                  <span className="w-full truncate text-center text-xs font-semibold">{label}</span>
                </button>
              ))}
            </div>
          </section>
        </SheetContent>
      </Sheet>

      <StartRunDialog open={runOpen} onOpenChange={setRunOpen} programs={programs} />
      <ManualRideSheet open={rideOpen} onOpenChange={setRideOpen} onSaved={() => undefined} />
    </>
  );
}
