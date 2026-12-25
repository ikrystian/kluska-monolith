import { useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CalendarDays, Dumbbell, House, Menu, MessageCircle, Plus, Users, UtensilsCrossed, type LucideIcon } from 'lucide-react';
import { motion } from 'framer-motion';
import { useUnreadChatCount } from '@/components/chat/hooks/useConversations';
import { QuickAddSheet } from '@/components/quick-add-sheet';
import { keepsChromeVisible } from '@/lib/athlete-nav';
import { haptic } from '@/lib/haptics';
import { useIsTablet } from '@/hooks/useIsTablet';
import { useParticleMorph } from '@/hooks/useParticleMorph';
import { useProductUpdates } from '@/lib/product-updates';
import { cn } from '@/lib/utils';
import { plural, t } from '@/i18n';
import { useSnow } from '@/hooks/useSnow';
import { SnowCap, SnowEdge } from '@/components/winter/WinterAccents';

interface TabLinkProps {
  href: string;
  label: string;
  icon: LucideIcon;
  isActive: boolean;
  /** Something new behind the tab, without a number. */
  dot?: boolean;
  /** Number of unread items; hidden at zero. */
  count?: number;
  /** Full name for screen readers when the label alone doesn't say it all. */
  ariaLabel?: string;
}

function TabLink({ href, label, icon: Icon, isActive, dot, count = 0, ariaLabel }: TabLinkProps) {
  return (
    <Link
      to={href}
      onClick={() => haptic('tap')}
      aria-label={ariaLabel}
      aria-current={isActive ? 'page' : undefined}
      data-tab-key={href}
      className={cn(
        'relative flex h-full min-w-0 flex-col items-center justify-center gap-1 transition-colors active:opacity-70',
        isActive ? 'text-foreground' : 'text-muted-foreground'
      )}
    >
      {isActive && (
        <motion.span
          layoutId="tab-indicator"
          data-tab-indicator
          transition={{ type: 'spring', stiffness: 500, damping: 38 }}
          className="absolute inset-x-3 top-0 h-[2px] bg-foreground"
        />
      )}
      <span className="relative grid h-7 place-items-center">
        <span data-tab-icon className="grid place-items-center">
          <Icon className="h-[22px] w-[22px]" strokeWidth={isActive ? 2.4 : 2} />
        </span>
        {dot && <span aria-hidden className="absolute -right-1 top-0.5 h-2 w-2 rounded-full bg-primary ring-2 ring-background" />}
        {count > 0 && (
          <span aria-hidden className="absolute -top-0.5 left-1/2 ml-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold leading-none text-primary-foreground ring-2 ring-background">
            {count > 99 ? '99+' : count}
          </span>
        )}
      </span>
      <span className={cn('max-w-full truncate text-[10px] leading-none tracking-tight', isActive ? 'font-bold' : 'font-medium')}>{label}</span>
    </Link>
  );
}

export function BottomNav() {
  const { pathname, search } = useLocation();
  const [addOpen, setAddOpen] = useState(false);
  const isTablet = useIsTablet();
  const { unreadCount: unreadUpdates } = useProductUpdates();
  const unreadMessages = useUnreadChatCount();
  const snow = useSnow();
  const navRef = useRef<HTMLElement>(null);
  const particlesRef = useRef<HTMLCanvasElement>(null);

  // During an active workout session (/athlete/log?logId=...) the nav is
  // hidden so it doesn't cover the workout controls.
  const isActiveWorkoutSession = pathname === '/athlete/log' && new URLSearchParams(search).has('logId');

  const chatActive = pathname.startsWith('/athlete/chat');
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
            : chatActive ? '/athlete/chat'
              : isTablet && historyActive ? '/athlete/history'
                : !isTablet && menuActive ? '/athlete/menu'
                  : null;
  useParticleMorph(navRef, particlesRef, activeTab);

  if (isActiveWorkoutSession) {
    return null;
  }

  return (
    <>
      <nav
        id="bottom-nav"
        ref={navRef}
        className={cn(
          'app-column fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] transition-transform duration-300 ease-out',
          snow && 'border-sky-300/40 bg-gradient-to-t from-background/95 via-background/95 to-sky-100/20 dark:border-sky-200/20 dark:to-sky-950/20',
          !keepNavVisible && 'group-data-[chrome=hidden]/chrome:translate-y-full'
        )}
      >
        {snow && <SnowEdge edge="top" />}
        <canvas ref={particlesRef} aria-hidden className="pointer-events-none absolute inset-x-0 -top-14 bottom-0 z-10 h-[calc(100%+3.5rem)] w-full" />
        <div data-tour="tab-bar" className="grid h-[var(--tabbar-h)] grid-cols-7">
          <TabLink href="/athlete/dashboard" label={t('Dziś')} icon={House} isActive={pathname === '/athlete/dashboard'} />
          <TabLink href="/athlete/log" label={t('Trening')} icon={Dumbbell} isActive={pathname.startsWith('/athlete/log')} />
          <TabLink href="/athlete/diet" label={t('Dieta')} icon={UtensilsCrossed} isActive={dietActive} />

          {/* Quick add: the one solid block on the bar, flush with the tabs. */}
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
                'absolute left-1/2 top-1/2 grid h-11 w-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-lg bg-primary text-primary-foreground press',
                snow && 'shadow-[0_0_16px_-2px_rgba(125,211,252,0.55)]'
              )}
            >
              {snow && <SnowCap radius={8} />}
              <Plus className={cn('h-6 w-6 transition-transform duration-200', addOpen && 'rotate-45')} strokeWidth={2.6} />
            </button>
          </div>

          <TabLink href="/athlete/social" label={t('Ekipa')} icon={Users} isActive={pathname.startsWith('/athlete/social')} />
          <TabLink
            href="/athlete/chat"
            label={t('Czat')}
            icon={MessageCircle}
            isActive={chatActive}
            count={unreadMessages}
            ariaLabel={
              unreadMessages > 0
                ? t('Czat: {messages}', { messages: plural(unreadMessages, 'nowa wiadomość', 'nowe wiadomości', 'nowych wiadomości') })
                : undefined
            }
          />
          {/* On a tablet the menu is the left pane, so its slot goes to the calendar. */}
          {isTablet ? (
            <TabLink href="/athlete/history" label={t('Grafik')} icon={CalendarDays} isActive={historyActive} />
          ) : (
            <TabLink href="/athlete/menu" label={t('Menu')} icon={Menu} isActive={menuActive} dot={unreadUpdates > 0} />
          )}
        </div>
      </nav>

      <QuickAddSheet open={addOpen} onOpenChange={setAddOpen} />
    </>
  );
}
