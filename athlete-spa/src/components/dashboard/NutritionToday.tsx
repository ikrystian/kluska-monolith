import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { BigNumber, SectionHeader } from '@/components/ui/section';
import { photos } from '@/lib/photos';
import type { DiaryGoal, DiaryTotals } from '@/lib/nutrition';
import { localeTag, t } from '@/i18n';

export function Macro({ label, value, target }: { label: string; value: number; target?: number }) {
  const percent = target ? Math.min(100, (value / target) * 100) : 0;
  return (
    <div className="min-w-0">
      <p className="eyebrow truncate">{label}</p>
      <p className="mt-1 truncate text-[13px] text-muted-foreground">
        <span className="num text-[1.25rem] text-foreground">{Math.round(value)}</span>
        {target ? <span className="tabular-nums">/{target}</span> : null} g
      </p>
      <div className="mt-1.5 h-[3px] overflow-hidden bg-secondary">
        <div className="h-full bg-food transition-[width] duration-500" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

/** Calories left today and the three macros, with a straight path to logging a meal. */
export function NutritionToday({ totals, goal }: { totals: DiaryTotals; goal: DiaryGoal | null }) {
  const remaining = goal ? goal.dailyCalories - totals.calories : null;
  const over = remaining !== null && remaining < 0;

  return (
    <section>
      <SectionHeader title={t('Jedzenie')} href="/athlete/nutrition" linkLabel={t('Dzienniczek')} />
      <div className="flex gap-4">
        <Link
          to="/athlete/nutrition"
          aria-hidden
          tabIndex={-1}
          className="relative block w-[7.5rem] shrink-0 overflow-hidden rounded-xl bg-neutral-900"
        >
          <img src={photos.bowlDark} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
        </Link>
        <div className="min-w-0 flex-1">
          <Link to="/athlete/nutrition" className="block active:opacity-70">
            <BigNumber value={Math.abs(remaining ?? totals.calories).toLocaleString(localeTag())} className="text-[3rem]" />
            <p className="font-deck mt-0.5 text-[1rem] text-muted-foreground">
              {remaining === null ? t('kcal dziś') : over ? t('kcal ponad cel') : t('kcal zostało')}
            </p>
          </Link>
          <Link
            to="/athlete/nutrition?add=1"
            className="mt-3 inline-flex h-10 items-center gap-1.5 rounded-md border border-foreground/25 px-3 text-sm font-semibold transition-transform active:scale-95"
          >
            <Plus className="h-4 w-4" /> {t('Posiłek')}
          </Link>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-4">
        <Macro label={t('Białko')} value={totals.protein} target={goal?.dailyProtein} />
        <Macro label={t('Węgle')} value={totals.carbs} target={goal?.dailyCarbs} />
        <Macro label={t('Tłuszcz')} value={totals.fat} target={goal?.dailyFat} />
      </div>
    </section>
  );
}
