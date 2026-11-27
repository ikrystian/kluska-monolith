import { useEffect, useMemo, useRef, useState } from 'react';
import { Dumbbell, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { ExerciseFilters } from '@/components/shared/exercises/ExerciseFilters';
import {
  ExerciseResults,
  type ExerciseResultsHandle,
  ViewModeToggle,
  useExerciseViewMode,
} from '@/components/shared/exercises/ExerciseResults';
import { ExercisePreviewPager } from '@/components/workout/ExercisePreviewPager';
import { ExerciseVariantsToggle } from '@/components/workout/ExerciseVariantsToggle';
import { EMPTY_EXERCISE_FILTERS, useExerciseLibrary, visibleExercisesScope } from '@/hooks/useExerciseLibrary';
import { useExerciseVariants } from '@/hooks/useExerciseVariants';
import { useFavoriteExercises } from '@/hooks/useFavoriteExercises';
import { useDoc, useUser } from '@/lib/db-hooks';
import { cn } from '@/lib/utils';
import { MuscleGroupName } from '@/lib/types';
import type { Exercise, UserProfile } from '@/lib/types';
import { t, tv } from '@/i18n';

const muscleGroupOptions = Object.values(MuscleGroupName).map(name => ({ label: tv(name), value: name }));

const noop = () => undefined;

export interface AddExerciseSheetProps {
  onAddExercise: (exerciseId: string, exercise?: Exercise) => void;
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  title?: string;
  description?: string;
}

/**
 * Picker for adding an exercise to the workout. It looks and filters like the
 * exercise library screen (same cards, list/grid toggle, favourites first),
 * loading 30 exercises at a time as the list scrolls. Tapping a result opens
 * its details first; it is added from there.
 *
 * The list shows main exercises only; their variants (e.g. kneeling or
 * kettlebell Arnold press under the seated dumbbell one) open under
 * "Pokaż warianty". A search that matches only a variant still lists its main.
 */
export function AddExerciseSheet({
  onAddExercise,
  trigger,
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
  title = t('Wybierz ćwiczenie'),
  description = t('Ulubione na górze, potem najpopularniejsze.'),
}: AddExerciseSheetProps) {
  const { user } = useUser();
  const { data: userProfile, isLoading: isProfileLoading } = useDoc<UserProfile>('users', user?.uid || null);
  const { favoriteIds, favoriteSet, toggleFavorite } = useFavoriteExercises();

  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;

  const [filters, setFilters] = useState(EMPTY_EXERCISE_FILTERS);
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [viewMode, setViewMode] = useExerciseViewMode();
  /**
   * The order the preview pages through, fixed when it opens: starring an
   * exercise moves it to the top of the list, which must not shift the page
   * the athlete is on. Pages loaded meanwhile are appended.
   */
  const [preview, setPreview] = useState<{ list: Exercise[]; index: number } | null>(null);
  const resultsRef = useRef<ExerciseResultsHandle>(null);

  // Same visibility as the workout page itself, so every exercise picked here
  // is one the page can resolve back by its id.
  const trainerId = userProfile?.trainerId;
  const scope = useMemo(() => {
    const ownerIds = ['public'];
    if (user?.uid) ownerIds.push(user.uid);
    if (trainerId) ownerIds.push(trainerId);
    return visibleExercisesScope(ownerIds);
  }, [user?.uid, trainerId]);

  // Search reaches the server only after a pause in typing.
  useEffect(() => {
    const timeout = setTimeout(() => setDebouncedSearch(filters.search), 300);
    return () => clearTimeout(timeout);
  }, [filters.search]);

  const libraryFilters = useMemo(() => ({ ...filters, search: debouncedSearch }), [filters, debouncedSearch]);

  const { exercises, isLoading, isLoadingMore, error, hasMore, totalFiltered, queryKey, loadMore, refetch } =
    useExerciseLibrary(libraryFilters, open && !!user?.uid && !isProfileLoading, scope, favoriteIds, {
      groupVariants: true,
    });

  const variants = useExerciseVariants(scope);
  const isFiltering = (Object.keys(EMPTY_EXERCISE_FILTERS) as (keyof typeof EMPTY_EXERCISE_FILTERS)[]).some(
    key => libraryFilters[key].trim() !== EMPTY_EXERCISE_FILTERS[key]
  );
  // Variants named like the search go first in their group, highlighted — the
  // reason their main exercise is on the list.
  const searchTerm = debouncedSearch.trim().toLowerCase();
  const matchesSearch = useMemo(
    () =>
      searchTerm
        ? (exercise: Exercise) =>
            exercise.name.toLowerCase().includes(searchTerm) ||
            // English source name: stored on catalogue exercises, not in the type.
            !!(exercise as { original_name?: string }).original_name?.toLowerCase().includes(searchTerm)
        : undefined,
    [searchTerm]
  );
  // What the list shows: main exercises with the variants of expanded ones right below them.
  const { rows, variantParent, matchingVariantIds } = useMemo(
    () => variants.withExpandedVariants(exercises, matchesSearch),
    [variants, exercises, matchesSearch]
  );

  const handleOpenChange = (next: boolean) => {
    if (isControlled) {
      controlledOnOpenChange?.(next);
    } else {
      setInternalOpen(next);
    }
    if (!next) {
      setFilters(EMPTY_EXERCISE_FILTERS);
      setDebouncedSearch('');
      setPreview(null);
      variants.reset();
    }
  };

  const pickExercise = (exerciseId: string, exercise?: Exercise) => {
    const resolvedExercise = exercise || preview?.list.find(e => e.id === exerciseId) || rows.find(e => e.id === exerciseId);
    onAddExercise(exerciseId, resolvedExercise);
    handleOpenChange(false);
  };

  // Back on the list, keep the last previewed exercise in sight.
  const closePreview = () => {
    const id = preview?.list[preview.index]?.id;
    setPreview(null);
    if (id) resultsRef.current?.scrollToExercise(id);
  };

  useEffect(() => {
    setPreview(current => {
      if (!current) return current;
      const known = new Set(current.list.map(ex => ex.id));
      const added = rows.filter(ex => !known.has(ex.id));
      return added.length ? { ...current, list: [...current.list, ...added] } : current;
    });
  }, [rows]);

  // Paging through the preview pulls in the next page before reaching its end.
  useEffect(() => {
    if (preview && preview.index >= preview.list.length - 3 && hasMore && !isLoadingMore) loadMore();
  }, [preview, hasMore, isLoadingMore, loadMore]);

  const handleToggleFavorite = (exercise: Exercise) => void toggleFavorite(exercise.id);

  const wrapCard = (card: React.ReactNode, exercise: Exercise) => {
    const parent = variantParent.get(exercise.id);
    if (parent) {
      // A variant, indented under its main exercise.
      const matching = matchingVariantIds.has(exercise.id);
      // Frames are padding, not rings: a ring paints outside the card and the list clips it at the edges.
      return viewMode === 'grid' ? (
        <div className="flex h-full flex-col gap-1">
          <div className={cn('min-h-0 flex-1 rounded-[18px] p-0.5', matching ? 'bg-primary' : 'bg-primary/30')}>{card}</div>
          <p className="truncate px-1 text-[11px] text-muted-foreground">{t('Wariant: {name}', { name: parent.name })}</p>
        </div>
      ) : (
        <div className="relative pl-6">
          <span aria-hidden className="absolute -top-2 bottom-0 left-3 w-px bg-border" />
          {matching ? <div className="rounded-[18px] bg-primary p-0.5">{card}</div> : card}
        </div>
      );
    }

    const count = exercise.variantCount ?? 0;
    if (count === 0) return card;
    const state = variants.variantsState(exercise.id);
    const expanded = variants.isExpanded(exercise.id);
    const toggle = (
      <ExerciseVariantsToggle
        count={state?.status === 'ready' ? state.data.length : count}
        expanded={expanded}
        loading={expanded && state?.status === 'loading'}
        error={expanded && state?.status === 'error'}
        onToggle={() => (expanded && state?.status === 'error' ? variants.retry(exercise.id) : variants.toggle(exercise.id))}
        matchingCount={isFiltering ? exercise.matchingVariantCount : undefined}
        // A grid column is narrow: full width, wrapping into two lines when needed.
        className={viewMode === 'grid' ? 'h-auto min-h-9 w-full flex-wrap justify-center gap-x-1 gap-y-0 py-1 leading-tight' : undefined}
      />
    );
    return viewMode === 'grid' ? (
      <div className="flex h-full flex-col gap-1.5">
        <div className="min-h-0 flex-1">{card}</div>
        {toggle}
      </div>
    ) : (
      <div>
        {card}
        <div className="flex pl-3 pt-1.5">{toggle}</div>
      </div>
    );
  };

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      {trigger !== undefined ? (
        trigger ? <SheetTrigger asChild>{trigger}</SheetTrigger> : null
      ) : (
        <SheetTrigger asChild>
          <Button type="button" variant="secondary" className="h-11 shrink-0 gap-1.5 px-3 text-sm" aria-label={t('Dodaj ćwiczenie')}>
            <Plus className="h-5 w-5" /> {t('Ćwiczenie')}
          </Button>
        </SheetTrigger>
      )}
      <SheetContent
        side="bottom"
        className="flex h-[88dvh] flex-col gap-3 px-4"
        onEscapeKeyDown={(e) => {
          // Escape (and Android back) leaves the preview before the sheet.
          if (!preview) return;
          e.preventDefault();
          closePreview();
        }}
      >
        <SheetHeader>
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <SheetTitle>{title}</SheetTitle>
              {description && <SheetDescription>{description}</SheetDescription>}
            </div>
            <ViewModeToggle value={viewMode} onChange={setViewMode} />
          </div>
        </SheetHeader>

        <ExerciseFilters
          filters={filters}
          onChange={setFilters}
          muscleGroupOptions={muscleGroupOptions}
          resultCount={isLoading ? undefined : totalFiltered}
        />

        <ExerciseResults
          ref={resultsRef}
          exercises={rows}
          viewMode={viewMode}
          isLoading={isLoading}
          isLoadingMore={isLoadingMore}
          error={error}
          hasMore={hasMore}
          loadMore={loadMore}
          queryKey={queryKey}
          onRetry={refetch}
          getCardProps={(exercise, index) => ({
            userId: user?.uid,
            canEdit: false,
            canDelete: false,
            showProgress: false,
            showOwnerBadge: false,
            onEdit: noop,
            onDelete: noop,
            onShowProgress: noop,
            onClick: () => setPreview({ list: rows, index }),
            isFavorite: favoriteSet.has(exercise.id),
            onToggleFavorite: handleToggleFavorite,
          })}
          empty={
            <div className="flex flex-col items-center gap-2 p-8 text-center text-muted-foreground">
              <Dumbbell className="h-6 w-6" />
              <p className="text-sm">{t('Brak wyników — zmień filtry lub wyszukiwanie.')}</p>
            </div>
          }
          wrapCard={wrapCard}
        />

        {preview && (
          <ExercisePreviewPager
            exercises={preview.list}
            index={preview.index}
            onIndexChange={(index) => setPreview(current => current && { ...current, index })}
            onAdd={pickExercise}
            onClose={closePreview}
            totalCount={totalFiltered + rows.length - exercises.length}
            isLoadingMore={isLoadingMore}
            isFavorite={(id) => favoriteSet.has(id)}
            onToggleFavorite={(id) => void toggleFavorite(id)}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}
