import { useMemo } from 'react';
import { CardHeading } from '@/components/ui/section';
import { formatShoppingEntry } from '@/lib/shopping';
import { t } from '@/i18n';
import { CategoryPill } from './ArticleCards';
import { RecipeCard } from './RecipeCard';
import { toRecipe, isRecipeCategory, type ArticleFormValues } from './article-form';
import { UNCATEGORIZED, articleBodyHtml, articleCoverUrl } from './knowledge-utils';

/** The article as its readers will see it, from what is in the form right now. */
export function ArticlePreview({ values, articleId, color }: { values: ArticleFormValues; articleId: string; color: string }) {
  const html = useMemo(() => articleBodyHtml(values.content), [values.content]);
  const recipe = toRecipe(values);
  const ingredients = recipe?.ingredients ?? [];

  return (
    <article>
      <img
        src={articleCoverUrl({ id: articleId, coverImageUrl: values.coverImageUrl.trim() }, '1600/1000')}
        alt=""
        className="aspect-[16/10] w-full rounded-2xl bg-secondary object-cover"
      />
      <div className="pt-5">
        <CategoryPill label={values.category || UNCATEGORIZED} color={color} />
        <h2 className="mt-3 font-headline text-[1.875rem] font-bold leading-[1.15] tracking-tight">{values.title.trim() || t('Bez tytułu')}</h2>
      </div>

      {isRecipeCategory(values.category) && <RecipeCard article={{ recipe }} />}
      {ingredients.length > 0 && (
        <section className="mt-3 rounded-2xl bg-card p-4">
          <CardHeading title={t('Składniki')} />
          <ul className="mt-2 divide-y divide-border/60">
            {ingredients.map((ingredient, index) => (
              <li key={index} className="py-2 text-[15px] leading-snug">{formatShoppingEntry(ingredient)}</li>
            ))}
          </ul>
        </section>
      )}

      {html ? (
        <div className="article-body mt-6" dangerouslySetInnerHTML={{ __html: html }} />
      ) : (
        <p className="mt-6 text-sm text-muted-foreground">{t('Nie ma jeszcze treści.')}</p>
      )}
    </article>
  );
}
