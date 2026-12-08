'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useCollection, useUpdateDoc, useDeleteDoc, useCreateDoc } from '@/lib/db-hooks';
import type { Article, ArticleCategory } from '@/lib/types';
import { resolveStoredImageUrl } from '@/lib/upload';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Loader2, Edit, Trash2, Eye, PlusCircle, Tag, ExternalLink, ChevronLeft, ChevronRight, ImageIcon, ImageOff, CheckCircle2, FileText, X } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { RichTextEditor } from '@/components/RichTextEditor';
import { CoverImageField, isValidImageUrl } from '@/components/shared/CoverImageField';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { pl } from 'date-fns/locale';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const articleSchema = z.object({
  title: z.string().min(1, 'Tytuł jest wymagany.'),
  content: z.string().min(1, 'Treść jest wymagana.'),
  category: z.string().min(1, 'Kategoria jest wymagana.'),
  status: z.enum(['draft', 'published']),
  authorName: z.string().min(1, "Nazwa autora jest wymagana."),
  coverImageUrl: z
    .string()
    .optional()
    .refine((value) => isValidImageUrl(value), {
      message: 'Podaj prawidłowy URL obrazu (https://...) lub prześlij plik.',
    }),
});

const categorySchema = z.object({
  name: z.string().min(1, 'Nazwa kategorii jest wymagana.').max(50, 'Nazwa nie może być dłuższa niż 50 znaków.'),
});

type ArticleFormValues = z.infer<typeof articleSchema>;
type CategoryFormValues = z.infer<typeof categorySchema>;

const ARTICLES_PAGE_SIZE = 10;

function formatArticlesAccusative(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (count === 1) return 'artykuł';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'artykuły';
  return 'artykułów';
}

function formatArticlesGenitive(count: number): string {
  return count === 1 ? 'artykułu' : 'artykułów';
}

function ArticleThumbnail({ src, title }: { src?: string; title: string }) {
  const resolvedUrl = resolveStoredImageUrl(src?.trim());
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    setBroken(false);
  }, [resolvedUrl]);

  if (!resolvedUrl || broken) {
    return (
      <div
        className="flex h-10 w-16 shrink-0 items-center justify-center rounded-md border bg-muted text-muted-foreground"
        title={broken ? 'Nie udało się wczytać zdjęcia' : 'Brak zdjęcia'}
      >
        {broken ? <ImageOff className="h-4 w-4" /> : <ImageIcon className="h-4 w-4" />}
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={resolvedUrl}
      alt={`Miniaturka: ${title}`}
      className="h-10 w-16 shrink-0 rounded-md border bg-muted object-cover"
      loading="lazy"
      onError={() => setBroken(true)}
    />
  );
}

export default function ManageArticlesPage() {
  const { toast } = useToast();
  const [isDialogOpen, setDialogOpen] = useState(false);
  const [editingArticle, setEditingArticle] = useState<Article | null>(null);
  const [isCategoryDialogOpen, setCategoryDialogOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<ArticleCategory | null>(null);
  const [categoryToDelete, setCategoryToDelete] = useState<ArticleCategory | null>(null);
  const [page, setPage] = useState(1);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkAction, setBulkAction] = useState<'publish' | 'draft' | 'delete' | null>(null);
  const [isBulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  const { data: articles, isLoading, refetch: refetchArticles } = useCollection<Article>(
    'articles',
    undefined,
    { sort: { createdAt: -1 } }
  );
  const { data: categories, isLoading: categoriesLoading, refetch: refetchCategories } = useCollection<ArticleCategory>('articleCategories');
  const { updateDoc, isLoading: isUpdating } = useUpdateDoc();
  const { deleteDoc, isLoading: isDeleting } = useDeleteDoc();
  const { createDoc, isLoading: isCreating } = useCreateDoc();

  const form = useForm<ArticleFormValues>({
    resolver: zodResolver(articleSchema),
    defaultValues: {
      title: '',
      content: '',
      category: '',
      status: 'draft',
      authorName: '',
      coverImageUrl: '',
    },
  });

  const categoryForm = useForm<CategoryFormValues>({
    resolver: zodResolver(categorySchema),
    defaultValues: {
      name: '',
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
        authorName: article.authorName,
        coverImageUrl: article.coverImageUrl || '',
      });
    } else {
      form.reset({ title: '', content: '', category: '', status: 'draft', authorName: '', coverImageUrl: '' });
    }
    setDialogOpen(true);
  };

  const onSubmit = async (data: ArticleFormValues) => {
    // Bez sprawdzania `formState.isSubmitting`: react-hook-form ustawia tę flagę, zanim
    // wywoła ten handler, więc taki warunek przerywał każdy zapis. Przed podwójnym
    // wysłaniem chroni zablokowany przycisk.
    if (!editingArticle) return; // Should not happen in edit mode

    try {
      await updateDoc('articles', editingArticle.id, {
        ...data,
        coverImageUrl: data.coverImageUrl?.trim() || '',
        updatedAt: new Date(),
      });
      toast({ title: 'Sukces!', description: 'Artykuł został zaktualizowany.' });
      setDialogOpen(false);
      setEditingArticle(null);
      refetchArticles();
    } catch(e) {
        console.error(e);
        toast({
          title: "Błąd",
          description: "Nie udało się zaktualizować artykułu.",
          variant: "destructive"
        });
    }
  };

  const categoryFilterOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const article of articles ?? []) {
      if (!article.category) continue;
      counts.set(article.category, (counts.get(article.category) ?? 0) + 1);
    }

    const options: Array<{ name: string; count: number }> = [];
    const seen = new Set<string>();

    for (const cat of categories ?? []) {
      if (seen.has(cat.name)) continue;
      seen.add(cat.name);
      options.push({ name: cat.name, count: counts.get(cat.name) ?? 0 });
    }

    for (const [name, count] of counts.entries()) {
      if (!seen.has(name)) {
        seen.add(name);
        options.push({ name, count });
      }
    }

    return options;
  }, [articles, categories]);

  const filteredArticles = useMemo(() => {
    if (!articles) return [];
    if (categoryFilter === 'all') return articles;
    return articles.filter((article) => article.category === categoryFilter);
  }, [articles, categoryFilter]);

  useEffect(() => {
    const visibleIds = new Set(filteredArticles.map((article) => article.id));
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      let changed = false;
      const next = new Set<string>();
      prev.forEach((id) => {
        if (visibleIds.has(id)) {
          next.add(id);
        } else {
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [filteredArticles]);

  const totalArticles = filteredArticles.length;
  const totalPages = Math.max(1, Math.ceil(totalArticles / ARTICLES_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedArticles = useMemo(() => {
    const start = (currentPage - 1) * ARTICLES_PAGE_SIZE;
    return filteredArticles.slice(start, start + ARTICLES_PAGE_SIZE);
  }, [filteredArticles, currentPage]);

  const isBulkBusy = bulkAction !== null;
  const allPageSelected =
    paginatedArticles.length > 0 && paginatedArticles.every((article) => selectedIds.has(article.id));

  const handleCategoryFilterChange = (value: string) => {
    setCategoryFilter(value);
    setPage(1);
  };

  const toggleSelectArticle = (articleId: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(articleId);
      else next.delete(articleId);
      return next;
    });
  };

  const toggleSelectPage = (checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const article of paginatedArticles) {
        if (checked) next.add(article.id);
        else next.delete(article.id);
      }
      return next;
    });
  };

  const selectAllFiltered = () => {
    setSelectedIds(new Set(filteredArticles.map((article) => article.id)));
  };

  const handleDelete = async (articleId: string) => {
      try {
          await deleteDoc('articles', articleId);
          setSelectedIds((prev) => {
            if (!prev.has(articleId)) return prev;
            const next = new Set(prev);
            next.delete(articleId);
            return next;
          });
          toast({ title: 'Usunięto!', description: 'Artykuł został usunięty.', variant: 'destructive'});
          if (paginatedArticles.length === 1 && currentPage > 1) {
            setPage(currentPage - 1);
          }
          refetchArticles();
      } catch(e) {
          toast({
            title: "Błąd",
            description: "Nie udało się usunąć artykułu.",
            variant: "destructive"
          });
      }
  };

  const handleBulkStatusChange = async (targetStatus: 'published' | 'draft') => {
    if (isBulkBusy || selectedIds.size === 0) return;

    const selectedArticles = filteredArticles.filter((article) => selectedIds.has(article.id));
    const articlesToUpdate = selectedArticles.filter((article) => article.status !== targetStatus);

    if (articlesToUpdate.length === 0) {
      toast({
        title: 'Brak zmian',
        description:
          targetStatus === 'published'
            ? 'Wszystkie zaznaczone artykuły są już opublikowane.'
            : 'Wszystkie zaznaczone artykuły są już szkicami.',
      });
      return;
    }

    setBulkAction(targetStatus === 'published' ? 'publish' : 'draft');
    try {
      const results = await Promise.allSettled(
        articlesToUpdate.map((article) =>
          updateDoc('articles', article.id, {
            status: targetStatus,
            updatedAt: new Date(),
          })
        )
      );

      const failedIds: string[] = [];
      let succeededCount = 0;
      results.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          succeededCount += 1;
        } else {
          failedIds.push(articlesToUpdate[index].id);
        }
      });

      if (succeededCount > 0) {
        await refetchArticles();
      }

      const statusLabel = targetStatus === 'published' ? 'Opublikowany' : 'Szkic';
      if (failedIds.length === 0) {
        setSelectedIds(new Set());
        toast({
          title: 'Zaktualizowano status!',
          description: `Zmieniono status ${succeededCount} ${formatArticlesGenitive(succeededCount)} na „${statusLabel}”.`,
        });
      } else {
        setSelectedIds(new Set(failedIds));
        toast({
          title: 'Częściowy błąd',
          description: `Zaktualizowano ${succeededCount}, nie udało się zaktualizować ${failedIds.length} ${formatArticlesGenitive(failedIds.length)}.`,
          variant: 'destructive',
        });
      }
    } finally {
      setBulkAction(null);
    }
  };

  const handleBulkDelete = async () => {
    if (isBulkBusy || selectedIds.size === 0) return;

    const idsToDelete = Array.from(selectedIds);
    setBulkAction('delete');
    try {
      const results = await Promise.allSettled(idsToDelete.map((id) => deleteDoc('articles', id)));
      const failedIds: string[] = [];
      let succeededCount = 0;

      results.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          succeededCount += 1;
        } else {
          failedIds.push(idsToDelete[index]);
        }
      });

      if (succeededCount > 0) {
        const remainingCount = Math.max(0, filteredArticles.length - succeededCount);
        const nextTotalPages = Math.max(1, Math.ceil(remainingCount / ARTICLES_PAGE_SIZE));
        if (currentPage > nextTotalPages) {
          setPage(nextTotalPages);
        }
        await refetchArticles();
      }

      setBulkDeleteOpen(false);

      if (failedIds.length === 0) {
        setSelectedIds(new Set());
        toast({
          title: 'Usunięto!',
          description: `Usunięto ${succeededCount} ${formatArticlesAccusative(succeededCount)}.`,
          variant: 'destructive',
        });
      } else {
        setSelectedIds(new Set(failedIds));
        toast({
          title: 'Częściowy błąd',
          description: `Usunięto ${succeededCount}, nie udało się usunąć ${failedIds.length} ${formatArticlesGenitive(failedIds.length)}.`,
          variant: 'destructive',
        });
      }
    } finally {
      setBulkAction(null);
    }
  };

  const openCategoryDialog = (category: ArticleCategory | null) => {
    setEditingCategory(category);
    if (category) {
      categoryForm.reset({
        name: category.name,
      });
    } else {
      categoryForm.reset({ name: '' });
    }
    setCategoryDialogOpen(true);
  };

  const onCategorySubmit = async (data: CategoryFormValues) => {
    if (isCreating || isUpdating) return;

    try {
      if (editingCategory) {
        // Update existing category
        await updateDoc('articleCategories', editingCategory.id, data);
        // Artykuły wskazują kategorię po nazwie — po zmianie nazwy trzeba je przepiąć,
        // inaczej zostałyby z kategorią, której już nie ma.
        if (editingCategory.name !== data.name) {
          const affected = (articles ?? []).filter((article) => article.category === editingCategory.name);
          await Promise.all(affected.map((article) => updateDoc('articles', article.id, { category: data.name })));
          if (categoryFilter === editingCategory.name) {
            setCategoryFilter(data.name);
          }
          if (affected.length > 0) refetchArticles();
        }
        toast({
          title: 'Kategoria zaktualizowana!',
          description: `Kategoria "${data.name}" została pomyślnie zaktualizowana.`
        });
      } else {
        // Create new category
        await createDoc('articleCategories', data);
        toast({
          title: 'Kategoria utworzona!',
          description: `Kategoria "${data.name}" została pomyślnie dodana.`
        });
      }

      setCategoryDialogOpen(false);
      setEditingCategory(null);
      categoryForm.reset();
      refetchCategories();
    } catch (error) {
      console.error('Error saving category:', error);
      toast({
        title: 'Błąd',
        description: editingCategory
          ? 'Nie udało się zaktualizować kategorii.'
          : 'Nie udało się utworzyć kategorii.',
        variant: 'destructive'
      });
    }
  };

  const handleDeleteCategory = async () => {
    if (!categoryToDelete) return;

    try {
      await deleteDoc('articleCategories', categoryToDelete.id);
      if (categoryFilter === categoryToDelete.name) {
        setCategoryFilter('all');
      }
      toast({
        title: 'Kategoria usunięta!',
        description: `Kategoria "${categoryToDelete.name}" została pomyślnie usunięta.`,
        variant: 'destructive'
      });
      setCategoryToDelete(null);
      refetchCategories();
    } catch (error) {
      console.error('Error deleting category:', error);
      toast({
        title: 'Błąd',
        description: 'Nie udało się usunąć kategorii.',
        variant: 'destructive'
      });
    }
  };

  const getArticleCount = (categoryName: string) => {
    return articles?.filter((article: any) => article.category === categoryName).length || 0;
  };

  const canDeleteCategory = (categoryName: string) => {
    return getArticleCount(categoryName) === 0;
  };

  return (
    <div className="container mx-auto p-4 md:p-8 space-y-8">
       {/* Categories Section */}
       <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle className="font-headline">Kategorie Artykułów</CardTitle>
              <CardDescription>Zarządzaj kategoriami dla artykułów w strefie wiedzy.</CardDescription>
            </div>
            <Button onClick={() => openCategoryDialog(null)}>
              <PlusCircle className="mr-2 h-4 w-4" />
              Dodaj Kategorię
            </Button>
          </CardHeader>
          <CardContent>
            {categoriesLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              </div>
            ) : categories && categories.length > 0 ? (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {categories.map((category: ArticleCategory) => {
                  const articleCount = getArticleCount(category.name);
                  const canDelete = canDeleteCategory(category.name);

                  return (
                    <Card key={category.id} className="flex flex-col">
                      <CardContent className="pt-6 flex-1">
                        <div className="flex items-center gap-2 mb-2">
                          <Tag className="h-4 w-4 text-primary" />
                          <h3 className="font-semibold">{category.name}</h3>
                        </div>
                        <Badge variant={articleCount > 0 ? "default" : "secondary"}>
                          {articleCount} {articleCount === 1 ? 'artykuł' : 'artykułów'}
                        </Badge>
                      </CardContent>
                      <CardContent className="pt-0 flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openCategoryDialog(category)}
                          disabled={isCreating || isUpdating}
                          className="flex-1"
                        >
                          <Edit className="h-4 w-4 mr-2" />
                          Edytuj
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              variant="destructive"
                              size="sm"
                              disabled={!canDelete || isDeleting}
                              onClick={() => setCategoryToDelete(category)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Czy na pewno chcesz usunąć tę kategorię?</AlertDialogTitle>
                              <AlertDialogDescription>
                                Tej operacji nie można cofnąć. Spowoduje to trwałe usunięcie kategorii
                                <span className="font-bold"> "{category.name}"</span>.
                                {!canDelete && (
                                  <span className="block mt-2 text-destructive font-medium">
                                    Uwaga: Nie możesz usunąć tej kategorii, ponieważ jest przypisana do {articleCount} artykułów.
                                  </span>
                                )}
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel onClick={() => setCategoryToDelete(null)}>
                                Anuluj
                              </AlertDialogCancel>
                              <AlertDialogAction
                                onClick={handleDeleteCategory}
                                disabled={!canDelete}
                                className="bg-destructive hover:bg-destructive/90"
                              >
                                {isDeleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                Usuń
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center rounded-lg border-2 border-dashed py-12">
                <Tag className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
                <h3 className="font-headline text-xl font-semibold mb-2">Brak kategorii</h3>
                <p className="text-muted-foreground mb-4">
                  Nie masz jeszcze żadnych kategorii artykułów. Dodaj pierwszą kategorię, aby zacząć.
                </p>
                <Button onClick={() => openCategoryDialog(null)} variant="outline">
                  <PlusCircle className="mr-2 h-4 w-4" />
                  Dodaj pierwszą kategorię
                </Button>
              </div>
            )}
          </CardContent>
       </Card>

       {/* Articles Section */}
       <Card>
          <CardHeader>
            <CardTitle className="font-headline">Zarządzaj Wszystkimi Artykułami</CardTitle>
            <CardDescription>Przeglądaj, edytuj i usuwaj wszystkie artykuły w systemie.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Select value={categoryFilter} onValueChange={handleCategoryFilterChange}>
                  <SelectTrigger className="w-full sm:w-[260px]" aria-label="Filtruj po kategorii">
                    <SelectValue placeholder="Wszystkie kategorie" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">
                      Wszystkie kategorie ({articles?.length ?? 0})
                    </SelectItem>
                    {categoryFilterOptions.map((cat) => (
                      <SelectItem key={cat.name} value={cat.name}>
                        {cat.name} ({cat.count})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {categoryFilter !== 'all' && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleCategoryFilterChange('all')}
                  >
                    <X className="mr-1 h-4 w-4" />
                    Wyczyść filtr
                  </Button>
                )}
              </div>
            </div>

            {selectedIds.size > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-muted/40 px-3 py-2">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-medium">Zaznaczono: {selectedIds.size}</span>
                  {filteredArticles.length > selectedIds.size && (
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      className="h-auto p-0 text-xs"
                      onClick={selectAllFiltered}
                      disabled={isBulkBusy}
                    >
                      Zaznacz wszystkie ({filteredArticles.length})
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedIds(new Set())}
                    disabled={isBulkBusy}
                  >
                    Odznacz
                  </Button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isBulkBusy}
                    onClick={() => handleBulkStatusChange('published')}
                  >
                    {bulkAction === 'publish' ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="mr-2 h-4 w-4" />
                    )}
                    Opublikuj
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isBulkBusy}
                    onClick={() => handleBulkStatusChange('draft')}
                  >
                    {bulkAction === 'draft' ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <FileText className="mr-2 h-4 w-4" />
                    )}
                    Ustaw jako szkic
                  </Button>
                  <AlertDialog
                    open={isBulkDeleteOpen}
                    onOpenChange={(open) => {
                      if (!isBulkBusy) setBulkDeleteOpen(open);
                    }}
                  >
                    <AlertDialogTrigger asChild>
                      <Button type="button" variant="destructive" size="sm" disabled={isBulkBusy}>
                        {bulkAction === 'delete' ? (
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="mr-2 h-4 w-4" />
                        )}
                        Usuń zaznaczone ({selectedIds.size})
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>
                          Czy na pewno chcesz usunąć zaznaczone artykuły ({selectedIds.size})?
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                          Tej operacji nie można cofnąć. Spowoduje to trwałe usunięcie {selectedIds.size}{' '}
                          {formatArticlesAccusative(selectedIds.size)}.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel disabled={isBulkBusy}>Anuluj</AlertDialogCancel>
                        <AlertDialogAction
                          disabled={isBulkBusy}
                          onClick={(event) => {
                            event.preventDefault();
                            void handleBulkDelete();
                          }}
                          className="bg-destructive hover:bg-destructive/90"
                        >
                          {bulkAction === 'delete' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                          Usuń
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </div>
            )}

            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead className="w-[44px]">
                          <Checkbox
                            checked={allPageSelected}
                            onCheckedChange={(checked) => toggleSelectPage(Boolean(checked))}
                            disabled={isLoading || paginatedArticles.length === 0 || isBulkBusy}
                            aria-label="Zaznacz wszystkie na stronie"
                          />
                        </TableHead>
                        <TableHead className="w-[80px]">Zdjęcie</TableHead>
                        <TableHead>Tytuł</TableHead>
                        <TableHead>Autor</TableHead>
                        <TableHead>Kategoria</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Data Utworzenia</TableHead>
                        <TableHead className="text-right">Akcje</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {isLoading ? (
                        <TableRow><TableCell colSpan={8} className="text-center">Ładowanie artykułów...</TableCell></TableRow>
                    ) : paginatedArticles.length > 0 ? (
                        paginatedArticles.map((article: Article) => (
                            <TableRow key={article.id} className={selectedIds.has(article.id) ? 'bg-muted/50' : undefined}>
                                <TableCell>
                                    <Checkbox
                                      checked={selectedIds.has(article.id)}
                                      onCheckedChange={(checked) => toggleSelectArticle(article.id, Boolean(checked))}
                                      disabled={isBulkBusy}
                                      aria-label={`Zaznacz artykuł: ${article.title}`}
                                    />
                                </TableCell>
                                <TableCell>
                                    <ArticleThumbnail src={article.coverImageUrl} title={article.title} />
                                </TableCell>
                                <TableCell className="font-medium">{article.title}</TableCell>
                                <TableCell>{article.authorName}</TableCell>
                                <TableCell>{article.category}</TableCell>
                                <TableCell>
                                    <Badge variant={article.status === 'published' ? 'default' : 'secondary'}>
                                        {article.status === 'published' ? 'Opublikowany' : 'Szkic'}
                                    </Badge>
                                </TableCell>
                                <TableCell>{format(new Date(article.createdAt), 'd MMM yyyy', {locale: pl})}</TableCell>
                                <TableCell className="text-right space-x-2">
                                    {article.status === 'published' && (
                                        <Button asChild variant="ghost" size="icon" title="Podgląd artykułu">
                                            <Link href={`/knowledge-zone/${article.id}`} target="_blank"><Eye className="h-4 w-4"/></Link>
                                        </Button>
                                    )}
                                    <Button variant="outline" size="icon" onClick={() => openDialog(article)} title="Edytuj" disabled={isBulkBusy}>
                                        <Edit className="h-4 w-4"/>
                                    </Button>
                                    <Button asChild variant="outline" size="icon" title="Edytuj w nowym oknie">
                                        <Link href={`/admin/articles/${article.id}/edit`} target="_blank" rel="noopener noreferrer">
                                            <ExternalLink className="h-4 w-4"/>
                                        </Link>
                                    </Button>
                                    <AlertDialog>
                                        <AlertDialogTrigger asChild>
                                            <Button variant="destructive" size="icon" disabled={isDeleting || isBulkBusy}>
                                                <Trash2 className="h-4 w-4"/>
                                            </Button>
                                        </AlertDialogTrigger>
                                        <AlertDialogContent>
                                            <AlertDialogHeader>
                                                <AlertDialogTitle>Czy na pewno chcesz usunąć ten artykuł?</AlertDialogTitle>
                                                <AlertDialogDescription>
                                                    Tej operacji nie można cofnąć. Spowoduje to trwałe usunięcie artykułu
                                                    <span className="font-bold"> "{article.title}"</span>.
                                                </AlertDialogDescription>
                                            </AlertDialogHeader>
                                            <AlertDialogFooter>
                                                <AlertDialogCancel>Anuluj</AlertDialogCancel>
                                                <AlertDialogAction
                                                    onClick={() => handleDelete(article.id)}
                                                    className="bg-destructive hover:bg-destructive/90"
                                                >
                                                    Usuń
                                                </AlertDialogAction>
                                            </AlertDialogFooter>
                                        </AlertDialogContent>
                                    </AlertDialog>
                                </TableCell>
                            </TableRow>
                        ))
                    ) : (
                         <TableRow>
                            <TableCell colSpan={8} className="text-center text-muted-foreground py-12">
                                <p>
                                  {categoryFilter !== 'all'
                                    ? 'Brak artykułów w wybranej kategorii.'
                                    : 'Brak artykułów w systemie.'}
                                </p>
                            </TableCell>
                        </TableRow>
                    )}
                </TableBody>
            </Table>
            {!isLoading && totalArticles > 0 && (
              <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
                <span>Łącznie: {totalArticles}</span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="icon"
                    disabled={currentPage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    aria-label="Poprzednia strona"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span className="tabular-nums">
                    {currentPage} / {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="icon"
                    disabled={currentPage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    aria-label="Następna strona"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
       </Card>

      {/* Edit Article Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-headline">Edytuj Artykuł</DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="title"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Tytuł</FormLabel>
                    <FormControl><Input {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
               <FormField
                control={form.control}
                name="authorName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Autor</FormLabel>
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
                    <FormLabel>Kategoria</FormLabel>
                     <Select onValueChange={field.onChange} value={field.value}>
                       <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Wybierz kategorię"/>
                          </SelectTrigger>
                       </FormControl>
                       <SelectContent>
                          {categoriesLoading ? <SelectItem value="loading" disabled>Ładowanie...</SelectItem> : categories?.map(cat => (
                              <SelectItem key={cat.id} value={cat.name}>{cat.name}</SelectItem>
                          ))}
                       </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="coverImageUrl"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Obrazek okładki (opcjonalnie)</FormLabel>
                    <FormControl>
                      <CoverImageField
                        value={field.value || ''}
                        onChange={field.onChange}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="content"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Treść</FormLabel>
                    <FormControl>
                      <RichTextEditor
                        value={field.value}
                        onChange={field.onChange}
                        placeholder="Zacznij pisać treść artykułu..."
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
               <FormField
                control={form.control}
                name="status"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Status</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                       <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Wybierz status"/>
                          </SelectTrigger>
                       </FormControl>
                       <SelectContent>
                          <SelectItem value="draft">Szkic</SelectItem>
                          <SelectItem value="published">Opublikowany</SelectItem>
                       </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <DialogClose asChild>
                  <Button type="button" variant="secondary" disabled={form.formState.isSubmitting}>Anuluj</Button>
                </DialogClose>
                <Button type="submit" disabled={form.formState.isSubmitting}>
                  {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Zapisz zmiany
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Create/Edit Category Dialog */}
      <Dialog open={isCategoryDialogOpen} onOpenChange={setCategoryDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-headline">
              {editingCategory ? 'Edytuj Kategorię' : 'Dodaj Nową Kategorię'}
            </DialogTitle>
            <DialogDescription>
              {editingCategory
                ? 'Zaktualizuj nazwę kategorii artykułów.'
                : 'Wprowadź nazwę dla nowej kategorii artykułów.'
              }
            </DialogDescription>
          </DialogHeader>
          <Form {...categoryForm}>
            <form onSubmit={categoryForm.handleSubmit(onCategorySubmit)} className="space-y-4">
              <FormField
                control={categoryForm.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nazwa Kategorii</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="np. Trening siłowy, Odżywianie, Suplementy..."
                        {...field}
                        disabled={isCreating || isUpdating}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <DialogClose asChild>
                  <Button type="button" variant="secondary" disabled={isCreating || isUpdating}>
                    Anuluj
                  </Button>
                </DialogClose>
                <Button type="submit" disabled={isCreating || isUpdating}>
                  {(isCreating || isUpdating) && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {editingCategory ? 'Zapisz zmiany' : 'Dodaj kategorię'}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
