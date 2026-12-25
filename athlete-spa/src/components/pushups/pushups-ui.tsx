import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';

/** Number with a small unit next to it, the way weights and kilometres are printed in the app. */
export function Num({ value, unit, className }: { value: ReactNode; unit?: string; className?: string }) {
  return (
    <span className={cn('num', className)}>
      {value}
      {unit && <span className="ml-1 font-body text-[0.4em] font-semibold normal-case text-muted-foreground">{unit}</span>}
    </span>
  );
}

/**
 * The five sets of a day side by side, divided by hairlines. The last one is
 * the "max" set and wears the action colour; `done` colours finished sets.
 */
export function SetStrip({
  sets,
  done,
  current,
  size = 'md',
  className,
}: {
  sets: number[];
  /** Reps done per set so far (sessions only). */
  done?: number[];
  /** Index of the set in progress (sessions only). */
  current?: number;
  size?: 'md' | 'lg';
  className?: string;
}) {
  return (
    <ol className={cn('grid divide-x divide-border border-y border-border', className)} style={{ gridTemplateColumns: `repeat(${sets.length}, minmax(0, 1fr))` }}>
      {sets.map((target, index) => {
        const last = index === sets.length - 1;
        const reps = done?.[index];
        const isDone = reps !== undefined;
        const missed = isDone && reps < target;
        const isCurrent = current === index;
        return (
          <li key={index} className="relative py-2.5 text-center">
            {isCurrent && <span aria-hidden className="absolute inset-x-2 bottom-0 h-[3px] bg-primary" />}
            <p
              className={cn(
                'num',
                size === 'lg' ? 'text-[2.25rem]' : 'text-[1.75rem]',
                isDone ? (missed ? 'text-destructive' : 'text-volt') : last && done === undefined ? 'text-primary' : current !== undefined && !isCurrent ? 'text-muted-foreground' : ''
              )}
            >
              {isDone ? reps : target}
              {!isDone && last && '+'}
            </p>
            <p className="font-label mt-1 text-[9px] font-semibold text-muted-foreground">
              {last ? t('max') : t('seria {n}', { n: index + 1 })}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
