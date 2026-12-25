import { useEffect, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import logoMark from '@/assets/logo-mark.webp';
import { cn } from '@/lib/utils';

/** How long the wordmark rests before it dissolves into the logo. */
const TEXT_HOLD_MS = 8000;
/** How long the logo stays once it has fully appeared. */
const LOGO_HOLD_MS = 3000;
const LETTER_STAGGER_MS = 55;
const LETTER_MS = 220;
const LOGO_MS = 400;

/**
 * "#leniwakluska" that periodically vanishes letter by letter from the end,
 * gives way to the logo for a few seconds, then types itself back in.
 */
export function BrandTitle({ text }: { text: string }) {
  const reduceMotion = useReducedMotion();
  const [logoPhase, setLogoPhase] = useState(false);
  const showLogo = logoPhase && !reduceMotion;

  const letters = ['#', ...text];
  const lettersMs = (letters.length - 1) * LETTER_STAGGER_MS + LETTER_MS;

  useEffect(() => {
    if (reduceMotion) return;
    // Each phase lasts its own transitions (one side leaves, then the other enters) plus the hold.
    const hold = logoPhase ? lettersMs + LOGO_MS + LOGO_HOLD_MS : LOGO_MS + lettersMs + TEXT_HOLD_MS;
    const timer = window.setTimeout(() => setLogoPhase(phase => !phase), hold);
    return () => window.clearTimeout(timer);
  }, [logoPhase, reduceMotion, lettersMs]);

  return (
    <span className="relative inline-flex min-w-0 items-center">
      <span className="sr-only">#{text}</span>
      <span aria-hidden className="truncate">
        {letters.map((letter, i) => (
          <span
            key={i}
            className={cn(
              'inline-block transition-[opacity,translate,scale] ease-out',
              i === 0 && 'mr-0.5 text-primary',
              showLogo && 'translate-y-1 scale-75 opacity-0'
            )}
            style={{
              transitionDuration: `${LETTER_MS}ms`,
              // Out: last letter first. In: first letter first, after the logo has left.
              transitionDelay: `${showLogo ? (letters.length - 1 - i) * LETTER_STAGGER_MS : LOGO_MS + i * LETTER_STAGGER_MS}ms`,
            }}
          >
            {letter}
          </span>
        ))}
      </span>
      {/* The mark is half cream, so on the light theme it needs the launcher icon's dark tile. */}
      <span
        aria-hidden
        className={cn(
          'pointer-events-none absolute left-0 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-lg bg-[#202329] p-0.5 transition-[opacity,scale] ease-out dark:bg-transparent dark:p-0',
          showLogo ? 'scale-100 opacity-100' : 'scale-50 opacity-0'
        )}
        style={{ transitionDuration: `${LOGO_MS}ms`, transitionDelay: showLogo ? `${lettersMs}ms` : '0ms' }}
      >
        <img src={logoMark} alt="" className="h-full w-full object-contain" decoding="async" />
      </span>
    </span>
  );
}
