import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { SectionHeader } from '@/components/ui/section';
import { photos, PHOTO_FOCUS } from '@/lib/photos';
import { cn } from '@/lib/utils';
import type { DiaryGoal, DiaryTotals } from '@/lib/nutrition';
import { localeTag, t } from '@/i18n';

export function Macro({ label, value, target, color = 'hsl(var(--food))' }: { label: string; value: number; target?: number; color?: string }) {
  const percent = target ? Math.min(100, (value / target) * 100) : 0;
  return (
    <div className="min-w-0 px-3 py-3 first:pl-0 last:pr-0">
      <p className="eyebrow flex items-center gap-1.5 truncate">
        <span aria-hidden className="h-2 w-[3px]" style={{ background: color }} />
        {label}
      </p>
      <p className="mt-1 truncate text-[12px] tabular-nums text-muted-foreground">
        <span className="num text-[1.75rem] text-foreground">{Math.round(value)}</span>
        {target ? `/${target}` : ''} g
      </p>
      <div className="mt-1.5 h-[3px] bg-border">
        <div className="h-full transition-[width] duration-500" style={{ width: `${percent}%`, background: color }} />
      </div>
    </div>
  );
}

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
      <SectionHeader title={t('Jedzenie')} href="/athlete/nutrition" linkLabel={t('Dzienniczek')} />

      <div className="on-photo relative isolate overflow-hidden rounded-xl bg-neutral-900">
        <img
          src={photos.bowlDark}
          alt=""
          loading="lazy"
          className="absolute inset-0 -z-10 h-full w-full object-cover"
          style={{ objectPosition: PHOTO_FOCUS[photos.bowlDark] }}
        />
        <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-black/85 via-black/55 to-black/10" />

        <div className="flex min-h-[12.5rem] flex-col justify-between p-4">
          <Link to="/athlete/nutrition" className="block active:opacity-80">
            <p className="eyebrow">{remaining === null ? t('Zjedzone dziś') : over ? t('Ponad cel') : t('Zostało na dziś')}</p>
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
            <Link
              to="/athlete/nutrition?add=1"
              className="inline-flex h-11 items-center gap-1.5 rounded-md bg-primary px-4 text-sm font-bold text-primary-foreground transition-transform active:scale-95"
            >
              <Plus className="h-4 w-4" strokeWidth={2.5} /> {t('Posiłek')}
            </Link>
          </div>
        </div>

        {goal && (
          <div
            className="absolute inset-x-0 bottom-0 h-1 bg-white/15"
            role="progressbar"
            aria-label={t('Kalorie')}
            aria-valuenow={Math.round(totals.calories)}
            aria-valuemin={0}
            aria-valuemax={goal.dailyCalories}
          >
            <div className={cn('h-full transition-[width] duration-700', over ? 'bg-primary' : 'bg-food')} style={{ width: `${eaten * 100}%` }} />
          </div>
        )}
      </div>

      <div className="mt-1 grid grid-cols-3 divide-x divide-border border-b border-border">
        <Macro label={t('Białko')} value={totals.protein} target={goal?.dailyProtein} color="hsl(var(--run))" />
        <Macro label={t('Węgle')} value={totals.carbs} target={goal?.dailyCarbs} color="hsl(var(--food))" />
        <Macro label={t('Tłuszcz')} value={totals.fat} target={goal?.dailyFat} color="hsl(var(--primary))" />
      </div>
    </section>
  );
}
