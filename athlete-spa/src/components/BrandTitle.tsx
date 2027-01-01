import { useEffect, useMemo, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import logoMark from '@/assets/logo-mark.webp';
import { cn } from '@/lib/utils';

/** How long the title rests before it dissolves into the logo. */
const TEXT_HOLD_MS = 8000;
/** How long the logo stays once it has fully appeared. */
const LOGO_HOLD_MS = 3000;
const LETTER_STAGGER_MS = 55;
/** Long titles stagger faster, so none takes much longer than the wordmark. */
const MAX_STAGGER_TOTAL_MS = 700;
const LETTER_MS = 220;
const LOGO_MS = 400;

/** Splits by visible character, so emoji in user-given names stay whole. */
function splitLetters(text: string): string[] {
  if (typeof Intl === 'undefined' || !('Segmenter' in Intl)) return [...text];
  return Array.from(new Intl.Segmenter().segment(text), part => part.segment);
}

/**
 * The size follows the width of the nearest `@container`, so a long name gets
 * smaller type instead of losing its end.
 *
 * The "#title" of a screen, which periodically vanishes letter by letter from the end,
 * gives way to the logo for a few seconds, then types itself back in.
 */
export function BrandTitle({ text }: { text: string }) {
  const reduceMotion = useReducedMotion();
  const [logoPhase, setLogoPhase] = useState(false);
  const showLogo = logoPhase && !reduceMotion;

  const letters = useMemo(() => ['#', ...splitLetters(text)], [text]);
  const staggerMs = Math.min(LETTER_STAGGER_MS, MAX_STAGGER_TOTAL_MS / Math.max(1, letters.length - 1));
  const lettersMs = (letters.length - 1) * staggerMs + LETTER_MS;

  useEffect(() => {
    if (reduceMotion) return;
    // Each phase lasts its own transitions (one side leaves, then the other enters) plus the hold.
    const hold = logoPhase ? lettersMs + LOGO_MS + LOGO_HOLD_MS : LOGO_MS + lettersMs + TEXT_HOLD_MS;
    const timer = window.setTimeout(() => setLogoPhase(phase => !phase), hold);
    return () => window.clearTimeout(timer);
  }, [logoPhase, reduceMotion, lettersMs]);

  return (
    <span
      className="font-poster relative inline-flex min-w-0 items-center"
      style={{ fontSize: `clamp(1.125rem, calc(100cqw / ${(letters.length * 0.56).toFixed(2)}), 1.875rem)` }}
    >
      <span className="sr-only">#{text}</span>
      {/* The ellipsis of a cut title takes this element's color, so it leaves and returns with the letters. */}
      <span
        aria-hidden
        className={cn('-my-[0.2em] truncate py-[0.2em] transition-colors', showLogo && 'text-transparent')}
        style={{ transitionDuration: `${LETTER_MS}ms`, transitionDelay: showLogo ? '0ms' : `${LOGO_MS + lettersMs - LETTER_MS}ms` }}
      >
        {letters.map((letter, i) => (
          <span
            key={i}
            className={cn(
              'inline-block whitespace-pre transition-[opacity,translate,scale] ease-out',
              i === 0 ? 'mr-0.5 text-primary' : 'text-foreground',
              showLogo && 'translate-y-1 scale-75 opacity-0'
            )}
            style={{
              transitionDuration: `${LETTER_MS}ms`,
              // Out: last letter first. In: first letter first, after the logo has left.
              transitionDelay: `${showLogo ? (letters.length - 1 - i) * staggerMs : LOGO_MS + i * staggerMs}ms`,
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
          'pointer-events-none absolute left-0 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-lg bg-neutral-900 p-0.5 transition-[opacity,scale] ease-out dark:bg-transparent dark:p-0',
          showLogo ? 'scale-100 opacity-100' : 'scale-50 opacity-0'
        )}
        style={{ transitionDuration: `${LOGO_MS}ms`, transitionDelay: showLogo ? `${lettersMs}ms` : '0ms' }}
      >
        <img src={logoMark} alt="" className="h-full w-full object-contain" decoding="async" />
      </span>
    </span>
  );
}
