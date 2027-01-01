import { lazy, Suspense, useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { SWRConfig, useSWRConfig } from 'swr';
import { bindCacheInvalidation, trackActiveKeys } from '@/lib/cache-invalidation';
import { freshness } from '@/lib/cache-freshness';
import { trackPageView, useAnalyticsConsent } from '@/lib/analytics';
import { AnalyticsConsentBanner } from '@/components/analytics-consent-banner';
import { AuthProvider } from '@/contexts/AuthContext';
import { createPersistentCacheProvider } from '@/lib/swr-cache';
import { ThemeProvider } from '@/components/theme-provider';
import { useTheme } from 'next-themes';
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { Toaster } from 'react-hot-toast';
import { t } from '@/i18n';
import { FullScreenFallback } from '@/components/route-fallback';
import { NativePushBridge } from '@/components/native-push-bridge';
import { NativeRunBridge } from '@/components/native-run-bridge';
import { NativeDeepLinks } from '@/components/native-widget-bridge';

import AthleteLayout from '@/components/layouts/AthleteLayout';
import OnboardingLayout from '@/components/layouts/OnboardingLayout';
import KnowledgeZoneLayout from '@/components/layouts/KnowledgeZoneLayout';
import { RequireFullAccount } from '@/components/guest-gate';
import { RequireRole } from '@/components/role-gate';

// Each page is its own chunk: the athlete only downloads and parses the screen
// they actually open, instead of the whole app up front. Dashboard is the
// default landing route, so it is worth keeping eager to avoid a spinner on
// the very first paint.
import DashboardPage from '@/pages/athlete/Dashboard';
import { useHalloween } from '@/hooks/useHalloween';
import { useSnow } from '@/hooks/useSnow';
import { toast } from '@/hooks/use-toast';

// On screen 12 days a year — no reason for everyone to download it at startup.
const HalloweenScene = lazy(() =>
  import('@/components/auth/HalloweenScene').then((module) => ({ default: module.HalloweenScene }))
);
const SnowScene = lazy(() =>
  import('@/components/auth/SnowScene').then((module) => ({ default: module.SnowScene }))
);

const LoginPage = lazy(() => import('@/pages/Login'));
const RegisterPage = lazy(() => import('@/pages/Register'));
const ForgotPasswordPage = lazy(() => import('@/pages/ForgotPassword'));
const GoogleCallbackPage = lazy(() => import('@/pages/GoogleCallback'));

const DietPage = lazy(() => import('@/pages/athlete/Diet'));
const ChatPage = lazy(() => import('@/pages/athlete/Chat'));
const ExercisesPage = lazy(() => import('@/pages/athlete/Exercises'));
const ExerciseQuickViewPage = lazy(() => import('@/pages/athlete/ExerciseQuickView'));
const GoalsPage = lazy(() => import('@/pages/athlete/Goals'));
const HydrationPage = lazy(() => import('@/pages/athlete/Hydration'));
const HabitsPage = lazy(() => import('@/pages/athlete/Habits'));
const HealthPage = lazy(() => import('@/pages/athlete/Health'));
const HistoryPage = lazy(() => import('@/pages/athlete/History'));
const HistoryDetailPage = lazy(() => import('@/pages/athlete/HistoryDetail'));
const KnowledgeZonePage = lazy(() => import('@/pages/athlete/KnowledgeZone'));
const KnowledgeZoneArticlePage = lazy(() => import('@/pages/athlete/KnowledgeZoneArticle'));
const KnowledgeZoneManagePage = lazy(() => import('@/pages/athlete/KnowledgeZoneManage'));
const KnowledgeZoneEditorPage = lazy(() => import('@/pages/athlete/KnowledgeZoneEditor'));
const LogPage = lazy(() => import('@/pages/athlete/Log'));
const MapPage = lazy(() => import('@/pages/athlete/Map'));
const MeasurementsPage = lazy(() => import('@/pages/athlete/Measurements'));
const MenuPage = lazy(() => import('@/pages/athlete/Menu'));
const NutritionPage = lazy(() => import('@/pages/athlete/Nutrition'));
const OnboardingPage = lazy(() => import('@/pages/athlete/Onboarding'));
const PlansPage = lazy(() => import('@/pages/athlete/Plans'));
const PetPage = lazy(() => import('@/pages/athlete/Pet'));
const RecapPage = lazy(() => import('@/pages/athlete/Recap'));
const ProgressPage = lazy(() => import('@/pages/athlete/Progress'));
const RunningPage = lazy(() => import('@/pages/athlete/Running'));
const RunRecordPage = lazy(() => import('@/pages/athlete/RunRecord'));
const RunDetailPage = lazy(() => import('@/pages/athlete/RunDetail'));
const RunDetailStravaPage = lazy(() => import('@/pages/athlete/RunDetailStrava'));
const CyclingPage = lazy(() => import('@/pages/athlete/Cycling'));
const CyclingDetailPage = lazy(() => import('@/pages/athlete/CyclingDetail'));
const PushupsPage = lazy(() => import('@/pages/athlete/Pushups'));
const PushupsSessionPage = lazy(() => import('@/pages/athlete/PushupsSession'));
const IntervalSessionPage = lazy(() => import('@/pages/athlete/IntervalSession'));
const SocialPage = lazy(() => import('@/pages/athlete/Social'));
const PublicProfilePage = lazy(() => import('@/pages/athlete/PublicProfile'));
const ProfileAchievementsPage = lazy(() => import('@/pages/athlete/ProfileAchievements'));
const ChallengesPage = lazy(() => import('@/pages/athlete/Challenges'));
const ChallengeDetailPage = lazy(() => import('@/pages/athlete/ChallengeDetail'));
const ShoppingListPage = lazy(() => import('@/pages/athlete/ShoppingList'));
const ShopPage = lazy(() => import('@/pages/athlete/Shop'));
const SettingsPage = lazy(() => import('@/pages/athlete/Settings'));
const YouPage = lazy(() => import('@/pages/athlete/You'));
const WhatsNewPage = lazy(() => import('@/pages/athlete/WhatsNew'));
const ProfileEditPage = lazy(() => import('@/pages/athlete/ProfileEdit'));
const TemplatesPage = lazy(() => import('@/pages/athlete/Templates'));
const TrainersPage = lazy(() => import('@/pages/athlete/Trainers'));
const TrainerDetailPage = lazy(() => import('@/pages/athlete/TrainerDetail'));
const SurveyPage = lazy(() => import('@/pages/athlete/Survey'));
const TrainerPanelPage = lazy(() => import('@/pages/athlete/TrainerPanel'));
const TrainerAthletePage = lazy(() => import('@/pages/athlete/TrainerAthlete'));
const WorkoutPlansPage = lazy(() => import('@/pages/athlete/WorkoutPlans'));
const WorkoutsPage = lazy(() => import('@/pages/athlete/Workouts'));
const WorkoutCreatePage = lazy(() => import('@/pages/athlete/WorkoutCreate'));
const WorkoutDetailPage = lazy(() => import('@/pages/athlete/WorkoutDetail'));
const WorkoutEditPage = lazy(() => import('@/pages/athlete/WorkoutEdit'));

// Created once: SWR calls the provider on mount, and a fresh Map per render
// would throw away the cache on every re-render.
const cacheProvider = createPersistentCacheProvider();

/** Hands the provider-bound `mutate`/`cache` to the invalidation layer. */
function CacheInvalidationBinder() {
  const { mutate, cache } = useSWRConfig();
  useEffect(() => {
    bindCacheInvalidation({ mutate, cache });
    return () => bindCacheInvalidation(null);
  }, [mutate, cache]);
  return null;
}

/** `/athlete/profile` from before the split; query params (OAuth results, `tab`) route to the right screen. */
function LegacyProfileRedirect() {
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  if (params.get('tab') === 'settings') {
    params.delete('tab');
    const qs = params.toString();
    return <Navigate to={{ pathname: '/athlete/settings', search: qs ? `?${qs}` : '' }} replace />;
  }
  return <Navigate to={{ pathname: '/athlete/you', search }} replace />;
}

/** `/athlete/calendar` merged into `/athlete/history`; preserves `?date=` and other query params. */
/** An address that leads nowhere opens the home screen and says why. */
function UnknownAddress() {
  const { pathname } = useLocation();
  useEffect(() => {
    if (pathname !== '/') toast({ id: 'unknown-address', title: t('Nie ma takiego ekranu'), description: t('Otwieramy stronę główną.') });
  }, [pathname]);
  return <Navigate to="/athlete/dashboard" replace />;
}

function LegacyCalendarRedirect() {
  const { search } = useLocation();
  return <Navigate to={{ pathname: '/athlete/history', search }} replace />;
}

/** Seasonal overlay; a component of its own because the SWR hook needs the provider above it. */
function HalloweenOverlay() {
  return useHalloween() ? (
    <Suspense fallback={null}>
      <HalloweenScene />
    </Suspense>
  ) : null;
}

/** Admin-toggled snow overlay; kept separate so the SWR hook sits under SWRConfig. */
function SnowOverlay() {
  return useSnow() ? (
    <Suspense fallback={null}>
      <SnowScene />
    </Suspense>
  ) : null;
}

/** Keeps `<meta name="theme-color">` and native system bar icons aligned with the active light/dark theme. */
function ThemeColorMetaSync() {
  const { resolvedTheme } = useTheme();
  useEffect(() => {
    const isLight = resolvedTheme === 'light';
    const color = isLight ? '#F5EFE6' : '#20232A';
    document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
      meta.setAttribute('content', color);
    });
    if (Capacitor.isNativePlatform()) {
      void SystemBars.setStyle({
        style: isLight ? SystemBarsStyle.Light : SystemBarsStyle.Dark,
      }).catch(() => {});
    }
  }, [resolvedTheme]);
  return null;
}

/** Reports each visited screen to Google Analytics, starting with the one where consent was given. */
function AnalyticsPageViews() {
  const { pathname, search } = useLocation();
  const consent = useAnalyticsConsent();
  useEffect(() => {
    // "/" only redirects to the dashboard, which is reported on its own.
    if (pathname !== '/') trackPageView(pathname, search);
  }, [pathname, search, consent]);
  return null;
}

export default function App() {
  return (
    <SWRConfig
      value={{
        provider: cacheProvider,
        // The restored snapshot can be hours old, so a screen the athlete
        // returns to should re-check rather than trust it indefinitely. How
        // soon "re-check" means the network is decided per key by `freshness`.
        revalidateOnFocus: true,
        revalidateOnReconnect: true,
        keepPreviousData: true,
        use: [trackActiveKeys, freshness],
      }}
    >
      <CacheInvalidationBinder />
      <AnalyticsPageViews />
      <ThemeProvider attribute="class" defaultTheme="dark" enableSystem disableTransitionOnChange>
        <ThemeColorMetaSync />
        <AuthProvider>
          <NativePushBridge />
          <NativeRunBridge />
          <NativeDeepLinks />
          {/* For routes rendered outside AthleteLayout (sign-in, onboarding,
          and anything not covered by the in-layout Suspense boundary). */}
          <Suspense fallback={<FullScreenFallback />}>
            <Routes>
              <Route path="/" element={<Navigate to="/athlete/dashboard" replace />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/auth/google" element={<GoogleCallbackPage />} />

              <Route path="/athlete" element={<AthleteLayout />}>
                <Route element={<OnboardingLayout />}>
                  <Route path="onboarding" element={<OnboardingPage />} />
                </Route>

                <Route path="dashboard" element={<DashboardPage />} />
                <Route path="calendar" element={<LegacyCalendarRedirect />} />

                {/* Features tied to a trainer/community need a full account; guests
              (per-device accounts) see an upgrade prompt instead. */}
                <Route element={<RequireFullAccount />}>
                  <Route path="chat" element={<ChatPage />} />
                  <Route path="surveys/:id" element={<SurveyPage />} />
                  <Route path="social" element={<SocialPage />} />
                  <Route path="social/profile/:userId" element={<PublicProfilePage />} />
                  <Route path="social/profile/:userId/achievements" element={<ProfileAchievementsPage />} />
                  <Route path="challenges" element={<ChallengesPage />} />
                  <Route path="challenges/:challengeId" element={<ChallengeDetailPage />} />
                  <Route path="health" element={<HealthPage />} />
                </Route>

                <Route path="diet" element={<DietPage />} />
                <Route path="exercises" element={<ExercisesPage />} />
                <Route path="exercise/:exerciseId" element={<ExerciseQuickViewPage />} />
                <Route path="gamification" element={<Navigate to="/athlete/goals?tab=rewards" replace />} />
                <Route path="goals" element={<GoalsPage />} />
                <Route path="hydration" element={<HydrationPage />} />
                <Route path="habits" element={<HabitsPage />} />
                <Route path="history" element={<HistoryPage />} />
                <Route path="history/:sessionId" element={<HistoryDetailPage />} />

                <Route path="knowledge-zone" element={<KnowledgeZoneLayout />}>
                  <Route index element={<KnowledgeZonePage />} />
                  <Route element={<RequireRole roles={['trainer']} />}>
                    <Route path="manage" element={<KnowledgeZoneManagePage />} />
                    <Route path="manage/new" element={<KnowledgeZoneEditorPage />} />
                    <Route path="manage/:articleId" element={<KnowledgeZoneEditorPage />} />
                  </Route>
                  <Route path=":articleId" element={<KnowledgeZoneArticlePage />} />
                </Route>

                <Route path="log" element={<LogPage />} />
                <Route path="map" element={<MapPage />} />
                <Route path="nutrition" element={<NutritionPage />} />
                <Route path="measurements" element={<MeasurementsPage />} />
                <Route path="menu" element={<MenuPage />} />
                {/* Profile and settings moved into the "Ty" tab; old links keep working. */}
                <Route path="profile" element={<LegacyProfileRedirect />} />
                <Route path="pet" element={<PetPage />} />
                <Route path="plans" element={<PlansPage />} />
                <Route path="progress" element={<ProgressPage />} />
                <Route path="recap" element={<RecapPage />} />
                <Route path="running" element={<RunningPage />} />
                <Route path="running/record" element={<RunRecordPage />} />
                <Route path="running/strava/:activityId" element={<RunDetailStravaPage />} />
                <Route path="running/:sessionId" element={<RunDetailPage />} />
                <Route path="cycling" element={<CyclingPage />} />
                <Route path="cycling/:sessionId" element={<CyclingDetailPage />} />
                <Route path="pushups" element={<PushupsPage />} />
                <Route path="pushups/session" element={<PushupsSessionPage />} />
                <Route path="intervals/session" element={<IntervalSessionPage />} />
                {/* Podsumowanie is now the profile card on the "Ty" tab. */}
                <Route path="summary" element={<Navigate to="/athlete/you" replace />} />
                <Route path="templates" element={<TemplatesPage />} />
                <Route path="trainers" element={<TrainersPage />} />
                <Route path="trainers/:id" element={<TrainerDetailPage />} />

                <Route element={<RequireRole roles={['trainer']} />}>
                  <Route path="trainer-panel" element={<TrainerPanelPage />} />
                  <Route path="trainer-panel/:athleteId" element={<TrainerAthletePage />} />
                </Route>

                <Route path="workout-plans" element={<WorkoutPlansPage />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="shop" element={<ShopPage />} />
                <Route path="shopping-list" element={<ShoppingListPage />} />
                <Route path="whats-new" element={<WhatsNewPage />} />
                <Route path="you" element={<YouPage />} />
                <Route path="you/edit" element={<ProfileEditPage />} />

                <Route path="workouts" element={<WorkoutsPage />} />
                <Route path="workouts/create" element={<WorkoutCreatePage />} />
                <Route path="workouts/:id" element={<WorkoutDetailPage />} />
                <Route path="workouts/:id/edit" element={<WorkoutEditPage />} />
              </Route>

              <Route path="*" element={<UnknownAddress />} />
            </Routes>
          </Suspense>
          <HalloweenOverlay />
          <SnowOverlay />
          <AnalyticsConsentBanner />

          <Toaster
            position="top-center"
            containerStyle={{ top: 'calc(env(safe-area-inset-top) + 0.5rem)' }}
            toastOptions={{
              duration: 4000,
              style: {
                background: 'var(--surface-shade), hsl(var(--popover))',
                color: 'hsl(var(--popover-foreground))',
                border: '1px solid hsl(var(--border))',
                borderRadius: '0.875rem',
                boxShadow: '0 8px 32px -8px rgb(0 0 0 / 0.4)',
                fontSize: '0.9375rem',
                maxWidth: '92vw',
              },
              error: {
                duration: 5000,
                iconTheme: {
                  primary: 'hsl(var(--destructive))',
                  secondary: 'hsl(var(--destructive-foreground))',
                },
              },
              success: {
                iconTheme: {
                  primary: 'hsl(var(--volt))',
                  secondary: 'hsl(var(--volt-foreground))',
                },
              },
            }}
          />
        </AuthProvider>
      </ThemeProvider>
    </SWRConfig>
  );
}
