import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

const SIZE = 224;
const STROKE = 8;
const RADIUS = (SIZE - STROKE) / 2;
const LENGTH = 2 * Math.PI * RADIUS;

/** The break between sets, in strength training, push-ups and intervals alike: a ring that empties around the clock. */
export function RestRing({ progress, closing, children, className }: { /** Share of the break that has passed, 0–1. */ progress: number; /** Last seconds or already over: the ring takes the action colour. */ closing?: boolean; children: ReactNode; className?: string }) {
  const left = 1 - Math.min(1, Math.max(0, progress));
  return (
    <div className={cn('relative grid aspect-square w-56 max-w-full place-items-center', className)}>
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="absolute inset-0 h-full w-full -rotate-90" aria-hidden>
        <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} fill="none" strokeWidth={STROKE} className="stroke-foreground/10" />
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          strokeWidth={STROKE}
          strokeDasharray={LENGTH}
          strokeDashoffset={LENGTH * (1 - left)}
          className={cn('transition-[stroke-dashoffset,stroke] duration-1000 ease-linear', closing ? 'stroke-primary' : 'stroke-foreground')}
        />
      </svg>
      <div className="relative text-center">{children}</div>
    </div>
  );
}
