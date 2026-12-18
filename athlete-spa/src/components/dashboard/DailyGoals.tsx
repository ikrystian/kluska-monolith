import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { staggerDelay } from '@/components/motion';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { plural, t } from '@/i18n';
import { useSnow } from '@/hooks/useSnow';
import { CardFrostHighlight, SnowflakeMark } from '@/components/winter/WinterAccents';

export type DailyGoalTone = 'primary' | 'run' | 'food' | 'volt';

export interface DailyGoal {
  id: string;
  label: string;
  /** Where the goal stands, in the user's own units: "78 / 130 g", "o 18:00". */
  hint: string;
  /** How far along the goal is, 0–1. Reaching 1 ticks it off. */
  progress: number;
  tone: DailyGoalTone;
  href: string;
  state?: unknown;
}

const isDone = (goal: DailyGoal) => goal.progress >= 1;

const TEXT: Record<DailyGoalTone, string> = {
  primary: 'text-primary',
  run: 'text-run',
  food: 'text-food',
  volt: 'text-volt',
};

const FILL: Record<DailyGoalTone, string> = {
  primary: 'bg-primary',
  run: 'bg-run',
  food: 'bg-food',
  volt: 'bg-volt',
};

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

const TINT: Record<DailyGoalTone, string> = {
  primary: 'bg-primary/15',
  run: 'bg-run/15',
  food: 'bg-food/15',
  volt: 'bg-volt/15',
};

const BORDER: Record<DailyGoalTone, string> = {
  primary: 'border-primary',
  run: 'border-run',
  food: 'border-food',
  volt: 'border-volt',
};

/**
 * "Cele dnia": today's handful of targets as a scoreboard. Each goal is a column
 * that fills from the bottom in the goal's color, like a gauge, with the
 * percentage set big on top of it; a ticked-off goal fills lime and shows a
 * check. Tapping a column opens the screen where the goal gets done.
 */
export function DailyGoals({ goals }: { goals: DailyGoal[] }) {
  const snow = useSnow();
  const reduceMotion = useReducedMotion();
  if (goals.length === 0) return null;

  const doneCount = goals.filter(isDone).length;
  const left = goals.length - doneCount;
  const allDone = left === 0;

  return (
    <section className="relative">
      {snow && <CardFrostHighlight />}
      <div className="rule flex items-end justify-between gap-3 pt-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-1.5 font-display text-[1.375rem] font-extrabold uppercase leading-none">
            <span>{t('Cele dnia')}</span>
            {snow && <SnowflakeMark className="h-3.5 w-3.5 shrink-0 text-sky-400/80 dark:text-sky-300/80" />}
          </h2>
          <p className={cn('font-deck mt-1 truncate text-[1rem]', allDone ? 'text-volt' : 'text-muted-foreground')}>
            {allDone
              ? t('Komplet. Dobra robota!')
              : doneCount === 0
                ? t('{goals} na dziś', { goals: plural(left, 'cel', 'cele', 'celów') })
                : t('Jeszcze {goals} do zamknięcia dnia', { goals: plural(left, 'cel', 'cele', 'celów') })}
          </p>
        </div>
        <p className="num shrink-0" aria-label={t('{done} z {total} zaliczone', { done: doneCount, total: goals.length })}>
          <span className={cn('text-[2.5rem]', allDone && 'text-volt')}>{doneCount}</span>
          <span className="text-xl text-muted-foreground">/{goals.length}</span>
        </p>
      </div>

      {/* One segment per goal: the day's progress at a glance, before the detail. */}
      <div aria-hidden className="mt-3 flex gap-1">
        {goals.map(goal => (
          <span key={goal.id} className={cn('h-1 flex-1 rounded-[1px]', isDone(goal) ? 'bg-lime' : 'bg-border')} />
        ))}
      </div>

      <ol
        className="goals-for-today mt-3 grid gap-px overflow-hidden rounded-lg border border-border bg-border"
        style={{ gridTemplateColumns: `repeat(${goals.length}, minmax(0, 1fr))` }}
        aria-label={t('Cele na dziś')}
      >
        {goals.map((goal, index) => {
          const done = isDone(goal);
          const fraction = clamp01(goal.progress);
          return (
            <li key={goal.id} className="bg-background">
              <Link
                to={goal.href}
                state={goal.state}
                className="row-tap relative isolate flex h-[12.5rem] flex-col overflow-hidden p-3"
                aria-label={done ? t('{label}: {hint}, zaliczone', { label: goal.label, hint: goal.hint }) : t('{label}: {hint}', { label: goal.label, hint: goal.hint })}
              >
                {/* Gauge: quarter marks behind, the fill rising from the bottom. */}
                <span aria-hidden className="absolute inset-0 -z-10">
                  {[25, 50, 75].map(mark => (
                    <span key={mark} className="absolute inset-x-0 border-t border-dashed border-border/70" style={{ bottom: `${mark}%` }} />
                  ))}
                  <motion.span
                    className={cn('absolute inset-x-0 bottom-0 border-t-2', done ? 'border-lime bg-lime/20' : cn(BORDER[goal.tone], TINT[goal.tone]), fraction === 0 && 'border-t-0')}
                    initial={reduceMotion ? false : { height: 0 }}
                    animate={{ height: `${fraction * 100}%` }}
                    transition={staggerDelay(index)}
                  />
                </span>

                <span className="flex items-center justify-between gap-1">
                  <span className={cn('num text-[0.9375rem]', done ? 'text-volt' : 'text-muted-foreground/70')}>
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  {done && (
                    <motion.span
                      initial={reduceMotion ? false : { scale: 0.6 }}
                      animate={{ scale: 1 }}
                      className="grid h-6 w-6 place-items-center rounded-full bg-lime text-lime-foreground"
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={3.5} />
                    </motion.span>
                  )}
                </span>
                <span className="mt-1 block truncate font-display text-[1.0625rem] font-extrabold uppercase leading-none">
                  {goal.label}
                </span>

                <span className="mt-auto">
                  <span className={cn('num block text-[2.625rem]', done ? 'text-volt' : TEXT[goal.tone])}>
                    {Math.round(fraction * 100)}
                    <span className="text-[0.45em] text-muted-foreground">%</span>
                  </span>
                  <span className="mt-1 line-clamp-2 h-[2.5em] text-[12px] leading-tight tabular-nums text-muted-foreground">{goal.hint}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
