'use client';

import { use, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { ArticleForm, ArticleFormValues, recipeFromForm } from '@/components/ArticleForm';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import type { ArticleRecipe } from '@/lib/article-recipe';
import { useCollection, useDoc, useUpdateDoc } from '@/lib/db-hooks';
import type { Article as BaseArticle, ArticleCategory } from '@/lib/types';

type Article = BaseArticle & {
  recipe?: ArticleRecipe | null;
};

export default function AdminEditArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { toast } = useToast();
  const { updateDoc, isLoading: isUpdating } = useUpdateDoc();

  const { data: article, isLoading: articleLoading, error: articleError } = useDoc<Article>('articles', id);
  const { data: categories, isLoading: categoriesLoading } = useCollection<ArticleCategory>('articleCategories');

  const categoryOptions = useMemo(() => {
    const list = categories ? [...categories] : [];
    if (article?.category && !list.some((cat) => cat.name === article.category)) {
      list.unshift({ id: article.category, name: article.category });
    }
    if (list.length === 0) {
      list.push({ id: 'Ogólne', name: 'Ogólne' });
    }
    return list;
  }, [categories, article?.category]);

  const handleSubmit = async (data: ArticleFormValues) => {
    if (!article) return;

    try {
      await updateDoc('articles', id, {
        title: data.title,
        authorName: data.authorName?.trim() || article.authorName,
        content: data.content,
        category: data.category,
        status: data.status,
        coverImageUrl: data.coverImageUrl?.trim() || '',
        imageHint: data.imageHint?.trim() || '',
        recipe: recipeFromForm(data),
        updatedAt: new Date(),
      });

      toast({
        title: 'Sukces!',
        description: 'Artykuł został zaktualizowany.',
      });

      router.push('/admin/articles');
      router.refresh();
    } catch (error) {
      console.error('Error updating article:', error);
      toast({
        title: 'Błąd',
        description: 'Nie udało się zaktualizować artykułu.',
        variant: 'destructive',
      });
    }
  };

  if (articleLoading || categoriesLoading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (articleError || !article) {
    return (
      <div className="container mx-auto p-4 md:p-8 flex items-center justify-center min-h-[400px]">
        <Card className="w-full max-w-md text-center">
          <CardHeader>
            <CardTitle className="font-headline">Nie znaleziono artykułu</CardTitle>
            <CardDescription>Artykuł nie istnieje lub został usunięty.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline">
              <Link href="/admin/articles">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Powrót do artykułów
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-4 md:p-8">
      <ArticleForm
        article={article}
        categories={categoryOptions}
        onSubmit={handleSubmit}
        isLoading={isUpdating}
        backHref="/admin/articles"
        backLabel="Powrót do artykułów"
        showAuthorName
      />
    </div>
  );
}
