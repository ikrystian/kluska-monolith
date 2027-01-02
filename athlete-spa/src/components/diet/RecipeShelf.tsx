import { Link } from 'react-router-dom';
import { ChefHat, Clock, Plus } from '@/components/icons';

import { RowChevron } from '@/components/ui/pill';
import type { Article } from '@/lib/types';
import { MEAL_TYPE_LABELS } from '@/lib/nutrition';
import { haptic } from '@/lib/haptics';
import { Skeleton } from '@/components/ui/skeleton';
import { SectionHeader, EmptyState } from '@/components/ui/section';
import { RECIPE_CATEGORY, articleCoverUrl, hasRecipeNutrition } from '@/components/knowledge/knowledge-utils';
import { t } from '@/i18n';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { LoadError } from '@/components/ui/states';

export const RECIPES_HREF = `/athlete/knowledge-zone?category=${encodeURIComponent(RECIPE_CATEGORY)}`;

function RecipeTile({ article, onQuickAdd }: { article: Article; onQuickAdd: (article: Article) => void }) {
    const recipe = article.recipe;
    const meta = [
        recipe?.prepMinutes ? `${recipe.prepMinutes} min` : null,
        recipe?.mealType ? MEAL_TYPE_LABELS[recipe.mealType] : null,
    ].filter(Boolean);

    return (
        <li className="relative w-[11.5rem] shrink-0 snap-start">
            <Link
                to={`/athlete/knowledge-zone/${article.id}`}
                className="press-card block h-full overflow-hidden rounded-2xl bg-card"
            >
                <div className="relative aspect-[4/3] overflow-hidden bg-secondary">
                    <img src={articleCoverUrl(article, '480/360')} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                    {hasRecipeNutrition(article) && recipe && (
                        <Badge className="absolute bottom-2 left-2 border-transparent bg-food tabular-nums text-food-foreground">
                            {Math.round(recipe.calories)} kcal
                        </Badge>
                    )}
                </div>
                <div className="p-3">
                    <h3 className="line-clamp-2 h-10 text-sm font-semibold leading-5">{article.title}</h3>
                    <p className="mt-1.5 flex items-center gap-1 text-[11px] text-muted-foreground">
                        {recipe?.prepMinutes ? <Clock className="h-3 w-3 shrink-0" /> : <ChefHat className="h-3 w-3 shrink-0" />}
                        <span className="min-w-0 flex-1 truncate">{meta.length ? meta.join(' · ') : t('Przepis')}</span>
                        <RowChevron />
                    </p>
                </div>
            </Link>
            <button
                type="button"
                onClick={() => {
                    haptic('tap');
                    onQuickAdd(article);
                }}
                className="absolute right-2 top-2 grid h-9 w-9 place-items-center rounded-full bg-background/85 text-foreground shadow-sm backdrop-blur-md press"
                aria-label={t('Dodaj „{title}” do dziennika', { title: article.title })}
            >
                <Plus className="h-4 w-4" />
            </button>
        </li>
    );
}

interface RecipeShelfProps {
    recipes: Article[];
    isLoading: boolean;
    /** Set when the recipes could not be read. */
    onRetry?: () => void;
    onQuickAdd: (article: Article) => void;
    /** Show a placeholder card instead of hiding the shelf when there are no recipes. */
    showEmpty?: boolean;
}

/** Horizontal strip of recipe posts; "+" logs the dish straight to the diary. */
export function RecipeShelf({ recipes, isLoading, onRetry, onQuickAdd, showEmpty }: RecipeShelfProps) {
    if (!isLoading && recipes.length === 0 && !showEmpty && !onRetry) return null;

    return (
        <section data-tour="diet-recipes">
            <SectionHeader title={t('Przepisy')} href={recipes.length ? RECIPES_HREF : undefined} />
            {isLoading && recipes.length === 0 ? (
                <div className="no-scrollbar -mx-4 flex gap-3 overflow-hidden px-4">
                    {Array.from({ length: 3 }, (_, i) => (
                        <Skeleton key={i} className="h-[13.5rem] w-[11.5rem] shrink-0 rounded-2xl" />
                    ))}
                </div>
            ) : onRetry ? (
                <LoadError inline onRetry={onRetry} title={t('Nie udało się wczytać przepisów')} />
            ) : recipes.length === 0 ? (
                <EmptyState
                    icon={ChefHat}
                    title={t('Przepisy już wkrótce')}
                    description={t('Trenerzy dodadzą je w Bazie wiedzy. Do tego czasu sięgnij po gotowe dania.')}
                    action={
                        <Button asChild size="sm" variant="outline">
                            <Link to="/athlete/nutrition?add=1">{t('Zobacz gotowe dania')}</Link>
                        </Button>
                    }
                />
            ) : (
                <ul className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1">
                    {recipes.map((article) => (
                        <RecipeTile key={article.id} article={article} onQuickAdd={onQuickAdd} />
                    ))}
                </ul>
            )}
        </section>
    );
}
