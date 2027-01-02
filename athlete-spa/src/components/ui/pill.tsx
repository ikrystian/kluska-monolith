import type { ReactNode } from 'react';
import { ArrowUpRight, ChevronRight, ZoomIn } from '@/components/icons';
import { cn } from '@/lib/utils';

/** Read-only fact in a rounded tag (level, count, deadline). A tappable one is a `Chip`. */
export function Pill({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-xs font-bold tabular-nums', className)}>
      {children}
    </span>
  );
}

/*
 * Marks of tappable content. Whatever opens something but does not look like a
 * button carries one of these three, so it never passes for plain text:
 *  - `RowChevron`: a row, a list item or a name that opens something,
 *  - `TileArrow`: a tile or a cover,
 *  - `ZoomMark`: a photo that opens full size.
 */

/** The arrow at the end of a row that opens something. */
export function RowChevron({ className }: { className?: string }) {
  return <ChevronRight aria-hidden className={cn('h-4 w-4 shrink-0 text-muted-foreground/60', className)} />;
}

/** The arrow in the corner of a tile that opens something; `onPhoto` puts it on a dark disc, readable on any picture. */
export function TileArrow({ onPhoto, className }: { onPhoto?: boolean; className?: string }) {
  if (!onPhoto) return <ArrowUpRight aria-hidden className={cn('h-4 w-4 shrink-0 opacity-70', className)} />;
  return (
    <span
      aria-hidden
      className={cn('pointer-events-none grid h-7 w-7 shrink-0 place-items-center rounded-full bg-black/50 text-white backdrop-blur-sm', className)}
    >
      <ArrowUpRight className="h-4 w-4" />
    </span>
  );
}

/** The magnifier in the corner of a photo that opens full size. The parent must be positioned. */
export function ZoomMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'pointer-events-none absolute bottom-1.5 right-1.5 grid h-7 w-7 place-items-center rounded-full bg-black/50 text-white backdrop-blur-sm [&>svg]:h-1/2 [&>svg]:w-1/2',
        className
      )}
    >
      <ZoomIn />
    </span>
  );
}
