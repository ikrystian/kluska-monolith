import { Check, Trophy } from '@/components/icons';
import type { GoalView } from '@/hooks/useRewards';
import { formatNumber } from '@/components/rewards/reward-meta';
import { formatDate, t, tv } from '@/i18n';

/** Historia osiągniętych celów; każdy można upamiętnić trofeum ze zdjęciem. */
export function CompletedGoals({ goals, onMakeTrophy }: { goals: GoalView[]; onMakeTrophy: (goal: GoalView) => void }) {
  return (
    <ul className="stagger-rise divide-y divide-border/60 rounded-2xl bg-card">
      {goals.map(goal => (
        <li key={goal.id} className="flex items-center gap-3 p-3.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-lime text-lime-foreground">
            <Check className="h-[18px] w-[18px]" strokeWidth={3.5} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{goal.title}</span>
            <span className="block truncate text-xs tabular-nums text-muted-foreground">
              {formatNumber(goal.target)} {tv(goal.unit)}
              {goal.completedAt && ` · ${formatDate(new Date(goal.completedAt), 'd MMM yyyy')}`}
              {goal.pointsAwarded ? ` · ${t('+{points} XP', { points: goal.pointsAwarded })}` : ''}
            </span>
          </span>
          <button
            type="button"
            onClick={() => onMakeTrophy(goal)}
            aria-label={t('Zamień cel {title} w trofeum', { title: goal.title })}
            className="press grid h-11 w-11 shrink-0 place-items-center rounded-full text-food active:bg-secondary"
          >
            <Trophy className="h-[18px] w-[18px]" />
          </button>
        </li>
      ))}
    </ul>
  );
}
