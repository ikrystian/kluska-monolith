'use client';

import { useState, useEffect, useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Exercise, MuscleGroupName, MuscleGroup } from '@/lib/types';
import { useUser, useUpdateDoc, useDeleteDoc, useCreateDoc, useDoc } from '@/lib/db-hooks';
import { EMPTY_EXERCISE_FILTERS, ExerciseSort, hasActiveExerciseFilters, useExerciseLibrary } from '@/hooks/useExerciseLibrary';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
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
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { PlusCircle, Dumbbell, Loader2, Trash2, Download } from 'lucide-react';

import { ExerciseCardHorizontal } from './ExerciseCardHorizontal';
import { ExerciseVariantGroup } from './ExerciseVariantGroup';
import { ExerciseFilters } from './ExerciseFilters';
import { ExerciseFormDialog } from './ExerciseForm';
import { SETUP_GROUPS, withSetupValues } from './setup';
import { ProgressDialog } from './ProgressDialog';
import { ExerciseDetailDialog } from './ExerciseDetailDialog';
import { ExercisesListViewProps, ExerciseFormData, roleDefaults } from './types';

/** Parametr adresu z id ćwiczenia otwartego w oknie edycji, np. `/admin/exercises?id=…`. */
const EXERCISE_ID_PARAM = 'id';

/** Zapisuje (lub usuwa) id ćwiczenia w adresie bez przeładowania strony. */
function setExerciseIdInUrl(id: string | null) {
  const url = new URL(window.location.href);
  if (id) url.searchParams.set(EXERCISE_ID_PARAM, id);
  else url.searchParams.delete(EXERCISE_ID_PARAM);
  window.history.replaceState(window.history.state, '', url.toString());
}

export function ExercisesListView(props: ExercisesListViewProps) {
  const { role } = props;
  const defaults = roleDefaults[role];

  // Merge props with defaults
  const canCreate = props.canCreate ?? defaults.canCreate ?? false;
  const canEdit = props.canEdit ?? defaults.canEdit ?? false;
  const canDelete = props.canDelete ?? defaults.canDelete ?? false;
  const showProgress = props.showProgress ?? defaults.showProgress ?? false;
  const showOwnerBadge = props.showOwnerBadge ?? defaults.showOwnerBadge ?? false;
  const showBulkDelete = props.showBulkDelete ?? defaults.showBulkDelete ?? false;
  const showImport = props.showImport ?? defaults.showImport ?? false;
  const showSort = props.showSort ?? defaults.showSort ?? false;
  const showUsageSort = props.showUsageSort ?? defaults.showUsageSort ?? false;
  const showUsageCount = props.showUsageCount ?? defaults.showUsageCount ?? false;
  const showNonVariantCounts = props.showNonVariantCounts ?? defaults.showNonVariantCounts ?? false;
  const showQr = props.showQr ?? defaults.showQr ?? false;
  const showStatusFilters = props.showStatusFilters ?? defaults.showStatusFilters ?? false;
  const groupVariants = props.groupVariants ?? false;
  const title = props.title ?? defaults.title ?? 'Biblioteka Ćwiczeń';
  const emptyMessage = props.emptyMessage ?? defaults.emptyMessage ?? 'Nie znaleziono żadnych ćwiczeń.';

  const { user } = useUser();
  const { toast } = useToast();
  const { updateDoc } = useUpdateDoc();
  const { deleteDoc } = useDeleteDoc();
  const { createDoc } = useCreateDoc();

  const [filters, setFilters] = useState(EMPTY_EXERCISE_FILTERS);
  const [sort, setSort] = useState<ExerciseSort>('popularity');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [isFormDialogOpen, setFormDialogOpen] = useState(false);
  const [isProgressDialogOpen, setProgressDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [isDetailDialogOpen, setDetailDialogOpen] = useState(false);
  const [isBulkDeleteDialogOpen, setBulkDeleteDialogOpen] = useState(false);
  const [isImportDialogOpen, setImportDialogOpen] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedExercise, setSelectedExercise] = useState<Exercise | null>(null);
  // Id z adresu URL (czytane po zamontowaniu, żeby nie psuć renderowania po stronie serwera).
  const [urlExerciseId, setUrlExerciseId] = useState<string | null>(null);
  // Ćwiczenia główne z rozwiniętymi wariantami (tryb groupVariants).
  const [expandedMainIds, setExpandedMainIds] = useState<ReadonlySet<string>>(() => new Set());
  const openedFromUrlRef = useRef<string | null>(null);

  useEffect(() => {
    setUrlExerciseId(new URLSearchParams(window.location.search).get(EXERCISE_ID_PARAM));
  }, []);

  const { data: urlExercise, error: urlExerciseError } = useDoc<Exercise>('exercises', urlExerciseId);

  // Id z adresu otwiera od razu okno edycji tego ćwiczenia.
  useEffect(() => {
    if (!urlExerciseId || openedFromUrlRef.current === urlExerciseId) return;
    if (urlExerciseError) {
      openedFromUrlRef.current = urlExerciseId;
      toast({ title: 'Błąd', description: 'Nie znaleziono ćwiczenia o podanym id.', variant: 'destructive' });
      setExerciseIdInUrl(null);
      return;
    }
    if (urlExercise) {
      openedFromUrlRef.current = urlExerciseId;
      setSelectedExercise(urlExercise);
      setFormDialogOpen(true);
    }
  }, [urlExerciseId, urlExercise, urlExerciseError, toast]);

  const closeFormDialog = () => {
    setFormDialogOpen(false);
    setSelectedExercise(null);
    setExerciseIdInUrl(null);
    openedFromUrlRef.current = null;
    setUrlExerciseId(null);
  };

  // Wyszukiwanie trafia do serwera dopiero po chwili bez pisania.
  useEffect(() => {
    const timeout = setTimeout(() => setDebouncedSearch(filters.search), 300);
    return () => clearTimeout(timeout);
  }, [filters.search]);

  // Exercises are paged and filtered on the server (50 per page).
  const {
    exercises,
    isLoading,
    isLoadingMore,
    isRefreshing,
    hasMore,
    totalAll,
    totalFiltered,
    nonVariantAll,
    nonVariantFiltered,
    nonVariantFacets,
    queryKey,
    loadMore,
    refetch: refetchExercises,
  } = useExerciseLibrary(
    { ...filters, search: debouncedSearch },
    Boolean(user?.uid),
    sort,
    groupVariants,
    {
      includeNonVariantCount: showNonVariantCounts,
      includeUsageCounts: showUsageCount || sort === 'workoutUsage',
      includeNonVariantFacets: showNonVariantCounts,
    }
  );

  const toggleVariants = (mainId: string) => {
    setExpandedMainIds(current => {
      const next = new Set(current);
      if (!next.delete(mainId)) next.add(mainId);
      return next;
    });
  };

  const muscleGroupOptions = Object.values(MuscleGroupName).map(name => ({ label: name, value: name }));

  // Handlers
  const handleEdit = (exercise: Exercise) => {
    setSelectedExercise(exercise);
    setFormDialogOpen(true);
    setExerciseIdInUrl(exercise.id);
  };

  const handleDelete = (exercise: Exercise) => {
    setSelectedExercise(exercise);
    setDeleteDialogOpen(true);
  };

  const handleShowProgress = (exercise: Exercise) => {
    setSelectedExercise(exercise);
    setProgressDialogOpen(true);
  };

  const handleShowDetail = (exercise: Exercise) => {
    setSelectedExercise(exercise);
    setDetailDialogOpen(true);
  };

  const handleCreate = () => {
    setSelectedExercise(null);
    setFormDialogOpen(true);
    setExerciseIdInUrl(null);
  };

  const handleFormSubmit = async (data: ExerciseFormData) => {
    if (!user) return;
    setIsSubmitting(true);

    // Map strings back to MuscleGroup objects
    const mainMuscleGroups: MuscleGroup[] = data.mainMuscleGroups.map(name => ({ name: name as MuscleGroupName }));
    const secondaryMuscleGroups: MuscleGroup[] = (data.secondaryMuscleGroups || []).map(name => ({ name: name as MuscleGroupName }));
    const setupValues = {
      [SETUP_GROUPS.bodyPart]: data.bodyPart,
      [SETUP_GROUPS.equipment]: data.equipment,
      [SETUP_GROUPS.category]: data.category,
      [SETUP_GROUPS.animation]: data.animationUrl,
    };

    const manageVariants = role === 'admin';
    try {
      let savedExerciseId: string | undefined;
      if (selectedExercise) {
        // Update existing exercise
        const updatedData = {
          name: data.name,
          mainMuscleGroups,
          secondaryMuscleGroups,
          instructions: data.instructions ?? '',
          mediaUrl: data.mediaUrl,
          setup: withSetupValues(selectedExercise.setup, setupValues),
          type: data.type,
          description: data.description ?? '',
          ...(manageVariants ? { variantOf: data.variantOf || null } : {}),
          ...(role === 'admin' ? { published: Boolean(data.published), completed: Boolean(data.completed) } : {}),
          // Legacy support
          muscleGroup: data.mainMuscleGroups[0],
          image: data.mediaUrl,
          imageHint: data.name.toLowerCase(),
        };
        await updateDoc('exercises', selectedExercise.id, updatedData);
        savedExerciseId = selectedExercise.id;
        toast({ title: "Sukces!", description: "Ćwiczenie zostało zaktualizowane." });
      } else {
        // Create new exercise
        const newExerciseData = {
          name: data.name,
          mainMuscleGroups,
          secondaryMuscleGroups,
          instructions: data.instructions ?? '',
          mediaUrl: data.mediaUrl,
          setup: withSetupValues([], setupValues),
          type: data.type,
          description: data.description ?? '',
          ...(manageVariants && data.variantOf ? { variantOf: data.variantOf } : {}),
          ...(role === 'admin' ? { published: Boolean(data.published), completed: Boolean(data.completed) } : {}),
          // Legacy support
          muscleGroup: data.mainMuscleGroups[0],
          image: data.mediaUrl,
          imageHint: data.name.toLowerCase(),
          ownerId: role === 'admin' ? 'public' : user.uid,
        };
        const created = await createDoc('exercises', newExerciseData);
        savedExerciseId = created?.id;
        toast({ title: "Sukces!", description: "Nowe ćwiczenie zostało dodane." });
      }

      if (manageVariants && savedExerciseId && !data.variantOf) {
        const nextIds = new Set(data.variantIds ?? []);
        const prevIds = new Set(data.initialVariantIds ?? []);
        const toLink = [...nextIds].filter((id) => !prevIds.has(id));
        const toUnlink = [...prevIds].filter((id) => !nextIds.has(id));
        if (toLink.length > 0 || toUnlink.length > 0) {
          await Promise.all([
            ...toLink.map((id) => updateDoc('exercises', id, { variantOf: savedExerciseId })),
            ...toUnlink.map((id) => updateDoc('exercises', id, { variantOf: null })),
          ]);
        }
      }

      closeFormDialog();
      refetchExercises();
    } catch (error) {
      toast({
        title: 'Błąd',
        description: error instanceof Error ? error.message : 'Nie udało się zapisać ćwiczenia.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTogglePublished = async (exercise: Exercise) => {
    const published = !exercise.published;
    try {
      await updateDoc('exercises', exercise.id, { published });
      toast({
        title: published ? 'Opublikowano' : 'Cofnięto publikację',
        description: published
          ? `„${exercise.name}” jest teraz widoczne dla użytkowników.`
          : `„${exercise.name}” nie jest już widoczne dla użytkowników.`,
      });
      refetchExercises();
    } catch (error) {
      toast({
        title: 'Błąd',
        description: error instanceof Error ? error.message : 'Nie udało się zmienić publikacji ćwiczenia.',
        variant: 'destructive',
      });
    }
  };

  const handleToggleCompleted = async (exercise: Exercise) => {
    const completed = !exercise.completed;
    try {
      await updateDoc('exercises', exercise.id, { completed });
      toast({
        title: completed ? 'Oznaczono jako kompletne' : 'Oznaczono jako niekompletne',
        description: `„${exercise.name}”`,
      });
      refetchExercises();
    } catch (error) {
      toast({
        title: 'Błąd',
        description: error instanceof Error ? error.message : 'Nie udało się zmienić oznaczenia ćwiczenia.',
        variant: 'destructive',
      });
    }
  };

  const handleDeleteConfirm = async () => {
    if (!selectedExercise) return;
    setIsSubmitting(true);

    try {
      await deleteDoc('exercises', selectedExercise.id);
      toast({ title: "Sukces!", description: "Ćwiczenie zostało usunięte." });
      setSelectedExercise(null);
      setDeleteDialogOpen(false);
      refetchExercises();
    } catch (error) {
      toast({
        title: 'Błąd',
        description: error instanceof Error ? error.message : 'Nie udało się usunąć ćwiczenia.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleBulkDeleteConfirm = async () => {
    if (totalAll === 0) return;
    setIsSubmitting(true);

    try {
      // The list is paged, so the server deletes everything in one query.
      const response = await fetch('/api/admin/exercises', { method: 'DELETE' });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || `Nie udało się usunąć ćwiczeń (HTTP ${response.status}).`);
      }
      toast({
        title: "Sukces!",
        description: `Usunięto ${result.deleted} ćwiczeń.`
      });
      setBulkDeleteDialogOpen(false);
      refetchExercises();
    } catch (error) {
      toast({
        title: 'Błąd',
        description: error instanceof Error ? error.message : 'Nie udało się usunąć ćwiczeń.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleImportConfirm = async () => {
    setIsImporting(true);

    try {
      const response = await fetch('/api/admin/exercises/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || `Nie udało się zaimportować ćwiczeń (HTTP ${response.status}).`);
      }

      toast({
        title: "Sukces!",
        description: `Zaimportowano ${result.inserted} ćwiczeń. Pominięto ${result.skipped} istniejących (duplikatów). Media pobrano i zapisano lokalnie.`,
      });
      setImportDialogOpen(false);
      refetchExercises();
    } catch (error) {
      toast({
        title: 'Błąd',
        description: error instanceof Error ? error.message : 'Nie udało się zaimportować ćwiczeń.',
        variant: 'destructive',
      });
    } finally {
      setIsImporting(false);
    }
  };

  // Virtualization setup: one extra row at the end shows the "loading more" state
  const parentRef = useRef<HTMLDivElement>(null);
  const rowVirtualizer = useVirtualizer({
    count: exercises.length + (hasMore ? 1 : 0),
    getScrollElement: () => parentRef.current,
    // Karta 120px + odstęp (wysokość w trybie z wariantami i tak jest mierzona).
    estimateSize: () => 128,
    overscan: 5,
  });

  // Infinite scroll: fetch the next page when the user nears the end of the list
  const virtualItems = rowVirtualizer.getVirtualItems();
  const lastVisibleIndex = virtualItems[virtualItems.length - 1]?.index ?? -1;
  useEffect(() => {
    if (hasMore && !isLoadingMore && lastVisibleIndex >= exercises.length - 10) {
      loadMore();
    }
  }, [lastVisibleIndex, exercises.length, hasMore, isLoadingMore, loadMore]);

  // New search/filters/sort start from the top of the list
  useEffect(() => {
    parentRef.current?.scrollTo({ top: 0 });
  }, [queryKey, sort]);

  return (
    <div className="container mx-auto p-4 md:p-8 pt-18 h-full flex flex-col">
      <div className="mb-4 flex flex-col gap-4 md:flex-row md:items-center md:justify-between flex-shrink-0">
        <h1 className="font-headline text-3xl font-bold">{title}</h1>
        <div className="flex gap-2 flex-wrap">
          {showBulkDelete && totalAll > 0 && (
            <Button
              onClick={() => setBulkDeleteDialogOpen(true)}
              variant="destructive"
            >
              <Trash2 className="mr-2 h-4 w-4" />
              Usuń wszystkie ({totalAll})
            </Button>
          )}
          {showImport && (
            <Button
              onClick={() => setImportDialogOpen(true)}
              variant="outline"
              disabled={isImporting}
            >
              {isImporting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Download className="mr-2 h-4 w-4" />
              )}
              Importuj ćwiczenia
            </Button>
          )}
          {canCreate && (
            <Button onClick={handleCreate}>
              <PlusCircle className="mr-2 h-4 w-4" />
              Dodaj ćwiczenie
            </Button>
          )}
        </div>
      </div>

      <div className="mb-4 flex flex-col gap-2 flex-shrink-0">
        <ExerciseFilters
          filters={filters}
          onChange={setFilters}
          muscleGroupOptions={muscleGroupOptions}
          resultCount={isLoading ? undefined : totalFiltered}
          nonVariantCount={showNonVariantCounts && !isLoading ? nonVariantFiltered : undefined}
          nonVariantFacets={showNonVariantCounts ? nonVariantFacets : undefined}
          sort={sort}
          onSortChange={setSort}
          showUsageSort={showUsageSort}
          showStatusFilters={showStatusFilters}
        />
        {!isLoading && (
          <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-muted-foreground">
            {isRefreshing && <Loader2 className="h-3 w-3 animate-spin" />}
            {totalFiltered === totalAll && (!showNonVariantCounts || nonVariantFiltered === nonVariantAll) ? (
              <>
                <span>Ćwiczeń: {totalAll}</span>
                {showNonVariantCounts && (
                  <span className="tabular-nums">· Niebędących wariantami: {nonVariantAll}</span>
                )}
              </>
            ) : (
              <>
                <span>Znaleziono {totalFiltered} z {totalAll} ćwiczeń</span>
                {showNonVariantCounts && (
                  <span className="tabular-nums">
                    · Niebędących wariantami: {nonVariantFiltered} z {nonVariantAll}
                  </span>
                )}
              </>
            )}
          </p>
        )}
      </div>

      {/* Virtualized List Container */}
      {isLoading ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 8 }).map((_, index) => (
            <div key={index} className="flex items-stretch bg-card border rounded-lg overflow-hidden h-[120px]">
              <Skeleton className="w-[100px] h-full flex-shrink-0" />
              <div className="flex-1 p-4 flex flex-col justify-center gap-2">
                <Skeleton className="h-5 w-3/4" />
                <div className="flex gap-1">
                  <Skeleton className="h-4 w-16" />
                  <Skeleton className="h-4 w-16" />
                </div>
                <Skeleton className="h-4 w-full" />
              </div>
            </div>
          ))}
        </div>
      ) : exercises.length > 0 ? (
        <div
          ref={parentRef}
          className="flex-1 overflow-auto min-h-0"
          style={{ contain: 'strict' }}
          id="exercise-full-list"
        >
          <div
            style={{
              height: `${rowVirtualizer.getTotalSize()}px`,
              width: '100%',
              position: 'relative',
            }}
          >
            {virtualItems.map((virtualRow) => {
              const exercise = exercises[virtualRow.index];
              if (!exercise) {
                return (
                  <div
                    key="load-more"
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      height: `${virtualRow.size}px`,
                      transform: `translateY(${virtualRow.start}px)`,
                    }}
                    className="flex items-center justify-center text-sm text-muted-foreground"
                  >
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Ładowanie kolejnych ćwiczeń...
                  </div>
                );
              }
              const renderCard = (item: Exercise) => (
                <ExerciseCardHorizontal
                  exercise={item}
                  userId={user?.uid}
                  canEdit={canEdit}
                  canDelete={canDelete}
                  showProgress={showProgress}
                  showOwnerBadge={showOwnerBadge}
                  showUsageCount={showUsageCount || sort === 'workoutUsage'}
                  showZeroUsage={sort === 'workoutUsage'}
                  onEdit={handleEdit}
                  onDelete={handleDelete}
                  onShowProgress={handleShowProgress}
                  onClick={role === 'admin' && canEdit ? handleEdit : handleShowDetail}
                  allowNonOwnerEdit={role === 'admin'}
                  allowNonOwnerDelete={role === 'admin'}
                  onTogglePublished={role === 'admin' ? handleTogglePublished : undefined}
                  onToggleCompleted={role === 'admin' ? handleToggleCompleted : undefined}
                />
              );
              return (
                <div
                  key={exercise.id}
                  data-index={virtualRow.index}
                  ref={rowVirtualizer.measureElement}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    // W trybie z wariantami wysokość wiersza wynika z zawartości (mierzona).
                    height: groupVariants ? undefined : `${virtualRow.size}px`,
                    transform: `translateY(${virtualRow.start}px)`,
                  }}
                  className="pb-2"
                >
                  {groupVariants ? (
                    <ExerciseVariantGroup
                      exercise={exercise}
                      variantCount={exercise.variantCount ?? 0}
                      matchingCount={
                        hasActiveExerciseFilters({ ...filters, search: debouncedSearch })
                          ? exercise.matchingVariantCount
                          : undefined
                      }
                      searchTerm={debouncedSearch}
                      muscleGroup={filters.muscleGroup}
                      onlyIncomplete={filters.onlyIncomplete}
                      onlyComplete={filters.onlyComplete}
                      sort={sort}
                      showUsageCount={showUsageCount || sort === 'workoutUsage'}
                      expanded={expandedMainIds.has(exercise.id)}
                      onToggle={() => toggleVariants(exercise.id)}
                      renderCard={renderCard}
                    />
                  ) : (
                    renderCard(exercise)
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <Card className="flex flex-col items-center justify-center border-dashed py-20">
          <CardContent className="text-center">
            <Dumbbell className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="font-headline text-xl font-semibold mb-2">Brak ćwiczeń</h3>
            <p className="text-muted-foreground mb-4">{emptyMessage}</p>
            {canCreate && (
              <Button variant="outline" onClick={handleCreate}>
                <PlusCircle className="mr-2 h-4 w-4" />
                Dodaj Ćwiczenie
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      {/* Form Dialog */}
      <ExerciseFormDialog
        exercise={selectedExercise}
        isOpen={isFormDialogOpen}
        onClose={closeFormDialog}
        onSubmit={handleFormSubmit}
        isSubmitting={isSubmitting}
        muscleGroupOptions={muscleGroupOptions}
        showImageUpload={canCreate || role === 'admin'}
        showAiAnimation={role === 'admin'}
        adminImageGeneration={role === 'admin'}
        onImageSaved={() => void refetchExercises()}
        showVariantRelations={role === 'admin'}
        showPublished={role === 'admin'}
      />

      {/* Progress Dialog */}
      {showProgress && (
        <ProgressDialog
          exercise={selectedExercise}
          userId={user?.uid}
          open={isProgressDialogOpen}
          onOpenChange={setProgressDialogOpen}
        />
      )}

      {/* Detail Dialog */}
      <ExerciseDetailDialog
        exercise={selectedExercise}
        open={isDetailDialogOpen}
        onOpenChange={setDetailDialogOpen}
        showQr={showQr}
      />

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Czy na pewno chcesz usunąć to ćwiczenie?</AlertDialogTitle>
            <AlertDialogDescription>
              Tej operacji nie można cofnąć. To spowoduje trwałe usunięcie ćwiczenia
              <span className="font-semibold"> &quot;{selectedExercise?.name}&quot; </span>
              z bazy danych.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setSelectedExercise(null)} disabled={isSubmitting}>
              Anuluj
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteConfirm}
              disabled={isSubmitting}
              className="bg-destructive hover:bg-destructive/90"
            >
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Usuń
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Bulk Delete Confirmation Dialog */}
      <AlertDialog open={isBulkDeleteDialogOpen} onOpenChange={setBulkDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Czy na pewno chcesz usunąć WSZYSTKIE ćwiczenia?</AlertDialogTitle>
            <AlertDialogDescription>
              Tej operacji nie można cofnąć. To spowoduje trwałe usunięcie
              <span className="font-semibold"> {totalAll} ćwiczeń </span>
              z bazy danych.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isSubmitting}>
              Anuluj
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleBulkDeleteConfirm}
              disabled={isSubmitting}
              className="bg-destructive hover:bg-destructive/90"
            >
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Usuń wszystkie
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Import Exercises Confirmation Dialog */}
      <AlertDialog open={isImportDialogOpen} onOpenChange={setImportDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Importuj ćwiczenia z biblioteki openGym?</AlertDialogTitle>
            <AlertDialogDescription>
              Importuje wszystkie ćwiczenia z pliku <b>opengym-exercises-pl.json</b>
              do bazy danych, zachowując obecną strukturę ćwiczeń. Obrazki i animacje
              zostaną pobrane na serwer i zapisane lokalnie (zamiast linków do opengym.ch).
              Ćwiczenia, które już istnieją (po nazwie), zostaną pominięte.
              Import może potrwać kilka chwil.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isImporting}>
              Anuluj
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleImportConfirm}
              disabled={isImporting}
            >
              {isImporting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isImporting ? 'Importowanie...' : 'Importuj'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}