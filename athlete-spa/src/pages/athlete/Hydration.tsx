import { useMemo, useState } from 'react';
import { Bell, Dumbbell, SlidersHorizontal } from '@/components/icons';
import { useSearchParams } from 'react-router-dom';
import { DayStrip } from '@/components/ui/day-strip';
import { RowChevron } from '@/components/ui/pill';
import { EmptyState, SectionHeader } from '@/components/ui/section';
import { Skeleton } from '@/components/ui/skeleton';
import { LoadError } from '@/components/ui/states';
import { DrinkSheet, type DrinkTarget, type DrinkValues } from '@/components/hydration/DrinkSheet';
import { HydrationHero } from '@/components/hydration/HydrationHero';
import { HydrationHistory } from '@/components/hydration/HydrationHistory';
import { HydrationSettingsSheet } from '@/components/hydration/HydrationSettingsSheet';
import { PortionButtons } from '@/components/hydration/PortionButtons';
import { DRINKS, formatVolume, intervalLabel, minutesToTime } from '@/components/hydration/hydration-format';
import { undoToast, useQuickDrink } from '@/components/hydration/useQuickDrink';
import { useHydration, useHydrationActions, useToday } from '@/hooks/useHydration';
import { useTrainingMinutes } from '@/hooks/useTrainingMinutes';
import { goalOfDay, trainingExtraMl } from '@/lib/hydration';
import { useWaterReminderSettings } from '@/lib/hydration-reminders';
import { haptic } from '@/lib/haptics';
import type { WaterEntry } from '@/lib/types';
import { formatDate, t } from '@/i18n';

/** The minute picked in the sheet, with the current seconds so drinks added one after another keep their order. */
function momentOf(date: string, minutes: number): Date {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day, 0, minutes, new Date().getSeconds());
}

export default function HydrationPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const today = useToday();
  // `null` follows today, also past midnight.
  const [picked, setPicked] = useState<string | null>(null);
  const date = picked ?? today;
  const isToday = date === today;

  const hydration = useHydration({ date, history: true });
  const { entries, totalMl, goalMl, currentGoalMl, days, portions, isLoading, error } = hydration;
  const { remove, update } = useHydrationActions();
  const drink = useQuickDrink(hydration, date);
  const trainingMinutes = useTrainingMinutes(date);
  const reminders = useWaterReminderSettings();

  const [sheetOpen, setSheetOpen] = useState(() => searchParams.get('add') === '1');
  const [target, setTarget] = useState<DrinkTarget>(() => ({ amountMl: portions[0] }));
  const [settingsOpen, setSettingsOpen] = useState(false);

  const openDrink = (next: DrinkTarget) => {
    haptic('tap');
    setTarget(next);
    setSheetOpen(true);
  };

  const closeDrink = (open: boolean) => {
    setSheetOpen(open);
    if (!open && searchParams.has('add')) setSearchParams({}, { replace: true });
  };

  const saveDrink = ({ amountMl, drink: kind, time }: DrinkValues): Promise<boolean> | boolean => {
    const { entry } = target;
    if (!entry) return drink(amountMl, kind, momentOf(date, time)) !== null;
    return update(entry.id, { amountMl, drink: kind, at: momentOf(entry.date, time) });
  };

  const deleteDrink = async (entry: WaterEntry) => {
    haptic('impact');
    if (!(await remove(entry.id))) return;
    undoToast(t('Usunięto {amount}.', { amount: formatVolume(entry.amountMl) }), () => {
      drink(entry.amountMl, entry.drink, new Date(entry.at));
    });
  };

  /** Reminders concern today, whichever day is open. */
  const reminderState = useMemo(
    () => ({
      goalMet: (days.get(today)?.ml ?? 0) >= currentGoalMl,
      lastDrinkAt: isToday ? entries[0]?.at : undefined,
    }),
    [days, today, currentGoalMl, isToday, entries]
  );

  const extraMl = trainingExtraMl(trainingMinutes);

  return (
    <div className="page space-y-5">
      <DayStrip
        data-tour="hydration-days"
        date={date}
        max={today}
        onChange={next => setPicked(next === today ? null : next)}
        ringOf={(day, dayName) => {
          const ml = days.get(day)?.ml ?? 0;
          const goal = goalOfDay(days, day, today, currentGoalMl);
          const met = ml >= goal;
          return {
            share: Math.min(1, ml / goal),
            color: met ? 'hsl(var(--volt))' : 'hsl(var(--run))',
            label:
              ml > 0
                ? t('{date}, {amount} z {goal}', { date: dayName, amount: formatVolume(ml), goal: formatVolume(goal) })
                : t('{date}, brak wpisów', { date: dayName }),
          };
        }}
      />

      {error && entries.length === 0 ? (
        <LoadError onRetry={hydration.refetch} />
      ) : (
        <>
          <div className="space-y-3">
            <div data-tour="hydration-hero">
              <HydrationHero totalMl={totalMl} goalMl={goalMl} isToday={isToday} isLoading={isLoading} onEditGoal={() => setSettingsOpen(true)} />
            </div>
            <div data-tour="hydration-portions">
              <PortionButtons portions={portions} onAdd={ml => drink(ml)} onOther={() => openDrink({ amountMl: portions[0] })} />
            </div>
            {extraMl > 0 && (
              <p className="flex items-start gap-2.5 pt-1 text-sm leading-snug text-muted-foreground">
                <Dumbbell aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-run" />
                {isToday
                  ? t('Trening dziś: {minutes} min. Warto wypić ok. {amount} ponad cel.', { minutes: trainingMinutes, amount: formatVolume(extraMl) })
                  : t('Trening tego dnia: {minutes} min.', { minutes: trainingMinutes })}
              </p>
            )}
          </div>

          <section data-tour="hydration-drinks">
            <SectionHeader title={isToday ? t('Dzisiejsze napoje') : t('Napoje tego dnia')} count={entries.length} />
            {isLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-14 w-full rounded-lg" />
                <Skeleton className="h-14 w-full rounded-lg" />
              </div>
            ) : entries.length === 0 ? (
              <EmptyState title={t('Brak napojów')} description={t('Dodaj napój przyciskiem powyżej. Liczy się też herbata, kawa czy mleko.')} />
            ) : (
              <ul className="divide-y divide-border border-y border-border">
                {entries.map(entry => {
                  const { icon: Icon, label } = DRINKS[entry.drink] ?? DRINKS.other;
                  return (
                    <li key={entry.id}>
                      <button
                        type="button"
                        onClick={() => openDrink({ entry, amountMl: entry.amountMl })}
                        className="row-tap flex w-full items-center gap-3 py-3 text-left"
                      >
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md border border-border text-run">
                          <Icon className="h-[18px] w-[18px]" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px] font-semibold leading-tight">{label}</span>
                          <span className="mt-0.5 block text-[13px] tabular-nums text-muted-foreground">{formatDate(new Date(entry.at), 'HH:mm')}</span>
                        </span>
                        <span className="num shrink-0 text-[1.375rem]">{formatVolume(entry.amountMl)}</span>
                        <RowChevron />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}

      <div data-tour="hydration-history" hidden={Boolean(error && entries.length === 0)}>
        <HydrationHistory days={days} today={today} goalMl={currentGoalMl} isLoading={hydration.isHistoryLoading} />
      </div>

      <section data-tour="hydration-settings">
        <SectionHeader title={t('Ustawienia')} />
        <div className="divide-y divide-border border-y border-border">
          {[
            {
              icon: SlidersHorizontal,
              label: t('Cel i porcje'),
              detail: `${formatVolume(currentGoalMl)} · ${portions.map(ml => formatVolume(ml)).join(', ')}`,
            },
            {
              icon: Bell,
              label: t('Przypomnienia'),
              detail: reminders.enabled ? `${minutesToTime(reminders.from)}–${minutesToTime(reminders.to)}, ${intervalLabel(reminders.every)}` : t('Wyłączone'),
            },
          ].map(({ icon: Icon, label, detail }) => (
            <button
              key={label}
              type="button"
              onClick={() => {
                haptic('tap');
                setSettingsOpen(true);
              }}
              className="row-tap flex w-full items-center gap-3 py-3 text-left"
            >
              <Icon className="h-5 w-5 shrink-0 text-primary" />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold leading-snug">{label}</span>
                <span className="block truncate text-xs text-muted-foreground">{detail}</span>
              </span>
              <RowChevron />
            </button>
          ))}
        </div>
      </section>

      <DrinkSheet open={sheetOpen} target={target} onOpenChange={closeDrink} onSave={saveDrink} onDelete={entry => void deleteDrink(entry)} isToday={isToday} />
      <HydrationSettingsSheet open={settingsOpen} onOpenChange={setSettingsOpen} hydration={hydration} reminderState={reminderState} />
    </div>
  );
}
