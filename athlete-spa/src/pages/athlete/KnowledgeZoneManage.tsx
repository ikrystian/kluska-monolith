'use client';

import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Article, ArticleCategory } from '@/lib/types';
import { useUserProfile } from '@/contexts/UserProfileContext';
import { useCollection, useCreateDoc, useDeleteDoc, useUpdateDoc, useUser } from '@/lib/db-hooks';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PlusCircle, Loader2, Edit, Trash2, Library, Eye, BookOpen } from 'lucide-react';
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
    <div className="page">
      <div className="mb-6 flex items-center gap-3">
        <BookOpen className="h-8 w-8 text-primary" />
        <h2 className="text-lg font-bold">{t('Strefa wiedzy')}</h2>
      </div>
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <div>
            <CardTitle className="font-headline">{t('Zarządzaj Artykułami')}</CardTitle>
            <CardDescription>{t('Twórz, edytuj i publikuj swoje artykuły dla społeczności.')}</CardDescription>
          </div>
          <Button onClick={() => openDialog(null)}>
            <PlusCircle className="mr-2 h-4 w-4" />
            {t('Napisz Artykuł')}
          </Button>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Tytuł')}</TableHead>
                <TableHead>{t('Kategoria')}</TableHead>
                <TableHead>{t('Status')}</TableHead>
                <TableHead>{t('Data Utworzenia')}</TableHead>
                <TableHead className="text-right">{t('Akcje')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={5} className="text-center">{t('Ładowanie...')}</TableCell></TableRow>
              ) : articles && articles.length > 0 ? (
                articles.map(article => (
                  <TableRow key={article.id}>
                    <TableCell className="font-medium">{article.title}</TableCell>
                    <TableCell>{tv(article.category)}</TableCell>
                    <TableCell>
                      <Badge variant={article.status === 'published' ? 'default' : 'secondary'}>
                        {article.status === 'published' ? t('Opublikowany') : t('Szkic')}
                      </Badge>
                    </TableCell>
                    <TableCell>{formatDate(article.createdAt, 'd MMM yyyy')}</TableCell>
                    <TableCell className="text-right space-x-2">
                      {article.status === 'published' && (
                        <Button asChild variant="ghost" size="icon">
                          <Link to={`/athlete/knowledge-zone/${article.id}`} aria-label={t('Podgląd')}><Eye className="h-4 w-4" /></Link>
                        </Button>
                      )}
                      <Button variant="outline" size="icon" onClick={() => openDialog(article)} aria-label={t('Edytuj')}>
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button variant="destructive" size="icon" onClick={() => setDeletingArticle(article)} aria-label={t('Usuń')}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground py-12">
                    <Library className="h-12 w-12 mx-auto mb-4" />
                    <p>{t('Nie masz jeszcze żadnych artykułów.')}</p>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <AlertDialog open={deletingArticle !== null} onOpenChange={(open) => !open && setDeletingArticle(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('Usunąć artykuł?')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('Artykuł „{title}” zniknie na stałe.', { title: deletingArticle?.title ?? '' })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('Anuluj')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deletingArticle && void handleDelete(deletingArticle.id)}
              className={buttonVariants({ variant: 'destructive' })}
            >
              {t('Usuń')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={isDialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent >
          <DialogHeader>
            <DialogTitle className="font-headline">{editingArticle ? t('Edytuj Artykuł') : t('Napisz Nowy Artykuł')}</DialogTitle>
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
                  {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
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


