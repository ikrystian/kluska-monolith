import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion, useIsPresent, useReducedMotion, type Variants } from 'framer-motion';
import { CircleX, Search, X } from 'lucide-react';
import { DURATION, EASE_OUT } from '@/components/motion';
import { EmptyState } from '@/components/ui/section';
import { RowChevron } from '@/components/ui/pill';
import { useUserProfile } from '@/contexts/UserProfileContext';
import { SCREEN_BACK_EVENT } from '@/hooks/useAndroidBackButton';
import { useRecentRoutes } from '@/hooks/useRecentRoutes';
import { findNavGroup, isLeafVisible, navLeavesForRole, searchNavLeaves, type NavLeaf } from '@/lib/athlete-nav';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { plural, t } from '@/i18n';
import { CARD, CELL, ICON, SectionTitle } from './menu-ui';

const SEARCH_HINTS = [t('trening'), t('waga'), t('makro'), t('czat'), t('kalendarz'), 'strava', t('powiadomienia'), t('motyw')];

/**
 * State of the search over every screen and setting. Lives in the header, which
 * draws `AppSearchBar` over itself and `AppSearchPanel` over the screen below.
 */
export function useAppSearch() {
  const location = useLocation();
  const { userProfile } = useUserProfile();
  const recentRoutes = useRecentRoutes();
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);

  const role = userProfile?.role;
  const hasTrainer = Boolean(userProfile?.trainerId);

  const open = useCallback(() => setSearching(true), []);
  const close = useCallback(() => {
    setQuery('');
    setSearching(false);
  }, []);

  // Going anywhere ends the search. The key also changes for a link to the
  // screen already open; the path covers hash changes the router has no key for.
  useEffect(close, [location.key, location.pathname, location.search, close]);

  // Android's back button closes the search before it leaves the screen.
  useEffect(() => {
    if (!searching) return;
    const onBack = (event: Event) => {
      event.preventDefault();
      close();
    };
    window.addEventListener(SCREEN_BACK_EVENT, onBack);
    return () => window.removeEventListener(SCREEN_BACK_EVENT, onBack);
  }, [searching, close]);

  /** Screens opened lately, newest first — the list under an empty search. */
  const recentLeaves = useMemo(() => {
    const leaves = navLeavesForRole(role);
    return recentRoutes
      .map(href => leaves.find(leaf => leaf.href === href))
      .filter((leaf): leaf is NavLeaf => Boolean(leaf))
      .filter(leaf => isLeafVisible(leaf, hasTrainer));
  }, [recentRoutes, role, hasTrainer]);

  const results = useMemo(
    () => (query.trim() ? searchNavLeaves(query, role).filter(leaf => isLeafVisible(leaf, hasTrainer)) : null),
    [query, role, hasTrainer]
  );

  return { searching, open, close, query, setQuery, results, recentLeaves };
}

type AppSearchState = ReturnType<typeof useAppSearch>;

const OPEN = { duration: DURATION.slow, ease: EASE_OUT };
const CLOSE = { duration: DURATION.fast, ease: EASE_OUT };

const fade: Variants = {
  closed: { opacity: 0, transition: CLOSE },
  open: { opacity: 1, transition: CLOSE },
};
/**
 * The field opens out of the header's magnifier: its left edge starts under that
 * icon and travels to the far side, with the icon riding on it. The magnifier is
 * the first of three 44px header buttons and the field ends before the last one,
 * so the distance is the field's width less a constant.
 */
const COLLAPSED = 'calc(100% - 85px)';
const EXPANDED = 'calc(0% - 0px)';
const fieldReveal: Variants = {
  closed: { clipPath: `inset(0% 0% 0% ${COLLAPSED} round 6px)`, opacity: 0, transition: CLOSE },
  open: {
    clipPath: `inset(0% 0% 0% ${EXPANDED} round 6px)`,
    opacity: 1,
    transition: { ...OPEN, opacity: { duration: 0.08 } },
  },
};
const iconRide: Variants = {
  closed: { x: COLLAPSED, transition: CLOSE },
  open: { x: EXPANDED, transition: OPEN },
};
/** The text waits for the icon to pass over it. */
const textReveal: Variants = {
  closed: { opacity: 0, transition: { duration: 0.08 } },
  open: { opacity: 1, transition: { ...CLOSE, delay: 0.14 } },
};
const closeSlide: Variants = {
  closed: { opacity: 0, x: 16, transition: CLOSE },
  open: { opacity: 1, x: 0, transition: { ...OPEN, delay: 0.08 } },
};
const panelReveal: Variants = {
  closed: { opacity: 0, y: -8, transition: CLOSE },
  open: { opacity: 1, y: 0, transition: OPEN },
};

/** Field and close button covering the whole header row. Mount it only while searching, inside `AnimatePresence`. */
export function AppSearchBar({ search, onCancel }: { search: AppSearchState; onCancel: () => void }) {
  const { query, setQuery, results } = search;
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const reduceMotion = useReducedMotion();
  const isPresent = useIsPresent();

  // Reopened while still closing: the field was never unmounted, so autoFocus won't fire again.
  useEffect(() => {
    if (isPresent) inputRef.current?.focus();
  }, [isPresent]);

  return (
    <motion.div
      role="search"
      initial="closed"
      animate="open"
      exit="closed"
      className={cn('absolute inset-0 z-10 flex items-center gap-1 pl-4 pr-2', !isPresent && 'pointer-events-none')}
    >
      <motion.span aria-hidden variants={fade} className="absolute inset-0 bg-background" />
      <motion.div
        variants={reduceMotion ? fade : fieldReveal}
        className="relative min-w-0 flex-1 rounded-md border border-transparent bg-card transition-colors focus-within:border-primary/60"
      >
        <motion.span
          aria-hidden
          variants={reduceMotion ? undefined : iconRide}
          className="pointer-events-none absolute inset-0 z-10 flex items-center pl-3.5"
        >
          <Search className="h-[18px] w-[18px] text-muted-foreground" />
        </motion.span>
        <motion.input
          ref={inputRef}
          variants={textReveal}
          // Mounted by the tap itself, so focusing here also brings up the keyboard.
          autoFocus
          type="search"
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder={t('Szukaj ekranu lub ustawienia')}
          aria-label={t('Szukaj w aplikacji')}
          enterKeyHint="go"
          onKeyDown={e => {
            if (e.key === 'Enter' && results?.[0]) navigate(results[0].href);
            if (e.key === 'Escape') onCancel();
          }}
          className="block h-[42px] w-full bg-transparent pl-11 pr-10 text-[15px] outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
            aria-label={t('Wyczyść wyszukiwanie')}
            className="press absolute right-1.5 top-1/2 z-10 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full text-muted-foreground active:bg-secondary"
          >
            <CircleX className="h-4 w-4" />
          </button>
        )}
      </motion.div>
      <motion.button
        type="button"
        variants={reduceMotion ? fade : closeSlide}
        onClick={onCancel}
        aria-label={t('Zamknij')}
        className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full text-foreground active:bg-secondary"
      >
        <X className="h-[22px] w-[22px]" />
      </motion.button>
    </motion.div>
  );
}

/** A full-width row with a second line: search results and the recent list. */
function DetailRow({ leaf, description = leaf.description }: { leaf: NavLeaf; description?: ReactNode }) {
  const Icon = leaf.icon;
  return (
    <li>
      <Link to={leaf.href} onClick={() => haptic('tap')} className={cn(CELL, 'flex items-center gap-3 px-3.5 py-3')}>
        <Icon className={ICON} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold leading-snug">{leaf.label}</span>
          {description && <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">{description}</span>}
        </span>
        <RowChevron />
      </Link>
    </li>
  );
}

function HintChips({ onPick }: { onPick: (hint: string) => void }) {
  return (
    <div className="stagger-rise flex flex-wrap gap-2">
      {SEARCH_HINTS.map(hint => (
        <button
          key={hint}
          type="button"
          onClick={() => {
            haptic('tap');
            onPick(hint);
          }}
          className="press h-9 rounded-full bg-card px-3.5 text-[13px] font-semibold transition-colors active:bg-secondary"
        >
          {hint}
        </button>
      ))}
    </div>
  );
}

/**
 * Results, or recent screens and hints while the field is empty. Covers the
 * screen between the header and the tab bar; the screen stays mounted under it,
 * so cancelling returns to it untouched. Sits below the offline strip (z-20).
 */
export function AppSearchPanel({ search }: { search: AppSearchState }) {
  const { query, setQuery, results, recentLeaves } = search;
  const isPresent = useIsPresent();

  return (
    <motion.div
      data-app-search
      variants={panelReveal}
      initial="closed"
      animate="open"
      exit="closed"
      className={cn(
        'app-column fixed inset-x-0 bottom-0 top-[var(--app-top)] z-[15] overflow-y-auto overflow-x-hidden overscroll-contain bg-background px-4 pb-[calc(var(--app-bottom)+5rem)] pt-4',
        !isPresent && 'pointer-events-none'
      )}
    >
      {results ? (
        <div aria-live="polite" className="animate-fade-in">
          {results.length > 0 ? (
            <section aria-labelledby="search-results">
              <SectionTitle id="search-results">{plural(results.length, 'wynik', 'wyniki', 'wyników')}</SectionTitle>
              <ul className={cn(CARD, 'stagger-rise grid grid-cols-1')}>
                {results.map(leaf => {
                  const group = findNavGroup(leaf.href)?.label;
                  return (
                    <DetailRow
                      key={leaf.href}
                      leaf={leaf}
                      description={[group, leaf.description].filter(Boolean).join(' · ')}
                    />
                  );
                })}
              </ul>
            </section>
          ) : (
            <>
              <EmptyState
                icon={Search}
                title={t('Brak wyników dla „{query}”', { query: query.trim() })}
                description={t('Sprawdź pisownię albo wybierz jedną z podpowiedzi poniżej.')}
              />
              <div className="mt-6">
                <SectionTitle>{t('Podpowiedzi')}</SectionTitle>
                <HintChips onPick={setQuery} />
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="stagger-rise space-y-6">
          {recentLeaves.length > 0 && (
            <section aria-labelledby="search-recent">
              <SectionTitle id="search-recent">{t('Ostatnio otwierane')}</SectionTitle>
              <ul className={cn(CARD, 'stagger-rise grid grid-cols-1')}>
                {recentLeaves.map(leaf => (
                  <DetailRow key={leaf.href} leaf={leaf} />
                ))}
              </ul>
            </section>
          )}
          <section aria-labelledby="search-hints">
            <SectionTitle id="search-hints">{t('Podpowiedzi')}</SectionTitle>
            <HintChips onPick={setQuery} />
          </section>
        </div>
      )}
    </motion.div>
  );
}
