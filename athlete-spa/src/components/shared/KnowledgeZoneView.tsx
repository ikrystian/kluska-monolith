'use client';

import { useDeferredValue, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BookOpen, Pencil, SearchX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useCollection, useUser, useDoc } from '@/lib/db-hooks';
import { haptic } from '@/lib/haptics';
import type { Article, ArticleCategory, UserProfile } from '@/lib/types';
import { ArticleRow, FeaturedArticleCard } from '@/components/knowledge/ArticleCards';
import { UNCATEGORIZED, categoryColor, stripHtml, useReadArticles } from '@/components/knowledge/knowledge-utils';
import { AdSlot } from '@/components/ads/AdSlot';
import { SearchField } from '@/components/ui/search-field';
import { Chip, ChipRow } from '@/components/ui/filter-chips';
import { EmptyState, SectionHeader } from '@/components/ui/section';
import { LoadError } from '@/components/ui/states';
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
      <header data-tour="kz-header" className="mb-5 flex items-start justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {isLoading
            ? t('Ładowanie artykułów…')
            : readCount > 0
              ? t('{articles} · przeczytane: {count}', { articles: articlesLabel, count: readCount })
              : articlesLabel}
        </p>
        {canManage && (
          <Button data-tour="kz-manage" asChild size="sm" variant="outline" className="shrink-0 gap-1.5">
            <Link to={manageHref}>
              <Pencil className="h-4 w-4" />
              <span className="sr-only">{t('Zarządzaj')}</span>
            </Link>
          </Button>
        )}
      </header>

      <AdSlot placement="knowledge" className="mb-5" />

      <div data-tour="kz-search" className="sticky top-[env(safe-area-inset-top)] z-20 -mx-4 mb-5 space-y-3 bg-background/95 px-4 py-2">
        <SearchField value={query} onChange={setQuery} placeholder={t('Szukaj artykułów…')} aria-label={t('Szukaj artykułów')} />

        {(isLoading || chips.length > 1) && (
          <ChipRow data-tour="kz-categories" label={t('Kategorie')}>
            {isLoading
              ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-10 w-24 shrink-0 rounded-full" />)
              : [ALL, ...chips].map(name => (
                  <Chip
                    key={name}
                    active={activeCategory === name}
                    onClick={() => selectCategory(name)}
                    dot={name === ALL ? undefined : categoryColor(name, orderedCategories)}
                    count={name === ALL ? articles?.length ?? 0 : countsByCategory.get(name) ?? 0}
                  >
                    {name === ALL ? t('Wszystkie') : tv(name)}
                  </Chip>
                ))}
          </ChipRow>
        )}
      </div>

      {error ? (
        <LoadError onRetry={() => refetch()} title={t('Nie udało się wczytać artykułów')} />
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
        <EmptyState icon={BookOpen} title={t('Brak artykułów')} description={t('Brak artykułów w strefie wiedzy. Wkrótce pojawią się tu porady trenerów.')} />
      ) : !visibleArticles.length ? (
        <EmptyState
          icon={SearchX}
          title={isSearching ? t('Brak wyników dla „{query}”', { query: query.trim() }) : t('Brak artykułów w tej kategorii')}
          action={
            <Button
              size="sm"
              variant="outline"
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
            <section data-tour="kz-list">
              <SectionHeader
                title={isSearching ? t('Wyniki') : t('Więcej artykułów')}
                count={isSearching ? listArticles.length : undefined}
              />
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
