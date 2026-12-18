import { Suspense, useLayoutEffect, useRef, type ReactNode } from 'react';
import {
  AnimatePresence,
  MotionConfig,
  motion,
  type HTMLMotionProps,
  type Transition,
  type Variants,
} from 'framer-motion';
import { useLocation, useOutlet, useNavigationType } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { RouteFallback } from '@/components/route-fallback';
import { ScreenErrorBoundary } from '@/components/error-boundary';
import { beginPageTransition, endPageTransition } from '@/lib/page-transition';

/* ------------------------------------------------------------------ */
/* Motion tokens — the same rules as the "Ruch" section in globals.css */
/*   1. never linear: ease-out (fast start, soft stop)                 */
/*   2. lists stagger STAGGER apart instead of landing at once         */
/*   3. buttons press to 0.96 and spring back (springPress)            */
/*   4. short: 200–300 ms                                              */
/* ------------------------------------------------------------------ */

/** Same curve as CSS `--ease-out` / Tailwind `ease-out`. */
export const EASE_OUT = [0.22, 1, 0.36, 1] as const;

/** Seconds. fast: hover, press, colour; base: entrances; slow: sheets, bars. */
export const DURATION = { fast: 0.2, base: 0.25, slow: 0.3 } as const;

/** Delay between consecutive list items, in seconds (CSS `--motion-stagger`). */
export const STAGGER = 0.04;

/** Default tween for anything that does not ask for its own transition. */
export const easeOut: Transition = { duration: DURATION.base, ease: EASE_OUT };

/** Release of a press: a short spring with a little overshoot, settled in 300 ms. */
export const springPress: Transition = { type: 'spring', duration: DURATION.slow, bounce: 0.4 };

/** Movement springs (layout, enter): no overshoot, settled within 300 ms. */
export const springSnappy: Transition = { type: 'spring', duration: DURATION.slow, bounce: 0.15 };

/** Scale a button is pressed down to. */
export const PRESS_SCALE = 0.96;

/**
 * App-wide defaults for framer-motion: any motion element without its own
 * transition gets 250 ms ease-out, and reduced-motion is honoured.
 */
export function AppMotionConfig({ children }: { children: ReactNode }) {
  return (
    <MotionConfig transition={easeOut} reducedMotion="user">
      {children}
    </MotionConfig>
  );
}

/* ------------------------------------------------------------------ */
/* Navigation direction detection                                      */
/* ------------------------------------------------------------------ */

/**
 * Returns the perceived navigation direction for the current route change.
 * POP (browser back/forward, refresh) is treated as "back"; PUSH/REPLACE are
 * treated as "forward". Combined with AnimatePresence initial={false}, this
 * produces a native mobile stack slide without edge-cases on first mount.
 */
export function useNavigationDirection(): 'forward' | 'back' {
  const type = useNavigationType();
  return type === 'POP' ? 'back' : 'forward';
}

/* ------------------------------------------------------------------ */
/* Page transitions                                                    */
/* ------------------------------------------------------------------ */

const pageTransition: Transition = {
  duration: DURATION.fast,
  ease: EASE_OUT,
};

const pageExitTransition: Transition = {
  duration: DURATION.fast,
  ease: EASE_OUT,
};

/** Lightweight crossfade — opacity only, fully GPU-composited. */
export const pageVariantsPush: Variants = {
  initial: { opacity: 0 },
  animate: {
    opacity: 1,
    transition: pageTransition,
  },
  exit: {
    opacity: 0,
    transition: pageExitTransition,
  },
};

/** Same symmetric effect for back navigation. */
export const pageVariantsPop: Variants = pageVariantsPush;

/**
 * Drop-in replacement for react-router's <Outlet /> that animates
 * transitions between routes using mobile native push/pop directions.
 *
 * Place inside a relatively positioned container with overflow hidden
 * for the smoothest stack-like behaviour.
 */
export function AnimatedOutlet({ className }: { className?: string }) {
  const location = useLocation();
  const outlet = useOutlet();
  const direction = useNavigationDirection();
  const variants = direction === 'back' ? pageVariantsPop : pageVariantsPush;

  // Freeze data-hook output for the whole exit+enter animation so async
  // responses landing mid-slide don't reflow the moving screens. Unfrozen
  // when the enter animation completes (or by the store's safety timeout).
  const prevPathRef = useRef(location.pathname);
  useLayoutEffect(() => {
    if (prevPathRef.current !== location.pathname) {
      prevPathRef.current = location.pathname;
      beginPageTransition();
    }
  }, [location.pathname]);

  return (
    <AnimatePresence mode="sync" initial={false}>
      <motion.div
        key={location.pathname}
        variants={variants}
        initial="initial"
        animate="animate"
        exit="exit"
        onAnimationComplete={(definition) => {
          if (definition === 'animate') endPageTransition();
        }}
        style={{ willChange: 'opacity' }}
        className={cn('min-h-full', className)}
      >
        {/* Lazily-loaded page chunks suspend here, so the nav/header/bottom-nav
            shell stays mounted and only the content area shows the spinner. */}
        <ScreenErrorBoundary>
          <Suspense fallback={<RouteFallback />}>{outlet}</Suspense>
        </ScreenErrorBoundary>
      </motion.div>
    </AnimatePresence>
  );
}

/**
 * Wrapper for standalone pages (login/register/onboarding) to get a consistent
 * forward entrance animation.
 */
export function PageTransition({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      variants={pageVariantsPush}
      initial="initial"
      animate="animate"
      className={className}
    >
      {children}
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/* List item enter/exit (use inside <AnimatePresence>)                 */
/* ------------------------------------------------------------------ */

/** Stagger delay for the item at `index` (capped so long lists never wait). */
function itemDelay(index: unknown): number {
  return typeof index === 'number' ? Math.min(index, 10) * STAGGER : 0;
}

/**
 * Spread onto a motion element rendered inside <AnimatePresence> to get
 * a smooth add/remove animation (fade + collapse). Pass `custom={index}` and
 * leave AnimatePresence's `initial` on to have the list enter as a wave.
 *
 * <AnimatePresence>
 *   {items.map((item, index) => (
 *     <motion.div key={item.id} custom={index} {...listItemMotion}>...</motion.div>
 *   ))}
 * </AnimatePresence>
 */
export const listItemMotion: HTMLMotionProps<'div'> = {
  layout: true,
  initial: 'initial',
  animate: 'animate',
  exit: 'exit',
  variants: {
    initial: { opacity: 0, y: 16, scale: 0.97 },
    animate: (index?: number) => ({
      opacity: 1,
      y: 0,
      scale: 1,
      transition: {
        ...springSnappy,
        delay: itemDelay(index),
        opacity: { duration: DURATION.fast, ease: EASE_OUT, delay: itemDelay(index) },
      },
    }),
    exit: {
      opacity: 0,
      x: -40,
      transition: { duration: DURATION.fast, ease: EASE_OUT },
    },
  },
};

/** Pre-wrapped list item for convenience. */
export function AnimatedListItem({
  children,
  className,
  ...props
}: HTMLMotionProps<'div'>) {
  return (
    <motion.div
      {...listItemMotion}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
}

/** Simpler variant for grid cards where height-collapse looks odd. Same `custom={index}` stagger. */
export const cardItemMotion: HTMLMotionProps<'div'> = {
  layout: true,
  initial: 'initial',
  animate: 'animate',
  exit: 'exit',
  variants: {
    initial: { opacity: 0, y: 20, scale: 0.94 },
    animate: (index?: number) => ({
      opacity: 1,
      y: 0,
      scale: 1,
      transition: { ...springSnappy, delay: itemDelay(index) },
    }),
    exit: {
      opacity: 0,
      scale: 0.9,
      transition: { duration: DURATION.fast, ease: EASE_OUT },
    },
  },
};

/** Pre-wrapped card item for convenience. */
export function AnimatedCard({
  children,
  className,
  ...props
}: HTMLMotionProps<'div'>) {
  return (
    <motion.div
      {...cardItemMotion}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
}

/**
 * For <TableRow> elements. Height-collapse breaks table layout, so we
 * only animate opacity + a small vertical nudge. Spread onto a
 * <motion.tr> rendered inside <AnimatePresence> (with <motion.tr> as the row).
 */
export const tableRowMotion: HTMLMotionProps<'tr'> = {
  layout: true,
  initial: { opacity: 0, y: -6 },
  animate: { opacity: 1, y: 0, transition: easeOut },
  exit: { opacity: 0, y: 6, transition: { duration: DURATION.fast, ease: EASE_OUT } },
  style: { display: 'table-row' as const },
};

/* ------------------------------------------------------------------ */
/* Staggered entrance for static lists/sections                        */
/* ------------------------------------------------------------------ */

/**
 * <motion.ul variants={staggerContainer} initial="initial" animate="animate">
 *   {items.map(i => <motion.li key={i.id} variants={staggerItem} />)}
 * </motion.ul>
 */
export const staggerContainer: Variants = {
  animate: {
    transition: { staggerChildren: STAGGER },
  },
};

export const staggerItem: Variants = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: easeOut },
};

/**
 * Per-item stagger for lists that are not wrapped in a variants container
 * (e.g. inside <AnimatePresence>): spread onto each item with its index.
 */
export function staggerDelay(index: number): Transition {
  return { ...easeOut, delay: Math.min(index, 10) * STAGGER };
}

/* ------------------------------------------------------------------ */
/* Micro-interactions                                                  */
/* ------------------------------------------------------------------ */

/** A subtle press wrapper that scales down on tap/click. */
export function Pressable({
  children,
  className,
  scale = PRESS_SCALE,
  ...props
}: HTMLMotionProps<'div'> & { scale?: number }) {
  return (
    <motion.div
      whileTap={{ scale, transition: { duration: DURATION.fast, ease: EASE_OUT } }}
      transition={springPress}
      className={className}
      {...props}
    >
      {children}
    </motion.div>
  );
}

/** Shorthand for a button-like press div. */
export function PressableButton({
  children,
  className,
  ...props
}: HTMLMotionProps<'button'>) {
  return (
    <motion.button
      whileTap={{ scale: PRESS_SCALE, transition: { duration: DURATION.fast, ease: EASE_OUT } }}
      transition={springPress}
      className={className}
      {...props}
    >
      {children}
    </motion.button>
  );
}

export { AnimatePresence, motion };
