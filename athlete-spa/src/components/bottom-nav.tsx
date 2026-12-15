import { useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CalendarDays, Dumbbell, House, LayoutGrid, Plus, Users, UtensilsCrossed, type LucideIcon } from 'lucide-react';
import { motion } from 'framer-motion';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { QuickAddSheet } from '@/components/quick-add-sheet';
import { useUserProfile } from '@/contexts/UserProfileContext';
import { keepsChromeVisible } from '@/lib/athlete-nav';
import { resolveMediaUrl } from '@/lib/api-client';
import { haptic } from '@/lib/haptics';
import { useIsTablet } from '@/hooks/useIsTablet';
import { useParticleMorph } from '@/hooks/useParticleMorph';
import { useProductUpdates } from '@/lib/product-updates';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';
import { useSnow } from '@/hooks/useSnow';
import { SnowCap, SnowEdge } from '@/components/winter/WinterAccents';

function TabLink({ href, label, icon: Icon, isActive, dot, children }: { href: string; label: string; icon?: LucideIcon; isActive: boolean; dot?: boolean; children?: React.ReactNode }) {
  return (
    <Link
      to={href}
      onClick={() => haptic('tap')}
      aria-label={label}
      aria-current={isActive ? 'page' : undefined}
      data-tab-key={href}
      title={label}
      className={cn(
        'relative flex h-full flex-col items-center justify-center gap-1 transition-colors active:opacity-70',
        isActive ? 'text-foreground' : 'text-muted-foreground'
      )}
    >
      {isActive && (
        <motion.span
          layoutId="tab-indicator"
          data-tab-indicator
          transition={{ type: 'spring', stiffness: 500, damping: 38 }}
          className="absolute inset-x-1 inset-y-1.5 rounded-full bg-foreground/[0.07] dark:bg-foreground/10"
        />
      )}
      <span data-tab-icon className="grid place-items-center">
        {Icon ? <Icon className="h-[22px] w-[22px]" strokeWidth={isActive ? 2.4 : 2} /> : children}
      </span>
      {dot && <span aria-hidden className="absolute left-1/2 top-2.5 ml-2.5 h-2 w-2 rounded-full bg-primary ring-2 ring-background" />}
      {/* <span className={cn('max-w-full truncate px-0.5 text-[11px] leading-none', isActive ? 'font-semibold' : 'font-medium')}>{label}</span> */}
    </Link>
  );
}

export function BottomNav() {
  const { pathname, search } = useLocation();
  const { userProfile } = useUserProfile();
  const [addOpen, setAddOpen] = useState(false);
  const isTablet = useIsTablet();
  const { unreadCount: unreadUpdates } = useProductUpdates();
  const snow = useSnow();
  const navRef = useRef<HTMLElement>(null);
  const particlesRef = useRef<HTMLCanvasElement>(null);

  // During an active workout session (/athlete/log?logId=...) the nav is
  // hidden so it doesn't cover the workout controls.
  const isActiveWorkoutSession = pathname === '/athlete/log' && new URLSearchParams(search).has('logId');

  const youActive = pathname === '/athlete/you' || pathname === '/athlete/you/edit' || pathname === '/athlete/profile';
  const menuActive = pathname === '/athlete/menu';
  const dietActive = pathname.startsWith('/athlete/diet') || pathname.startsWith('/athlete/nutrition');
  // Slides away with the header on scroll (same chrome state, same pinned screens).
  const keepNavVisible = keepsChromeVisible(pathname);

  const historyActive = pathname.startsWith('/athlete/history') || pathname.startsWith('/athlete/calendar');
  const activeTab =
    pathname === '/athlete/dashboard' ? '/athlete/dashboard'
      : pathname.startsWith('/athlete/log') ? '/athlete/log'
        : dietActive ? '/athlete/diet'
          : pathname.startsWith('/athlete/social') ? '/athlete/social'
            : isTablet && historyActive ? '/athlete/history'
              : !isTablet && menuActive ? '/athlete/menu'
                : youActive ? '/athlete/you'
                  : null;
  useParticleMorph(navRef, particlesRef, activeTab);

  if (isActiveWorkoutSession) {
    return null;
  }

  const userName = userProfile?.name?.trim();
  const youLabel = userName ? userName.split(/\s+/)[0] : t('Ty');

  return (
    <>
      <nav
        id="bottom-nav"
        ref={navRef}
        className={cn(
          'app-column pointer-events-none fixed inset-x-0 bottom-[var(--tabbar-gap)] z-40 px-3 transition-transform duration-300 ease-out',
          !keepNavVisible && 'group-data-[chrome=hidden]/chrome:translate-y-[calc(100%+var(--tabbar-gap)+1rem)]'
        )}
      >
        <div
          className={cn(
            'pointer-events-auto relative rounded-[1.75rem] border border-border/60 bg-background/80 px-1 shadow-[0_8px_30px_-6px_hsl(220_20%_2%/0.28),0_1px_2px_hsl(220_20%_2%/0.08)] backdrop-blur-2xl backdrop-saturate-150 dark:border-white/10 dark:bg-background/70',
            snow && 'border-sky-300/40 bg-gradient-to-t from-background/85 via-background/85 to-sky-100/30 dark:border-sky-200/20 dark:to-sky-950/30'
          )}
        >
          {snow && <NavSnowTrim className="absolute inset-x-8 -top-[7px] w-auto" />}
          <canvas ref={particlesRef} aria-hidden className="pointer-events-none absolute inset-x-0 -top-14 bottom-0 z-10 h-[calc(100%+3.5rem)] w-full" />
          <div data-tour="tab-bar" className="grid h-[var(--tabbar-h)] grid-cols-7">
            <TabLink href="/athlete/dashboard" label={t('Dziś')} icon={House} isActive={pathname === '/athlete/dashboard'} />
            <TabLink href="/athlete/log" label={t('Trening')} icon={Dumbbell} isActive={pathname.startsWith('/athlete/log')} />
            <TabLink href="/athlete/diet" label={t('Dieta')} icon={UtensilsCrossed} isActive={dietActive} />

            {/* Quick add sits in the middle of the floating bar. */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  haptic('impact');
                  setAddOpen(true);
                }}
                aria-label={t('Dodaj')}
                aria-expanded={addOpen}
                data-tour="quick-add"
                className={cn(
                  'tile-gradient-accent absolute left-1/2 top-1/2 grid h-12 w-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-primary text-primary-foreground shadow-lifted transition-transform active:scale-90',
                  snow && 'shadow-[0_0_16px_-2px_rgba(125,211,252,0.55)]'
                )}
              >
                <span aria-hidden className="absolute inset-[5px] rounded-full border border-black/15 dark:border-black/20" />
                {snow && <QuickAddSnowCap className="absolute -top-[5px] left-1/2 w-12 -translate-x-1/2" />}
                <Plus className={cn('h-6 w-6 transition-transform duration-200', addOpen && 'rotate-45')} strokeWidth={2.6} />
              </button>
            </div>

            <TabLink href="/athlete/social" label={t('Ekipa')} icon={Users} isActive={pathname.startsWith('/athlete/social')} />
            {/* On a tablet the menu is the left pane, so its slot goes to the calendar. */}
            {isTablet ? (
              <TabLink href="/athlete/history" label={t('Grafik')} icon={CalendarDays} isActive={historyActive} />
            ) : (
              <TabLink href="/athlete/menu" label={t('Menu')} icon={LayoutGrid} isActive={menuActive} dot={unreadUpdates > 0} />
            )}
            <TabLink href="/athlete/you" label={''} isActive={youActive}>
              <Avatar className={cn('h-[36px] w-[36px]', youActive && 'ring-2 ring-foreground ring-offset-1 ring-offset-background')}>
                {userProfile?.avatarUrl && <AvatarImage src={resolveMediaUrl(userProfile.avatarUrl)} alt="" />}
                <AvatarFallback className="bg-secondary text-[10px] font-semibold">
                  {userProfile?.name?.[0]?.toUpperCase() ?? t('Ty').charAt(0)}
                </AvatarFallback>
              </Avatar>
            </TabLink>
          </div>
        </div>
      </nav>

      <QuickAddSheet open={addOpen} onOpenChange={setAddOpen} />
    </>
  );
}
