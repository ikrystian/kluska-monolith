'use client';

import { useDeferredValue, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BookOpen, Pencil, Search, SearchX, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useCollection, useUser, useDoc } from '@/lib/db-hooks';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import type { Article, ArticleCategory, UserProfile } from '@/lib/types';
import { ArticleRow, FeaturedArticleCard } from '@/components/knowledge/ArticleCards';
import { UNCATEGORIZED, categoryColor, stripHtml, useReadArticles } from '@/components/knowledge/knowledge-utils';
import { AdSlot } from '@/components/ads/AdSlot';
import { plural, t, tv } from '@/i18n';

const ALL = 'all';

export interface KnowledgeZoneViewProps {
  /** Base path for article links (e.g., '/trainer/knowledge-zone' or '/athlete/knowledge-zone') */
  basePath: string;
  /** Path to the manage articles page */
  managePath?: string;
  /** Whether to show the manage button (defaults to checking user role) */
  showManageButton?: boolean;
}

export function KnowledgeZoneView({
  basePath,
  managePath,
  showManageButton,
}: KnowledgeZoneViewProps) {
  const { user } = useUser();
  const { data: userProfile } = useDoc<UserProfile>(user ? 'users' : null, user?.uid ?? null);
  const { data: categories, isLoading: categoriesLoading } = useCollection<ArticleCategory>('articleCategories');
  const { data: articles, isLoading: articlesLoading, error, refetch } = useCollection<Article>(
    'articles',
    { status: 'published' },
    { sort: { createdAt: -1 } }
  );
  const { readIds } = useReadArticles();

  // Category lives in the URL so "back" from an article returns to the same filter.
  const [searchParams, setSearchParams] = useSearchParams();
  const activeCategory = searchParams.get('category') ?? ALL;
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query.trim().toLowerCase());

  const canManage = showManageButton ?? (userProfile?.role === 'admin' || userProfile?.role === 'trainer');
  const manageHref = managePath ?? `${basePath}/manage`;

  const orderedCategories = useMemo(() => categories?.map(c => c.name) ?? [], [categories]);

  const countsByCategory = useMemo(() => {
    const counts = new Map<string, number>();
    for (const article of articles ?? []) {
      const name = article.category || UNCATEGORIZED;
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return counts;
  }, [articles]);

  const chips = useMemo(() => {
    const known = orderedCategories.filter(name => countsByCategory.has(name));
    const extra = [...countsByCategory.keys()].filter(name => !orderedCategories.includes(name));
    return [...known, ...extra];
  }, [orderedCategories, countsByCategory]);

  // Index plain text once per fetch instead of re-parsing HTML on every keystroke.
  const searchIndex = useMemo(
    () => new Map((articles ?? []).map(a => [a.id, `${a.title} ${a.authorName} ${stripHtml(a.content)}`.toLowerCase()])),
    [articles]
  );

  const visibleArticles = useMemo(() => {
    return (articles ?? []).filter(article => {
      if (activeCategory !== ALL && (article.category || UNCATEGORIZED) !== activeCategory) return false;
      if (deferredQuery && !searchIndex.get(article.id)?.includes(deferredQuery)) return false;
      return true;
    });
  }, [articles, activeCategory, deferredQuery, searchIndex]);

  const selectCategory = (name: string) => {
    haptic('tap');
    setSearchParams(name === ALL ? {} : { category: name }, { replace: true });
  };

  const isLoading = articlesLoading || categoriesLoading;
  const readCount = (articles ?? []).filter(a => readIds.has(a.id)).length;
  const isSearching = deferredQuery.length > 0;
  const [featured, ...rest] = visibleArticles;
  const listArticles = isSearching ? visibleArticles : rest;
  const colorOf = (article: Article) => categoryColor(article.category || UNCATEGORIZED, orderedCategories);
  const articlesLabel = plural(articles?.length ?? 0, 'artykuł', 'artykuły', 'artykułów');

  return (
    <div className="page">
      <header className="mb-5 flex items-start justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {isLoading
            ? t('Ładowanie artykułów…')
            : readCount > 0
              ? t('{articles} · przeczytane: {count}', { articles: articlesLabel, count: readCount })
              : articlesLabel}
        </p>
        {canManage && (
          <Button asChild size="sm" variant="outline" className="shrink-0 gap-1.5">
            <Link to={manageHref}>
              <Pencil className="h-4 w-4" />
              <span className="sr-only">{t('Zarządzaj')}</span>
            </Link>
          </Button>
        )}
      </header>

      <AdSlot placement="knowledge" className="mb-5" />

      <div className="sticky top-[env(safe-area-inset-top)] z-20 -mx-4 mb-5 space-y-3 bg-background/85 px-4 py-2 backdrop-blur-md">
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={t('Szukaj artykułów…')}
            aria-label={t('Szukaj artykułów')}
            className="h-11 rounded-full border-border/60 bg-card pl-10 pr-10 [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-secondary"
              aria-label={t('Wyczyść wyszukiwanie')}
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {(isLoading || chips.length > 1) && (
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist" aria-label={t('Kategorie')}>
            {isLoading
              ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-9 w-24 shrink-0 rounded-full" />)
              : [ALL, ...chips].map(name => {
                  const active = activeCategory === name;
                  const count = name === ALL ? articles?.length ?? 0 : countsByCategory.get(name) ?? 0;
                  return (
                    <button
                      key={name}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => selectCategory(name)}
                      className={cn(
                        'flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold transition-colors',
                        active
                          ? 'border-foreground bg-foreground text-background'
                          : 'border-border/60 bg-card text-foreground hover:bg-secondary'
                      )}
                    >
                      {name !== ALL && (
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: categoryColor(name, orderedCategories) }} />
                      )}
                      {name === ALL ? t('Wszystkie') : tv(name)}
                      <span className={cn('text-xs tabular-nums', active ? 'text-background/60' : 'text-muted-foreground')}>
                        {count}
                      </span>
                    </button>
                  );
                })}
          </div>
        )}
      </div>

      {error ? (
        <EmptyState
          icon={BookOpen}
          text={t('Nie udało się załadować artykułów.')}
          action={
            <Button size="sm" variant="outline" className="mt-4" onClick={() => refetch()}>
              {t('Spróbuj ponownie')}
            </Button>
          }
        />
      ) : isLoading ? (
        <div className="space-y-4">
          <Skeleton className="aspect-[4/5] w-full rounded-2xl" />
          <div className="grid gap-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-[7.5rem] rounded-2xl" />
            ))}
          </div>
        </div>
      ) : !articles?.length ? (
        <EmptyState icon={BookOpen} text={t('Brak artykułów w strefie wiedzy. Wkrótce pojawią się tu porady trenerów.')} />
      ) : !visibleArticles.length ? (
        <EmptyState
          icon={SearchX}
          text={isSearching ? t('Brak wyników dla „{query}”.', { query: query.trim() }) : t('Brak artykułów w tej kategorii.')}
          action={
            <Button
              size="sm"
              variant="outline"
              className="mt-4 rounded-full"
              onClick={() => {
                setQuery('');
                selectCategory(ALL);
              }}
            >
              {t('Pokaż wszystkie')}
            </Button>
          }
        />
      ) : (
        <div className="space-y-6">
          {!isSearching && featured && (
            <FeaturedArticleCard
              article={featured}
              href={`${basePath}/${featured.id}`}
              color={colorOf(featured)}
              isRead={readIds.has(featured.id)}
            />
          )}

          {listArticles.length > 0 && (
            <section>
              <h2 className="mb-3 px-1 text-xs font-semibold text-muted-foreground">
                {isSearching ? t('Wyniki · {count}', { count: listArticles.length }) : t('Więcej artykułów')}
              </h2>
              <div className="grid gap-3">
                {listArticles.map(article => (
                  <ArticleRow
                    key={article.id}
                    article={article}
                    href={`${basePath}/${article.id}`}
                    color={colorOf(article)}
                    isRead={readIds.has(article.id)}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

function EmptyState({
  icon: Icon,
  text,
  action,
}: {
  icon: typeof BookOpen;
  text: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-card/50 p-8 text-center">
      <span className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-secondary text-primary">
        <Icon className="h-7 w-7" />
      </span>
      <p className="text-sm text-muted-foreground">{text}</p>
      {action}
    </div>
  );
}
