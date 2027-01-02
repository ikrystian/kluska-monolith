import {
  Activity,
  Award,
  BarChart3,
  Bike,
  BookOpen,
  CalendarDumbbell,
  CheckSquare,
  ClipboardList,
  Compass,
  Droplets,
  Dumbbell,
  Flag,
  Footprints,
  History,
  IdCard,
  Images,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  Map,
  MessageSquare,
  Newspaper,
  NotebookPen,
  PawPrint,
  Play,
  PushUp,
  Recap,
  Ruler,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  SquarePen,
  SquarePlus,
  Sunrise,
  TrendingUp,
  Trophy,
  UserCheck,
  UserPlus,
  Users2,
  UtensilsCrossed,
  Whistle,
} from '@/components/animated-icons';
import type { AnimatedIcon } from '@/components/animated-icons';
import type { UserProfile } from '@/lib/types';
import { t } from '@/i18n';

export type NavRole = UserProfile['role'];

export interface NavLeaf {
  href: string;
  label: string;
  icon: AnimatedIcon;
  /** One-line hint shown in search results and tooltips. */
  description?: string;
  /** Extra words the menu search should match (synonyms, features on the screen). */
  keywords?: string[];
  /** Roles that get this entry in their menu; everyone when omitted. */
  roles?: NavRole[];
  /** Domain colour when it differs from the group's (running in Trening is blue). */
  color?: string;
}

export interface NavGroup {
  label: string;
  icon: AnimatedIcon;
  /** CSS colour that identifies the group everywhere in the menu. */
  color: string;
  items: NavLeaf[];
  /** Roles that get this group in their menu; everyone when omitted. */
  roles?: NavRole[];
}

export type NavEntry = NavLeaf | NavGroup;

export function isNavGroup(entry: NavEntry): entry is NavGroup {
  return 'items' in entry;
}

/**
 * Single source of truth for the athlete section's navigation, shared by the
 * "Menu" tab and the header's screen title.
 *
 * Colours are the domain tokens, so a destination reads the same here as on
 * the screen behind it: training is orange, running blue, food amber, habits
 * green, the coach violet. Screens without a domain of their own take a colour
 * their neighbours don't have, so the menu can be scanned by colour. A leaf's
 * own `color` wins over its group's.
 */
export const athleteNavItems: NavEntry[] = [
  { href: '/athlete/dashboard', icon: LayoutDashboard, label: t('Dziś'), description: t('Twój dzień w skrócie') },
  {
    label: t('Dla trenera'),
    icon: Award,
    color: 'hsl(var(--social))',
    roles: ['trainer'],
    items: [
      { href: '/athlete/trainer-panel', label: t('Panel trenera'), icon: LayoutGrid, color: 'hsl(var(--social))', description: t('Podopieczni, plany i sesje'), keywords: [t('trener'), t('podopieczni'), t('klienci'), t('zarządzanie'), t('coach')] },
      { href: '/athlete/knowledge-zone/manage', label: t('Zarządzaj artykułami'), icon: SquarePen, color: 'hsl(var(--run))', description: t('Baza wiedzy i publikacje'), keywords: [t('artykuły'), t('porady'), t('wiedza'), t('publikacje'), t('edycja'), t('trener')] },
    ],
  },
  {
    label: t('Trening'),
    icon: Dumbbell,
    color: 'hsl(var(--strength))',
    items: [
      { href: '/athlete/log', label: t('Trenuj teraz'), icon: Play, description: t('Rozpocznij sesję treningową'), keywords: [t('start'), t('sesja'), t('siłownia'), t('trening')] },
      { href: '/athlete/workouts', label: t('Szablony'), icon: ClipboardList, description: t('Twoje zapisane treningi'), keywords: [t('treningi'), t('workout'), t('rutyna')] },
      { href: '/athlete/plans', label: t('Plany'), icon: CalendarDumbbell, color: 'hsl(var(--chart-4))', description: t('Plany publiczne na cały tydzień'), keywords: [t('plan'), t('trening'), 'fbw', 'push pull legs', 'ppl'] },
      { href: '/athlete/workouts/create', label: t('Nowy trening'), icon: SquarePlus, description: t('Stwórz własny szablon'), keywords: [t('kreator'), t('nowy'), t('stwórz'), t('szablon'), t('plan')] },
      { href: '/athlete/exercises', label: t('Ćwiczenia'), icon: Dumbbell, description: t('Baza z instrukcjami'), keywords: [t('atlas'), t('technika'), t('mięśnie'), t('baza')] },
      { href: '/athlete/running', label: t('Bieganie'), icon: Footprints, color: 'hsl(var(--run))', description: t('Biegi z GPS i Stravy'), keywords: [t('bieg'), 'strava', 'gps', t('trasa'), t('wyzwania')] },
      { href: '/athlete/cycling', label: t('Rower'), icon: Bike, color: 'hsl(var(--ride))', description: t('Rower stacjonarny i jazdy'), keywords: [t('rower'), t('rowerek'), t('stacjonarny'), t('spinning'), t('kolarstwo'), t('jazda')] },
      { href: '/athlete/pushups', label: t('Pompki'), icon: PushUp, description: t('Plan od zera do 100 pompek'), keywords: [t('pompki'), 'push-ups', 'pushups', t('100 pompek'), t('test'), t('licznik'), t('plan'), t('klatka'), t('wyzwanie')] },
      { href: '/athlete/history', label: t('Historia'), icon: History, color: 'hsl(var(--social))', description: t('Treningi, biegi, rower, zaplanowane i z trenerem'), keywords: [t('dziennik'), t('log'), t('poprzednie'), t('kalendarz'), t('terminarz'), t('harmonogram'), t('plan'), t('treningi'), t('sesje')] },
    ],
  },
  {
    label: t('Na co dzień'),
    icon: Sunrise,
    color: 'hsl(var(--food))',
    items: [
      { href: '/athlete/nutrition', label: t('Dziennik'), icon: NotebookPen, color: 'hsl(var(--food))', description: t('Dziennik posiłków i makro'), keywords: [t('jedzenie'), t('posiłki'), t('makro'), 'kcal', t('białko'), t('dieta')] },
      { href: '/athlete/hydration', label: t('Nawodnienie'), icon: Droplets, color: 'hsl(var(--run))', description: t('Woda i inne napoje na dziś'), keywords: [t('woda'), t('picie'), t('napoje'), t('szklanka'), t('przypomnienia'), t('kawa'), t('herbata')] },
      { href: '/athlete/shopping-list', label: t('Lista zakupów'), icon: ShoppingCart, color: 'hsl(var(--food))', description: t('Składniki z przepisów i własne pozycje'), keywords: [t('zakupy'), t('sklep'), t('składniki'), t('przepisy'), t('produkty'), t('lista')] },
      { href: '/athlete/habits', label: t('Nawyki'), icon: CheckSquare, color: 'hsl(var(--chart-5))', description: t('Codzienne nawyki i serie'), keywords: [t('rutyna'), t('woda'), t('sen'), t('codziennie')] },
      { href: '/athlete/diet', label: t('Plan diety'), icon: UtensilsCrossed, color: 'hsl(var(--food))', description: t('Jadłospis od trenera'), keywords: [t('jadłospis'), t('przepisy'), t('menu'), t('dieta')] },
    ],
  },
  {
    label: t('Postępy'),
    icon: TrendingUp,
    color: 'hsl(var(--chart-5))',
    items: [
      { href: '/athlete/progress', label: t('Wykresy'), icon: BarChart3, color: 'hsl(var(--run))', description: t('Objętość, 1RM, waga'), keywords: [t('postępy'), t('progres'), t('siła'), t('objętość'), t('rekordy'), '1rm'] },
      { href: '/athlete/recap', label: t('Podsumowanie'), icon: Recap, color: 'hsl(var(--strength))', description: t('Tydzień i miesiąc w liczbach'), keywords: [t('tydzień'), t('miesiąc'), t('raport'), t('statystyki'), t('udostępnij')] },
      { href: '/athlete/measurements', label: t('Pomiary'), icon: Ruler, color: 'hsl(var(--ride))', description: t('Waga, obwody i zdjęcia'), keywords: [t('waga'), t('obwody'), t('sylwetka'), t('zdjęcia')] },
      { href: '/athlete/health', label: t('Zdrowie'), icon: Activity, color: 'hsl(var(--chart-5))', description: t('Kroki, sen, tętno'), keywords: [t('kroki'), t('sen'), t('tętno'), t('puls'), t('kalorie'), t('regeneracja'), t('zegarek'), 'hrv', 'google health', 'health connect', 'fitbit', 'pixel watch'] },
      { href: '/athlete/goals', label: t('Cele i nagrody'), icon: Trophy, color: 'hsl(var(--food))', description: t('Cele, osiągnięcia, nagrody i ranking'), keywords: [t('cele'), t('osiągnięcia'), t('odznaki'), t('trofea'), t('nagrody'), t('grywalizacja'), t('gamification'), 'fitcoins', t('poziom'), 'xp', t('ranking')] },
      { href: '/athlete/pet', label: t('Zwierzak'), icon: PawPrint, color: 'hsl(var(--social))', description: t('Pupil, sklep i ubranka za FitCoiny'), keywords: [t('zwierzak'), t('pupil'), t('chomik'), t('lis'), t('niedźwiadek'), t('sarenka'), t('mrówkojad'), t('sklep'), t('karmienie'), 'fitcoins', 'tamagotchi'] },
    ],
  },
  {
    label: t('Twój trener'),
    icon: UserCheck,
    color: 'hsl(var(--social))',
    items: [
      { href: '/athlete/workout-plans', label: t('Mój program'), icon: Layers, color: 'hsl(var(--strength))', description: t('Program od trenera'), keywords: [t('plan'), t('trener'), t('etapy')] },
      { href: '/athlete/chat', label: t('Czat'), icon: MessageSquare, color: 'hsl(var(--run))', description: t('Rozmowy z trenerem'), keywords: [t('wiadomości'), t('trener'), t('rozmowa')] },
      { href: '/athlete/trainers', label: t('Trenerzy'), icon: Whistle, description: t('Trenerzy osobiści'), keywords: [t('trenerzy'), t('coach'), t('współpraca'), t('personalny')] },
    ],
  },
  {
    label: t('Ekipa'),
    icon: Users2,
    color: 'hsl(var(--social))',
    items: [
      { href: '/athlete/social', label: t('Aktywność znajomych'), icon: Newspaper, description: t('Treningi, biegi i statusy'), keywords: [t('social'), t('feed'), t('znajomi'), t('tablica')] },
      { href: '/athlete/social?tab=discover', label: t('Odkrywaj'), icon: Images, color: 'hsl(var(--chart-4))', description: t('Zdjęcia społeczności'), keywords: [t('posty'), t('zdjęcia'), t('tablica'), t('social')] },
      { href: '/athlete/social?tab=people', label: t('Ludzie'), icon: UserPlus, description: t('Znajomi, zaproszenia, okolica'), keywords: [t('przyjaciele'), t('zaproszenia'), t('blisko'), t('okolica'), t('social')] },
      { href: '/athlete/challenges', label: t('Wyzwania'), icon: Flag, color: 'hsl(var(--run))', description: t('Biegowe wyścigi ze znajomymi'), keywords: [t('wyzwanie'), t('wyzwania'), t('rywalizacja'), t('wyścig'), t('bieg'), t('znajomi'), t('pojedynek'), t('challenge')] },
    ],
  },
  {
    // Not "Odkrywaj": that is already a destination in Ekipa.
    label: t('Wiedza i miejsca'),
    icon: Compass,
    color: 'hsl(var(--run))',
    items: [
      { href: '/athlete/knowledge-zone', label: t('Baza wiedzy'), icon: BookOpen, color: 'hsl(var(--run))', description: t('Artykuły i porady'), keywords: [t('artykuły'), t('porady'), t('blog'), t('wiedza')] },
      { href: '/athlete/map', label: t('Mapa siłowni'), icon: Map, color: 'hsl(var(--strength))', description: t('Siłownie w okolicy'), keywords: [t('siłownie'), t('gym'), t('mapa')] },
      { href: '/athlete/whats-new', label: t('Nowości'), icon: Sparkles, color: 'hsl(var(--food))', description: t('Co nowego w aplikacji'), keywords: [t('nowe funkcje'), t('aktualizacje'), t('zmiany'), t('co nowego'), 'changelog'] },
      { href: '/athlete/shop', label: t('Sklep'), icon: ShoppingBag, color: 'hsl(var(--chart-5))', description: t('Bluzy i koszulki leniwakluska'), keywords: [t('sklep'), t('merch'), t('bluzy'), t('bluza'), t('koszulki'), t('koszulka'), t('ubrania'), t('odzież'), t('t-shirt'), t('hoodie'), t('zakupy')] },
    ],
  },
  {
    // Profil is on the bottom bar under "Ty", while Ustawienia is displayed in
    // the menu and accessible from the profile header.
    label: t('Ustawienia'),
    icon: SlidersHorizontal,
    color: 'hsl(var(--primary))',
    items: [
      { href: '/athlete/you', label: t('Profil'), icon: IdCard, color: 'hsl(var(--primary))', description: t('Podsumowanie, poziom, dane profilu'), keywords: [t('podsumowanie'), t('wizytówka'), t('statystyki'), t('kilometry'), t('tony'), t('czołgi'), t('równik'), t('konto'), t('awatar'), t('zdjęcie'), t('imię'), t('email'), t('siłownie'), t('poziom'), 'xp'] },
      { href: '/athlete/settings', label: t('Ustawienia'), icon: SlidersHorizontal, color: 'hsl(var(--primary))', description: t('Motyw, powiadomienia, integracje'), keywords: [t('motyw'), t('prywatność'), t('ciemny'), t('jasny'), t('powiadomienia'), t('push'), 'strava', 'spotify', t('integracje'), t('wibracje'), t('przerwa'), 'gps', t('lokalizacja'), t('aparat'), t('offline'), t('wyloguj')] },
    ],
  },
];

/** Every destination flattened, for href lookups. */
export const athleteNavLeaves: NavLeaf[] = athleteNavItems.flatMap(entry =>
  isNavGroup(entry) ? entry.items : [entry]
);

/** The menu one role sees: entries restricted to other roles are left out. */
export function navItemsForRole(role: NavRole | undefined): NavEntry[] {
  return athleteNavItems.filter(entry => !entry.roles || (role !== undefined && entry.roles.includes(role)));
}

/** Destinations `role` can reach, flattened. */
export function navLeavesForRole(role: NavRole | undefined): NavLeaf[] {
  return navItemsForRole(role).flatMap(entry => (isNavGroup(entry) ? entry.items : [entry]));
}

export function findNavLeaf(pathname: string): NavLeaf | undefined {
  return athleteNavLeaves.find(leaf => leaf.href === pathname);
}

/**
 * Whether a nav link points at the current screen. Some links open a tab of a
 * screen via a query param (`/athlete/social?tab=people`); those match on the
 * param, and the plain link to the same screen stays active only while none
 * of its tab links does.
 */
export function isNavLeafActive(href: string, pathname: string, search: string): boolean {
  const [path, query] = href.split('?');
  if (path !== pathname) return false;

  const current = new URLSearchParams(search);
  if (query) {
    return [...new URLSearchParams(query)].every(([key, value]) => current.get(key) === value);
  }

  return !athleteNavLeaves.some(
    leaf => leaf.href.startsWith(`${path}?`) && isNavLeafActive(leaf.href, pathname, search)
  );
}

/** The group a destination belongs to, for its colour and heading. */
export function findNavGroup(href: string): NavGroup | undefined {
  return athleteNavItems.filter(isNavGroup).find(group => group.items.some(item => item.href === href));
}

/** The colour a destination is drawn in: its own, else its group's, else neutral. */
export function navLeafColor(leaf: NavLeaf): string {
  return leaf.color ?? findNavGroup(leaf.href)?.color ?? 'hsl(var(--muted-foreground))';
}

/** Screens for finding a trainer; hidden from the menu and search once one is assigned. */
const WITHOUT_TRAINER_HREFS = ['/athlete/trainers'];

export function isLeafVisible(leaf: NavLeaf, hasTrainer: boolean): boolean {
  return !(hasTrainer && WITHOUT_TRAINER_HREFS.includes(leaf.href));
}

/** Lower-cased, diacritics stripped — "ćwiczenia" matches "cwiczenia". */
function normalize(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/ß/g, 'ss').toLowerCase();
}

/**
 * Destinations matching every word of `query` against label, description,
 * keywords and group name. Label matches rank first, then keyword matches.
 */
export function searchNavLeaves(query: string, role: NavRole | undefined): NavLeaf[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  return navLeavesForRole(role)
    .map(leaf => {
      const label = normalize(leaf.label);
      const haystack = normalize(
        [leaf.label, leaf.description ?? '', ...(leaf.keywords ?? []), findNavGroup(leaf.href)?.label ?? ''].join(' ')
      );
      if (!words.every(word => haystack.includes(word))) return null;
      const keywords = (leaf.keywords ?? []).map(normalize);
      const score =
        words.filter(word => label.includes(word)).length * 2 +
        (label.startsWith(words[0]) ? 2 : 0) +
        words.filter(word => keywords.some(keyword => keyword.startsWith(word))).length;
      return { leaf, score };
    })
    .filter((hit): hit is { leaf: NavLeaf; score: number } => hit !== null)
    .sort((a, b) => b.score - a.score)
    .map(hit => hit.leaf);
}

/**
 * Screens the bottom bar reaches directly. They anchor the app, so the header
 * shows their big title rather than a way back — there is nothing above them.
 */
export const ROOT_TITLES: Record<string, string> = {
  '/athlete/dashboard': 'leniwakluska',
  '/athlete/log': t('Trening'),
  '/athlete/diet': t('Dieta'),
  '/athlete/social': t('Ekipa'),
  '/athlete/chat': t('Czat'),
  '/athlete/menu': t('Menu'),
};

export const ROOT_PATHS = Object.keys(ROOT_TITLES);

export function isRootPath(pathname: string): boolean {
  return ROOT_PATHS.includes(pathname);
}

/** Screens where the header and bottom nav stay pinned while scrolling (infinite exercise list, the pet under its sticky room). */
export function keepsChromeVisible(pathname: string): boolean {
  return /^\/athlete\/(exercises|pet$)/.test(pathname);
}

/** Titles for screens that aren't nav destinations (details, editors). */
const EXTRA_TITLES: { match: RegExp; title: string }[] = [
  { match: /^\/athlete\/you\/edit$/, title: t('Edytuj profil') },
  { match: /^\/athlete\/trainers\/[^/]+$/, title: t('Trener') },
  { match: /^\/athlete\/trainer-panel\/[^/]+$/, title: t('Podopieczny') },
  { match: /^\/athlete\/social\/profile\/[^/]+$/, title: t('Profil') },
  { match: /^\/athlete\/social\/profile\/[^/]+\/achievements$/, title: t('Osiągnięcia') },
  { match: /^\/athlete\/surveys\/[^/]+$/, title: t('Ankieta') },
  { match: /^\/athlete\/challenges\/[^/]+$/, title: t('Wyzwanie') },
  { match: /^\/athlete\/templates$/, title: t('Szablony') },
  { match: /^\/athlete\/history\/[^/]+$/, title: t('Trening') },
  { match: /^\/athlete\/workouts\/create$/, title: t('Nowy trening') },
  { match: /^\/athlete\/workouts\/[^/]+\/edit$/, title: t('Edycja treningu') },
  { match: /^\/athlete\/workouts\/[^/]+$/, title: t('Trening') },
  { match: /^\/athlete\/running\/record$/, title: t('Bieg') },
  { match: /^\/athlete\/running\/.+$/, title: t('Bieg') },
  { match: /^\/athlete\/exercise\/[^/]+$/, title: t('Ćwiczenie') },
  { match: /^\/athlete\/pushups\/session$/, title: t('Pompki') },
  { match: /^\/athlete\/intervals\/session$/, title: t('Interwały') },
  { match: /^\/athlete\/knowledge-zone\/manage$/, title: t('Zarządzaj artykułami') },
  { match: /^\/athlete\/knowledge-zone\/manage\/new$/, title: t('Nowy artykuł') },
  { match: /^\/athlete\/knowledge-zone\/manage\/[^/]+$/, title: t('Edycja') },
  { match: /^\/athlete\/knowledge-zone\/[^/]+$/, title: t('Artykuł') },
];

/** Label for the current screen, or undefined when there is nothing sensible to show. */
export function getScreenTitle(pathname: string, search = '', userName?: string): string | undefined {
  // Tab links (`/athlete/social?tab=people`) title their own tab, not the screen's default one.
  if (search) {
    const activeLeafWithQuery = athleteNavLeaves.find(
      leaf => leaf.href.includes('?') && isNavLeafActive(leaf.href, pathname, search)
    );
    if (activeLeafWithQuery) return activeLeafWithQuery.label;
  }
  if (pathname === '/athlete/you' && userName?.trim()) return userName.trim();
  if (ROOT_TITLES[pathname]) return ROOT_TITLES[pathname];
  const activeLeaf = athleteNavLeaves.find(leaf => isNavLeafActive(leaf.href, pathname, search));
  return activeLeaf?.label ?? findNavLeaf(pathname)?.label ?? EXTRA_TITLES.find(e => e.match.test(pathname))?.title;
}
