import type { ComponentType, ReactNode } from 'react';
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

/** Icon on a tile tinted with its colour, the same size in every row. */
export function IconTile({ icon: Icon, color }: { icon: ComponentType<{ className?: string }>; color: string }) {
  return (
    <span
      aria-hidden
      className="grid h-8 w-8 shrink-0 place-items-center rounded-lg"
      style={{ color, backgroundColor: `color-mix(in srgb, ${color} 16%, transparent)` }}
    >
      <Icon className="h-[18px] w-[18px]" />
    </span>
  );
}

/** `IconTile` of a destination, in the colour of the screen behind it. */
export function LeafIcon({ leaf }: { leaf: NavLeaf }) {
  return <IconTile icon={leaf.icon} color={navLeafColor(leaf)} />;
}

/** Section heading in the header's condensed face, so groups read as landmarks while scrolling; `color` puts the group's bar before it. */
export function SectionTitle({ id, color, children }: { id?: string; color?: string; children: ReactNode }) {
  return (
    <h2 id={id} className={cn(sectionTitleClass, 'mb-3 flex items-center gap-2')}>
      {color && <span aria-hidden className="h-[1.125rem] w-1 shrink-0 rounded-full" style={{ backgroundColor: color }} />}
      {children}
    </h2>
  );
}
