import { useId, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTheme } from 'next-themes';
import { ChevronRight, LogOut, MessageSquare, Palette } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { CARD, CELL, ICON, SectionTitle } from '@/components/search/menu-ui';
import { useUserProfile } from '@/contexts/UserProfileContext';
import { useDoc, useUser } from '@/lib/db-hooks';
import type { UserProfile } from '@/lib/types';
import { TrainerAvatar } from '@/components/trainers/TrainerAvatar';
import { useAuth } from '@/contexts/AuthContext';
import { useRecentRoutes } from '@/hooks/useRecentRoutes';
import { useGamificationProfile } from '@/hooks/useGamification';
import { useProductUpdates } from '@/lib/product-updates';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import {
  isLeafVisible,
  isNavGroup,
  navItemsForRole,
  navLeavesForRole,
  type NavLeaf,
} from '@/lib/athlete-nav';
import { resolveMediaUrl } from '@/lib/api-client';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { photos, PHOTO_FOCUS } from '@/lib/photos';
import { AdSlot } from '@/components/ads/AdSlot';
import { plural, t } from '@/i18n';
import { useSnow } from '@/hooks/useSnow';
import { SnowflakeMark } from '@/components/winter/WinterAccents';

const APP_VERSION = __APP_VERSION__;

/**
 * The nav group the menu draws at the bottom as "Konto", next to the theme and logout.
 * Same `t()` call as the group's own label in `athlete-nav`, so they match in every language.
 */
const SETTINGS_GROUP = t('Ustawienia');
const PROFILE_HREF = '/athlete/you';
const SETTINGS_HREF = '/athlete/settings';

/** How many shortcuts the top strip holds: one row, never more. */
const SHORTCUT_COUNT = 4;
/** Shortcuts shown until the athlete has opened enough screens of their own. */
const DEFAULT_SHORTCUTS = ['/athlete/nutrition', '/athlete/history', '/athlete/progress', '/athlete/exercises'];

const THEME_OPTIONS = [
  { id: 'light', label: t('Jasny') },
  { id: 'dark', label: t('Ciemny') },
  { id: 'system', label: t('Auto') },
] as const;

/**
 * Keeps a one-letter word with the word after it, so a name that wraps never
 * ends a line on a stray "i" or "z" ("Grywalizacja / i nagrody").
 */
function tidyLabel(label: string) {
  return label.replace(/(^| )([aiouwz]) /gi, '$1$2\u00a0');
}

/** One destination of the directory: icon and name, two to a row. */
function DirectoryCell({ leaf, wide, badge }: { leaf: NavLeaf; wide?: boolean; badge?: number }) {
  const Icon = leaf.icon;
  return (
    <li className={cn('min-w-0', wide && 'xl:col-span-2')}>
      <Link to={leaf.href} onClick={() => haptic('tap')} className={cn(CELL, 'flex h-14 items-center gap-3 px-3.5')}>
        <Icon className={ICON} />
        <span className="line-clamp-2 min-w-0 flex-1 text-[15px] font-semibold leading-[1.2]">{tidyLabel(leaf.label)}</span>
        {badge ? (
          <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[11px] font-bold leading-none tabular-nums text-primary-foreground">
            <span className="sr-only">{t('Nowe')}: </span>
            {badge}
          </span>
        ) : null}
      </Link>
    </li>
  );
}

/** A nav group as a titled card of destinations. An odd last one takes the full row. */
function DirectorySection({ title, leaves }: { title: string; leaves: NavLeaf[] }) {
  const id = useId();
  const { unreadCount: unreadUpdates } = useProductUpdates();
  return (
    <section data-tour="menu-directory" aria-labelledby={id}>
      <SectionTitle id={id}>{title}</SectionTitle>
      <ul className={cn(CARD, 'grid grid-cols-2 sm:grid-cols-1 lg:grid-cols-2 [&>li:nth-child(odd)>a]:border-r sm:[&>li:nth-child(odd)>a]:border-r-0 lg:[&>li:nth-child(odd)>a]:border-r')}>
        {leaves.map((leaf, index) => (
          <DirectoryCell
            key={leaf.href}
            leaf={leaf}
            wide={leaves.length % 2 === 1 && index === leaves.length - 1}
            badge={leaf.href === '/athlete/whats-new' ? unreadUpdates : undefined}
          />
        ))}
      </ul>
    </section>
  );
}

/**
 * The screens this athlete actually uses, one tap from the top. Always a full
 * row in the menu's own order, so a shortcut keeps its place between visits.
 */
function Shortcuts({ leaves, snow }: { leaves: NavLeaf[]; snow: boolean }) {
  return (
    <section data-tour="menu-shortcuts" aria-labelledby="menu-shortcuts">
      <SectionTitle id="menu-shortcuts">{t('Szybki dostęp')}</SectionTitle>
      <ul className={cn('no-scrollbar -mx-4 flex snap-x gap-2 overflow-x-auto scroll-px-4 px-4', snow && 'pb-1')}>
        {leaves.map(leaf => {
          const photo = shortcutPhoto(leaf.href);
          return (
            <li key={leaf.href} className="w-[8.5rem] shrink-0 snap-start">
              <Link
                to={leaf.href}
                onClick={() => haptic('tap')}
                className="on-photo relative isolate flex aspect-[3/4] flex-col justify-end overflow-hidden rounded-xl bg-neutral-900 p-3 press"
              >
                <img src={photo} alt="" loading="lazy" className="absolute inset-0 -z-10 h-full w-full object-cover" style={{ objectPosition: PHOTO_FOCUS[photo] }} />
                <span aria-hidden className="photo-scrim-soft absolute inset-0 -z-10" />
                <span className="font-display line-clamp-2 text-[1.375rem] font-extrabold uppercase leading-[0.95]">{tidyLabel(leaf.label)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Which photo a shortcut wears: the scene the screen is about. */
function shortcutPhoto(href: string): string {
  const table: [string, string][] = [
    ['exercises', photos.chalk],
    ['history', photos.stairs],
    ['nutrition', photos.bowlBlack],
    ['diet', photos.chickenPlate],
    ['shopping', photos.mealPrep],
    ['progress', photos.sprintBlocks],
    ['measurements', photos.kettlebell],
    ['running', photos.runSunset],
    ['cycling', photos.ride],
    ['pushups', photos.chalkGreen],
    ['habits', photos.stretchSun],
    ['social', photos.crewCheer],
    ['challenges', photos.race],
    ['goals', photos.startDark],
    ['workouts', photos.liftSetup],
    ['log', photos.liftWoman],
    ['knowledge', photos.gymBench],
    ['trainers', photos.boxing],
  ];
  return table.find(([key]) => href.includes(key))?.[1] ?? photos.gymBench;
}

/** Who is signed in, with level and streak at a glance; opens the profile. */
function ProfileRow({ snow }: { snow: boolean }) {
  const { userProfile } = useUserProfile();
  const { stats } = useGamificationProfile();

  const name = userProfile?.name?.trim() || t('Sportowiec');
  const isTrainer = userProfile?.role === 'trainer';

  const facts: string[] = [];
  if (isTrainer) facts.push(t('Trener'));
  if (stats) {
    facts.push(t('Poziom {level}', { level: stats.level }));
    const streak = stats.streaks?.workout ?? 0;
    if (streak > 0) facts.push(t('seria {days}', { days: plural(streak, 'dzień', 'dni', 'dni') }));
    if (stats.currentFitCoins > 0) {
      facts.push(plural(stats.currentFitCoins, 'FitCoin', 'FitCoiny', 'FitCoinów'));
    }
  }

  return (
    <Link to={PROFILE_HREF} onClick={() => haptic('tap')} className={cn(CELL, 'flex items-center gap-3 px-3.5 py-3')}>
      <Avatar className={cn('h-10 w-10', snow && 'ring-2 ring-sky-300/55 dark:ring-sky-200/35')}>
        {userProfile?.avatarUrl && (
          <AvatarImage src={resolveMediaUrl(userProfile.avatarUrl)} alt="" className="object-cover" />
        )}
        <AvatarFallback className="bg-secondary text-sm font-semibold">{name.slice(0, 2).toUpperCase()}</AvatarFallback>
      </Avatar>
      <span className="flex-1">
        <span className="block truncate text-[15px] font-semibold leading-snug">{name}</span>
        <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">
          {facts.length > 0 ? facts.join(' · ') : t('Profil, statystyki i dane konta')}
        </span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" />
    </Link>
  );
}

/** The assigned trainer under the shortcuts: profile on tap, chat on the side. */
function TrainerBanner({ trainerId }: { trainerId: string }) {
  const { data: trainer } = useDoc<UserProfile>('users', trainerId);
  if (!trainer) return null;

  return (
    <section aria-labelledby="menu-trainer">
      <SectionTitle id="menu-trainer">{t('Twój trener')}</SectionTitle>
      <div className={cn(CARD, 'grid grid-cols-[1fr_auto]')}>
        <Link
          to={`/athlete/trainers/${trainer.id}`}
          onClick={() => haptic('tap')}
          className={cn(CELL, 'flex min-w-0 items-center gap-3 px-3.5 py-3')}
        >
          <TrainerAvatar trainer={trainer} className="h-12 w-12 text-base" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-semibold leading-snug">{trainer.name}</span>
            {trainer.location && (
              <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">{trainer.location}</span>
            )}
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" />
        </Link>
        <Link
          to="/athlete/chat"
          onClick={() => haptic('tap')}
          aria-label={t('Napisz do trenera')}
          className={cn(CELL, 'grid w-16 place-items-center')}
        >
          <MessageSquare className="h-5 w-5 text-primary" />
        </Link>
      </div>
    </section>
  );
}

/** Theme switch inline, so the most-changed setting needs no extra screen. */
function ThemeRow() {
  const { theme, setTheme } = useTheme();
  const current = theme ?? 'dark';

  return (
    <div className="flex h-14 items-center gap-3 bg-card pl-3.5 pr-2.5">
      <Palette className={ICON} />
      <p className="flex-1 text-[15px] font-semibold">{t('Motyw')}</p>
      <div role="radiogroup" aria-label={t('Motyw aplikacji')} className="flex shrink-0 gap-0.5 segmented rounded-md border border-border p-0.5">
        {THEME_OPTIONS.map(({ id, label }) => {
          const active = current === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => {
                haptic('tap');
                setTheme(id);
              }}
              className={cn(
                'press h-8 rounded-full px-2 text-[13px] font-semibold transition-colors min-[360px]:px-3',
                active ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground active:text-foreground'
              )}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * "Menu": every screen of the app on two short pages.
 *
 * Top to bottom: four shortcuts, then the nav groups in their fixed
 * order as a two-column directory, and the account — profile, settings, theme,
 * logout. A workout left running is the layout's mini-player, not a row here.
 * Icons stay one quiet colour so the names do the talking; the search in the
 * header keeps the one-line hints the directory drops. Groups come from `athlete-nav`, so a
 * new screen added there shows up here and in search without touching this file.
 */
export default function MenuPage() {
  const { userProfile } = useUserProfile();
  const { user } = useUser();
  const { logout } = useAuth();
  const navigate = useNavigate();
  const recentRoutes = useRecentRoutes();
  const isOnline = useOnlineStatus();
  const snow = useSnow();

  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);

  const role = userProfile?.role;

  const trainerId = userProfile?.trainerId;
  const hasTrainer = Boolean(trainerId);
  const isVisible = (leaf: NavLeaf) => isLeafVisible(leaf, hasTrainer);
  const groups = useMemo(
    () =>
      navItemsForRole(role)
        .filter(isNavGroup)
        .filter(group => group.label !== SETTINGS_GROUP)
        .map(group => ({ ...group, items: group.items.filter(isVisible) }))
        .filter(group => group.items.length > 0),
    [role, hasTrainer]
  );

  const settingsLeaf = useMemo(() => navLeavesForRole(role).find(leaf => leaf.href === SETTINGS_HREF), [role]);

  /** Screens opened lately, newest first. */
  const recentLeaves = useMemo(() => {
    const leaves = navLeavesForRole(role);
    return recentRoutes
      .map(href => leaves.find(leaf => leaf.href === href))
      .filter((leaf): leaf is NavLeaf => Boolean(leaf))
      .filter(isVisible);
  }, [recentRoutes, role, hasTrainer]);

  /** The same screens topped up with defaults to a full row, in menu order. */
  const shortcutLeaves = useMemo(() => {
    const leaves = navLeavesForRole(role);
    const picked = new Set(
      [...recentLeaves.map(leaf => leaf.href), ...DEFAULT_SHORTCUTS]
        .filter(href => leaves.some(leaf => leaf.href === href && isVisible(leaf)))
        .filter((href, index, all) => all.indexOf(href) === index)
        .slice(0, SHORTCUT_COUNT)
    );
    return leaves.filter(leaf => picked.has(leaf.href) && isVisible(leaf));
  }, [recentLeaves, role, hasTrainer]);

  const handleConfirmLogout = () => {
    haptic('impact');
    logout();
    navigate('/login');
  };

  return (
    <div className="page space-y-6 pb-8 pt-4!">
      <div className="stagger-rise space-y-6">
        {shortcutLeaves.length === SHORTCUT_COUNT && <Shortcuts leaves={shortcutLeaves} snow={snow} />}
        {trainerId && <TrainerBanner trainerId={trainerId} />}

        {groups.map(group => (
          <DirectorySection key={group.label} title={group.label} leaves={group.items} />
        ))}

        <section aria-labelledby="menu-account">
          <SectionTitle id="menu-account">{t('Konto')}</SectionTitle>
          <div className={cn(CARD, 'grid grid-cols-1')}>
            <ProfileRow snow={snow} />
            {settingsLeaf && (
              <Link
                to={settingsLeaf.href}
                onClick={() => haptic('tap')}
                className={cn(CELL, 'flex h-14 items-center gap-3 px-3.5')}
              >
                <settingsLeaf.icon className={ICON} />
                <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{settingsLeaf.label}</span>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" />
              </Link>
            )}
            <ThemeRow />
            <button
              type="button"
              onClick={() => {
                haptic('tap');
                setLogoutDialogOpen(true);
              }}
              className={cn(CELL, 'flex h-14 w-full items-center gap-3 px-3.5 text-left text-destructive')}
            >
              <LogOut className="h-5 w-5 shrink-0" />
              <span className="text-[15px] font-semibold">{t('Wyloguj się')}</span>
            </button>
          </div>

          <p className="mt-4 flex items-center justify-center gap-2 text-xs text-muted-foreground">
            {snow && <SnowflakeMark className="h-3.5 w-3.5 text-sky-400/80 dark:text-sky-300/80" />}
            <span>Leniwa Kluska {APP_VERSION}</span>
            <span aria-hidden>·</span>
            <span className="flex items-center gap-1.5">
              <span className={cn('h-1.5 w-1.5 rounded-full', isOnline ? 'bg-emerald-500' : 'bg-amber-500')} />
              {isOnline ? t('Online') : t('Offline')}
            </span>
          </p>
        </section>

        <AdSlot placement="menu" />
      </div>

      <AlertDialog open={logoutDialogOpen} onOpenChange={setLogoutDialogOpen}>
        <AlertDialogContent className="max-w-sm rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {user?.isGuest ? t('Konto gościa zostanie utracone') : t('Wylogować się?')}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm">
              {user?.isGuest
                ? t('Jesteś zalogowany jako gość na tym urządzeniu. Po wylogowaniu Twoje treningi, plany i historia zostaną bezpowrotnie usunięte.')
                : t('Zakończysz bieżącą sesję w aplikacji na tym urządzeniu.')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:gap-0">
            <AlertDialogCancel className="rounded-xl">{t('Anuluj')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmLogout}
              className="rounded-xl bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {user?.isGuest ? t('Usuń dane i wyloguj') : t('Wyloguj się')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
