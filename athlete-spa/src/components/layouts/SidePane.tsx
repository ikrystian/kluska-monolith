import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { RouteFallback } from '@/components/route-fallback';
import { ScreenErrorBoundary } from '@/components/error-boundary';
import { RequireFullAccount } from '@/components/guest-gate';
import { RequireRole } from '@/components/role-gate';
import { getScreenTitle } from '@/lib/athlete-nav';
import { useSnow } from '@/hooks/useSnow';
import { cn } from '@/lib/utils';
import { FrostSparkle, WinterAmbientGlow } from '@/components/winter/WinterAccents';

// Same modules as the routes in App.tsx, so each is still one shared chunk.
const MenuPage = lazy(() => import('@/pages/athlete/Menu'));
const WorkoutsPage = lazy(() => import('@/pages/athlete/Workouts'));
const HistoryPage = lazy(() => import('@/pages/athlete/History'));
const RunningPage = lazy(() => import('@/pages/athlete/Running'));
const CyclingPage = lazy(() => import('@/pages/athlete/Cycling'));
const TrainersPage = lazy(() => import('@/pages/athlete/Trainers'));
const TrainerPanelPage = lazy(() => import('@/pages/athlete/TrainerPanel'));
const ChallengesPage = lazy(() => import('@/pages/athlete/Challenges'));
const KnowledgeZonePage = lazy(() => import('@/pages/athlete/KnowledgeZone'));
const ExercisesPage = lazy(() => import('@/pages/athlete/Exercises'));
const SocialPage = lazy(() => import('@/pages/athlete/Social'));

export const MENU_PATH = '/athlete/menu';

/** Detail screens and the list they were opened from. */
const LIST_OF_DETAIL: { match: RegExp; list: string }[] = [
  { match: /^\/athlete\/workouts\/(?!create$)[^/]+$/, list: '/athlete/workouts' },
  { match: /^\/athlete\/history\/[^/]+$/, list: '/athlete/history' },
  { match: /^\/athlete\/running\/(?!record$)(strava\/)?[^/]+$/, list: '/athlete/running' },
  { match: /^\/athlete\/cycling\/[^/]+$/, list: '/athlete/cycling' },
  { match: /^\/athlete\/trainers\/[^/]+$/, list: '/athlete/trainers' },
  { match: /^\/athlete\/trainer-panel\/[^/]+$/, list: '/athlete/trainer-panel' },
  { match: /^\/athlete\/challenges\/[^/]+$/, list: '/athlete/challenges' },
  { match: /^\/athlete\/knowledge-zone\/(?!manage$)[^/]+$/, list: '/athlete/knowledge-zone' },
  { match: /^\/athlete\/exercise\/[^/]+$/, list: '/athlete/exercises' },
  { match: /^\/athlete\/social\/profile\/[^/]+$/, list: '/athlete/social' },
];

/**
 * What the left pane shows next to `pathname`: the list a detail screen came
 * from (so the next item is one tap away), and the menu everywhere else.
 */
export function getSidePanePath(pathname: string): string {
  return LIST_OF_DETAIL.find(rule => rule.match.test(pathname))?.list ?? MENU_PATH;
}

/**
 * Left pane (a quarter of the width) of the tablet layout. It renders a regular screen under a location
 * of its own, so that screen reads its own path while links inside it still
 * navigate the app — the result opens in the right pane.
 */
export function SidePane({ path }: { path: string }) {
  const title = getScreenTitle(path);
  const snow = useSnow();

  return (
    <aside
      className={cn(
        'relative flex h-dvh min-w-0 flex-col overflow-hidden border-r border-border/70 bg-background',
        snow && 'border-r-sky-300/30 dark:border-r-sky-200/15'
      )}
    >
      {snow && <WinterAmbientGlow />}
      <header
        className={cn(
          'relative z-10 h-[var(--app-top)] shrink-0 pt-[env(safe-area-inset-top)] sm:hidden',
          snow && 'border-b border-sky-300/25 dark:border-sky-200/15'
        )}
      >
        <div className="flex h-[var(--header-h)] items-center px-4">
          <h2 className="inline-flex min-w-0 items-center gap-1.5 font-display text-[1.75rem] font-bold uppercase leading-none">
            <span className="truncate">
              <span className="text-volt">#</span>
              {title}
            </span>
            {snow && <FrostSparkle className="h-3.5 w-3.5 shrink-0 text-sky-400/80 dark:text-sky-200/80" />}
          </h2>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden pb-[env(safe-area-inset-bottom)]">
        {/* Keyed by path: switching between the menu and a list starts the
            new screen from the top instead of inheriting the scroll offset. */}
        <div key={path} className="h-full animate-fade-in">
          <ScreenErrorBoundary>
            <Suspense fallback={<RouteFallback />}>
              {/* Descendant routes: paths are relative to the /athlete route this layout renders under. */}
              <Routes location={path}>
                <Route path="menu" element={<MenuPage />} />
                <Route path="workouts" element={<WorkoutsPage />} />
                <Route path="history" element={<HistoryPage />} />
                <Route path="running" element={<RunningPage />} />
                <Route path="cycling" element={<CyclingPage />} />
                <Route path="trainers" element={<TrainersPage />} />
                <Route path="knowledge-zone" element={<KnowledgeZonePage />} />
                <Route path="exercises" element={<ExercisesPage />} />
                <Route element={<RequireRole roles={['trainer']} />}>
                  <Route path="trainer-panel" element={<TrainerPanelPage />} />
                </Route>
                <Route element={<RequireFullAccount />}>
                  <Route path="challenges" element={<ChallengesPage />} />
                  <Route path="social" element={<SocialPage />} />
                </Route>
              </Routes>
            </Suspense>
          </ScreenErrorBoundary>
        </div>
      </div>
    </aside>
  );
}
