import { ArrowDownRight, ArrowUpRight, ChartLine, Minus } from '@/components/icons';
import { cn } from '@/lib/utils';
import { SectionHeader } from '@/components/ui/section';
import type { BodyMeasurement } from '@/lib/types';
import { formatDecimal, t } from '@/i18n';
import { CIRCUMFERENCES, formatDelta, lastDelta, seriesOf, type MetricKey } from './measurement-utils';

interface MetricTilesProps {
  measurements: BodyMeasurement[];
  selected: MetricKey;
  onSelect: (key: MetricKey) => void;
}

/** One tile per circumference that has ever been recorded; tapping a tile charts it. */
export function MetricTiles({ measurements, selected, onSelect }: MetricTilesProps) {
  const tiles = CIRCUMFERENCES.map(metric => {
    const series = seriesOf(measurements, metric.key);
    return { metric, latest: series[series.length - 1]?.value, delta: lastDelta(series) };
  }).filter(t => t.latest !== undefined);

  if (tiles.length === 0) return null;

  return (
    <section aria-label={t('Obwody')}>
      <SectionHeader title={t('Obwody')} />
      <div className="grid grid-cols-2 border-t border-border">
        {tiles.map(({ metric, latest, delta }, index) => {
          const active = selected === metric.key;
          const Icon = delta === null || delta === 0 ? Minus : delta > 0 ? ArrowUpRight : ArrowDownRight;
          return (
            <button
              key={metric.key}
              type="button"
              onClick={() => onSelect(metric.key)}
              aria-pressed={active}
              className={cn(
                'relative border-b border-border py-3.5 text-left transition-colors active:bg-secondary',
                index % 2 === 0 ? 'border-r pr-3' : 'pl-4',
                active && 'bg-secondary'
              )}
            >
              {active && <span aria-hidden className="absolute inset-y-0 left-0 w-[3px] bg-primary" />}
              <span className={cn('flex items-center justify-between gap-2', index % 2 !== 0 && 'pr-1')}>
                <span className={cn('eyebrow', index % 2 === 0 && active && 'pl-3', active && '!text-foreground')}>{metric.label}</span>
                {/* A tap draws this measurement on the chart above. */}
                <ChartLine aria-hidden className={cn('h-4 w-4 shrink-0', active ? 'text-primary' : 'text-muted-foreground/60')} />
              </span>
              <p className={cn('num mt-1 text-[2rem]', index % 2 === 0 && active && 'pl-3')}>
                {formatDecimal(latest!, 1)}
                <span className="ml-1 font-body text-sm font-medium text-muted-foreground">{metric.unit}</span>
              </p>
              {delta !== null && (
                <p className={cn('mt-1 inline-flex items-center gap-0.5 text-xs font-semibold tabular-nums text-muted-foreground', index % 2 === 0 && active && 'pl-3')}>
                  <Icon className="h-3.5 w-3.5" />
                  {formatDelta(delta, metric.unit)}
                </p>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
