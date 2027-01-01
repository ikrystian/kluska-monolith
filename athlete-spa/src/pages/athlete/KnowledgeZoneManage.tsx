'use client';

import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Article, ArticleCategory } from '@/lib/types';
import { useUserProfile } from '@/contexts/UserProfileContext';
import { useCollection, useCreateDoc, useDeleteDoc, useUpdateDoc, useUser } from '@/lib/db-hooks';
import { Button } from '@/components/ui/button';
import { PlusCircle, Loader2, Edit, Trash2, Library, Eye } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
} from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useToast } from '@/hooks/use-toast';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, SectionHeader } from '@/components/ui/section';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDate, t, tv } from '@/i18n';

const articleSchema = z.object({
  title: z.string().min(1, t('Tytuł jest wymagany.')),
  content: z.string().min(1, t('Treść jest wymagana.')),
  category: z.string().min(1, t('Kategoria jest wymagana.')),
  status: z.enum(['draft', 'published']),
});

type ArticleFormValues = z.infer<typeof articleSchema>;

export default function ManageArticlesPage() {
  const { user } = useUser();
  const { userProfile } = useUserProfile();
  const { toast } = useToast();
  const { createDoc } = useCreateDoc();
  const { updateDoc } = useUpdateDoc();
  const { deleteDoc } = useDeleteDoc();
  const [isDialogOpen, setDialogOpen] = useState(false);
  const [editingArticle, setEditingArticle] = useState<Article | null>(null);
  const [deletingArticle, setDeletingArticle] = useState<Article | null>(null);

  const { data: articles, isLoading, refetch } = useCollection<Article>(
    user ? 'articles' : null,
    { authorId: user?.uid },
    { sort: { createdAt: -1 } }
  );
  const { data: categories, isLoading: categoriesLoading } = useCollection<ArticleCategory>('articleCategories');

  const form = useForm<ArticleFormValues>({
    resolver: zodResolver(articleSchema),
    defaultValues: {
      title: '',
      content: '',
      category: '',
      status: 'draft',
    },
  });

  const openDialog = (article: Article | null) => {
    setEditingArticle(article);
    if (article) {
      form.reset({
        title: article.title,
        content: article.content,
        category: article.category,
        status: article.status,
      });
    } else {
      form.reset({ title: '', content: '', category: '', status: 'draft' });
    }
    setDialogOpen(true);
  };

  const onSubmit = async (data: ArticleFormValues) => {
    if (!user) return;
    try {
      if (editingArticle) {
        await updateDoc('articles', editingArticle.id, data);
        toast({ title: t('Sukces!'), description: t('Artykuł został zaktualizowany.') });
      } else {
        await createDoc('articles', {
          ...data,
          authorId: user.uid,
          authorName: userProfile?.name || user.name || t('Anonimowy autor'),
        });
        toast({ title: t('Sukces!'), description: t('Artykuł został utworzony.') });
      }
      setDialogOpen(false);
      setEditingArticle(null);
      await refetch();
    } catch (e) {
      console.error(e);
      toast({ title: t('Błąd'), description: t('Wystąpił błąd podczas zapisywania.'), variant: 'destructive' });
    }
  };

  const handleDelete = async (articleId: string) => {
    try {
      await deleteDoc('articles', articleId);
      toast({ title: t('Usunięto!'), description: t('Artykuł został usunięty.') });
      await refetch();
    } catch (e) {
      console.error(e);
      toast({ title: t('Błąd'), description: t('Nie udało się usunąć artykułu.'), variant: 'destructive' });
    }
  };

  return (
    <div className="page space-y-6">
      <Button data-tour="kzm-new" className="w-full" onClick={() => openDialog(null)}>
        <PlusCircle />
        {t('Napisz Artykuł')}
      </Button>

      {isLoading ? (
        <div className="space-y-2.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-2xl" />
          ))}
        </div>
      ) : articles && articles.length > 0 ? (
        <section data-tour="kzm-list">
          <SectionHeader title={t('Twoje artykuły')} count={articles.length} />
          <ul className="divide-y divide-border/60 overflow-hidden rounded-2xl bg-card">
            {articles.map(article => (
              <li key={article.id} className="flex items-center gap-1 py-3 pl-4 pr-2">
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-[15px] font-semibold leading-snug">{article.title}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    <Badge variant={article.status === 'published' ? 'default' : 'secondary'}>
                      {article.status === 'published' ? t('Opublikowany') : t('Szkic')}
                    </Badge>
                    {tv(article.category)} · {formatDate(article.createdAt, 'd MMM yyyy')}
                  </p>
                </div>
                {article.status === 'published' && (
                  <Button asChild variant="ghost" size="icon">
                    <Link to={`/athlete/knowledge-zone/${article.id}`} aria-label={t('Podgląd')}><Eye /></Link>
                  </Button>
                )}
                <Button variant="ghost" size="icon" onClick={() => openDialog(article)} aria-label={t('Edytuj')}>
                  <Edit />
                </Button>
                <Button variant="ghost" size="icon" className="text-destructive" onClick={() => setDeletingArticle(article)} aria-label={t('Usuń')}>
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <EmptyState
          icon={Library}
          title={t('Brak artykułów')}
          description={t('Nie masz jeszcze żadnych artykułów.')}
        />
      )}

      <ConfirmDialog
        open={deletingArticle !== null}
        onOpenChange={(open) => !open && setDeletingArticle(null)}
        title={t('Usunąć artykuł?')}
        description={t('Artykuł „{title}” zniknie na stałe.', { title: deletingArticle?.title ?? '' })}
        confirmLabel={t('Usuń')}
        onConfirm={() => deletingArticle && void handleDelete(deletingArticle.id)}
      />

      <Dialog open={isDialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingArticle ? t('Edytuj Artykuł') : t('Napisz Nowy Artykuł')}</DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="title"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('Tytuł')}</FormLabel>
                    <FormControl><Input {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="category"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('Kategoria')}</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder={t('Wybierz kategorię')} />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {categoriesLoading ? <SelectItem value="loading" disabled>{t('Ładowanie...')}</SelectItem> : categories?.map(cat => (
                          <SelectItem key={cat.id} value={cat.name}>{tv(cat.name)}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="content"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('Treść (obsługuje HTML)')}</FormLabel>
                    <FormControl><Textarea {...field} rows={15} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="status"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('Status')}</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder={t('Wybierz status')} />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="draft">{t('Szkic')}</SelectItem>
                        <SelectItem value="published">{t('Opublikowany')}</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <DialogClose asChild>
                  <Button type="button" variant="secondary" disabled={form.formState.isSubmitting}>{t('Anuluj')}</Button>
                </DialogClose>
                <Button type="submit" disabled={form.formState.isSubmitting}>
                  {form.formState.isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {t('Zapisz')}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}


