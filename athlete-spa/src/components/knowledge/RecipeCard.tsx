import { ChefHat, Clock, Plus, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { MEAL_TYPE_LABELS } from '@/lib/nutrition';
import { plural } from '@/lib/plural';
import type { Article } from '@/lib/types';
import { inSentence, t, tx } from '@/i18n';
import { hasRecipeNutrition } from './knowledge-utils';

/** Per-serving macros of a recipe, right under the title, with the way into the diary (left out in the author's preview). */
export function RecipeCard({ article, onAdd }: { article: Pick<Article, 'recipe'>; onAdd?: () => void }) {
  const recipe = article.recipe;
  const hasNutrition = hasRecipeNutrition(article);
  const macros = recipe
    ? [
        { label: t('Białko'), value: recipe.protein },
        { label: t('Węgle'), value: recipe.carbs },
        { label: t('Tłuszcz'), value: recipe.fat },
      ]
    : [];

  return (
    <section data-tour="kza-nutrition" className="mt-6 rounded-2xl bg-card p-4" aria-label={t('Wartości odżywcze')}>
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-[15px] font-semibold">
          <ChefHat className="h-4 w-4 text-food" />
          {hasNutrition ? t('Na 1 porcję') : t('Przepis')}
        </p>
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          {recipe?.prepMinutes ? (
            <span className="flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" />
              {recipe.prepMinutes} min
            </span>
          ) : null}
          {recipe && recipe.servings > 1 && (
            <span className="flex items-center gap-1">
              <Users className="h-3.5 w-3.5" />
              {plural(recipe.servings, 'porcja', 'porcje', 'porcji')}
            </span>
          )}
        </div>
      </div>

      {hasNutrition && recipe ? (
        <div className="mt-3 flex items-stretch gap-3">
          <div className="flex min-w-[5.5rem] flex-col justify-center rounded-xl bg-food/15 px-3 py-2">
            <span className="font-display text-3xl font-bold leading-none tabular-nums text-food">{Math.round(recipe.calories)}</span>
            <span className="mt-1 text-[11px] font-medium text-muted-foreground">kcal</span>
          </div>
          <div className="grid flex-1 grid-cols-3 gap-2">
            {macros.map(item => (
              <div key={item.label} className="flex flex-col justify-center">
                <span className="text-lg font-bold leading-none tabular-nums">{Math.round(item.value)}</span>
                <span className="mt-1 text-[11px] text-muted-foreground">{item.label} (g)</span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">
          {t('Autor nie podał makroskładników — przy dodawaniu wpiszesz własny szacunek na porcję.')}
        </p>
      )}

      {onAdd && (
        <Button className="mt-4 h-12 w-full text-[15px]" onClick={onAdd}>
          <Plus className="h-4 w-4" />
          {t('Dodaj do jadłospisu')}
        </Button>
      )}
      {recipe?.mealType && (
        <p className="mt-2 text-center text-xs text-muted-foreground">
          {tx('Najlepiej pasuje na: <b>{meal}</b>', {
            meal: inSentence(MEAL_TYPE_LABELS[recipe.mealType]),
            b: children => <span className="font-semibold text-foreground">{children}</span>,
          })}
        </p>
      )}
    </section>
  );
}
