import toast from 'react-hot-toast';
import { useHydrationActions, type Hydration } from '@/hooks/useHydration';
import { haptic } from '@/lib/haptics';
import type { DrinkKind, WaterEntry } from '@/lib/types';
import { formatVolume } from '@/components/hydration/hydration-format';
import { t } from '@/i18n';

/** One at a time: tapping "+250 ml" three times should not stack three messages. */
const TOAST_ID = 'hydration';

export function undoToast(message: string, onUndo: () => void): void {
  toast(
    <span className="flex min-w-0 items-center gap-3">
      <span className="min-w-0 flex-1">{message}</span>
      <button
        type="button"
        onClick={() => {
          toast.dismiss(TOAST_ID);
          onUndo();
        }}
        className="press -my-1 shrink-0 rounded-lg px-2 py-1 font-semibold text-primary active:bg-secondary"
      >
        {t('Cofnij')}
      </button>
    </span>,
    { id: TOAST_ID, duration: 6000 }
  );
}

/** The moment of a drink logged now on `date`: on a past day the same hour of that day. */
export function drinkMoment(date: string, time = new Date()): Date {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day, time.getHours(), time.getMinutes(), time.getSeconds());
}

/** Logs a drink on the shown day with one tap and offers to take it back. */
export function useQuickDrink({ today, totalMl, goalMl, currentGoalMl }: Pick<Hydration, 'today' | 'totalMl' | 'goalMl' | 'currentGoalMl'>, date = today) {
  const { add, remove } = useHydrationActions();

  return (amountMl: number, drink: DrinkKind = 'water', at: Date = drinkMoment(date)): WaterEntry | null => {
    // A drink added to a past day must not swap the goal that day was lived with.
    const goal = date === today ? currentGoalMl : goalMl;
    const entry = add({ amountMl, drink, date, at, goalMl: goal });
    if (!entry) return null;
    const reached = totalMl < goal && totalMl + amountMl >= goal;
    haptic(reached ? 'success' : 'tap');
    undoToast(
      reached ? t('Cel osiągnięty! Dopisano {amount}.', { amount: formatVolume(amountMl) }) : t('Dopisano {amount}.', { amount: formatVolume(amountMl) }),
      () => void remove(entry.id)
    );
    return entry;
  };
}
