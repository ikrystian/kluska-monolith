import { lazy, Suspense, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import useSWR from 'swr';
import { isToday, isYesterday } from 'date-fns';
import {
  Bike,
  Check,
  Circle,
  Droplets,
  Dumbbell,
  Footprints,
  Loader2,
  MessageSquarePlus,
  Minus,
  Plus,
  Ruler,
  SquareCheck,
  Target,
  Weight,
  type LucideIcon,
} from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { useActiveWorkout } from '@/hooks/useActiveWorkout';
import { useHydration } from '@/hooks/useHydration';
import { useTodayHabits } from '@/hooks/useTodayHabits';
import { jsonFetcher, useCollection, useCreateDoc, useUser } from '@/lib/db-hooks';
import { useToast } from '@/hooks/use-toast';
import { useQuickDrink } from '@/components/hydration/useQuickDrink';
import { formatVolume } from '@/components/hydration/hydration-format';
import { haptic } from '@/lib/haptics';
import { MEAL_TYPE_LABELS, formatKcal, mealForNow, todayISO, type DiaryResponse } from '@/lib/nutrition';
import { cn } from '@/lib/utils';
import { photos } from '@/lib/photos';
import type { BodyMeasurement, RunningProgram } from '@/lib/types';
import { formatDate, localeTag, t, tc } from '@/i18n';
import { useSnow } from '@/hooks/useSnow';
import { CardFrostHighlight, SnowflakeMark } from '@/components/winter/WinterAccents';
import { PhotoBackdrop } from '@/components/ui/photo-banner';
import { RowChevron, TileArrow } from '@/components/ui/pill';

// This sheet sits in the tab bar, so whatever it imports loads at app start —
// these two bring the whole form stack with them.
const StartRunDialog = lazy(() =>
  import('@/components/running/StartRunDialog').then((module) => ({ default: module.StartRunDialog }))
);
const ManualRideSheet = lazy(() =>
  import('@/components/cycling/ManualRideSheet').then((module) => ({ default: module.ManualRideSheet }))
);

/** `true` from the first time `open` was, so a lazy dialog stays mounted for its closing animation. */
function useOpenedOnce(open: boolean): boolean {
  const [opened, setOpened] = useState(open);
  if (open && !opened) setOpened(true);
  return opened;
}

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

/**
 * Where each part of the sheet joins the entrance wave, in stagger steps. It
 * starts a few steps in, once the sheet has mostly slid up, and runs top to
 * bottom: 3 photo tiles, the daily log (label + 4 rows), then the rest.
 */
const WAVE = { tiles: 3, dayLabel: 6, dayRows: 7, moreLabel: 11, moreTiles: 12 } as const;

/** Each element's ease-out entrance; longer than the app's usual 250 ms so the soft stop is visible. */
const ENTER_DURATION = '450ms';

function staggerFrom(step: number): CSSProperties {
  return { '--stagger-from': step, '--stagger-duration': ENTER_DURATION } as CSSProperties;
}

/* ───────────────────────── Building blocks ───────────────────────── */

/** A photo tile for the main things to start: training, a run, a ride. */
function PhotoTile({
  photo,
  accent,
  icon: Icon,
  eyebrow,
  title,
  hint,
  onClick,
  snow,
  live,
  className,
  titleClassName,
}: {
  photo: string;
  accent: string;
  icon: LucideIcon;
  eyebrow: ReactNode;
  title: string;
  hint: ReactNode;
  onClick: () => void;
  snow?: boolean;
  live?: boolean;
  className?: string;
  titleClassName?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'on-photo group relative isolate flex min-w-0 flex-col justify-between overflow-hidden rounded-lg bg-neutral-900 p-3.5 text-left press-card',
        snow && 'ring-1 ring-inset ring-sky-200/35',
        className
      )}
    >
      <PhotoBackdrop src={photo} eager className="transition-transform duration-300 group-active:scale-105" />
      <span aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-1" style={{ background: accent }} />
      {snow && (
        <>
          <CardFrostHighlight />
          <SnowflakeMark className="absolute -bottom-4 -right-4 h-20 w-20 text-white/15" />
        </>
      )}
      <span className="flex items-center justify-between gap-2">
        <span className="eyebrow flex min-w-0 items-center gap-1.5 truncate">
          {live ? (
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-75" style={{ background: accent }} />
              <span className="relative inline-flex h-2 w-2 rounded-full" style={{ background: accent }} />
            </span>
          ) : (
            <Icon className="h-3.5 w-3.5 shrink-0" style={{ color: accent }} />
          )}
          <span className="truncate">{eyebrow}</span>
        </span>
        <TileArrow />
      </span>
      <span className="min-w-0">
        <span className={cn('font-poster block truncate', titleClassName ?? 'text-[2.25rem]')}>{title}</span>
        <span className="font-deck mt-1 block truncate text-[0.9375rem] text-foreground/80">{hint}</span>
      </span>
    </button>
  );
}

function RowIcon({ icon: Icon, className }: { icon: LucideIcon; className: string }) {
  return (
    <span className={cn('grid h-10 w-10 shrink-0 place-items-center rounded-md border border-border', className)}>
      <Icon className="h-[18px] w-[18px]" />
    </span>
  );
}

/** Title and a line of live status inside the "today" card. */
function RowText({ title, detail }: { title: string; detail: ReactNode }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block text-[16px] font-semibold leading-tight">{title}</span>
      <span className="mt-0.5 block truncate text-[13px] tabular-nums text-muted-foreground">{detail}</span>
    </span>
  );
}

function SectionLabel({ children, from }: { children: ReactNode; from: number }) {
  return (
    <div className="stagger-rise" style={staggerFrom(from)}>
      <p className="eyebrow mb-1">{children}</p>
    </div>
  );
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
    <button type="button" onClick={onOpen} className="row-tap flex w-full items-center gap-3 py-3 text-left">
      <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-md bg-neutral-900">
        <img src={photos.bowlBlack} alt="" aria-hidden className="h-full w-full object-cover" />
        <span className="absolute inset-x-0 bottom-0 h-[3px] bg-food" />
      </span>
      <RowText
        title={t('Posiłek')}
        detail={
          <>
            {MEAL_TYPE_LABELS[mealForNow()]} · <span className={cn(goal > 0 && left < 0 && 'text-destructive')}>{status}</span>
          </>
        }
      />
      <RowChevron />
    </button>
  );
}

/** Water logged in place, one tap a portion; the header row leads to the full screen. */
function WaterBlock({ onOpen }: { onOpen: () => void }) {
  const hydration = useHydration();
  const drink = useQuickDrink(hydration);
  const { totalMl, goalMl, portions, isLoading } = hydration;

  return (
    <div>
      <button type="button" onClick={onOpen} className="row-tap flex w-full items-center gap-3 py-3 text-left">
        <RowIcon icon={Droplets} className="text-run" />
        <RowText
          title={t('Woda')}
          detail={isLoading ? t('Wczytuję…') : t('{amount} z {goal}', { amount: formatVolume(totalMl), goal: formatVolume(goalMl) })}
        />
        <RowChevron />
      </button>
      <div className="flex gap-1.5 pb-3 pl-[3.25rem]">
        {portions.map((ml, index) => (
          <button
            key={index}
            type="button"
            onClick={() => drink(ml)}
            aria-label={t('Dodaj {amount} wody', { amount: formatVolume(ml) })}
            className="press h-9 min-w-0 flex-1 rounded-md border border-border text-[13px] font-semibold tabular-nums"
          >
            +{formatVolume(ml)}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Today's habits, ticked off right here; the header row leads to the full screen. */
function HabitsBlock({ onOpen }: { onOpen: () => void }) {
  const { habits, isLoading, isDone, toggle, doneCount } = useTodayHabits();
  const allDone = habits.length > 0 && doneCount === habits.length;

  return (
    <div>
      <button type="button" onClick={onOpen} className="row-tap flex w-full items-center gap-3 py-3 text-left">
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
        <RowChevron />
      </button>

      {habits.length > 0 && (
        // w-0 + min-w-full keeps the scroll row from widening the sheet to fit every chip
        <div className="no-scrollbar flex w-0 min-w-full gap-1.5 overflow-x-auto pb-3 pl-[3.25rem]">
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
                  'press flex h-9 shrink-0 items-center gap-1.5 rounded-md border pl-2.5 pr-3 text-[13px] font-semibold transition-colors',
                  done ? 'border-transparent bg-lime text-lime-foreground' : 'border-border text-foreground'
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
  /** The text being typed into the weight field; `null` while it is not being edited. */
  const [editing, setEditing] = useState<string | null>(null);

  const nudge = (delta: number) => {
    haptic('tap');
    setWeight(Math.max(20, Math.round((shown + delta) * 10) / 10));
  };

  /** Takes the typed value (a comma or a dot both work); anything that is not a number leaves the weight as it was. */
  const commitTyped = () => {
    if (editing === null) return;
    const parsed = Number(editing.replace(',', '.').trim());
    setEditing(null);
    if (Number.isFinite(parsed) && parsed > 0) setWeight(Math.max(20, Math.round(parsed * 10) / 10));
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

  const stepButton = 'grid h-10 w-10 shrink-0 place-items-center rounded-md border border-border press';

  return (
    <div className="py-3">
      <div className="flex items-center gap-3">
        <RowIcon icon={Weight} className="text-primary" />
        <RowText
          title={t('Waga')}
          detail={justSaved ? t('Zapisano na dziś') : last ? t('ostatnio {weight} kg · {when}', { weight: formatKg(last.weight), when: whenLabel(last.date) }) : t('Zapisz pierwszy pomiar')}
        />
      </div>
      <div className="mt-2.5 flex items-center gap-2 pl-[3.25rem]">
        <button type="button" onClick={() => nudge(-0.1)} aria-label={t('Zmniejsz o 0,1 kg')} className={stepButton}>
          <Minus className="h-4 w-4" />
        </button>
        <div className="flex min-w-0 flex-1 items-baseline justify-center">
          <input
            type="text"
            inputMode="decimal"
            aria-label={t('Waga')}
            value={editing ?? formatKg(shown)}
            onFocus={(event) => {
              setEditing(formatKg(shown));
              event.currentTarget.select();
            }}
            onChange={(event) => setEditing(event.target.value)}
            onBlur={commitTyped}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur();
            }}
            className="num w-[4.5rem] min-w-0 rounded-md bg-transparent text-center text-[2.25rem] leading-none outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <span className="ml-1 text-sm font-semibold text-muted-foreground">kg</span>
        </div>
        <button type="button" onClick={() => nudge(0.1)} aria-label={t('Zwiększ o 0,1 kg')} className={stepButton}>
          <Plus className="h-4 w-4" />
        </button>
        <Button
          onClick={save}
          disabled={isLoading || justSaved}
          aria-label={justSaved ? t('Zapisano') : undefined}
          className={cn('h-10 w-[5.5rem] shrink-0 px-0 text-sm', justSaved && 'bg-lime text-lime-foreground disabled:opacity-100')}
        >
          {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : justSaved ? <Check className="h-4 w-4" strokeWidth={2.6} /> : t('Zapisz')}
        </Button>
      </div>
    </div>
  );
}

/* ───────────────────────── Sheet ───────────────────────── */

const MORE_ACTIONS = [
  { href: '/athlete/measurements?add=1', icon: Ruler, photo: photos.chalk, label: t('Pomiary') },
  { href: '/athlete/goals?add=1', icon: Target, photo: photos.stairs, label: t('Nowy cel') },
  { href: '/athlete/social', icon: MessageSquarePlus, photo: photos.crewCheer, label: t('Status') },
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
  const runOpened = useOpenedOnce(runOpen);
  const rideOpened = useOpenedOnce(rideOpen);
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
          <SheetHeader className="space-y-0 text-left">
            <SheetDescription className="eyebrow first-letter:uppercase">{formatDate(new Date(), 'EEEE, d MMMM')}</SheetDescription>
            <SheetTitle className="font-poster mt-1.5 text-[2.75rem]">{t('Dodaj')}</SheetTitle>
          </SheetHeader>

          <div className="stagger-rise mt-4 grid grid-cols-2 gap-2" style={staggerFrom(WAVE.tiles)}>
            <PhotoTile
              className="col-span-2 h-36"
              photo={hasActiveWorkout ? photos.chalkDark : photos.liftRed}
              accent="hsl(var(--primary))"
              icon={Dumbbell}
              live={hasActiveWorkout}
              eyebrow={hasActiveWorkout ? t('Trwa sesja') : t('Siłownia')}
              title={hasActiveWorkout ? tc('powrót do treningu', 'Wróć') : t('Trening')}
              titleClassName="text-[3rem]"
              hint={hasActiveWorkout ? activeWorkout?.workoutName ?? t('Trwa sesja') : t('Szablon albo od zera')}
              snow={snow}
              onClick={() => go(hasActiveWorkout ? `/athlete/log?logId=${activeWorkout?.id}` : '/athlete/log')}
            />
            <PhotoTile
              className="h-32"
              photo={photos.runStreet}
              accent="hsl(var(--run))"
              icon={Footprints}
              eyebrow="GPS"
              title={t('Bieg')}
              hint={t('Trasa z GPS')}
              snow={snow}
              onClick={() => {
                haptic('tap');
                onOpenChange(false);
                setRunOpen(true);
              }}
            />
            <PhotoTile
              className="h-32"
              photo={photos.ride}
              accent="hsl(var(--ride))"
              icon={Bike}
              eyebrow={t('Licznik')}
              title={t('Rower')}
              hint={t('Stacjonarny — wpisz dane z licznika')}
              snow={snow}
              onClick={() => {
                haptic('tap');
                onOpenChange(false);
                setRideOpen(true);
              }}
            />
          </div>

          <section className="rule mt-5 pt-3">
            <SectionLabel from={WAVE.dayLabel}>{t('Dziennik dnia')}</SectionLabel>
            <div className="stagger-rise divide-y divide-border" style={staggerFrom(WAVE.dayRows)}>
              <MealRow enabled={mounted} onOpen={() => go('/athlete/nutrition?add=1')} />
              {mounted && <WaterBlock onOpen={() => go('/athlete/hydration')} />}
              {mounted && <HabitsBlock onOpen={() => go('/athlete/habits')} />}
              {mounted && <WeightBlock />}
            </div>
          </section>

          <section className="rule mt-2 pt-3">
            <SectionLabel from={WAVE.moreLabel}>{t('Więcej')}</SectionLabel>
            <div className="stagger-rise mt-2 grid grid-cols-3 gap-2" style={staggerFrom(WAVE.moreTiles)}>
              {MORE_ACTIONS.map(({ href, icon: Icon, photo, label }) => (
                <button
                  key={href}
                  type="button"
                  onClick={() => go(href)}
                  className="on-photo group relative isolate flex h-20 min-w-0 flex-col justify-end overflow-hidden rounded-md bg-neutral-900 p-2.5 text-left press"
                >
                  <PhotoBackdrop src={photo} soft eager />
                  <span className="mb-1 flex items-center justify-between">
                    <Icon className="h-4 w-4" />
                    <TileArrow />
                  </span>
                  <span className="block w-full truncate font-display text-[1.0625rem] font-extrabold uppercase leading-none">{label}</span>
                </button>
              ))}
            </div>
          </section>
        </SheetContent>
      </Sheet>

      <Suspense fallback={null}>
        {runOpened && <StartRunDialog open={runOpen} onOpenChange={setRunOpen} programs={programs} />}
      </Suspense>
      <Suspense fallback={null}>
        {rideOpened && <ManualRideSheet open={rideOpen} onOpenChange={setRideOpen} onSaved={() => undefined} />}
      </Suspense>
    </>
  );
}
