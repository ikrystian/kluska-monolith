import type { SegmentKind } from '@/lib/intervals/timeline';

/** Fill of a segment in the strips: work in the action colour, rest in the result colour, the rest neutral. */
export const SEGMENT_FILL: Record<SegmentKind, string> = {
  prepare: 'bg-muted-foreground/30',
  warmup: 'bg-muted-foreground/40',
  work: 'bg-primary',
  rest: 'bg-volt',
  setRest: 'bg-muted-foreground/25',
  cooldown: 'bg-muted-foreground/40',
};
