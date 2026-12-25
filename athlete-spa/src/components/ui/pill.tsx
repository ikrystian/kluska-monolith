import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Read-only fact in a rounded tag (level, count, deadline). A tappable one is a `Chip`. */
export function Pill({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-xs font-bold tabular-nums', className)}>
      {children}
    </span>
  );
}

/** The arrow at the end of a row that opens something. */
export function RowChevron({ className }: { className?: string }) {
  return <ChevronRight aria-hidden className={cn('h-4 w-4 shrink-0 text-muted-foreground/60', className)} />;
}
