import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { isValidObjectId } from 'mongoose';
import { format } from 'date-fns';
import { pl } from 'date-fns/locale';
import { ArrowLeft, BookOpen, ChefHat, Clock, Pencil, ShoppingCart, Users } from 'lucide-react';
import { authOptions } from '@/lib/auth';
import { connectToDatabase } from '@/lib/mongodb';
import { Article, type IArticle } from '@/models/Article';
import { formatIngredient, isRecipeCategory, type ArticleRecipe, type RecipeMealType } from '@/lib/article-recipe';
import { BASE_OPEN_GRAPH, DEFAULT_OG_IMAGE } from '@/lib/site-metadata';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ArticleShareButton } from './ArticleShareButton';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ id: string }>;
}

type ArticleRecord = Omit<IArticle, '_id'> & { id: string };

const MEAL_TYPE_LABELS: Record<RecipeMealType, string> = {
  Breakfast: 'Śniadanie',
  Lunch: 'Obiad',
  Dinner: 'Kolacja',
  Snack: 'Przekąska',
};

async function loadArticle(id: string): Promise<ArticleRecord | null> {
  if (!isValidObjectId(id)) return null;
  await connectToDatabase();
  const doc = await Article.findById(id).lean();
  if (!doc) return null;
  const { _id, ...rest } = doc;
  return { ...rest, id: String(_id) };
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function estimateReadingMinutes(html: string): number {
  const words = stripHtml(html).split(' ').filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

function canViewArticle(article: ArticleRecord, userId?: string, role?: string): boolean {
  if (article.status === 'published') return true;
  if (role === 'admin') return true;
  return Boolean(userId && article.authorId === userId);
}

function canEditArticle(article: ArticleRecord, userId?: string, role?: string): boolean {
  if (role === 'admin') return true;
  return role === 'trainer' && Boolean(userId && article.authorId === userId);
}

function getBackLink(role?: string): { href: string; label: string } {
  if (role === 'admin') return { href: '/admin/articles', label: 'Powrót do artykułów' };
  if (role === 'trainer') return { href: '/trainer/knowledge-zone', label: 'Strefa Wiedzy' };
  if (role === 'athlete') return { href: '/athlete/knowledge-zone', label: 'Strefa Wiedzy' };
  return { href: '/', label: 'Strona główna' };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const [article, session] = await Promise.all([loadArticle(id), getServerSession(authOptions)]);
  if (!article || !canViewArticle(article, session?.user?.id, session?.user?.role)) {
    return { title: 'Nie znaleziono postu · Strefa Wiedzy · LeniwaKluska' };
  }

  const plainText = stripHtml(article.content);
  const description =
    plainText.length > 155 ? `${plainText.slice(0, 152)}...` : plainText || `Artykuł z kategorii ${article.category}`;
  const title = `${article.title} · Strefa Wiedzy · LeniwaKluska`;
  const images = article.coverImageUrl
    ? [{ url: article.coverImageUrl, alt: article.imageHint || article.title }]
    : [DEFAULT_OG_IMAGE];

  return {
    title,
    description,
    alternates: { canonical: `/knowledge-zone/${article.id}` },
    openGraph: {
      ...BASE_OPEN_GRAPH,
      type: 'article',
      url: `/knowledge-zone/${article.id}`,
      title,
      description,
      images,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images,
    },
  };
}

function RecipeSection({ recipe, fallbackTitle }: { recipe: ArticleRecipe; fallbackTitle: string }) {
  const hasNutrition = recipe.calories > 0;
  const ingredients = recipe.ingredients ?? [];
  const macros = [
    { label: 'Białko', value: recipe.protein },
    { label: 'Węglowodany', value: recipe.carbs },
    { label: 'Tłuszcz', value: recipe.fat },
  ];

  return (
    <div className="mb-8 space-y-4">
      <Card className="border-border/60 bg-card/80">
        <CardContent className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold">
              <ChefHat className="h-5 w-5 text-primary" />
              <span>{recipe.dishName || fallbackTitle}</span>
              {hasNutrition && (
                <Badge variant="secondary" className="font-normal">
                  Na 1 porcję
                </Badge>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
              {recipe.mealType && <span>{MEAL_TYPE_LABELS[recipe.mealType]}</span>}
              {recipe.prepMinutes ? (
                <span className="flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {recipe.prepMinutes} min
                </span>
              ) : null}
              {recipe.servings > 1 && (
                <span className="flex items-center gap-1">
                  <Users className="h-3.5 w-3.5" />
                  {recipe.servings} porcji
                </span>
              )}
            </div>
          </div>

          {hasNutrition && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl bg-primary/10 px-4 py-3">
                <p className="text-2xl font-bold tabular-nums text-primary">{Math.round(recipe.calories)}</p>
                <p className="text-xs text-muted-foreground">kcal</p>
              </div>
              {macros.map((macro) => (
                <div key={macro.label} className="rounded-xl bg-muted/60 px-4 py-3">
                  <p className="text-xl font-bold tabular-nums">{Math.round(macro.value)} g</p>
                  <p className="text-xs text-muted-foreground">{macro.label}</p>
                </div>
              ))}
            </div>
          )}

          {ingredients.length > 0 && (
            <div className="pt-2 border-t border-border/60">
              <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
                <ShoppingCart className="h-4 w-4 text-primary" />
                Składniki
              </p>
              <ul className="grid gap-1.5 sm:grid-cols-2 text-sm text-muted-foreground">
                {ingredients.map((ingredient, index) => (
                  <li key={index} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                    <span>{formatIngredient(ingredient)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default async function KnowledgeZonePostPage({ params }: PageProps) {
  const { id } = await params;
  const [article, session] = await Promise.all([loadArticle(id), getServerSession(authOptions)]);

  if (!article || !canViewArticle(article, session?.user?.id, session?.user?.role)) {
    notFound();
  }

  const editable = canEditArticle(article, session?.user?.id, session?.user?.role);
  const backLink = getBackLink(session?.user?.role);
  const coverUrl = article.coverImageUrl || `https://picsum.photos/seed/${article.id}/1200/630`;
  const createdAt = article.createdAt ? new Date(article.createdAt) : new Date();
  const updatedAt = article.updatedAt ? new Date(article.updatedAt) : null;
  const wasEdited = Boolean(updatedAt && updatedAt.getTime() - createdAt.getTime() > 24 * 60 * 60 * 1000);
  const readingMinutes = estimateReadingMinutes(article.content);
  const showRecipe = Boolean(
    isRecipeCategory(article.category) &&
      article.recipe &&
      (article.recipe.calories > 0 || (article.recipe.ingredients?.length ?? 0) > 0)
  );

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b border-border/60 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2 min-w-0">
            <Button variant="ghost" size="sm" asChild className="-ml-2">
              <Link href={backLink.href}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                <span className="truncate">{backLink.label}</span>
              </Link>
            </Button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ArticleShareButton title={article.title} />
            {editable && (
              <Button size="sm" asChild className="gap-2">
                <Link href={`/knowledge-zone/${article.id}/edit`}>
                  <Pencil className="h-4 w-4" />
                  <span>Edytuj post</span>
                </Link>
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 md:py-12">
        <article>
          <div className="relative mb-8 aspect-[16/9] w-full overflow-hidden rounded-2xl border border-border/60 bg-muted">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={coverUrl}
              alt={article.imageHint || article.title}
              className="h-full w-full object-cover"
            />
          </div>

          <header className="mb-8 space-y-4 border-b border-border/60 pb-6">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary" className="gap-1.5 px-3 py-1 text-xs font-semibold">
                <BookOpen className="h-3.5 w-3.5 text-primary" />
                {article.category}
              </Badge>
              {article.status === 'draft' && (
                <Badge variant="outline" className="border-amber-500/50 text-amber-600 dark:text-amber-400">
                  Szkic
                </Badge>
              )}
            </div>

            <h1 className="font-headline text-3xl font-extrabold tracking-tight sm:text-4xl leading-tight">
              {article.title}
            </h1>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
              <span className="font-medium text-foreground">{article.authorName}</span>
              <span aria-hidden>&bull;</span>
              <time dateTime={createdAt.toISOString()}>
                Opublikowano: {format(createdAt, 'd MMMM yyyy', { locale: pl })}
              </time>
              <span aria-hidden>&bull;</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                {readingMinutes} min czytania
              </span>
              {wasEdited && updatedAt && (
                <>
                  <span aria-hidden>&bull;</span>
                  <span>Zaktualizowano: {format(updatedAt, 'd MMM yyyy', { locale: pl })}</span>
                </>
              )}
            </div>
          </header>

          {showRecipe && article.recipe && (
            <RecipeSection recipe={article.recipe} fallbackTitle={article.title} />
          )}

          <div
            className="text-base leading-relaxed text-foreground/90 break-words
              [&_h1]:font-headline [&_h1]:font-bold [&_h1]:text-3xl [&_h1]:text-foreground [&_h1]:mt-8 [&_h1]:mb-4
              [&_h2]:font-headline [&_h2]:font-bold [&_h2]:text-2xl [&_h2]:text-foreground [&_h2]:mt-7 [&_h2]:mb-3
              [&_h3]:font-headline [&_h3]:font-bold [&_h3]:text-xl [&_h3]:text-foreground [&_h3]:mt-6 [&_h3]:mb-2
              [&_h4]:font-headline [&_h4]:font-semibold [&_h4]:text-lg [&_h4]:text-foreground [&_h4]:mt-5 [&_h4]:mb-2
              [&_p]:my-4
              [&_ul]:my-4 [&_ul]:list-disc [&_ul]:pl-6
              [&_ol]:my-4 [&_ol]:list-decimal [&_ol]:pl-6
              [&_li]:my-1.5
              [&_img]:rounded-xl [&_img]:my-6 [&_img]:max-w-full [&_img]:h-auto
              [&_blockquote]:border-l-4 [&_blockquote]:border-primary [&_blockquote]:bg-muted/40 [&_blockquote]:px-4 [&_blockquote]:py-2 [&_blockquote]:rounded-r-lg [&_blockquote]:italic [&_blockquote]:my-6
              [&_pre]:bg-muted [&_pre]:p-4 [&_pre]:rounded-xl [&_pre]:overflow-x-auto [&_pre]:my-6 [&_pre]:font-code [&_pre]:text-sm
              [&_code]:bg-muted [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded [&_code]:text-sm [&_code]:font-code
              [&_a]:text-primary [&_a]:underline hover:[&_a]:text-primary/80
              [&_table]:w-full [&_table]:my-6 [&_table]:border-collapse
              [&_th]:border [&_th]:border-border [&_th]:bg-muted/50 [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:font-semibold
              [&_td]:border [&_td]:border-border [&_td]:px-3 [&_td]:py-2
              [&_hr]:my-8 [&_hr]:border-border
              [&_strong]:font-bold [&_strong]:text-foreground [&_em]:italic [&_u]:underline"
            dangerouslySetInnerHTML={{ __html: article.content }}
          />

          <footer className="mt-12 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border/60 bg-card p-5">
            <div>
              <p className="text-sm font-semibold">Autor: {article.authorName}</p>
              <p className="text-xs text-muted-foreground">
                Kategoria: {article.category}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <ArticleShareButton title={article.title} />
              {editable && (
                <Button size="sm" variant="secondary" asChild className="gap-2">
                  <Link href={`/knowledge-zone/${article.id}/edit`}>
                    <Pencil className="h-4 w-4" />
                    <span>Edytuj</span>
                  </Link>
                </Button>
              )}
            </div>
          </footer>
        </article>
      </main>
    </div>
  );
}
