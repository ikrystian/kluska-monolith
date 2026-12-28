import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface SegmentOption<T extends string | number> {
  value: T;
  label: ReactNode;
  icon?: LucideIcon;
  /** Colour of the discipline or category, shown as a dot before the label. */
  dot?: string;
  count?: number;
  /** Needed when the segment shows only an icon. */
  ariaLabel?: string;
  disabled?: boolean;
}

interface SegmentedControlProps<T extends string | number> {
  options: readonly SegmentOption<T>[];
  value: T | null | undefined;
  onChange: (value: T) => void;
  /** What is being switched, for screen readers. */
  label: string;
  /** `sm` next to a heading, `md` on its own line. */
  size?: 'sm' | 'md';
  /** Segments share the full width; on by default for `md`. */
  fill?: boolean;
  className?: string;
  'data-tour'?: string;
}

const FRAME = 'segmented flex rounded-md border border-border p-0.5';
const SEGMENT = 'press flex min-w-0 items-center justify-center gap-1.5 whitespace-nowrap font-semibold text-muted-foreground disabled:opacity-40';
const SEGMENT_SIZE = { sm: 'h-8 px-2.5 text-xs', md: 'h-10 px-3 text-[13px]' };

/** The same look for a switch made of links; mark the current one with `aria-current="page"`. */
export const segmentedLinks = { frame: FRAME, item: cn(SEGMENT, SEGMENT_SIZE.md, 'flex-1') };

/**
 * Switch between a few equal views or values (Tydzień / Miesiąc / Rok, theme,
 * units). The frame and the filled segment come from `.segmented` in
 * globals.css. For filters that can grow or scroll use `FilterChips`; for the
 * main parts of a screen use `Tabs`.
 */
export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  label,
  size = 'md',
  fill = size === 'md',
  className,
  'data-tour': dataTour,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      data-tour={dataTour}
      className={cn(FRAME, fill ? 'w-full' : 'w-fit shrink-0', className)}
    >
      {options.map(({ value: option, label: text, icon: Icon, dot, count, ariaLabel, disabled }) => (
        <button
          key={String(option)}
          type="button"
          aria-pressed={option === value}
          aria-label={ariaLabel}
          disabled={disabled}
          onClick={() => onChange(option)}
          className={cn(SEGMENT, SEGMENT_SIZE[size], fill && 'flex-1')}
        >
          {dot && <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: dot }} />}
          {Icon && <Icon className={cn('shrink-0', size === 'md' ? 'h-4 w-4' : 'h-3.5 w-3.5')} />}
          {text}
          {count !== undefined && <span className="text-[11px] tabular-nums opacity-70">{count}</span>}
        </button>
      ))}
    </div>
  );
}
