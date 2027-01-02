import { useId, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTheme } from 'next-themes';
import { Bug, LogOut, MessageSquare, Palette } from '@/components/icons';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { CARD, CELL, LeafIcon, SectionTitle } from '@/components/search/menu-ui';
import { IconTile } from '@/components/ui/icon-tile';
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
  navLeafColor,
  navItemsForRole,
  navLeavesForRole,
  type NavLeaf,
} from '@/lib/athlete-nav';
import { resolveMediaUrl } from '@/lib/api-client';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { photos } from '@/lib/photos';
import { AdSlot } from '@/components/ads/AdSlot';
import { FeedbackSheet } from '@/components/feedback/FeedbackSheet';
import { plural, t } from '@/i18n';
import { useSnow } from '@/hooks/useSnow';
import { SnowflakeMark } from '@/components/winter/WinterAccents';
import { SegmentedControl } from '@/components/ui/segmented';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { PhotoBackdrop } from '@/components/ui/photo-banner';
import { RowChevron, TileArrow } from '@/components/ui/pill';

const APP_VERSION = __APP_VERSION__;

/** A menu card reaches past the `.page` side padding, so its lines run to the screen edges. */
const EDGE_CARD = cn(CARD, '-mx-4');

/**
 * The nav group the menu draws at the bottom as "Konto", next to the theme and logout.
 * Same `t()` call as the group's own label in `athlete-nav`, so they match in every language.
 */
const SETTINGS_GROUP = t('Ustawienia');
const PROFILE_HREF = '/athlete/you';
const SETTINGS_HREF = '/athlete/settings';

/** Temporarily off: hides the "Szybki dostęp" strip (bug on mobile). Set to true to bring it back. */
const SHORTCUTS_ENABLED = false;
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
  return (
    <li className={cn('min-w-0', wide && '@min-[20rem]:col-span-2')}>
      <Link to={leaf.href} onClick={() => haptic('tap')} className={cn(CELL, 'flex h-14 items-center gap-2 pl-3.5 pr-2.5')}>
        <LeafIcon leaf={leaf} />
        <span className="line-clamp-2 min-w-0 flex-1 text-sm font-semibold leading-[1.2] max-[374px]:text-[13px]">{tidyLabel(leaf.label)}</span>
        {badge ? (
          <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[11px] font-bold leading-none tabular-nums text-primary-foreground">
            <span className="sr-only">{t('Nowe')}: </span>
            {badge}
          </span>
        ) : null}
        <RowChevron className="-ml-2 h-3.5 w-3.5" />
      </Link>
    </li>
  );
}

/** A nav group as a titled card of destinations. An odd last one takes the full row. */
function DirectorySection({ title, leaves }: { title: string; leaves: NavLeaf[] }) {
  const id = useId();
  const { unreadCount: unreadUpdates } = useProductUpdates();
  return (
    <section data-tour="menu-directory" aria-labelledby={id} className="@container">
      <SectionTitle id={id}>{title}</SectionTitle>
      <ul className={cn(EDGE_CARD, 'grid grid-cols-1 @min-[20rem]:grid-cols-2 @min-[20rem]:[&>li:nth-child(odd):not(:last-child)>a]:border-r')}>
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
                className="on-photo relative isolate flex aspect-[3/2] flex-col justify-end overflow-hidden rounded-xl bg-neutral-900 p-3 press"
              >
                <PhotoBackdrop src={photo} soft />
                <TileArrow onPhoto className="absolute right-2 top-2 h-6 w-6" />
                <span aria-hidden className="absolute inset-x-0 bottom-0 h-1" style={{ backgroundColor: navLeafColor(leaf) }} />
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
    ['hydration', photos.locker],
    ['social', photos.crewCheer],
    ['challenges', photos.race],
    ['goals', photos.startDark],
    ['workouts', photos.liftSetup],
    ['/plans', photos.plateLoad],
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
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold leading-snug">{name}</span>
        <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">
          {facts.length > 0 ? facts.join(' · ') : t('Profil, statystyki i dane konta')}
        </span>
      </span>
      <RowChevron />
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
      <div className={cn(EDGE_CARD, 'grid grid-cols-[1fr_auto]')}>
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
          <RowChevron />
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

/** First thing in the menu while the app is new: tells about the first version and takes bugs and ideas. */
function FeedbackRow() {
  const [open, setOpen] = useState(false);

  return (
    <div className={cn(EDGE_CARD, 'border-t-0')}>
      <button
        type="button"
        onClick={() => {
          haptic('tap');
          setOpen(true);
        }}
        className={cn(CELL, 'flex w-full items-center gap-3 px-3.5 py-3 text-left')}
      >
        <IconTile icon={Bug} color="hsl(var(--primary))" />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold leading-snug">{t('Zgłoś błąd')}</span>
          <span className="mt-0.5 block text-[13px] text-muted-foreground">{t('Coś nie działa albo masz pomysł? Napisz')}</span>
        </span>
        <RowChevron />
      </button>
      <FeedbackSheet open={open} onOpenChange={setOpen} />
    </div>
  );
}

/** Theme switch inline, so the most-changed setting needs no extra screen. */
function ThemeRow() {
  const { theme, setTheme } = useTheme();
  const current = theme ?? 'dark';

  return (
    <div className="flex h-14 items-center gap-3 border-b border-border bg-background pl-3.5 pr-2.5">
      <IconTile icon={Palette} color="hsl(var(--social))" />
      <p className="flex-1 text-[15px] font-semibold">{t('Motyw')}</p>
      <SegmentedControl
        size="sm"
        label={t('Motyw aplikacji')}
        options={THEME_OPTIONS.map(({ id, label }) => ({ value: id, label }))}
        value={current}
        onChange={id => {
          haptic('tap');
          setTheme(id);
        }}
      />
    </div>
  );
}

/**
 * "Menu": every screen of the app on two short pages.
 *
 * Top to bottom: "Zgłoś błąd", four shortcuts, then the nav groups in their fixed
 * order as a two-column directory, and the account — profile, settings, theme,
 * logout. A workout left running is the layout's mini-player, not a row here.
 * Icons wear the colour of the screen behind them (`navLeafColor`); the search in the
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
        <div className="-mt-4">
          <FeedbackRow />
        </div>
        {SHORTCUTS_ENABLED && shortcutLeaves.length === SHORTCUT_COUNT && <Shortcuts leaves={shortcutLeaves} snow={snow} />}
        {trainerId && (
          <div data-tour="menu-trainer">
            <TrainerBanner trainerId={trainerId} />
          </div>
        )}

        {groups.map(group => (
          <DirectorySection key={group.label} title={group.label} leaves={group.items} />
        ))}

        <section aria-labelledby="menu-account" data-tour="menu-account">
          <SectionTitle id="menu-account">{t('Konto')}</SectionTitle>
          <div className={cn(EDGE_CARD, 'grid grid-cols-1')}>
            <ProfileRow snow={snow} />
            {settingsLeaf && (
              <Link
                to={settingsLeaf.href}
                onClick={() => haptic('tap')}
                className={cn(CELL, 'flex h-14 items-center gap-3 px-3.5')}
              >
                <LeafIcon leaf={settingsLeaf} />
                <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{settingsLeaf.label}</span>
                <RowChevron />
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
              <IconTile icon={LogOut} color="hsl(var(--destructive))" />
              <span className="text-[15px] font-semibold">{t('Wyloguj się')}</span>
            </button>
          </div>

          <p className="mt-4 flex items-center justify-center gap-2 text-xs text-muted-foreground">
            {snow && <SnowflakeMark className="h-3.5 w-3.5 text-sky-400/80 dark:text-sky-300/80" />}
            <span>Leniwa Kluska {APP_VERSION}</span>
            <span aria-hidden>·</span>
            <span className="flex items-center gap-1.5">
              <span className={cn('h-1.5 w-1.5 rounded-full', isOnline ? 'bg-success' : 'bg-warning')} />
              {isOnline ? t('Online') : t('Offline')}
            </span>
          </p>
        </section>

        <AdSlot placement="menu" />
      </div>

      <ConfirmDialog
        open={logoutDialogOpen}
        onOpenChange={setLogoutDialogOpen}
        title={user?.isGuest ? t('Konto gościa zostanie utracone') : t('Wylogować się?')}
        description={user?.isGuest
          ? t('To konto istnieje tylko na tym telefonie. Po wylogowaniu treningi, plany i historia przepadną. Tego nie da się cofnąć.')
          : t('Zakończysz bieżącą sesję w aplikacji na tym urządzeniu.')}
        confirmLabel={user?.isGuest ? t('Usuń dane i wyloguj') : t('Wyloguj się')}
        onConfirm={handleConfirmLogout}
      />
    </div>
  );
}
