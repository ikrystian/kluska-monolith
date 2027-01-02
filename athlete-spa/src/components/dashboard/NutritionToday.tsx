import { Link } from 'react-router-dom';
import { Plus } from '@/components/icons';
import { TileArrow } from '@/components/ui/pill';
import { SectionHeader } from '@/components/ui/section';
import { MacroStats } from '@/components/nutrition/MacroStats';
import { photos, PHOTO_FOCUS } from '@/lib/photos';
import { cn } from '@/lib/utils';
import type { DiaryGoal, DiaryTotals } from '@/lib/nutrition';
import { localeTag, t } from '@/i18n';
import { Progress } from '@/components/ui/progress';
import { Button } from '@/components/ui/button';

/**
 * Food today: a meal photo as the cover with the calories left set big on it
 * and a calorie gauge along its bottom edge; the three macros sit underneath.
 */
export function NutritionToday({ totals, goal }: { totals: DiaryTotals; goal: DiaryGoal | null }) {
  const remaining = goal ? goal.dailyCalories - totals.calories : null;
  const over = remaining !== null && remaining < 0;
  const eaten = goal && goal.dailyCalories > 0 ? Math.min(1, totals.calories / goal.dailyCalories) : 0;
  const fmt = (n: number) => Math.round(n).toLocaleString(localeTag());

  return (
    <section>
      <SectionHeader title={t('Jedzenie')} href="/athlete/nutrition" linkLabel={t('Dziennik')} />

      <div className="on-photo relative isolate overflow-hidden rounded-2xl bg-neutral-900">
        <img
          src={photos.bowlDark}
          alt=""
          loading="lazy"
          className="absolute inset-0 -z-10 h-full w-full object-cover"
          style={{ objectPosition: PHOTO_FOCUS[photos.bowlDark] }}
        />
        <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-black/85 via-black/55 to-black/10" />

        <div className="flex min-h-[12.5rem] flex-col justify-between p-4">
          <Link to="/athlete/nutrition" className="press-card block">
            <span className="flex items-center justify-between gap-2">
              <span className="eyebrow">{remaining === null ? t('Zjedzone dziś') : over ? t('Ponad cel') : t('Zostało na dziś')}</span>
              <TileArrow onPhoto className="-my-1" />
            </span>
            <p className={cn('font-poster mt-2 text-[4rem] tabular-nums', over && 'text-primary')}>
              {fmt(Math.abs(remaining ?? totals.calories))}
            </p>
            <p className="font-deck mt-1 text-[1.0625rem] text-foreground/80">
              {goal ? t('kcal · zjedzone {eaten} z {goal}', { eaten: fmt(totals.calories), goal: fmt(goal.dailyCalories) }) : t('kcal')}
            </p>
          </Link>
          <div className="mt-4 flex items-end justify-between gap-3">
            {!goal ? (
              <Link to="/athlete/nutrition" className="text-[13px] font-semibold text-foreground/85 underline decoration-foreground/40 underline-offset-4">
                {t('Ustaw cel kalorii')}
              </Link>
            ) : (
              <span />
            )}
            <Button asChild>
              <Link to="/athlete/nutrition?add=1">
              <Plus className="h-4 w-4" strokeWidth={2.5} /> {t('Posiłek')}
            </Link>
            </Button>
          </div>
        </div>

        {goal && (
          <Progress size="sm" className="absolute inset-x-0 bottom-0 rounded-none" aria-label={t('Kalorie')} value={eaten * 100} color={over ? 'hsl(var(--primary))' : 'hsl(var(--food))'} />
        )}
      </div>

      <MacroStats totals={totals} goal={goal} className="mt-1 border-t-0" />
    </section>
  );
}
