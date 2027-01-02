import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface PeriodNavProps {
  /** The shown week, month or range. */
  children: ReactNode;
  onPrevious: () => void;
  onNext: () => void;
  previousLabel: string;
  nextLabel: string;
  previousDisabled?: boolean;
  nextDisabled?: boolean;
  className?: string;
}

/** ‹ Period › — moves a screen or a card between weeks and months. */
export function PeriodNav({ children, onPrevious, onNext, previousLabel, nextLabel, previousDisabled, nextDisabled, className }: PeriodNavProps) {
  return (
    <div className={cn('flex items-center justify-between gap-1', className)}>
      <Button type="button" variant="ghost" size="icon" className="-ml-2 text-muted-foreground" aria-label={previousLabel} disabled={previousDisabled} onClick={onPrevious}>
        <ChevronLeft className="!size-5" />
      </Button>
      <h2 className="min-w-0 flex-1 truncate text-center font-display text-[1.375rem] font-extrabold uppercase leading-none" aria-live="polite">
        {children}
      </h2>
      <Button type="button" variant="ghost" size="icon" className="-mr-2 text-muted-foreground" aria-label={nextLabel} disabled={nextDisabled} onClick={onNext}>
        <ChevronRight className="!size-5" />
      </Button>
    </div>
  );
}
