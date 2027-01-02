import { Check, SlidersHorizontal } from '@/components/icons';
import { Skeleton } from '@/components/ui/skeleton';
import { WaterFill } from '@/components/hydration/WaterFill';
import { formatVolume, volumeParts } from '@/components/hydration/hydration-format';
import { isTooMuch, paceMl } from '@/lib/hydration';
import { useWaterReminderSettings } from '@/lib/hydration-reminders';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';

/** The goal stands a little below the top edge, so drinking past it still shows. */
const GOAL_LEVEL = 0.86;

interface HydrationHeroProps {
  totalMl: number;
  goalMl: number;
  isToday: boolean;
  isLoading: boolean;
  onEditGoal: () => void;
}

/** One calm sentence under the numbers: how the day goes, never a reprimand. */
function dayNote(totalMl: number, goalMl: number, isToday: boolean, window: { from: number; to: number }): string {
  if (isToday && isTooMuch(totalMl, goalMl)) return t('To już dużo jak na jeden dzień. Nie pij na siłę, rozłóż płyny w czasie.');
  if (totalMl >= goalMl) return isToday ? t('Cel na dziś zrobiony.') : t('Cel tego dnia zrobiony.');
  if (!isToday) return totalMl === 0 ? t('Nic nie zapisano tego dnia.') : t('Zabrakło {amount} do celu.', { amount: formatVolume(goalMl - totalMl) });
  if (totalMl === 0) return t('Zacznij od szklanki wody.');
  const behind = paceMl(goalMl, window, new Date()) - totalMl;
  if (behind > goalMl * 0.15) return t('Zostało {amount}. Pij mniejsze porcje, ale częściej.', { amount: formatVolume(goalMl - totalMl) });
  return t('Zostało {amount}. Dobre tempo.', { amount: formatVolume(goalMl - totalMl) });
}

/** The day as a vessel: it fills with every drink, and the dashed line is the goal. */
export function HydrationHero({ totalMl, goalMl, isToday, isLoading, onEditGoal }: HydrationHeroProps) {
  const { from, to } = useWaterReminderSettings();
  const share = goalMl > 0 ? totalMl / goalMl : 0;
  const met = share >= 1;
  const { value, unit } = volumeParts(totalMl);

  return (
    <section className="relative isolate overflow-hidden rounded-2xl bg-card">
      <WaterFill level={isLoading ? 0 : Math.min(1, share * GOAL_LEVEL)} className="-z-10" />

      <div
        aria-hidden
        className={cn('absolute inset-x-0 -z-10 border-t border-dashed', met ? 'border-volt' : 'border-foreground/30')}
        style={{ bottom: `${GOAL_LEVEL * 100}%` }}
      />

      <div className="flex min-h-[17rem] flex-col justify-between p-4 pt-14">
        <button
          type="button"
          onClick={onEditGoal}
          className="press absolute right-3 top-[calc(14%+0.375rem)] flex h-10 items-center gap-1.5 rounded-md px-2 text-[13px] font-semibold"
        >
          {met && <Check aria-hidden className="h-4 w-4 text-volt" strokeWidth={3} />}
          {t('Cel {amount}', { amount: formatVolume(goalMl) })}
          <SlidersHorizontal aria-hidden className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="sr-only">{t('Zmień cel')}</span>
        </button>

        <span aria-hidden />

        <div>
          <p className="eyebrow">{isToday ? t('Wypite dziś') : t('Wypite tego dnia')}</p>
          {isLoading ? (
            <Skeleton className="mt-2 h-20 w-40" />
          ) : (
            <p className="font-poster mt-1.5 flex items-baseline text-[5.5rem] tabular-nums">
              {value}
              <span className="ml-2 font-body text-xl font-bold normal-case tracking-normal">{unit}</span>
              <span className="num ml-auto text-[1.75rem]">{Math.round(share * 100)}%</span>
            </p>
          )}
          <p className="font-deck mt-1.5 min-h-[2.75em] text-[1.0625rem] leading-snug text-foreground/85">
            {!isLoading && dayNote(totalMl, goalMl, isToday, { from, to })}
          </p>
        </div>
      </div>

      <div
        className="sr-only"
        role="progressbar"
        aria-label={t('Nawodnienie')}
        aria-valuemin={0}
        aria-valuemax={goalMl}
        aria-valuenow={Math.min(totalMl, goalMl)}
        aria-valuetext={t('{amount} z {goal}', { amount: formatVolume(totalMl), goal: formatVolume(goalMl) })}
      />
    </section>
  );
}
