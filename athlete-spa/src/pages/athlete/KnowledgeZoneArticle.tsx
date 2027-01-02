'use client';

import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { BookOpen, Check, ChefHat, Clock, Loader2, Pencil, Plus, Share2, ShoppingCart } from '@/components/icons';
import { useCollection, useDoc, useUser } from '@/lib/db-hooks';
import type { Article, ArticleCategory, RecipeIngredient } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { toast, useToast } from '@/hooks/use-toast';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { ArticleRow, CategoryPill } from '@/components/knowledge/ArticleCards';
import {
  UNCATEGORIZED,
  articleBodyHtml,
  articleCoverUrl,
  categoryColor,
  isRecipeArticle,
  readingMinutes,
  useReadArticles,
} from '@/components/knowledge/knowledge-utils';
import { RecipeCard } from '@/components/knowledge/RecipeCard';
import { AddRecipeSheet } from '@/components/nutrition/AddRecipeSheet';
import { formatShoppingEntry, useShoppingList, type AddResult } from '@/lib/shopping';
import { formatDate, t } from '@/i18n';
import { AdSlot } from '@/components/ads/AdSlot';
import { SectionHeader, ScreenTitle } from '@/components/ui/section';
import { NotFound, ScreenLoadError } from '@/components/ui/states';

const BASE_PATH = '/athlete/knowledge-zone';
const RELATED_LIMIT = 3;

/** 0–1 share of the page scrolled, driving the top reading-progress bar. */
function useScrollProgress() {
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(max > 0 ? Math.min(1, window.scrollY / max) : 0);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);
  return progress;
}

const getInitials = (name: string | undefined) =>
  (name ?? '?')
    .split(' ')
    .map(part => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

export default function ArticlePage() {
  const { articleId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  const progress = useScrollProgress();
  const { readIds, markRead } = useReadArticles();
  const [recipeSheetOpen, setRecipeSheetOpen] = useState(false);

  const { user } = useUser();
  const { data: article, isLoading, error, refetch } = useDoc<Article>('articles', articleId ?? null);
  const bodyHtml = useMemo(() => articleBodyHtml(article?.content ?? ''), [article?.content]);
  const { data: categories } = useCollection<ArticleCategory>('articleCategories');
  const { data: articles } = useCollection<Article>('articles', { status: 'published' }, { sort: { createdAt: -1 } });

  const orderedCategories = useMemo(() => categories?.map(c => c.name) ?? [], [categories]);
  const category = article?.category || UNCATEGORIZED;
  const color = categoryColor(category, orderedCategories);

  const related = useMemo(() => {
    if (!article || !articles) return [];
    const others = articles.filter(a => a.id !== article.id);
    const sameCategory = others.filter(a => (a.category || UNCATEGORIZED) === category);
    // Top up with the newest articles when the category is thin.
    const fill = others.filter(a => !sameCategory.includes(a));
    return [...sameCategory, ...fill].slice(0, RELATED_LIMIT);
  }, [article, articles, category]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [articleId]);

  useEffect(() => {
    if (article?.id) markRead(article.id);
  }, [article?.id, markRead]);

  // Opened from a shared link there is no in-app history to go back to.
  const share = async () => {
    if (!article) return;
    haptic('tap');
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: article.title, url });
      } else {
        await navigator.clipboard.writeText(url);
        toast({ title: t('Skopiowano link do artykułu') });
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        toast({ title: t('Nie udało się udostępnić'), variant: 'destructive' });
      }
    }
  };

  if (isLoading) {
    return (
      <div className="pb-28">
        <Skeleton className="h-[52svh] max-h-[520px] w-full rounded-none" />
        <div className="relative z-10 mx-auto -mt-10 max-w-2xl space-y-4 rounded-t-2xl bg-background px-5 pt-7">
          <Skeleton className="h-6 w-28 rounded-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-2/3" />
          <Skeleton className="h-12 w-56 rounded-full" />
          <div className="space-y-2 pt-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-4" style={{ width: `${100 - (i % 3) * 8}%` }} />
            ))}
          </div>
        </div>
      </div>
    );
  }

if (error && !article) return <ScreenLoadError onRetry={refetch} />;

    if (!article) {    return (
      <NotFound
        icon={BookOpen}
        title={t('Nie znaleziono artykułu')}
        description={t('Mógł zostać usunięty lub przeniesiony do szkiców.')}
        backTo={BASE_PATH}
        backLabel={t('Wróć do Bazy wiedzy')}
      />
    );
  }

  const minutes = readingMinutes(article.content);
  const published = new Date(article.createdAt);
  const updated = article.updatedAt ? new Date(article.updatedAt) : null;
  const editedAt = updated && updated.getTime() - published.getTime() > 24 * 60 * 60 * 1000 ? updated : null;
  const readCount = (articles ?? []).filter(a => readIds.has(a.id)).length;
  const isRecipe = isRecipeArticle(article);
  const openRecipeSheet = () => {
    haptic('tap');
    setRecipeSheetOpen(true);
  };

  return (
    <article data-tour="kza-article" className="pb-28">
      <div
        className="fixed inset-x-0 top-0 z-50 h-[calc(env(safe-area-inset-top)+3px)] origin-left bg-primary transition-transform duration-200 ease-out"
        style={{ transform: `scaleX(${progress})` }}
        role="progressbar"
        aria-label={t('Postęp czytania')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
      />

      <div className="relative">
        <div className="relative h-[34svh] min-h-[220px] overflow-hidden bg-secondary">
          <img
            src={articleCoverUrl(article, '1600/1000')}
            alt={article.imageHint || ''}
            className="absolute inset-0 h-full w-full object-cover"
          />

        </div>

        <div className="absolute right-4 top-3 flex gap-2">
          {user?.uid === article.authorId && (
            <Link
              to={`${BASE_PATH}/manage/${article.id}`}
              className="press grid h-10 w-10 place-items-center rounded-full bg-black/35 text-white backdrop-blur-md transition-colors"
              aria-label={t('Edytuj artykuł')}
            >
              <Pencil className="h-[18px] w-[18px]" />
            </Link>
          )}
          <button
            type="button"
            onClick={share}
            className="press grid h-10 w-10 place-items-center rounded-full bg-black/35 text-white backdrop-blur-md transition-colors"
            aria-label={t('Udostępnij')}
          >
            <Share2 className="h-[18px] w-[18px]" />
          </button>
        </div>
      </div>

      <div className="relative z-10 -mt-6 rounded-t-2xl bg-background px-4 pt-6">
        <header data-tour="kza-title">
          <Link to={`${BASE_PATH}?category=${encodeURIComponent(category)}`} className="inline-block">
            <CategoryPill label={category} color={color} />
          </Link>
          <ScreenTitle as="h1" variant="text" className="mt-3 line-clamp-none">
            {article.title}
          </ScreenTitle>

          <div className="mt-5 flex items-center gap-3 border-b border-border/60 pb-6">
            <span
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-secondary text-sm font-bold"
              aria-hidden
            >
              {getInitials(article.authorName)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{article.authorName}</p>
              <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                <time dateTime={published.toISOString()}>{formatDate(published, 'd MMMM yyyy')}</time>
                <span aria-hidden>·</span>
                <span className="flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {t('{minutes} min czytania', { minutes })}
                </span>
              </p>
            </div>
          </div>
        </header>

        {isRecipe && <RecipeCard article={article} onAdd={openRecipeSheet} />}
        {isRecipe && <IngredientsCard article={article} />}

        <div id="knowledge-zone-article" className="article-body mt-6" dangerouslySetInnerHTML={{ __html: bodyHtml }} />

        <AdSlot placement="article" className="mt-8" />

        {isRecipe && (
          <button
            type="button"
            onClick={openRecipeSheet}
            className="press-card mt-10 flex w-full items-center gap-3 rounded-2xl bg-food/10 p-4 text-left"
          >
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-food text-background">
              <ChefHat className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">{t('Ugotowane? Zapisz w dzienniku')}</span>
              <span className="block text-xs text-muted-foreground">{t('Wybierz posiłek, a kalorie trafią do dziennika')}</span>
            </span>
            <Plus className="h-5 w-5 shrink-0 text-food" />
          </button>
        )}
        <footer className={cn(isRecipe ? 'mt-3' : 'mt-10', 'flex items-center justify-between gap-3 rounded-2xl bg-card p-4')}>
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-md text-volt border border-border">
              <Check className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-semibold">{t('Przeczytane')}</p>
              <p className="text-xs text-muted-foreground">
                {editedAt
                  ? t('Zaktualizowano {date}', { date: formatDate(editedAt, 'd MMM yyyy') })
                  : articles
                    ? t('{count} z {total} w Bazie wiedzy', { count: readCount, total: articles.length })
                    : t('Dzięki za lekturę')}
              </p>
            </div>
          </div>
          <Button data-tour="kza-share" size="sm" variant="outline" className="shrink-0 gap-1.5" onClick={share}>
            <Share2 className="h-4 w-4" />
            {t('Udostępnij')}
          </Button>
        </footer>
      </div>

      {related.length > 0 && (
        <section data-tour="kza-related" className="mx-auto mt-12 max-w-4xl px-4">
          <SectionHeader title={t('Czytaj dalej')} href={BASE_PATH} linkLabel={t('Wszystkie')} />
          <div className="stagger-rise grid gap-3">
            {related.map(item => (
              <ArticleRow
                key={item.id}
                article={item}
                href={`${BASE_PATH}/${item.id}`}
                color={categoryColor(item.category || UNCATEGORIZED, orderedCategories)}
                isRead={readIds.has(item.id)}
              />
            ))}
          </div>
        </section>
      )}

      {isRecipe && <AddRecipeSheet article={article} open={recipeSheetOpen} onOpenChange={setRecipeSheetOpen} />}
    </article>
  );
}

/** What a batch of ingredients did to the list, in one sentence for the toast. */
function addedMessage({ added, merged, skipped }: AddResult): string {
  if (added + merged === 0 && skipped > 0) return t('Te składniki są już na liście zakupów');
  return t('Dodano do listy zakupów: {count}', { count: added + merged });
}

/** Ingredients of a recipe with a way onto the shopping list — all at once or one by one. */
function IngredientsCard({ article }: { article: Article }) {
  const ingredients = article.recipe?.ingredients ?? [];
  const { toBuy, isOnList, addItems } = useShoppingList();
  const [busy, setBusy] = useState<string | 'all' | null>(null);

  if (ingredients.length === 0) return null;

  const source = { articleId: article.id, articleTitle: article.recipe?.dishName || article.title };
  const missing = ingredients.filter(ingredient => !isOnList(ingredient));

  const add = async (entries: RecipeIngredient[], target: string | 'all') => {
    if (busy) return;
    haptic('tap');
    setBusy(target);
    try {
      toast({ title: addedMessage(await addItems(entries, source)), variant: 'success' });
    } catch {
      haptic('warning');
      toast({ title: t('Nie udało się dodać do listy zakupów'), description: t('Spróbuj ponownie.'), variant: 'destructive' });
    } finally {
      setBusy(null);
    }
  };

  return (
    <section data-tour="kza-ingredients" className="mt-3 rounded-2xl bg-card p-4" aria-label={t('Składniki')}>
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-[15px] font-bold leading-snug">
          <ShoppingCart className="h-4 w-4 text-food" />
          {t('Składniki')}
        </p>
        {toBuy.length > 0 && (
          <Link to="/athlete/shopping-list" className="text-sm font-semibold text-primary">
            {t('Lista zakupów ({count})', { count: toBuy.length })}
          </Link>
        )}
      </div>

      <ul className="mt-2 divide-y divide-border/60">
        {ingredients.map((ingredient, index) => {
          const onList = isOnList(ingredient);
          const key = String(index);
          return (
            <li key={key} className="flex items-center gap-3 py-1.5">
              <span className="min-w-0 flex-1 text-[15px] leading-snug">{formatShoppingEntry(ingredient)}</span>
              <button
                type="button"
                onClick={() => add([ingredient], key)}
                disabled={onList || busy !== null}
                aria-label={
                  onList
                    ? t('Na liście zakupów: {name}', { name: ingredient.name })
                    : t('Dodaj do listy zakupów: {name}', { name: ingredient.name })
                }
                className={cn(
                  'press grid h-10 w-10 shrink-0 place-items-center rounded-full transition-colors',
                  onList ? 'text-volt' : 'text-food active:bg-secondary'
                )}
              >
                {busy === key ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : onList ? (
                  <Check className="h-5 w-5" />
                ) : (
                  <Plus className="h-5 w-5" />
                )}
              </button>
            </li>
          );
        })}
      </ul>

      <Button loading={busy === 'all'}
        variant="secondary"
        className="mt-3 w-full"
        onClick={() => add(missing, 'all')}
        disabled={missing.length === 0 || busy !== null}
      >
        {!(busy === 'all') && <ShoppingCart className="h-4 w-4" />}
        {missing.length === 0 ? t('Wszystkie składniki są na liście') : t('Dodaj wszystkie do listy zakupów')}
      </Button>
    </section>
  );
}
