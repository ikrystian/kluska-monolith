import { useRef } from 'react';
import { AnimatePresence } from 'framer-motion';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ChevronLeft, Search } from 'lucide-react';
import { BrandTitle } from './BrandTitle';
import { NotificationBell } from './notifications/NotificationBell';
import { AppSearchBar, AppSearchPanel, useAppSearch } from './search/AppSearch';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useHeaderTitle } from '@/contexts/HeaderTitleContext';
import { useUserProfile } from '@/contexts/UserProfileContext';
import { useGamificationProfile } from '@/hooks/useGamification';
import { resolveMediaUrl } from '@/lib/api-client';
import { getScreenTitle, isRootPath, keepsChromeVisible } from '@/lib/athlete-nav';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';
import { useSnow } from '@/hooks/useSnow';
import { FrostSparkle, SnowEdge } from '@/components/winter/WinterAccents';

export function AppHeader() {
  const { pathname, search, state } = useLocation();
  const navigate = useNavigate();
  const { customTitle } = useHeaderTitle();
  const { userProfile } = useUserProfile();
  const level = useGamificationProfile().stats?.level;
  const snow = useSnow();
  const appSearch = useAppSearch();
  const searchButtonRef = useRef<HTMLButtonElement>(null);

  const isSettings = pathname === '/athlete/settings' || (pathname === '/athlete/you' && new URLSearchParams(search).get('tab') === 'settings');
  // Root screens are reachable from the bottom bar, so they get a big title.
  // Everywhere else the header has to say where you are and offer a way up.
  // An open conversation sits above the chat tab, so it keeps its way back.
  const isConversation = pathname === '/athlete/chat' && /[?&](conversationId|userId)=/.test(search);
  const isRoot = isRootPath(pathname) && !isConversation;
  const isProfile = (pathname === '/athlete/you' && !isSettings) || pathname === '/athlete/you/edit';
  const stateTitle = (state as { title?: string } | null)?.title;
  const screenTitle = customTitle ?? stateTitle ?? getScreenTitle(pathname, search, userProfile?.name);
  const isToday = pathname === '/athlete/dashboard';

  // On the exercise library, keep the header pinned while scrolling (infinite
  // list) — other screens tuck it away to reclaim reading space.
  const keepHeaderVisible = keepsChromeVisible(pathname);

  const goBack = () => {
    haptic('tap');
    // A deep link (notification, shared URL) can land here with no history to
    // pop, which would otherwise leave the button dead.
    if (window.history.state?.idx > 0) {
      navigate(-1);
    } else if (isSettings || pathname === '/athlete/you/edit') {
      navigate('/athlete/you');
    } else {
      navigate('/athlete/dashboard');
    }
  };

  const cancelSearch = () => {
    appSearch.close();
    // The button is inert until the bar over it is gone.
    requestAnimationFrame(() => searchButtonRef.current?.focus());
  };

  // One header for every athlete screen: same height, title style and right-hand
  // actions. Only the leading slot changes — a back button on subpages, nothing
  // on the root screens the bottom bar reaches. Searching covers the whole row.
  return (
    <>
      <header
        className={cn(
          'app-column fixed inset-x-0 top-0 z-30 h-[var(--app-top)] border-b border-border bg-background/95 pt-[env(safe-area-inset-top)] transition-transform duration-300 ease-out',
          snow && 'border-b border-sky-300/30 bg-gradient-to-b from-sky-200/20 via-background/90 to-background/90 dark:border-sky-200/15 dark:from-sky-300/[0.08]',
          !keepHeaderVisible && !appSearch.searching && 'group-data-[chrome=hidden]/chrome:-translate-y-full group-data-[chrome=bottom]/chrome:-translate-y-full'
        )}
      >
        <div className="relative">
          <div inert={appSearch.searching} className="flex h-[var(--header-h)] items-center gap-1 pl-2 pr-2">
            {!isRoot && (
              <button
                type="button"
                onClick={goBack}
                aria-label={t('Wstecz')}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-foreground press active:bg-secondary"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>
            )}

            <h1 className={cn('flex min-w-0 flex-1 items-baseline gap-2', isRoot && 'pl-2')}>
              {screenTitle && (
                <span
                  className={cn(
                    'font-poster inline-flex min-w-0 items-center gap-1.5 text-[1.875rem]',
                    // The wordmark shrinks to fit beside the three actions on narrow phones instead of being cut.
                    isToday && 'text-[clamp(1.125rem,calc((100vw-160px)/6.3),1.875rem)]'
                  )}
                >
                  {isToday ? (
                    <BrandTitle text={screenTitle} />
                  ) : (
                    <span className="truncate"><span className="mr-0.5 text-primary">#</span>{screenTitle}</span>
                  )}
                  {snow && <FrostSparkle className="h-3.5 w-3.5 shrink-0 text-sky-400/80 dark:text-sky-200/80" />}
                </span>
              )}
            </h1>

            <div data-tour="header-actions" className="flex shrink-0 items-center">
              <button
                ref={searchButtonRef}
                type="button"
                data-tour="menu-search"
                onClick={() => {
                  haptic('tap');
                  appSearch.open();
                }}
                aria-label={t('Szukaj w aplikacji')}
                aria-expanded={appSearch.searching}
                className="grid h-11 w-11 place-items-center rounded-full text-foreground press active:bg-secondary"
              >
                <Search className="h-[22px] w-[22px]" />
              </button>
              <NotificationBell />
              <Link
                to="/athlete/you"
                onClick={() => haptic('tap')}
                aria-label={level ? `${t('Twój profil')}, ${t('Poziom {level}', { level })}` : t('Twój profil')}
                aria-current={isProfile ? 'page' : undefined}
                className="grid h-11 w-11 place-items-center rounded-full press"
              >
                <span className="relative">
                  <Avatar className={cn('h-[30px] w-[30px]', isProfile && 'ring-2 ring-foreground ring-offset-2 ring-offset-background')}>
                    {userProfile?.avatarUrl && <AvatarImage src={resolveMediaUrl(userProfile.avatarUrl)} alt="" />}
                    <AvatarFallback className="bg-secondary text-xs font-semibold">
                      {(userProfile?.name?.trim() || t('Ty')).charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  {level ? (
                    <span className="absolute -bottom-1 -right-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-lime px-1 text-[10px] font-bold leading-none tabular-nums text-lime-foreground ring-2 ring-background">
                      {level}
                    </span>
                  ) : null}
                </span>
              </Link>
            </div>
          </div>
          <AnimatePresence>
            {appSearch.searching && <AppSearchBar key="search-bar" search={appSearch} onCancel={cancelSearch} />}
          </AnimatePresence>
        </div>
        {snow && <SnowEdge edge="bottom" />}
      </header>
      <AnimatePresence>
        {appSearch.searching && <AppSearchPanel key="search-panel" search={appSearch} />}
      </AnimatePresence>
    </>
  );
}
