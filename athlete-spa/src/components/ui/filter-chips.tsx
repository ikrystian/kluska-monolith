import { useEffect, useRef, type ComponentProps, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ChipProps extends Omit<ComponentProps<'button'>, 'type'> {
  /** Leave out for a pill that only opens something (a sheet, a menu). */
  active?: boolean;
  icon?: LucideIcon;
  /** Colour of the category, shown as a dot before the label. */
  dot?: string;
  count?: number;
  /** In a scrolling row: bring the chip into view when it becomes active. */
  revealWhenActive?: boolean;
}

/** One filter or choice as a pill; the active one is filled. */
export function Chip({ active, icon: Icon, dot, count, revealWhenActive, className, children, ref, ...props }: ChipProps) {
  const own = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (active && revealWhenActive) own.current?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, [active, revealWhenActive]);

  return (
    <button
      ref={ref ?? own}
      type="button"
      aria-pressed={active}
      className={cn(
        'press flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 text-[13px] font-semibold disabled:opacity-40',
        active ? 'bg-foreground text-background' : 'bg-secondary text-muted-foreground',
        className
      )}
      {...props}
    >
      {dot && <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: dot }} />}
      {Icon && <Icon className="h-4 w-4 shrink-0" />}
      {children}
      {count !== undefined && <span className="text-[11px] tabular-nums opacity-70">{count}</span>}
    </button>
  );
}

interface ChipRowProps {
  children: ReactNode;
  label: string;
  /** Break into lines instead of scrolling sideways (sheets, forms). */
  wrap?: boolean;
  className?: string;
  'data-tour'?: string;
}

/** Row of `Chip`s: scrolls to the screen edge, or wraps inside forms. */
export function ChipRow({ children, label, wrap, className, 'data-tour': dataTour }: ChipRowProps) {
  return (
    <div
      role="group"
      aria-label={label}
      data-tour={dataTour}
      className={cn('flex gap-2', wrap ? 'flex-wrap' : 'no-scrollbar -mx-4 overflow-x-auto px-4', className)}
    >
      {children}
    </div>
  );
}

export interface FilterChip<T extends string> {
  id: T;
  label: ReactNode;
  count?: number;
  icon?: LucideIcon;
  dot?: string;
}

/** `ChipRow` for the usual case: a list of filters with exactly one chosen. */
export function FilterChips<T extends string>({
  chips,
  value,
  onChange,
  ...row
}: Omit<ChipRowProps, 'children'> & {
  chips: readonly FilterChip<T>[];
  value: T;
  onChange: (id: T) => void;
}) {
  return (
    <ChipRow {...row}>
      {chips.map(({ id, label, ...chip }) => (
        <Chip key={id} active={id === value} onClick={() => onChange(id)} {...chip}>
          {label}
        </Chip>
      ))}
    </ChipRow>
  );
}
