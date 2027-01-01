import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** One day in a strip that scrolls sideways; `label` is the weekday, `hint` what the day holds. */
export const DayTile = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { selected: boolean; label: ReactNode; value: ReactNode; hint?: ReactNode }>(
  ({ selected, label, value, hint, className, ...props }, ref) => (
    <button
      ref={ref}
      type="button"
      className={cn(
        'press-card flex min-h-[4.75rem] min-w-16 shrink-0 snap-start flex-col items-center justify-center gap-1 rounded-xl px-2 py-2',
        selected ? 'bg-foreground text-background' : 'bg-secondary text-foreground',
        className
      )}
      {...props}
    >
      <span className={cn('text-[11px] font-bold uppercase leading-none', selected ? 'text-background/70' : 'text-muted-foreground')}>{label}</span>
      <span className="num text-[1.625rem]">{value}</span>
      {hint && <span className={cn('flex min-h-1.5 items-center gap-0.5 text-[11px] leading-none tabular-nums', selected ? 'text-background/70' : 'text-muted-foreground')}>{hint}</span>}
    </button>
  )
);
DayTile.displayName = 'DayTile';
