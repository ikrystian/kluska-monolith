import { Check, Target } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DAYS_PER_LEVEL, getLevelPlan, type PushupPlanState } from '@/lib/pushups/plan';
import { levelLabel, levelRange, pushupsCount } from './pushups-format';
import { t } from '@/i18n';
import { SectionAction, SectionHeader } from '@/components/ui/section';

function Status({ kind }: { kind: 'done' | 'today' }) {
  return kind === 'today' ? (
    <span className="font-label rounded-sm bg-primary px-1.5 py-0.5 text-[9px] font-bold text-primary-foreground">{t('Dziś')}</span>
  ) : (
    <Check className="h-4 w-4 text-volt" aria-label={t('Zrobione')} />
  );
}

/** The six days of the current level and the test that closes it, one hairline row each. */
export function PushupsPlan({ state, onShowLevels }: { state: PushupPlanState; onShowLevels: () => void }) {
  const days = getLevelPlan(state.level);
  const doneCount = state.needsTest ? DAYS_PER_LEVEL : state.day - 1;

  return (
    <section>
      <SectionHeader
        kicker={t('Plan · {done}/{days} dni · wynik testu {range}', { done: doneCount, days: DAYS_PER_LEVEL, range: levelRange(state.level) })}
        title={levelLabel(state.level)}
        action={<SectionAction onClick={onShowLevels}>{t('Wszystkie poziomy')}</SectionAction>}
      />
      <ol className="stagger-rise divide-y divide-border border-y border-border">
        {days.map(day => {
          const done = state.needsTest || day.day < state.day;
          const today = !state.needsTest && day.day === state.day;
          return (
            <li key={day.day} className={cn('relative flex items-center gap-4 py-3', today && 'bg-secondary/60')}>
              {today && <span aria-hidden className="absolute inset-y-0 left-0 w-[3px] bg-primary" />}
              <div className="w-12 shrink-0 text-center">
                <p className={cn('num text-[2rem]', !done && !today && 'text-muted-foreground')}>{day.day}</p>
                <p className="font-label mt-0.5 text-[9px] font-bold text-muted-foreground">{t('Dzień')}</p>
              </div>
              <div className="min-w-0 flex-1">
                <p className={cn('num truncate text-[1.375rem] tracking-wide', !done && !today && 'text-muted-foreground')}>
                  {day.sets.map((reps, index) => (
                    <span key={index}>
                      {index > 0 && <span className="mx-1 text-muted-foreground/50">·</span>}
                      <span className={cn(index === day.sets.length - 1 && today && 'text-primary')}>
                        {reps}
                        {index === day.sets.length - 1 && '+'}
                      </span>
                    </span>
                  ))}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">{pushupsCount(day.total)}</p>
              </div>
              <div className="w-12 shrink-0 text-right">{done ? <Status kind="done" /> : today ? <Status kind="today" /> : null}</div>
            </li>
          );
        })}
        <li className={cn('relative flex items-center gap-4 py-3', state.needsTest && 'bg-secondary/60')}>
          {state.needsTest && <span aria-hidden className="absolute inset-y-0 left-0 w-[3px] bg-primary" />}
          <div className="grid w-12 shrink-0 place-items-center">
            <Target className={cn('h-6 w-6', state.needsTest ? 'text-primary' : 'text-muted-foreground')} />
          </div>
          <div className="min-w-0 flex-1">
            <p className={cn('text-[15px] font-semibold', !state.needsTest && 'text-muted-foreground')}>{t('Test — nowy poziom')}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">{t('Jak najwięcej pompek w jednej serii')}</p>
          </div>
          <div className="w-12 shrink-0 text-right">{state.needsTest && <Status kind="today" />}</div>
        </li>
      </ol>
    </section>
  );
}
