'use client';

import { use, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Loader2, Lock } from 'lucide-react';
import { ArticleForm, ArticleFormValues, recipeFromForm } from '@/components/ArticleForm';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import type { ArticleRecipe } from '@/lib/article-recipe';
import { useCollection, useDoc, useUpdateDoc, useUser } from '@/lib/db-hooks';

interface Article {
  id: string;
  title: string;
  content: string;
  authorId: string;
  authorName: string;
  category: string;
  status: 'published' | 'draft';
  coverImageUrl?: string;
  imageHint?: string;
  recipe?: ArticleRecipe | null;
  createdAt: Date;
  updatedAt: Date;
}

interface ArticleCategory {
  id: string;
  name: string;
}

interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: 'athlete' | 'trainer' | 'admin';
}

function StatusMessage({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="w-full max-w-md text-center">
        <CardHeader className="space-y-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-muted">
            <Lock className="h-5 w-5 text-muted-foreground" />
          </div>
          <CardTitle className="font-headline text-xl">{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap justify-center gap-3">{actions}</CardContent>
      </Card>
    </div>
  );
}

export default function EditKnowledgeZonePostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { toast } = useToast();
  const { user, isUserLoading } = useUser();
  const { updateDoc } = useUpdateDoc();

  const { data: userProfile, isLoading: profileLoading } = useDoc<UserProfile>(
    user ? 'users' : null,
    user?.uid ?? null
  );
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

  const role = userProfile?.role ?? user?.role;
  const canEdit = Boolean(
    user && article && (role === 'admin' || (role === 'trainer' && article.authorId === user.uid))
  );

  const handleSubmit = async (data: ArticleFormValues) => {
    if (!user || !article || !canEdit) {
      toast({
        title: 'Błąd',
        description: 'Nie masz uprawnień do edycji tego postu.',
        variant: 'destructive',
      });
      return;
    }

    try {
      const updateData = {
        title: data.title,
        content: data.content,
        category: data.category,
        status: data.status,
        coverImageUrl: data.coverImageUrl?.trim() || '',
        imageHint: data.imageHint?.trim() || '',
        recipe: recipeFromForm(data),
        updatedAt: new Date(),
      };

      await updateDoc('articles', id, updateData);

      toast({
        title: 'Sukces!',
        description: 'Post został zaktualizowany pomyślnie.',
      });

      router.push(`/knowledge-zone/${id}`);
      router.refresh();
    } catch (error) {
      console.error('Error updating article:', error);
      toast({
        title: 'Błąd',
        description: 'Nie udało się zaktualizować postu. Spróbuj ponownie.',
        variant: 'destructive',
      });
    }
  };

  if (isUserLoading || (user && profileLoading) || articleLoading || categoriesLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    return (
      <StatusMessage
        title="Wymagane logowanie"
        description="Zaloguj się, aby edytować ten post w Strefie Wiedzy."
        actions={
          <>
            <Button asChild variant="outline">
              <Link href={`/knowledge-zone/${id}`}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                Wróć do postu
              </Link>
            </Button>
            <Button asChild>
              <Link href="/login">Zaloguj się</Link>
            </Button>
          </>
        }
      />
    );
  }

  if (articleError || !article) {
    return (
      <StatusMessage
        title="Nie znaleziono postu"
        description="Ten post nie istnieje lub został usunięty."
        actions={
          <Button asChild variant="outline">
            <Link href="/">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Strona główna
            </Link>
          </Button>
        }
      />
    );
  }

  if (!canEdit) {
    return (
      <StatusMessage
        title="Brak uprawnień"
        description="Nie masz uprawnień do edycji tego postu."
        actions={
          <Button asChild variant="outline">
            <Link href={`/knowledge-zone/${id}`}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Powrót do podglądu postu
            </Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="min-h-screen bg-background py-6 px-4 md:py-10">
      <ArticleForm
        article={article}
        categories={categoryOptions}
        onSubmit={handleSubmit}
        backHref={`/knowledge-zone/${id}`}
        backLabel="Powrót do podglądu postu"
      />
    </div>
  );
}
