import type { ReactNode } from 'react';
import { IconTile } from '@/components/ui/icon-tile';
import { sectionTitleClass } from '@/components/ui/section';
import { navLeafColor, type NavLeaf } from '@/lib/athlete-nav';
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

/** `IconTile` of a destination, in the colour of the screen behind it. */
export function LeafIcon({ leaf }: { leaf: NavLeaf }) {
  return <IconTile icon={leaf.icon} color={navLeafColor(leaf)} />;
}

/** Section heading in the header's condensed face, so groups read as landmarks while scrolling. */
export function SectionTitle({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <h2 id={id} className={cn(sectionTitleClass, 'mb-3')}>
      {children}
    </h2>
  );
}
