import { useDeferredValue, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowDownUp, CloudOff, Copy, Eye, FileText, Loader2, MoreVertical, Pencil, Plus, SearchX, Send, Trash2, Undo2 } from 'lucide-react';
import { RowChevron } from '@/components/ui/pill';
import { NEW_ARTICLE, draftIds, readDraft, removeDraft } from '@/components/knowledge/article-draft';
import { editedAt, filterArticles, isPublished, type ArticleSort, type ArticleSummary, type StatusFilter } from '@/components/knowledge/article-list';
import { UNCATEGORIZED, articleCoverUrl, categoryColor } from '@/components/knowledge/knowledge-utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Chip, ChipRow } from '@/components/ui/filter-chips';
import { SearchField } from '@/components/ui/search-field';
import { EmptyState, SectionAction, SectionHeader } from '@/components/ui/section';
import { SegmentedControl } from '@/components/ui/segmented';
import { Skeleton } from '@/components/ui/skeleton';
import { LoadError } from '@/components/ui/states';
import { useHeaderTitle } from '@/contexts/HeaderTitleContext';
import { useToast } from '@/hooks/use-toast';
import { swrFetcher, useCollection, useCreateDoc, useDeleteDoc, useUpdateDoc, useUser } from '@/lib/db-hooks';
import { haptic } from '@/lib/haptics';
import type { Article, ArticleCategory } from '@/lib/types';
import { formatDate, t, tc, tv } from '@/i18n';

const BASE_PATH = '/athlete/knowledge-zone';
const MANAGE_PATH = `${BASE_PATH}/manage`;

const SORTS: { value: ArticleSort; label: string }[] = [
  { value: 'edited', label: t('Ostatnio edytowane') },
  { value: 'created', label: t('Najnowsze') },
  { value: 'title', label: t('Alfabetycznie') },
];

const isStatus = (value: string | null): value is Article['status'] => value === 'draft' || value === 'published';

export default function ManageArticlesPage() {
  const { user } = useUser();
  const userId = user?.uid ?? '';
  const { toast } = useToast();
  // The menu's "Zarządzaj artykułami" does not fit in the header of a phone.
  useHeaderTitle(t('Artykuły'));
  const navigate = useNavigate();
  const { createDoc } = useCreateDoc();
  const { updateDoc } = useUpdateDoc();
  const { deleteDoc } = useDeleteDoc();

  const { data: articles, isLoading, error, refetch } = useCollection<ArticleSummary>(
    user ? 'articles' : null,
    { authorId: user?.uid },
    // The bodies are most of the download and only the editor needs them.
    { sort: { createdAt: -1 }, omit: ['content'] }
  );
  const { data: categories } = useCollection<ArticleCategory>('articleCategories');

  // Filters live in the URL, so coming back from the editor returns to the same list.
  const [searchParams, setSearchParams] = useSearchParams();
  const statusParam = searchParams.get('status');
  const status: StatusFilter = isStatus(statusParam) ? statusParam : 'all';
  const category = searchParams.get('category');
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [sort, setSort] = useState<ArticleSort>('edited');

  const [unsaved, setUnsaved] = useState(() => draftIds(userId));
  const [startedTitle] = useState(() => readDraft(userId, NEW_ARTICLE)?.values.title.trim());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<ArticleSummary | null>(null);

  const all = useMemo(() => articles ?? [], [articles]);
  const orderedCategories = useMemo(() => categories?.map(c => c.name) ?? [], [categories]);
  const usedCategories = useMemo(() => {
    const used = new Set(all.map(article => article.category ?? ''));
    return [...orderedCategories.filter(name => used.has(name)), ...[...used].filter(name => !orderedCategories.includes(name))];
  }, [all, orderedCategories]);
  const visible = useMemo(
    () => filterArticles(all, { status, category, query: deferredQuery, sort }),
    [all, status, category, deferredQuery, sort]
  );
  const publishedCount = all.filter(isPublished).length;
  const categoryLabel = (name: string | undefined) => tv(name || UNCATEGORIZED);

  const setFilter = (key: 'status' | 'category', value: string | null) => {
    haptic('tap');
    setSearchParams(
      current => {
        const next = new URLSearchParams(current);
        if (value === null) next.delete(key);
        else next.set(key, value);
        return next;
      },
      { replace: true }
    );
  };

  const clearFilters = () => {
    setQuery('');
    setSearchParams({}, { replace: true });
  };

  const perform = async (article: ArticleSummary, action: () => Promise<string>, failure: string) => {
    if (busyId) return;
    haptic('tap');
    setBusyId(article.id);
    try {
      toast({ title: await action() });
    } catch (e) {
      console.error(e);
      haptic('warning');
      toast({ title: failure, variant: 'destructive' });
    } finally {
      setBusyId(null);
    }
  };

  const setStatus = (article: ArticleSummary, next: Article['status']) =>
    perform(
      article,
      async () => {
        await updateDoc('articles', article.id, { status: next });
        return next === 'published' ? t('Artykuł opublikowany') : t('Przeniesiono do szkiców');
      },
      t('Nie udało się zmienić statusu artykułu')
    );

  const duplicate = (article: ArticleSummary) =>
    perform(
      article,
      async () => {
        const { title, content, category, coverImageUrl, imageHint, recipe, authorId, authorName } = (await swrFetcher(
          `/api/db/articles/${article.id}`
        )) as Article;
        await createDoc('articles', {
          title: t('{title} (kopia)', { title }),
          content, category, coverImageUrl, imageHint, recipe, authorId, authorName,
          status: 'draft',
        });
        return t('Utworzono kopię w szkicach');
      },
      t('Nie udało się skopiować artykułu')
    );

  const remove = (article: ArticleSummary) =>
    perform(
      article,
      async () => {
        await deleteDoc('articles', article.id);
        removeDraft(userId, article.id);
        setUnsaved(draftIds(userId));
        return t('Artykuł usunięty');
      },
      t('Nie udało się usunąć artykułu.')
    );

  return (
    <div className="page space-y-5">
      <div data-tour="kzm-new">
        <Button asChild className="w-full">
          <Link to={`${MANAGE_PATH}/new`}>
            {unsaved.has(NEW_ARTICLE) ? <Pencil /> : <Plus />}
            {unsaved.has(NEW_ARTICLE) ? t('Dokończ nowy artykuł') : t('Nowy artykuł')}
          </Link>
        </Button>
        {unsaved.has(NEW_ARTICLE) && (
          <p className="mt-2 truncate text-xs text-muted-foreground">
            {startedTitle ? t('Zaczęty na tym urządzeniu: {title}', { title: startedTitle }) : t('Masz zaczęty tekst na tym urządzeniu.')}
          </p>
        )}
      </div>

      {error && !articles ? (
        <LoadError onRetry={refetch} title={t('Nie udało się wczytać artykułów')} />
      ) : isLoading || !articles ? (
        <div className="space-y-3">
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-11 w-full rounded-md" />
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-xl" />
          ))}
        </div>
      ) : all.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={t('Brak artykułów')}
          description={t('Napisz pierwszy. Szkic widzisz tylko Ty, dopóki go nie opublikujesz.')}
        />
      ) : (
        <>
          <div data-tour="kzm-filters" className="space-y-3">
            <SearchField value={query} onChange={setQuery} placeholder={t('Szukaj w swoich artykułach…')} />
            <SegmentedControl<StatusFilter>
              label={t('Status')}
              value={status}
              onChange={value => setFilter('status', value === 'all' ? null : value)}
              options={[
                { value: 'all', label: t('Wszystkie'), count: all.length },
                { value: 'published', label: t('Publiczne'), count: publishedCount },
                { value: 'draft', label: t('Szkice'), count: all.length - publishedCount },
              ]}
            />
            {usedCategories.length > 1 && (
              <ChipRow label={t('Kategorie')}>
                {usedCategories.map(name => (
                  <Chip
                    key={name}
                    active={category === name}
                    revealWhenActive
                    dot={categoryColor(name, orderedCategories)}
                    onClick={() => setFilter('category', category === name ? null : name)}
                  >
                    {categoryLabel(name)}
                  </Chip>
                ))}
              </ChipRow>
            )}
          </div>

          <section data-tour="kzm-list">
            <SectionHeader
              title={t('Twoje artykuły')}
              count={visible.length}
              action={
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <SectionAction>
                      <ArrowDownUp className="h-3.5 w-3.5" />
                      <span className="sr-only">{t('Sortuj')}: </span>
                      {SORTS.find(option => option.value === sort)?.label}
                    </SectionAction>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuRadioGroup value={sort} onValueChange={value => setSort(value as ArticleSort)}>
                      {SORTS.map(option => (
                        <DropdownMenuRadioItem key={option.value} value={option.value} className="py-2.5">
                          {option.label}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              }
            />

            {visible.length === 0 ? (
              <EmptyState
                icon={SearchX}
                title={t('Nic nie pasuje')}
                description={t('Zmień wyszukiwanie albo filtry.')}
                action={<Button size="sm" variant="outline" onClick={clearFilters}>{t('Pokaż wszystkie')}</Button>}
              />
            ) : (
              <ul className="divide-y divide-border/60">
                {visible.map(article => (
                  <li key={article.id} className="flex items-center gap-1">
                    <Link to={`${MANAGE_PATH}/${article.id}`} className="press-card flex min-w-0 flex-1 items-center gap-3 py-3">
                      <img
                        src={articleCoverUrl(article, '200/200')}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="h-16 w-16 shrink-0 rounded-xl bg-secondary object-cover"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 text-[15px] font-semibold leading-snug">{article.title}</span>
                        <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                          {!isPublished(article) && <Badge variant="secondary">{t('Szkic')}</Badge>}
                          {unsaved.has(article.id) && <Badge variant="outline">{t('Niezapisane zmiany')}</Badge>}
                          {article.__offline && <CloudOff className="h-3.5 w-3.5" aria-label={t('Czeka na połączenie')} />}
                          <span className="min-w-0 truncate">
                            {categoryLabel(article.category)} · {formatDate(sort === 'created' ? article.createdAt : editedAt(article), 'd MMM yyyy')}
                          </span>
                        </span>
                      </span>
                      <RowChevron />
                    </Link>

                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="-mr-2 shrink-0 text-muted-foreground"
                          disabled={busyId !== null}
                          aria-label={t('Opcje artykułu: {title}', { title: article.title })}
                        >
                          {busyId === article.id ? <Loader2 className="animate-spin" /> : <MoreVertical />}
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="min-w-[13rem]">
                        <DropdownMenuItem className="py-2.5" onSelect={() => navigate(`${MANAGE_PATH}/${article.id}`)}>
                          <Pencil /> {t('Edytuj')}
                        </DropdownMenuItem>
                        {isPublished(article) ? (
                          <>
                            <DropdownMenuItem className="py-2.5" onSelect={() => navigate(`${BASE_PATH}/${article.id}`)}>
                              <Eye /> {t('Zobacz artykuł')}
                            </DropdownMenuItem>
                            <DropdownMenuItem className="py-2.5" onSelect={() => void setStatus(article, 'draft')}>
                              <Undo2 /> {t('Przenieś do szkiców')}
                            </DropdownMenuItem>
                          </>
                        ) : (
                          <DropdownMenuItem className="py-2.5" onSelect={() => void setStatus(article, 'published')}>
                            <Send /> {tc('artykuł', 'Opublikuj')}
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem className="py-2.5" onSelect={() => void duplicate(article)}>
                          <Copy /> {t('Duplikuj')}
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem className="py-2.5 text-destructive" onSelect={() => setDeleting(article)}>
                          <Trash2 /> {t('Usuń')}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={open => !open && setDeleting(null)}
        title={t('Usunąć artykuł?')}
        description={t('Artykuł „{title}” zniknie na stałe.', { title: deleting?.title ?? '' })}
        confirmLabel={t('Usuń')}
        onConfirm={() => deleting && void remove(deleting)}
      />
    </div>
  );
}
