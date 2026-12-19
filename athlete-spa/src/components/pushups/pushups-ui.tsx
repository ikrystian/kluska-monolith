import type { ReactNode } from 'react';
import { Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';

/** Section opener of the push-ups screens: a hairline, a small label and a condensed title (as Pomiary / Trend). */
export function PushupsHeading({ kicker, title, action, className }: { kicker: string; title: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('rule mb-3 flex items-end justify-between gap-3 pt-3', className)}>
      <div className="min-w-0">
        <p className="eyebrow">{kicker}</p>
        <h2 className="mt-1 truncate font-display text-[1.75rem] font-extrabold uppercase leading-none">{title}</h2>
      </div>
      {action}
    </div>
  );
}

/** Small action at the right of a heading: wide caps, no box. */
export function HeadingLink({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="press font-label -my-2 shrink-0 py-2 text-[11px] font-semibold text-muted-foreground active:text-foreground"
    >
      {children}
    </button>
  );
}

/** Number with a small unit next to it, the way weights and kilometres are printed in the app. */
export function Num({ value, unit, className }: { value: ReactNode; unit?: string; className?: string }) {
  return (
    <span className={cn('num', className)}>
      {value}
      {unit && <span className="ml-1 font-body text-[0.4em] font-semibold normal-case text-muted-foreground">{unit}</span>}
    </span>
  );
}

/** − value + for correcting a count after the set. */
export function Stepper({ value, onChange, label }: { value: number; onChange: (value: number) => void; label: string }) {
  const button = 'grid h-10 w-10 place-items-center rounded-md border border-border press active:bg-secondary';
  return (
    <div className="flex items-center gap-1" role="group" aria-label={label}>
      <button type="button" aria-label={t('Mniej')} onClick={() => onChange(Math.max(0, value - 1))} className={button}>
        <Minus className="h-4 w-4" />
      </button>
      <span className="num w-12 text-center text-[1.75rem]">{value}</span>
      <button type="button" aria-label={t('Więcej')} onClick={() => onChange(Math.min(999, value + 1))} className={button}>
        <Plus className="h-4 w-4" />
      </button>
    </div>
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
