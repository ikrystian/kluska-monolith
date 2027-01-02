import { Check } from '@/components/icons';
import { motion, useReducedMotion } from 'framer-motion';
import { SectionHeader } from '@/components/ui/section';
import { cn } from '@/lib/utils';
import type { Habit } from '@/lib/types';
import { t } from '@/i18n';

/**
 * Tick habits right here, without opening the habits screen: a checklist with
 * a segment per habit on top, so the day's progress shows before the detail.
 */
export function HabitsToday({ habits, isDone, onToggle, doneCount }: { habits: Habit[]; isDone: (id: string) => boolean; onToggle: (id: string) => void; doneCount: number }) {
  const reduceMotion = useReducedMotion();
  const allDone = doneCount === habits.length;

  return (
    <section>
      <SectionHeader title={t('Nawyki')} href="/athlete/habits" linkLabel={t('Zarządzaj')} />

      <div className="flex items-end justify-between gap-3">
        <p className={cn('font-deck text-[1rem]', allDone ? 'text-volt' : 'text-muted-foreground')}>
          {allDone ? t('Wszystko odhaczone na dziś.') : t('Odhacz od razu, jak zrobisz.')}
        </p>
        <p className="num shrink-0" aria-label={t('{done} z {total} zaliczone', { done: doneCount, total: habits.length })}>
          <span className={cn('text-[2rem]', allDone && 'text-volt')}>{doneCount}</span>
          <span className="text-base text-muted-foreground">/{habits.length}</span>
        </p>
      </div>

      <div aria-hidden className="mt-2 flex gap-1">
        {habits.map(habit => (
          <span key={habit.id} className={cn('h-1 flex-1 rounded-[1px] transition-colors', isDone(habit.id) ? 'bg-volt' : 'bg-border')} />
        ))}
      </div>

      <ul className="stagger-rise mt-3 divide-y divide-border border-y border-border">
        {habits.map(habit => {
          const done = isDone(habit.id);
          return (
            <li key={habit.id}>
              <button
                type="button"
                onClick={() => onToggle(habit.id)}
                aria-pressed={done}
                aria-label={done ? t('{name}: zrobione', { name: habit.name }) : t('{name}: do zrobienia', { name: habit.name })}
                className="row-tap flex w-full items-center gap-3.5 py-3 text-left"
              >
                <span className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-md border text-[1.375rem] transition-colors', done ? 'border-transparent bg-volt/15' : 'border-border')}>
                  {habit.icon || '💪'}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn('block truncate text-[16px] font-semibold leading-tight transition-colors', done && 'text-muted-foreground line-through decoration-volt/70 decoration-2')}>
                    {habit.name}
                  </span>
                  {habit.description && <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">{habit.description}</span>}
                </span>
                <span
                  className={cn(
                    'grid h-8 w-8 shrink-0 place-items-center rounded-md border-2 transition-colors',
                    done ? 'border-volt bg-volt text-volt-foreground' : 'border-foreground/25 text-transparent'
                  )}
                >
                  {done && (
                    <motion.span initial={reduceMotion ? false : { scale: 0.4 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 520, damping: 22 }}>
                      <Check className="h-4 w-4" strokeWidth={3.5} />
                    </motion.span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
