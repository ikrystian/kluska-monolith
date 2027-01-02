import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { Check } from '@/components/icons';
import { staggerDelay } from '@/components/motion';
import { cn } from '@/lib/utils';
import { useColorScheme } from '@/lib/color-scheme';
import { plural, t } from '@/i18n';
import { useSnow } from '@/hooks/useSnow';
import { CardFrostHighlight, SnowflakeMark } from '@/components/winter/WinterAccents';
import { TileArrow } from '@/components/ui/pill';
import { SectionHeader } from '@/components/ui/section';
import { PhotoBackdrop } from '@/components/ui/photo-banner';
import trainingBg from '@/assets/goals/training.webp';
import caloriesBg from '@/assets/goals/calories.webp';
import mealsBg from '@/assets/goals/meals.webp';
import proteinBg from '@/assets/goals/protein.webp';
import habitsBg from '@/assets/goals/habits.webp';

export type DailyGoalId = 'training' | 'calories' | 'meals' | 'protein' | 'habits';
export type DailyGoalTone = 'primary' | 'protein' | 'food' | 'volt';

export interface DailyGoal {
  id: DailyGoalId;
  label: string;
  /** What the tile shouts: "990", "18:00", "Zrobiony". */
  value: string;
  /** The small line under the value: "z 2400 kcal", the workout's name. */
  detail: string;
  /** How far along the goal is, 0–1. Reaching 1 ticks it off. */
  progress: number;
  /** Countable goals (3 meals, 5 habits) get one gauge segment per step. */
  steps?: number;
  tone: DailyGoalTone;
  href: string;
  state?: unknown;
}

/** Wide dark photos with the subject in the right half, so a half-width tile shows just the subject. */
const PHOTO: Record<DailyGoalId, string> = {
  training: trainingBg,
  calories: caloriesBg,
  meals: mealsBg,
  protein: proteinBg,
  habits: habitsBg,
};

const FILL: Record<DailyGoalTone, string> = {
  primary: 'bg-primary',
  // The same colour as protein in the food diary (`MACROS`).
  protein: 'bg-[hsl(var(--chart-1))]',
  food: 'bg-food',
  volt: 'bg-volt',
};

/** Past this many steps the segments get too thin to count, so the gauge is one bar. */
const MAX_SEGMENTS = 8;

const isDone = (goal: DailyGoal) => goal.progress >= 1;
const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

function Gauge({ goal, index }: { goal: DailyGoal; index: number }) {
  const reduceMotion = useReducedMotion();
  const done = isDone(goal);
  const segments = goal.steps && goal.steps <= MAX_SEGMENTS ? goal.steps : 1;
  const filled = clamp01(goal.progress) * segments;

  return (
    <span aria-hidden className="mt-4 flex gap-1">
      {Array.from({ length: segments }, (_, i) => (
        <span key={i} className={"h-1.5 flex-1 overflow-hidden rounded-full bg-white/25"}>
          <motion.span
            className={cn('block h-full rounded-full', done ? 'bg-lime' : FILL[goal.tone])}
            initial={reduceMotion ? false : { width: 0 }}
            animate={{ width: `${clamp01(filled - i) * 100}%` }}
            transition={staggerDelay(index + i)}
          />
        </span>
      ))}
    </span>
  );
}

function GoalTile({ goal, index, wide }: { goal: DailyGoal; index: number; wide: boolean }) {
  const [accent] = useColorScheme();
  const done = isDone(goal);
  // Digits are narrow enough to go big; a word has to fit half the screen in any language.
  const numeric = /^\d/.test(goal.value);
  const summary = `${goal.label}: ${goal.value} ${goal.detail}`;

  return (
    <li className={cn('min-w-0', wide && 'col-span-2')}>
      <Link
        to={goal.href}
        state={goal.state}
        aria-label={done ? t('{summary}, zaliczone', { summary }) : summary}
        // The photo is dark in both themes, so the tile takes the dark accents of the active scheme.
        data-accent={accent}
        className={cn(
          'dark on-photo press-card relative isolate flex h-full flex-col overflow-hidden rounded-2xl bg-neutral-900 p-4',
          wide ? 'min-h-[10rem]' : 'min-h-[12.5rem]'
        )}
      >
        <PhotoBackdrop src={PHOTO[goal.id]} eager focus="100% 50%" />
        {done && <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] border-2 border-lime" />}

        <span className="flex h-6 items-center justify-between gap-1">
          <span className="min-w-0 truncate text-[0.9375rem] font-semibold">{goal.label}</span>
          <span className="flex shrink-0 items-center gap-1.5">
            {done && (
              <span className="grid h-6 w-6 place-items-center rounded-full bg-lime text-lime-foreground">
                <Check className="h-3.5 w-3.5" strokeWidth={3.5} />
              </span>
            )}
            <TileArrow onPhoto className="-mr-1.5 h-6 w-6" />
          </span>
        </span>

        <span className={cn('num mt-auto block truncate pt-4', numeric ? 'text-[3.25rem]' : 'text-[2.125rem]')}>{goal.value}</span>
        <span className="mt-1 block truncate text-[13px] tabular-nums text-foreground/85">{goal.detail}</span>
        <Gauge goal={goal} index={index} />
      </Link>
    </li>
  );
}

/**
 * "Cele dnia": today's targets as roomy tiles, two in a row. Each one leads with
 * the actual number over the goal's own photo and closes with a gauge; a
 * ticked-off goal gets a lime frame and a check. With an odd number of goals the first tile takes a full row, so
 * the grid never ends with a hole. Tapping a tile opens the screen where the
 * goal gets done.
 */
export function DailyGoals({ goals }: { goals: DailyGoal[] }) {
  const snow = useSnow();
  if (goals.length === 0) return null;

  const left = goals.filter(goal => !isDone(goal)).length;
  const odd = goals.length % 2 === 1;

  return (
    <section className="relative">
      {snow && <CardFrostHighlight />}
      <SectionHeader
        title={
          <span className="flex items-center gap-1.5">
            {t('Cele dnia')}
            {snow && <SnowflakeMark className="h-3.5 w-3.5 shrink-0 text-sky-400/80 dark:text-sky-300/80" />}
          </span>
        }
        note={
          left === 0 ? (
            <span className="text-volt">{t('Komplet. Dobra robota!')}</span>
          ) : left === goals.length ? (
            t('{goals} na dziś', { goals: plural(left, 'cel', 'cele', 'celów') })
          ) : (
            t('Jeszcze {goals} do zamknięcia dnia', { goals: plural(left, 'cel', 'cele', 'celów') })
          )
        }
      />

      <ol className="grid grid-cols-2 gap-3" aria-label={t('Cele na dziś')}>
        {goals.map((goal, index) => (
          <GoalTile key={goal.id} goal={goal} index={index} wide={odd && index === 0} />
        ))}
      </ol>
    </section>
  );
}
