import type { ReactNode } from 'react';
import { sectionTitleClass } from '@/components/ui/section';
import { cn } from '@/lib/utils';

/**
 * Pieces shared by the menu directory and the app search, so a destination
 * looks the same in both.
 *
 * Cells of one card sit on the border colour with a 1px gap, which draws even
 * hairlines between them in both directions without per-cell border logic.
 */
export const CARD = 'overflow-hidden border-t border-border';
export const CELL = 'border-b border-border bg-background transition-colors active:bg-secondary';
export const ICON = 'h-5 w-5 shrink-0 text-muted-foreground';

/** Section heading in the header's condensed face, so groups read as landmarks while scrolling. */
export function SectionTitle({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <h2 id={id} className={cn(sectionTitleClass, 'mb-3')}>
      {children}
    </h2>
  );
}
