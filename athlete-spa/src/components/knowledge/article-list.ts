import type { Article } from '@/lib/types';

/** An article as the management list reads it: without its body. */
export type ArticleSummary = Omit<Article, 'content'> & { __offline?: boolean };

export type StatusFilter = 'all' | Article['status'];
export type ArticleSort = 'edited' | 'created' | 'title';

export interface ArticleFilters {
  status: StatusFilter;
  /** `null` for every category, an empty text for articles without one. */
  category: string | null;
  query: string;
  sort: ArticleSort;
}

/** Lower-cased and without diacritics, so "zupa" and "żupa" find the same article. */
const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/gi, 'l').toLowerCase();

export const editedAt = (article: Pick<Article, 'createdAt' | 'updatedAt'>) => article.updatedAt ?? article.createdAt;
/** Articles from before the status existed have none; readers see them, as on the server. */
export const isPublished = (article: Pick<Article, 'status'>) => article.status !== 'draft';

const byDateDesc = (a: string, b: string) => new Date(b).getTime() - new Date(a).getTime();

const COMPARE: Record<ArticleSort, (a: ArticleSummary, b: ArticleSummary) => number> = {
  edited: (a, b) => byDateDesc(editedAt(a), editedAt(b)),
  created: (a, b) => byDateDesc(a.createdAt, b.createdAt),
  title: (a, b) => a.title.localeCompare(b.title, 'pl'),
};

export function filterArticles(articles: readonly ArticleSummary[], { status, category, query, sort }: ArticleFilters): ArticleSummary[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  return articles
    .filter(article => {
      if (status !== 'all' && isPublished(article) !== (status === 'published')) return false;
      if (category !== null && (article.category ?? '') !== category) return false;
      const text = normalize(`${article.title} ${article.recipe?.dishName ?? ''} ${article.category ?? ''}`);
      return words.every(word => text.includes(word));
    })
    .sort(COMPARE[sort]);
}
