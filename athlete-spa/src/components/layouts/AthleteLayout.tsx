import { useEffect, useRef, useState } from 'react';
import { Navigate, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { refreshAllVisible } from '@/lib/cache-invalidation';
import { Loader2, UserX } from '@/components/icons';
import { AppHeader } from '@/components/header';
import { useUser } from '@/lib/db-hooks';
import { BottomNav } from '@/components/bottom-nav';
import { ActiveWorkoutProvider } from '@/contexts/ActiveWorkoutContext';
import { HeaderTitleProvider } from '@/contexts/HeaderTitleContext';
import { ActiveWorkoutWidget } from '@/components/workout/ActiveWorkoutWidget';
import { WorkoutTimeLimitPrompt } from '@/components/workout/WorkoutTimeLimitPrompt';
import { AfterFirstPaint } from '@/components/after-first-paint';
import { NativeWidgetBridge } from '@/components/native-widget-bridge';
import { HealthSyncBridge } from '@/components/health-sync-bridge';
import { PetNotificationsBridge } from '@/components/pet/PetNotificationsBridge';
import { HydrationReminders } from '@/components/hydration/HydrationReminders';
import { PetWidgetBridge } from '@/components/pet/PetWidgetBridge';
import { StatsWidgetBridge } from '@/components/rewards/StatsWidgetBridge';
import { UserProfileProvider, useUserProfile } from '@/contexts/UserProfileContext';
import { useAuth, ONBOARDING_PENDING_KEY, ONBOARDING_SKIPPED_KEY } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/section';
import { LoadError } from '@/components/ui/states';
import { AnimatedOutlet } from '@/components/motion';
import { useAndroidBackButton } from '@/hooks/useAndroidBackButton';
import { usePullToRefresh } from '@/hooks/usePullToRefresh';
import { useHideOnScroll } from '@/hooks/useHideOnScroll';
import { useIsTablet } from '@/hooks/useIsTablet';
import { MENU_PATH, SidePane, getSidePanePath } from '@/components/layouts/SidePane';
import { PullToRefreshIndicator } from '@/components/pull-to-refresh-indicator';
import { OfflineBanner } from '@/components/offline-banner';
import { TabPreloader } from '@/components/tab-preloader';
import { TourHost } from '@/components/tour/TourHost';
import { CelebrationHost } from '@/components/rewards/CelebrationHost';
import { WhatsNewHost } from '@/components/whats-new/WhatsNewHost';
import { keepAppForOffline } from '@/lib/app-cache';
import { whenIdle } from '@/lib/idle';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';
import { useSnow } from '@/hooks/useSnow';
import { WinterAmbientGlow } from '@/components/winter/WinterAccents';

function WrongRoleScreen() {
  const { logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="page flex min-h-dvh flex-col justify-center">
      <EmptyState
        icon={UserX}
        title={t('Inne konto')}
        description={t('Ten panel jest przeznaczony dla kont sportowców i trenerów.')}
        action={
          <Button
            onClick={() => {
              logout();
              navigate('/login');
            }}
          >
            {t('Wyloguj się')}
          </Button>
        }
      />
    </div>
  );
}

function AthleteLayoutContent() {
  const { user, isUserLoading } = useUser();
  const { userProfile, isLoading: isProfileLoading, error: profileError, refetch: refetchProfile } = useUserProfile();
  const navigate = useNavigate();
  const location = useLocation();

  const isLoading = isUserLoading || isProfileLoading;
  const isOnboardingPage = location.pathname.startsWith('/athlete/onboarding');
  // The run recorder is a full-screen, map-first experience (map tiles under a
  // frosted stats sheet) — the nav/header chrome and page-transition wrapper
  // would just eat into that space and fight its own fixed-position layout.
  const isRunRecordPage = location.pathname.startsWith('/athlete/running/record');
  // The push-ups counter is one big tap target with the phone on the floor — nothing else on screen.
  const isPushupsSession = location.pathname === '/athlete/pushups/session';
  // The interval stopwatch is full-screen colour, readable from across the room.
  const isIntervalSession = location.pathname === '/athlete/intervals/session';
  const isImmersivePage = isOnboardingPage || isRunRecordPage || isPushupsSession || isIntervalSession;
  // Active workout session hides the header and bottom nav, so the scroll area
  // drops the clearance padding it otherwise needs to sit between them.
  const isActiveWorkoutSession = location.pathname === '/athlete/log' && new URLSearchParams(location.search).has('logId');
  const scrollRef = useRef<HTMLDivElement>(null);
  // Tablets and unfolded foldables split the screen: menu or parent list on
  // the left, the current screen on the right.
  const isTablet = useIsTablet();
  const snow = useSnow();

  useAndroidBackButton();

  // Every screen reads through SWR, so one global revalidation refreshes
  // whatever the current page happens to be showing — including reads that
  // would otherwise still count as fresh.
  const { indicatorRef } = usePullToRefresh(scrollRef, refreshAllVisible, !isActiveWorkoutSession);
  // The header and tab bar tuck away while reading down, and return on scroll up.
  const [chromeRoot, setChromeRoot] = useState<HTMLElement | null>(null);
  useHideOnScroll(chromeRoot, location.pathname + location.search, !isActiveWorkoutSession);

  // Well after the first screen: it downloads all the other ones.
  useEffect(() => whenIdle(keepAppForOffline, 5000), []);

  // Scroll the content container back to top on route change so the
  // page transition starts from a clean position.
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [location.pathname]);

  useEffect(() => {
    // This effect handles redirection after loading is complete
    if (!isLoading) {
      if (!user) {
        // If not logged in at all, go to login
        navigate('/login');
      } else if (userProfile?.role === 'athlete') {
        if (userProfile.onboardingCompleted) {
          // Profile is set up — drop any leftover "pending" marker.
          localStorage.removeItem(ONBOARDING_PENDING_KEY);
          localStorage.removeItem(ONBOARDING_SKIPPED_KEY);
        } else if (
          localStorage.getItem(ONBOARDING_PENDING_KEY) === '1' &&
          !isOnboardingPage
        ) {
          // Only a guest sign-in or a new account's first login sets this
          // marker, so existing accounts without `onboardingCompleted` are
          // not forced through the wizard.
          navigate('/athlete/onboarding');
        }
      }
      // Trainers use the app like athletes (no onboarding wizard). Admins have
      // no home in this SPA, so we just show WrongRoleScreen below instead of
      // redirecting anywhere.
    }
  }, [user, userProfile, isLoading, navigate, isOnboardingPage]);

  // Render loading state until we are certain about the user's auth state and role.
  // This prevents child components from rendering and attempting to fetch data prematurely.
  if (isLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // If after loading, the user is still not logged in, render nothing.
  // The useEffect will handle the redirect.
  if (!user) {
    return null;
  }

  // Without the profile the role is unknown, which is not the same as a wrong one.
  if (!userProfile && profileError) {
    return (
      <div className="page flex min-h-dvh flex-col justify-center">
        <LoadError onRetry={refetchProfile} />
      </div>
    );
  }

  if (userProfile?.role !== 'athlete' && userProfile?.role !== 'trainer') {
    return <WrongRoleScreen />;
  }

  // Onboarding and the run recorder render without the full layout (nav, header, etc.)
  if (isImmersivePage) {
    return <Outlet />;
  }

  // The menu is the left pane on a tablet, so its own route has nothing left
  // to show on the right.
  if (isTablet && location.pathname === MENU_PATH) {
    return <Navigate to="/athlete/dashboard" replace />;
  }

  // At this point, user is loaded, logged in, and is confirmed to be an athlete
  // or a trainer. It is now safe to render the athlete layout and its children.
  return (
    <ActiveWorkoutProvider>
      <HeaderTitleProvider>
        <NativeWidgetBridge />
        <AfterFirstPaint>
          <HealthSyncBridge />
          <PetNotificationsBridge />
          <PetWidgetBridge />
          <StatsWidgetBridge />
          <HydrationReminders />
          <WorkoutTimeLimitPrompt />
          <TourHost />
          <CelebrationHost />
          <WhatsNewHost />
          <TabPreloader />
        </AfterFirstPaint>
        <div className="app-shell" data-split={isTablet ? '' : undefined}>
        {isTablet && <SidePane path={getSidePanePath(location.pathname)} />}
        <main
          ref={setChromeRoot}
          className={cn(
            'group/chrome app-column relative flex h-dvh flex-col overflow-hidden bg-background',
            isActiveWorkoutSession ? '[--content-top:env(safe-area-inset-top)]' : '[--content-top:var(--app-top)]'
          )}
        >
          {snow && <WinterAmbientGlow />}
          {!isActiveWorkoutSession && <AppHeader />}
          <OfflineBanner />
          <PullToRefreshIndicator ref={indicatorRef} />
          {/* The padding belongs to the scroller, so content slides under the
              header and tab bar instead of stopping at their edge.
              --outlet-clearance is what the bottom bars cover: the tab bar,
              plus the mini-player while a workout runs elsewhere. */}
          <div
            ref={scrollRef}
            id="outlet"
            className={cn(
              'relative z-10 min-h-0 flex-1 overflow-y-auto overflow-x-hidden pb-[var(--outlet-clearance)] pt-[var(--content-top)] [#offline-strip~&]:pt-0',
              isActiveWorkoutSession
                ? '[--outlet-clearance:env(safe-area-inset-bottom)]'
                : '[--outlet-clearance:var(--app-bottom)] has-[~#mini-player]:[--outlet-clearance:calc(var(--app-bottom)+4rem)]'
            )}
          >
            {/* h-full so pages that build their own internal scroll region
                (ExercisesListView's virtualized list, Log's builder) resolve
                a real height off #outlet instead of collapsing to content.
                A screen taller than that fixed height overflows it, and a
                scroller's bottom padding is not added after overflowing
                content, so the same clearance is repeated as a spacer that
                ends the screen itself. Screens that fit are unaffected: the
                spacer overflows by exactly the padding already reserved. */}
            <AnimatedOutlet className="h-full after:block after:h-[var(--outlet-clearance)] after:content-['']" />
          </div>
          <BottomNav />
          <ActiveWorkoutWidget />
        </main>
        </div>
      </HeaderTitleProvider>
    </ActiveWorkoutProvider>
  );
}

export default function AthleteLayout() {
  return (
    <UserProfileProvider>
      <AthleteLayoutContent />
    </UserProfileProvider>
  );
}
