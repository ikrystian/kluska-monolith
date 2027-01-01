import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { BookOpen, Loader2 } from 'lucide-react';
import { ArticleBodyEditor } from '@/components/knowledge/ArticleBodyEditor';
import { ArticlePreview } from '@/components/knowledge/ArticlePreview';
import { CoverField } from '@/components/knowledge/CoverField';
import { RecipeFields } from '@/components/knowledge/RecipeFields';
import { NEW_ARTICLE, readDraft, removeDraft, writeDraft } from '@/components/knowledge/article-draft';
import {
  EMPTY_ARTICLE,
  buildArticleSchema,
  isRecipeCategory,
  toArticleFields,
  toFormValues,
  type ArticleFormValues,
} from '@/components/knowledge/article-form';
import { tidyHtml } from '@/components/knowledge/article-html';
import { isPublished } from '@/components/knowledge/article-list';
import { categoryColor, readingMinutes } from '@/components/knowledge/knowledge-utils';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Chip, ChipRow } from '@/components/ui/filter-chips';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { SectionAction } from '@/components/ui/section';
import { SegmentedControl } from '@/components/ui/segmented';
import { Skeleton } from '@/components/ui/skeleton';
import { LoadError, NotFound } from '@/components/ui/states';
import { useUserProfile } from '@/contexts/UserProfileContext';
import { useToast } from '@/hooks/use-toast';
import { useCollection, useCreateDoc, useDoc, useUpdateDoc, useUser } from '@/lib/db-hooks';
import { haptic } from '@/lib/haptics';
import type { Article, ArticleCategory } from '@/lib/types';
import { t, tc, tv } from '@/i18n';

const MANAGE_PATH = '/athlete/knowledge-zone/manage';
const articleSchema = buildArticleSchema(t);
const FIELDS = Object.keys(EMPTY_ARTICLE) as (keyof ArticleFormValues)[];
const isSame = (a: ArticleFormValues, b: ArticleFormValues) => FIELDS.every(field => a[field] === b[field]);

export default function ArticleEditorPage() {
  const { articleId } = useParams();
  const { user } = useUser();
  if (!user) return null;
  return articleId ? <ExistingArticle key={articleId} articleId={articleId} userId={user.uid} /> : <ArticleEditor article={null} userId={user.uid} />;
}

function ExistingArticle({ articleId, userId }: { articleId: string; userId: string }) {
  const { data: article, isLoading, error, refetch } = useDoc<Article>('articles', articleId);

  // A remembered copy may be older than what was saved in the web panel, and editing it would undo that.
  useEffect(() => {
    if (article) refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only what was there when the screen opened
  }, []);

  if (!article && isLoading) return <EditorSkeleton />;
  if (!article && error) {
    return (
      <div className="page">
        <LoadError onRetry={refetch} title={t('Nie udało się wczytać artykułu')} description={t('Mógł zostać usunięty albo nie masz połączenia.')} />
      </div>
    );
  }
  if (!article || article.authorId !== userId) {
    return (
      <NotFound
        icon={BookOpen}
        title={t('Nie znaleziono artykułu')}
        description={t('Edytować możesz tylko własne artykuły.')}
        backTo={MANAGE_PATH}
        backLabel={t('Wróć do listy')}
      />
    );
  }
  return <ArticleEditor article={article} userId={userId} />;
}

function EditorSkeleton() {
  return (
    <div className="page space-y-5">
      <Skeleton className="h-11 w-full rounded-md" />
      <Skeleton className="h-12 w-full rounded-xl" />
      <Skeleton className="h-24 w-full rounded-xl" />
      <Skeleton className="aspect-[16/9] w-full rounded-xl" />
      <Skeleton className="h-72 w-full rounded-xl" />
    </div>
  );
}

function ArticleEditor({ article, userId }: { article: Article | null; userId: string }) {
  const { user } = useUser();
  const { userProfile } = useUserProfile();
  const { toast } = useToast();
  const navigate = useNavigate();
  const { createDoc } = useCreateDoc();
  const { updateDoc } = useUpdateDoc();
  const { data: categories, isLoading: categoriesLoading, refetch: refetchCategories } = useCollection<ArticleCategory>('articleCategories');

  const draftId = article?.id ?? NEW_ARTICLE;
  const published = article !== null && isPublished(article);
  const saved = useMemo(() => (article ? toFormValues(article) : EMPTY_ARTICLE), [article]);
  const [restored] = useState(() => readDraft(userId, draftId));

  const form = useForm<ArticleFormValues>({
    resolver: zodResolver(articleSchema),
    defaultValues: restored?.values ?? saved,
    // Focusing would open the keyboard over the message; the first problem is scrolled to instead.
    shouldFocusError: false,
  });
  const values = { ...EMPTY_ARTICLE, ...useWatch({ control: form.control }) } as ArticleFormValues;
  const changed = !isSame(values, saved);

  const rootRef = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<'edit' | 'preview'>('edit');
  const [source, setSource] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [saving, setSaving] = useState<Article['status'] | null>(null);
  const [draftKept, setDraftKept] = useState(true);
  const finishedRef = useRef(false);

  // The article was read again and differs: show it, unless there is something typed here to lose.
  const savedRef = useRef(saved);
  const [basedOn, setBasedOn] = useState(restored ? restored.basedOn : article?.updatedAt);
  useEffect(() => {
    if (savedRef.current === saved) return;
    const untouched = isSame(form.getValues(), savedRef.current);
    savedRef.current = saved;
    if (!untouched) return;
    form.reset(saved);
    setBasedOn(article?.updatedAt);
  }, [saved, article?.updatedAt, form]);
  const conflict = changed && article !== null && basedOn !== article.updatedAt;

  // Kept on every change rather than on leaving: the system may close the app without a word.
  const serialized = JSON.stringify(values);
  useEffect(() => {
    if (finishedRef.current) return;
    if (changed) setDraftKept(writeDraft(userId, draftId, { values: JSON.parse(serialized), savedAt: new Date().toISOString(), basedOn }));
    else removeDraft(userId, draftId);
  }, [serialized, changed, userId, draftId, basedOn]);

  const categoryNames = useMemo(() => {
    const names = categories?.map(category => category.name) ?? [];
    // An article may sit in a category that has since been removed.
    return saved.category && !names.includes(saved.category) ? [...names, saved.category] : names;
  }, [categories, saved.category]);

  const leave = () => {
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate(MANAGE_PATH, { replace: true });
  };

  const showFirstProblem = () => {
    haptic('warning');
    toast({ title: t('Uzupełnij zaznaczone pola'), variant: 'destructive' });
    setTab('edit');
    // After the tab with the fields is back on screen.
    setTimeout(() => rootRef.current?.querySelector('[aria-invalid="true"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50);
  };

  const save = (status: Article['status']) =>
    form.handleSubmit(async valid => {
      if (!user || saving) return;
      haptic('tap');
      setSaving(status);
      try {
        // HTML nobody touched is sent back exactly as it was.
        const content = valid.content === saved.content ? valid.content : tidyHtml(valid.content);
        const fields = { ...toArticleFields({ ...valid, content }, article), status };
        const result = article
          ? await updateDoc('articles', article.id, fields)
          : await createDoc('articles', { ...fields, authorId: user.uid, authorName: userProfile?.name || user.name || t('Anonimowy autor') });
        finishedRef.current = true;
        removeDraft(userId, draftId);
        if (result?.__offline) toast({ title: t('Zapisano offline'), description: t('Wyślemy artykuł, gdy wrócisz do sieci.') });
        else if (status === 'published') toast({ title: published ? t('Zapisano zmiany') : t('Artykuł opublikowany') });
        else toast({ title: published ? t('Przeniesiono do szkiców') : t('Zapisano szkic') });
        leave();
      } catch (e) {
        console.error(e);
        haptic('warning');
        toast({ title: t('Nie udało się zapisać artykułu'), description: t('Tekst został na tym urządzeniu. Spróbuj ponownie.'), variant: 'destructive' });
        setSaving(null);
      }
    }, showFirstProblem)();

  const discard = () => {
    form.reset(saved);
    setBasedOn(article?.updatedAt);
    removeDraft(userId, draftId);
  };

  const statusText = conflict
    ? t('Artykuł zmienił się w innym miejscu. Zapis zastąpi tamtą wersję.')
    : changed
      ? draftKept
        ? t('Niezapisane zmiany, kopia na tym urządzeniu')
        : t('Brak miejsca na kopię roboczą. Zapisz, zanim wyjdziesz.')
      : published
        ? t('Opublikowany')
        : article
          ? t('Szkic, widzisz go tylko Ty')
          : t('Zmiany zapisują się na tym urządzeniu');
  const busy = saving !== null || uploading;

  return (
    <div ref={rootRef} className="page space-y-5">
      <div className="space-y-2">
        <SegmentedControl
          label={t('Widok')}
          value={tab}
          onChange={setTab}
          data-tour="kze-tabs"
          options={[
            { value: 'edit', label: t('Edycja') },
            { value: 'preview', label: t('Podgląd'), disabled: uploading },
          ]}
        />
        <div className="flex min-h-8 items-center justify-between gap-3">
          <p aria-live="polite" className={conflict || !draftKept ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}>{statusText}</p>
          {changed && <SectionAction disabled={busy} onClick={() => setDiscardOpen(true)}>{article ? t('Odrzuć zmiany') : t('Wyczyść')}</SectionAction>}
        </div>
      </div>

      {tab === 'preview' ? (
        <ArticlePreview values={values} articleId={draftId} color={categoryColor(values.category, categoryNames)} />
      ) : (
        <Form {...form}>
          <div className="space-y-6">
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem data-tour="kze-title">
                  <FormLabel>{t('Tytuł')}</FormLabel>
                  <FormControl><Input {...field} enterKeyHint="next" className="font-semibold" /></FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="category"
              render={({ field, fieldState }) => (
                <FormItem>
                  <p className="text-sm font-medium">{t('Kategoria')}</p>
                  {categoryNames.length > 0 ? (
                    <div aria-invalid={fieldState.invalid}>
                      <ChipRow label={t('Kategoria')} wrap>
                        {categoryNames.map(name => (
                          <Chip
                            key={name}
                            active={field.value === name}
                            dot={categoryColor(name, categoryNames)}
                            onClick={() => {
                              haptic('tap');
                              form.setValue('category', name, { shouldValidate: form.formState.isSubmitted });
                            }}
                          >
                            {tv(name)}
                          </Chip>
                        ))}
                      </ChipRow>
                    </div>
                  ) : categoriesLoading ? (
                    <div className="flex gap-2">
                      {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-10 w-28 rounded-full" />)}
                    </div>
                  ) : (
                    <LoadError inline onRetry={refetchCategories} title={t('Nie udało się wczytać kategorii.')} />
                  )}
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="coverImageUrl"
              render={({ field, fieldState }) => (
                <FormItem>
                  <p className="text-sm font-medium">{t('Okładka')}</p>
                  <CoverField value={field.value} onChange={field.onChange} onUploadingChange={setUploading} invalid={fieldState.invalid} />
                  <FormMessage />
                </FormItem>
              )}
            />

            {isRecipeCategory(values.category) && <RecipeFields />}

            <FormField
              control={form.control}
              name="content"
              render={({ field, fieldState }) => (
                <FormItem>
                  <div className="flex items-center justify-between gap-3">
                    <p id="article-content-label" className="text-sm font-medium">{t('Treść')}</p>
                    <SectionAction disabled={uploading} aria-pressed={source} onClick={() => setSource(current => !current)}>
                      {source ? t('Edytor wizualny') : t('Kod HTML')}
                    </SectionAction>
                  </div>
                  <ArticleBodyEditor
                    value={field.value}
                    onChange={field.onChange}
                    source={source}
                    onUploadingChange={setUploading}
                    labelledBy="article-content-label"
                    describedBy="article-content-note"
                    invalid={fieldState.invalid}
                  />
                  <FormMessage />
                  <p id="article-content-note" className="text-xs text-muted-foreground">
                    {t('{minutes} min czytania', { minutes: readingMinutes(field.value) })}
                  </p>
                </FormItem>
              )}
            />
          </div>
        </Form>
      )}

      <div
        data-tour="kze-save"
        className="sticky bottom-4 z-20 flex gap-2.5 rounded-2xl border border-border/80 bg-background p-3 transition-transform duration-300 ease-out group-data-[chrome=hidden]/chrome:translate-y-[var(--tabbar-h)]"
      >
        <Button type="button" variant="outline" className="flex-1 px-3" disabled={busy} onClick={() => void save('draft')}>
          {saving === 'draft' && <Loader2 className="animate-spin" />}
          {published ? t('Do szkiców') : t('Zapisz szkic')}
        </Button>
        <Button type="button" className="flex-1 px-3" disabled={busy || (published && !changed)} onClick={() => void save('published')}>
          {saving === 'published' && <Loader2 className="animate-spin" />}
          {published ? t('Zapisz zmiany') : tc('artykuł', 'Opublikuj')}
        </Button>
      </div>

      <ConfirmDialog
        open={discardOpen}
        onOpenChange={setDiscardOpen}
        title={article ? t('Odrzucić zmiany?') : t('Wyczyścić artykuł?')}
        description={article ? t('Wróci ostatnio zapisana wersja.') : t('Wszystko, co tu wpisano, zniknie.')}
        confirmLabel={article ? t('Odrzuć zmiany') : t('Wyczyść')}
        onConfirm={discard}
      />
    </div>
  );
}
