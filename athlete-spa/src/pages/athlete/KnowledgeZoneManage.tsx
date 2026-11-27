'use client';

import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Article, ArticleCategory } from '@/lib/types';
import { Button } from '@/components/ui/button';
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
import { formatDate, msg, t, tv } from '@/i18n';

const articleSchema = z.object({
  title: z.string().min(1, t('Tytuł jest wymagany.')),
  content: z.string().min(1, t('Treść jest wymagana.')),
  category: z.string().min(1, t('Kategoria jest wymagana.')),
  status: z.enum(['draft', 'published']),
});

type ArticleFormValues = z.infer<typeof articleSchema>;

const sampleArticle: Article = {
  id: "sample-id",
  // Sample content stands in for an article from the server, which is never translated.
  title: "Wprowadzenie do Diety Ketogenicznej", // i18n-ignore
  content: "<h1>Czym jest dieta ketogeniczna?</h1><p>Dieta ketogeniczna, zwana inaczej dietą keto, to plan żywieniowy o bardzo niskiej zawartości węglowodanów i wysokiej zawartości tłuszczów, który zmusza organizm do spalania tłuszczu jako głównego źródła energii.</p><h2>Jak to działa?</h2><p>Poprzez drastyczne ograniczenie spożycia węglowodanów (zwykle poniżej 50 gramów dziennie), doprowadzasz organizm do stanu metabolicznego zwanego ketozą. W ketozie organizm staje się niezwykle wydajny w spalaniu tłuszczu na energię. W wątrobie tłuszcze są przekształcane w ketony, które mogą dostarczać energię dla mózgu.</p>", // i18n-ignore
  authorId: "admin-user-id",
  authorName: "Admin",
  category: msg('Odżywianie'),
  createdAt: { toDate: () => new Date() } as any,
  status: "published",
  coverImageUrl: "https://images.unsplash.com/photo-1540420773420-3366772f4999?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3NDE5ODJ8MHwxfHNlYXJjaHwxfHxhdm9jYWRvfGVufDB8fHx8MTc2MDk2MjY3NHww&ixlib=rb-4.1.0&q=80&w=1080",
  imageHint: "avocado keto" // i18n-ignore
};

const sampleCategories = [
  { id: 'odzywianie', name: msg('Odżywianie') },
  { id: 'trening-silowy', name: msg('Trening Siłowy') },
  { id: 'regeneracja', name: msg('Regeneracja') },
  { id: 'suplementacja', name: msg('Suplementacja') },
];

export default function ManageArticlesPage() {
  // Mock user
  const user = { uid: 'admin-user-id', displayName: 'Admin' };

  const { toast } = useToast();
  const [isDialogOpen, setDialogOpen] = useState(false);
  const [editingArticle, setEditingArticle] = useState<Article | null>(null);

  // Mock data state
  const [articles, setArticles] = useState<Article[]>([sampleArticle]);
  const [categories] = useState<ArticleCategory[]>(sampleCategories as any);
  const isLoading = false;
  const categoriesLoading = false;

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

    // Simulate API delay
    await new Promise(resolve => setTimeout(resolve, 500));

    try {
      if (editingArticle) {
        // Update mock
        setArticles(prev => prev.map(a => a.id === editingArticle.id ? { ...a, ...data } : a));
        toast({ title: t('Sukces!'), description: t('Artykuł został zaktualizowany.') });
      } else {
        // Create mock
        const newArticle: Article = {
          id: Math.random().toString(36).substr(2, 9),
          ...data,
          authorId: user.uid,
          authorName: user.displayName || 'Anonimowy autor',
          createdAt: { toDate: () => new Date() } as any,
          coverImageUrl: `https://picsum.photos/seed/${new Date().getTime()}/800/600`,
          imageHint: data.title.split(' ').slice(0, 2).join(' '),
        };
        setArticles(prev => [...prev, newArticle]);
        toast({ title: t('Sukces!'), description: t('Artykuł został utworzony.') });
      }
      setDialogOpen(false);
      setEditingArticle(null);
    } catch (e) {
      console.error(e);
      toast({ title: t('Błąd'), description: t('Wystąpił błąd podczas zapisywania.'), variant: 'destructive' });
    }
  };

  const handleDelete = async (articleId: string) => {
    try {
      setArticles(prev => prev.filter(a => a.id !== articleId));
      toast({ title: t('Usunięto!'), description: t('Artykuł został usunięty.'), variant: 'destructive' });
    } catch (e) {
      toast({ title: t('Błąd'), description: t('Nie udało się usunąć artykułu.'), variant: 'destructive' });
    }
  }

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
                    <TableCell>{formatDate(article.createdAt.toDate(), 'd MMM yyyy')}</TableCell>
                    <TableCell className="text-right space-x-2">
                      {article.status === 'published' && (
                        <Button asChild variant="ghost" size="icon">
                          <Link to={`/knowledge-zone/${article.id}`} target="_blank"><Eye className="h-4 w-4" /></Link>
                        </Button>
                      )}
                      <Button variant="outline" size="icon" onClick={() => openDialog(article)}>
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button variant="destructive" size="icon" onClick={() => handleDelete(article.id)}>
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


