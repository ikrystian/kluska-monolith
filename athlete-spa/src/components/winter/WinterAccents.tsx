import { cn } from '@/lib/utils';

/**
 * Purely decorative winter SVG accents rendered while the admin snow setting is on.
 * Every element uses `aria-hidden` and `pointer-events-none` so navigation, layout,
 * and screen readers remain unaffected.
 */

/** Six-point crystalline snowflake watermark; inherits colour from `currentColor`. */
export function SnowflakeMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden className={cn('pointer-events-none', className)}>
      <g stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        {[0, 60, 120, 180, 240, 300].map(angle => (
          <g key={angle} transform={`rotate(${angle} 32 32)`}>
            <line x1="32" y1="32" x2="32" y2="6" />
            <polyline points="26,15 32,20 38,15" />
            <polyline points="27.5,9.5 32,13.5 36.5,9.5" />
          </g>
        ))}
        <polygon points="32,25 38,28.5 38,35.5 32,39 26,35.5 26,28.5" strokeWidth="1.8" />
      </g>
    </svg>
  );
}

/** Tiny four-point frost glint. */
export function FrostSparkle({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={cn('pointer-events-none', className)}>
      <path d="M12 1.5 14.3 9.7 22.5 12 14.3 14.3 12 22.5 9.7 14.3 1.5 12 9.7 9.7Z" />
    </svg>
  );
}

/** Subtle arctic frost radial mist at the top of the athlete viewport. */
export function WinterAmbientGlow() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 top-0 z-0 h-60 bg-[radial-gradient(ellipse_85%_65%_at_50%_-10%,rgba(56,189,248,0.16),transparent_72%)] dark:bg-[radial-gradient(ellipse_85%_65%_at_50%_-10%,rgba(125,211,252,0.12),transparent_72%)]"
    />
  );
}

/**
 * Delicate snow-drape and icicles hanging along the bottom edge of the top header.
 * Kept short (~10px) and translucent so scrolling content stays legible underneath.
 */
export function HeaderFrostGarland({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 360 12"
      preserveAspectRatio="none"
      aria-hidden
      className={cn('pointer-events-none block h-[10px] w-full', className)}
    >
      <path
        d="M0 0 H360 V2.2 C345 4.2 336 2 325 3.6 C318 4.6 315 10.5 312 10.5 C309 10.5 307 4.4 298 3.2 C282 1.4 268 4.8 252 3.2 C244 2.4 241 8.8 238.5 8.8 C236 8.8 233 3.4 222 2.8 C202 1.8 186 5.2 168 3.2 C160 2.4 157 9.6 154.5 9.6 C152 9.6 149 3.6 138 2.8 C118 1.6 98 4.6 78 3.2 C70 2.6 67.5 10.8 65 10.8 C62.5 10.8 60 3.8 50 3.2 C34 2.2 16 4.4 0 2.2 Z"
        className="fill-sky-100/80 stroke-sky-400/45 dark:fill-sky-200/20 dark:stroke-sky-200/35"
        strokeWidth="0.7"
      />
    </svg>
  );
}

/**
 * Gentle snowdrift rim resting along the top border of the bottom navigation bar,
 * dipping cleanly around the center Quick Add button.
 */
export function NavSnowTrim({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 420 10"
      preserveAspectRatio="none"
      aria-hidden
      className={cn('pointer-events-none block h-[8px] w-full', className)}
    >
      <path
        d="M0 10 V5.5 Q32 1.5 68 4.5 T136 5 Q154 5 166 7.5 H254 Q266 5 284 5 T352 4.5 Q388 1.5 420 5.5 V10 Z"
        className="fill-white/90 stroke-sky-300/60 dark:fill-sky-100/25 dark:stroke-sky-200/35"
        strokeWidth="0.8"
      />
    </svg>
  );
}

/** Curved snow cap resting along the top arc of the circular Quick Add `+` button. */
export function QuickAddSnowCap({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 56 24"
      fill="none"
      aria-hidden
      className={cn('pointer-events-none', className)}
    >
      <path
        d="M7 18 C11 7.5 19.5 3.5 28 3.5 C36.5 3.5 45 7.5 49 18 C45 14.5 40.5 16.5 36.5 14.2 C32.5 12 29.5 15.5 24.5 14 C19.5 12.5 14.5 16.5 11.5 15 C9.5 14 8 16 7 18 Z"
        className="fill-white stroke-sky-300/75 dark:fill-sky-50 dark:stroke-sky-200/60"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="M44 5 L45 7.6 L47.6 8.6 L45 9.6 L44 12.2 L43 9.6 L40.4 8.6 L43 7.6 Z"
        className="fill-sky-200 dark:fill-sky-100"
      />
    </svg>
  );
}

/** Soft icy top edge shimmer for hero cards and widgets. */
export function CardFrostHighlight({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-sky-300/75 to-transparent dark:via-sky-200/55',
        className
      )}
    />
  );
}

/** Small snow puff clinging to the upper corner of a card. */
export function CardCornerSnow({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 72 18" fill="none" aria-hidden className={cn('pointer-events-none', className)}>
      <path
        d="M0 0 H68 C61 5 54 3.5 47 7.5 C40 11.5 33 6.5 25 10.5 C17 14.5 9 9.5 0 15 Z"
        className="fill-white/85 stroke-sky-300/55 dark:fill-sky-100/20 dark:stroke-sky-200/35"
        strokeWidth="0.9"
      />
    </svg>
  );
}

/** Knit winter beanie perched playfully on the athlete's profile avatar. */
export function AvatarWinterBeanie({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 46" fill="none" aria-hidden className={cn('pointer-events-none drop-shadow-sm', className)}>
      {/* Pom-pom */}
      <circle cx="32" cy="8.5" r="6.5" className="fill-white stroke-sky-300/70 dark:fill-sky-50 dark:stroke-sky-200/50" strokeWidth="1.2" />
      {/* Crown of beanie */}
      <path
        d="M12 31 C13 17 21 11 32 11 C43 11 51 17 52 31 Z"
        fill="#0284c7"
        stroke="#0369a1"
        strokeWidth="1.2"
      />
      {/* Subtle knit ribs */}
      <path
        d="M22 14 C19.5 19.5 18.5 25 18.5 30 M32 11.5 V30 M42 14 C44.5 19.5 45.5 25 45.5 30"
        stroke="#7dd3fc"
        strokeOpacity="0.45"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      {/* Folded white cuff */}
      <rect
        x="9"
        y="28"
        width="46"
        height="11"
        rx="5.5"
        className="fill-white stroke-sky-300/75 dark:fill-sky-50 dark:stroke-sky-200/55"
        strokeWidth="1.2"
      />
      {/* Cuff texture ticks */}
      <path
        d="M17 30.5 V36.5 M24.5 30.5 V36.5 M32 30.5 V36.5 M39.5 30.5 V36.5 M47 30.5 V36.5"
        stroke="#93c5fd"
        strokeOpacity="0.55"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </svg>
  );
}
