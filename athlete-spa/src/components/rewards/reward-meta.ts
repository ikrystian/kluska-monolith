import {
  CalendarCheck,
  CalendarDays,
  CalendarRange,
  CheckCheck,
  Crown,
  Dumbbell,
  Flame,
  Footprints,
  Layers,
  MapPin,
  Medal,
  Repeat,
  Route,
  Ruler,
  Sun,
  Sunrise,
  Target,
  Timer,
  Trophy,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { GoalMetric, Rarity } from '@/hooks/useRewards';
import { localeTag, pluralForm, t } from '@/i18n';

/** Nazwy ikon przychodzą z katalogu na serwerze; nieznana → puchar. */
const ICONS: Record<string, LucideIcon> = {
  dumbbell: Dumbbell,
  zap: Zap,
  'calendar-check': CalendarCheck,
  flame: Flame,
  medal: Medal,
  target: Target,
  footprints: Footprints,
  'check-check': CheckCheck,
  ruler: Ruler,
  sunrise: Sunrise,
  sun: Sun,
  'map-pin': MapPin,
  crown: Crown,
  'calendar-days': CalendarDays,
  'calendar-range': CalendarRange,
  layers: Layers,
  repeat: Repeat,
  route: Route,
  timer: Timer,
};

export const rewardIcon = (name?: string): LucideIcon => (name && ICONS[name]) || Trophy;

export const RARITY: Record<Rarity, { label: string; color: string }> = {
  common: { label: t('Zwykłe'), color: 'hsl(var(--muted-foreground))' },
  rare: { label: t('Rzadkie'), color: 'hsl(var(--run))' },
  epic: { label: t('Epickie'), color: 'hsl(var(--social))' },
  legendary: { label: t('Legendarne'), color: 'hsl(var(--food))' },
};

export const rarityOf = (rarity: string) => RARITY[(rarity as Rarity) in RARITY ? (rarity as Rarity) : 'common'];

export const tint = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, transparent)`;

export interface GoalTemplate {
  metric: GoalMetric;
  label: string;
  /** Co dokładnie będzie liczone — pokazywane w formularzu. */
  hint: string;
  icon: LucideIcon;
  color: string;
  /** Jednostka celu; null = użytkownik wpisuje własną. */
  unit: string | null;
  /** Tytuł podpowiadany z wartości celu. */
  title: (target: string, exerciseName?: string) => string;
  targetLabel: string;
  placeholder: string;
}

/** Liczba z pola celu (przecinek lub kropka) do wyboru formy liczby mnogiej; ułamek zawsze bierze formę „many”. */
const countOf = (target: string) => {
  const value = Number(target.replace(',', '.'));
  return Number.isInteger(value) ? value : 5;
};

export const GOAL_TEMPLATES: GoalTemplate[] = [
  {
    metric: 'total_volume',
    label: t('Objętość'),
    hint: t('Liczy się samo: ciężar × powtórzenia z każdej odhaczonej serii, od dziś.'),
    icon: Dumbbell,
    color: 'hsl(var(--primary))',
    unit: 't',
    title: target => t('Podnieś łącznie {target} t', { target }),
    targetLabel: t('Ile ton chcesz podnieść?'),
    placeholder: '50',
  },
  {
    metric: 'workout_count',
    label: t('Treningi'),
    hint: t('Liczy się samo: każdy ukończony trening i bieg od dziś.'),
    icon: CalendarCheck,
    color: 'hsl(var(--primary))',
    unit: t('treningów'),
    title: target =>
      t('Zrób {count} {workouts}', { count: target, workouts: pluralForm(countOf(target), 'trening', 'treningi', 'treningów') }),
    targetLabel: t('Ile treningów chcesz zrobić?'),
    placeholder: '20',
  },
  {
    metric: 'exercise_max_weight',
    label: t('Rekord w ćwiczeniu'),
    hint: t('Liczy się samo: najcięższa odhaczona seria w wybranym ćwiczeniu.'),
    icon: Medal,
    color: 'hsl(var(--food))',
    unit: 'kg',
    title: (target, exercise) => t('{exercise}: {target} kg', { exercise: exercise ?? t('Ćwiczenie'), target }),
    targetLabel: t('Jaki ciężar chcesz osiągnąć?'),
    placeholder: '100',
  },
  {
    metric: 'body_weight',
    label: t('Waga ciała'),
    hint: t('Liczy się samo: z Twojego ostatniego pomiaru wagi.'),
    icon: Ruler,
    color: 'hsl(var(--social))',
    unit: 'kg',
    title: target => t('Waga {target} kg', { target }),
    targetLabel: t('Do jakiej wagi dążysz?'),
    placeholder: '80',
  },
  {
    metric: 'run_distance',
    label: t('Bieganie'),
    hint: t('Liczy się samo: kilometry z zapisanych biegów i ze Stravy, od dziś.'),
    icon: Footprints,
    color: 'hsl(var(--run))',
    unit: 'km',
    title: target => t('Przebiegnij {target} km', { target }),
    targetLabel: t('Ile kilometrów chcesz przebiec?'),
    placeholder: '100',
  },
  {
    metric: 'streak_days',
    label: t('Seria dni'),
    hint: t('Liczy się samo: kolejne dni z treningiem lub biegiem.'),
    icon: Flame,
    color: 'hsl(var(--primary))',
    unit: t('dni'),
    title: target =>
      t('{count} {days} aktywności z rzędu', { count: target, days: pluralForm(countOf(target), 'dzień', 'dni', 'dni') }),
    targetLabel: t('Ile dni z rzędu?'),
    placeholder: '14',
  },
  {
    metric: 'habit_days',
    label: t('Nawyki'),
    hint: t('Liczy się samo: każdy odhaczony nawyk od dziś.'),
    icon: CheckCheck,
    color: 'hsl(var(--volt))',
    unit: t('odhaczeń'),
    title: target =>
      t('Odhacz nawyki {count} {times}', { count: target, times: pluralForm(countOf(target), 'raz', 'razy', 'razy') }),
    targetLabel: t('Ile odhaczeń?'),
    placeholder: '30',
  },
  {
    metric: 'manual',
    label: t('Własny'),
    hint: t('Postęp wpisujesz samodzielnie — dla wszystkiego, czego aplikacja nie mierzy.'),
    icon: Target,
    color: 'hsl(var(--muted-foreground))',
    unit: null,
    title: () => '',
    targetLabel: t('Wartość docelowa'),
    placeholder: '100',
  },
];

export const templateFor = (metric: GoalMetric): GoalTemplate =>
  GOAL_TEMPLATES.find(template => template.metric === metric) ?? GOAL_TEMPLATES[GOAL_TEMPLATES.length - 1];

export const formatNumber = (value: number, digits = 1) =>
  value.toLocaleString(localeTag(), { maximumFractionDigits: digits });

/** Kilogramy jako tony, gdy robi się ich dużo: 850 kg, 12,4 t. */
export function formatVolume(kg: number): { value: string; unit: string } {
  if (kg >= 1000) return { value: formatNumber(kg / 1000, kg >= 100_000 ? 0 : 1), unit: 't' };
  return { value: formatNumber(kg, 0), unit: 'kg' };
}
