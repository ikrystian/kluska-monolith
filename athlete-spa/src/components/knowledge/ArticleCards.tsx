import { Link } from 'react-router-dom';
import { ArrowUpRight, CheckCircle2, Clock } from '@/components/icons';
import { RowChevron } from '@/components/ui/pill';
import { tint } from '@/components/profile/profile-ui';
import { cn } from '@/lib/utils';
import type { Article } from '@/lib/types';
import { formatDate, t, tv } from '@/i18n';
import { UNCATEGORIZED, articleCoverUrl, excerpt, hasRecipeNutrition, readingMinutes } from './knowledge-utils';
import { ScreenTitle } from '@/components/ui/section';

interface ArticleCardProps {
  article: Article;
  href: string;
  color: string;
  isRead?: boolean;
}

export function CategoryPill({ label, color, className }: { label: string; color: string; className?: string }) {
  return (
    <span
      className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold', className)}
      style={{ backgroundColor: tint(color, 15), color }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />
      {tv(label)}
    </span>
  );
}

function ReadingMeta({ article, isRead, className }: { article: Article; isRead?: boolean; className?: string }) {
  return (
    <span className={cn('flex items-center gap-3 text-xs tabular-nums', className)}>
      <span className="flex items-center gap-1">
        <Clock className="h-3.5 w-3.5" />
        {readingMinutes(article.content)} min
      </span>
      <span>{formatDate(new Date(article.createdAt), 'd MMM yyyy')}</span>
      {isRead && (
        <span className="flex items-center gap-1 font-semibold">
          <CheckCircle2 className="h-3.5 w-3.5" />
          {t('Przeczytany')}
        </span>
      )}
    </span>
  );
}

/** Large cover card for the newest article in the current view. */
export function FeaturedArticleCard({ article, href, color, isRead }: ArticleCardProps) {
  return (
    <Link
      to={href}
      className="group relative block overflow-hidden rounded-2xl bg-secondary outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="relative aspect-[4/5] w-full">
        <img
          src={articleCoverUrl(article, '1200/900')}
          alt=""
          loading="lazy"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-300"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-black/5" />
        <div className="absolute inset-x-0 bottom-0 p-5 text-white">
          <div className="mb-3 flex items-center gap-2">
            <span className="rounded-full bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground">
              {t('Najnowszy')}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold backdrop-blur-md">
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />
              {tv(article.category || UNCATEGORIZED)}
            </span>
          </div>
          <ScreenTitle variant="text">{article.title}</ScreenTitle>
          <p className="mt-2 line-clamp-2 text-sm text-white/75">{excerpt(article.content, 180)}</p>
          <div className="mt-4 flex items-center justify-between gap-3">
            <ReadingMeta article={article} isRead={isRead} className="text-white/70" />
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-black transition-transform">
              <ArrowUpRight className="h-5 w-5" />
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}

/** Compact thumbnail row; switches to a stacked card from `sm` up. */
export function ArticleRow({ article, href, color, isRead }: ArticleCardProps) {
  return (
    <Link
      to={href}
      className={cn(
        'group flex min-w-0 gap-3 rounded-2xl bg-card p-3 outline-none transition-colors',
        'focus-visible:ring-2 focus-visible:ring-ring press-card'
      )}
    >
      <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl bg-secondary">
        <img
          src={articleCoverUrl(article, '600/400')}
          alt=""
          loading="lazy"
          className={cn(
            'absolute inset-0 h-full w-full object-cover transition-transform duration-300',
            isRead && 'opacity-70'
          )}
        />
      </div>
      <div className="flex min-w-0 flex-1 flex-col py-0.5">
        <span className="mb-1 flex items-center gap-2 text-xs font-semibold">
          <span className="inline-flex items-center gap-1.5 text-foreground">
            <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
            {tv(article.category || UNCATEGORIZED)}
          </span>
          {hasRecipeNutrition(article) && (
            <span className="rounded-full bg-food/15 px-1.5 py-px tabular-nums text-food">
              {Math.round(article.recipe!.calories)} kcal
            </span>
          )}
        </span>
        <h3 className="line-clamp-2 break-words font-headline text-base font-bold leading-snug">{article.title}</h3>
        <ReadingMeta article={article} isRead={isRead} className="mt-auto pt-2 text-muted-foreground" />
      </div>
      <RowChevron className="self-center" />
    </Link>
  );
}
