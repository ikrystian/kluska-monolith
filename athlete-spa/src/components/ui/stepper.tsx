import type { ReactNode } from 'react';
import { Minus, Plus } from '@/components/icons';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';

interface StepperProps {
  value: number;
  onChange: (value: number) => void;
  /** What is being counted, for screen readers. */
  label: string;
  min?: number;
  max?: number;
  step?: number;
  format?: (value: number) => string;
  disabled?: boolean;
  /** `lg` when the number is the main thing on the sheet. */
  size?: 'md' | 'lg';
  /** The number itself, when it can also be typed in. */
  children?: ReactNode;
  className?: string;
}

/** − value + for small numbers that are quicker to tap than to type. */
export function Stepper({ value, onChange, label, min = 0, max = 999, step = 1, format = String, disabled, size = 'md', children, className }: StepperProps) {
  // Whole steps, so a value off the grid (a pace of 5:03) lands on it with the first tap, and
  // steps like 0.1 don't pile up binary leftovers.
  const steps = Math.round((value / step) * 1e6) / 1e6;
  const set = (next: number) => onChange(Math.min(max, Math.max(min, Math.round(next * step * 1000) / 1000)));
  const button = 'grid h-11 w-11 shrink-0 place-items-center rounded-md border border-border press active:bg-secondary disabled:opacity-50';
  return (
    <div className={cn('flex items-center gap-1', className)} role="group" aria-label={label}>
      <button type="button" aria-label={t('Mniej')} disabled={disabled || value <= min} onClick={() => set(Math.ceil(steps) - 1)} className={button}>
        <Minus className="h-4 w-4" />
      </button>
      {children ?? (
        <span aria-live="polite" className={cn('num min-w-12 flex-1 text-center', size === 'lg' ? 'text-[3.5rem]' : 'text-[1.75rem]')}>
          {format(value)}
        </span>
      )}
      <button type="button" aria-label={t('Więcej')} disabled={disabled || value >= max} onClick={() => set(Math.floor(steps) + 1)} className={button}>
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}
