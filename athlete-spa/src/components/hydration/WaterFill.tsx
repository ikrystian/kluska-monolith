import { cn } from '@/lib/utils';

/** Two identical waves side by side, so sliding by half the width loops without a seam. */
const WAVE = 'M0 6 C 25 0 25 0 50 6 S 75 12 100 6 S 125 0 150 6 S 175 12 200 6 V 14 H 0 Z';

/**
 * Water standing in its (relative, clipped) parent up to `level` (0–1). Kept
 * faint enough for text over it to read the same above and below the surface.
 */
export function WaterFill({ level, className }: { level: number; className?: string }) {
  const height = Math.min(1, Math.max(0, level)) * 100;
  return (
    <div
      aria-hidden
      className={cn('water-fill pointer-events-none absolute inset-x-0 bottom-0 transition-[height,opacity] duration-700 ease-out', height === 0 && 'opacity-0', className)}
      style={{ height: `${height}%` }}
    >
      <svg viewBox="0 0 200 12" preserveAspectRatio="none" className="water-wave absolute bottom-full left-0 h-3 w-[200%]">
        <path d={WAVE} />
      </svg>
    </div>
  );
}
