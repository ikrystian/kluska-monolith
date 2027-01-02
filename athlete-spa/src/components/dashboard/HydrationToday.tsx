import { Link } from 'react-router-dom';
import { Check } from '@/components/icons';
import { TileArrow } from '@/components/ui/pill';
import { SectionHeader } from '@/components/ui/section';
import { Skeleton } from '@/components/ui/skeleton';
import { PortionButtons } from '@/components/hydration/PortionButtons';
import { WaterFill } from '@/components/hydration/WaterFill';
import { formatVolume, volumeParts } from '@/components/hydration/hydration-format';
import { useQuickDrink } from '@/components/hydration/useQuickDrink';
import { useHydration } from '@/hooks/useHydration';
import { t } from '@/i18n';
import { LoadError } from '@/components/ui/states';

/** Water today, logged without leaving the dashboard. */
export function HydrationToday() {
  const hydration = useHydration();
  const drink = useQuickDrink(hydration);
  const { totalMl, goalMl, portions, isLoading, error, refetch } = hydration;
  const met = totalMl >= goalMl;
  const { value, unit } = volumeParts(totalMl);

  return (
    <section>
      <SectionHeader title={t('Nawodnienie')} href="/athlete/hydration" linkLabel={t('Szczegóły')} />
      <Link to="/athlete/hydration" className="press-card relative isolate block overflow-hidden rounded-2xl bg-card p-4">
        <WaterFill level={isLoading ? 0 : Math.min(0.86, (totalMl / goalMl) * 0.86)} className="-z-10" />
        <TileArrow className="absolute right-4 top-4" />
        {isLoading ? (
          <Skeleton className="h-14 w-32" />
        ) : error ? (
          <p className="font-poster text-[3.5rem]">–</p>
        ) : (
          <p className="font-poster flex items-baseline text-[3.5rem] tabular-nums">
            {value}
            <span className="ml-1.5 font-body text-base font-bold normal-case tracking-normal">{unit}</span>
          </p>
        )}
        <p className="font-deck mt-1 flex items-center gap-1.5 text-[1.0625rem] text-foreground/85">
          {met && !isLoading && <Check aria-hidden className="h-4 w-4 text-volt" strokeWidth={3} />}
          {met && !isLoading ? t('Cel {amount} zrobiony', { amount: formatVolume(goalMl) }) : t('z {goal} na dziś', { goal: formatVolume(goalMl) })}
        </p>
      </Link>
      {error && <LoadError inline onRetry={refetch} className="mt-2" />}
      <PortionButtons portions={portions} onAdd={ml => drink(ml)} className="mt-2" />
    </section>
  );
}
