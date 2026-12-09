'use client';

import { useState, useEffect, useMemo } from 'react';
import { Exercise, MuscleGroupName } from '@/lib/types';
import { useUser, useUpdateDoc, useDeleteDoc, useCreateDoc } from '@/lib/db-hooks';
import {
  EMPTY_EXERCISE_FILTERS,
  type ExerciseSort,
  hasActiveExerciseFilters,
  useExerciseLibrary,
} from '@/hooks/useExerciseLibrary';
import { useExerciseVariants } from '@/hooks/useExerciseVariants';
import { useFavoriteExercises } from '@/hooks/useFavoriteExercises';
import { createExerciseSearchMatcher, wrapExerciseVariantCard } from '@/components/workout/ExerciseVariantsToggle';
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
import { useToast } from '@/hooks/use-toast';
import { Plus, PlusCircle, Dumbbell, Loader2, Trash2 } from 'lucide-react';

import { ExerciseFilters } from './ExerciseFilters';
import { ExerciseFormDialog } from './ExerciseForm';
import { ProgressDialog } from './ProgressDialog';
import { ExerciseDetailDialog } from './ExerciseDetailDialog';
import { ExerciseResults, ViewModeToggle, useExerciseViewMode } from './ExerciseResults';
import { ExercisesListViewProps, ExerciseFormData, roleDefaults } from './types';
import { TourAnchor } from '@/components/tour/TourAnchor';
import { AdSlot } from '@/components/ads/AdSlot';
import { pluralForm, t, tv, tx } from '@/i18n';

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
  const groupVariants = props.groupVariants ?? defaults.groupVariants ?? false;
  const title = props.title ?? defaults.title ?? t('Biblioteka Ćwiczeń');
  const emptyMessage = props.emptyMessage ?? defaults.emptyMessage ?? t('Nie znaleziono żadnych ćwiczeń.');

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
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedExercise, setSelectedExercise] = useState<Exercise | null>(null);
  const [viewMode, setViewMode] = useExerciseViewMode();
  // Ulubione są osobiste — tylko sportowiec ma je na liście (trener/admin zarządza bazą).
  const { favoriteIds, favoriteSet, toggleFavorite } = useFavoriteExercises();
  const showFavorites = role === 'athlete';

  // Wyszukiwanie trafia do serwera dopiero po chwili bez pisania.
  useEffect(() => {
    const timeout = setTimeout(() => setDebouncedSearch(filters.search), 300);
    return () => clearTimeout(timeout);
  }, [filters.search]);

  const libraryFilters = useMemo(() => ({ ...filters, search: debouncedSearch }), [filters, debouncedSearch]);

  // Serwerowa biblioteka: pierwsze 30 ćwiczeń + infinite scroll, filtrowanie po stronie serwera.
  const {
    exercises,
    isLoading,
    isLoadingMore,
    error,
    hasMore,
    totalAll,
    totalFiltered,
    queryKey,
    loadMore,
    refetch: refetchExercises,
  } = useExerciseLibrary(libraryFilters, !!user?.uid, undefined, showFavorites ? favoriteIds : undefined, {
    groupVariants,
    sort,
  });

  const variants = useExerciseVariants(undefined, libraryFilters.muscleGroup, sort);
  const isFiltering = hasActiveExerciseFilters(libraryFilters);
  const matchesSearch = useMemo(() => createExerciseSearchMatcher(debouncedSearch), [debouncedSearch]);
  const { rows, variantParent, matchingVariantIds } = useMemo(
    () =>
      groupVariants
        ? variants.withExpandedVariants(exercises, matchesSearch)
        : { rows: exercises, variantParent: new Map<string, Exercise>(), matchingVariantIds: new Set<string>() },
    [groupVariants, variants, exercises, matchesSearch]
  );

  const allExercises = exercises;
  const filteredExercises = rows;

  const muscleGroupOptions = Object.values(MuscleGroupName).map((name) => ({
    label: tv(name),
    value: name,
  }));

  // Handlers
  const handleEdit = (exercise: Exercise) => {
    setSelectedExercise(exercise);
    setFormDialogOpen(true);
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

  const canEditExercise = (exercise: Exercise) =>
    canEdit && (exercise.ownerId === user?.uid || role === 'admin');

  const handleDetailEdit = (exercise: Exercise) => {
    setDetailDialogOpen(false);
    handleEdit(exercise);
  };

  const handleDetailProgress = (exercise: Exercise) => {
    setDetailDialogOpen(false);
    handleShowProgress(exercise);
  };

  const handleCreate = () => {
    setSelectedExercise(null);
    setFormDialogOpen(true);
  };

  const handleFormSubmit = async (data: ExerciseFormData) => {
    if (!user) return;
    setIsSubmitting(true);

    const mainMuscleGroups = data.mainMuscleGroups.map((name) => ({ name: name as MuscleGroupName }));
    const secondaryMuscleGroups = (data.secondaryMuscleGroups || []).map((name) => ({
      name: name as MuscleGroupName,
    }));

    try {
      if (selectedExercise) {
        const updatedData = {
          name: data.name,
          mainMuscleGroups,
          secondaryMuscleGroups,
          instructions: data.instructions || data.description,
          mediaUrl: data.mediaUrl,
          type: data.type,
          description: data.instructions || data.description,
          muscleGroup: data.mainMuscleGroups[0],
          image: data.mediaUrl,
          imageHint: data.name.toLowerCase(),
        };
        await updateDoc('exercises', selectedExercise.id, updatedData);
        toast({ title: t('Sukces!'), description: t('Ćwiczenie zostało zaktualizowane.') });
      } else {
        const newExerciseData = {
          name: data.name,
          mainMuscleGroups,
          secondaryMuscleGroups,
          instructions: data.instructions || data.description,
          mediaUrl: data.mediaUrl,
          type: data.type,
          description: data.instructions || data.description,
          muscleGroup: data.mainMuscleGroups[0],
          image: data.mediaUrl,
          imageHint: data.name.toLowerCase(),
          ownerId: role === 'admin' ? 'public' : user.uid,
        };
        await createDoc('exercises', newExerciseData);
        toast({ title: t('Sukces!'), description: t('Nowe ćwiczenie zostało dodane.') });
      }
      if (groupVariants && selectedExercise?.variantOf) {
        variants.retry(selectedExercise.variantOf);
      }
      setFormDialogOpen(false);
      setSelectedExercise(null);
      refetchExercises();
    } catch (error) {
      toast({
        title: t('Błąd'),
        description: error instanceof Error ? error.message : t('Nie udało się zapisać ćwiczenia.'),
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!selectedExercise) return;
    setIsSubmitting(true);

    try {
      await deleteDoc('exercises', selectedExercise.id);
      toast({ title: t('Sukces!'), description: t('Ćwiczenie zostało usunięte.') });
      if (groupVariants && selectedExercise.variantOf) {
        variants.retry(selectedExercise.variantOf);
      }
      setSelectedExercise(null);
      setDeleteDialogOpen(false);
      refetchExercises();
    } catch (error) {
      toast({
        title: t('Błąd'),
        description: error instanceof Error ? error.message : t('Nie udało się usunąć ćwiczenia.'),
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleBulkDeleteConfirm = async () => {
    if (!allExercises || allExercises.length === 0) return;
    setIsSubmitting(true);

    try {
      await Promise.all(allExercises.map((ex) => deleteDoc('exercises', ex.id)));
      toast({
        title: t('Sukces!'),
        description: t('Usunięto {count} {exercises}.', {
          count: allExercises.length,
          exercises: pluralForm(allExercises.length, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń'),
        }),
      });
      if (groupVariants) variants.reset();
      setBulkDeleteDialogOpen(false);
      refetchExercises();
    } catch (error) {
      toast({
        title: t('Błąd'),
        description: error instanceof Error ? error.message : t('Nie udało się usunąć ćwiczeń.'),
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleFavorite = (exercise: Exercise) => void toggleFavorite(exercise.id);

  const countLabel = isLoading
    ? t('Ładowanie…')
    : totalFiltered === totalAll
      ? t('{count} {exercises} w bazie', { count: totalAll, exercises: pluralForm(totalAll, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń') })
      : t('{count} z {total} {exercises}', {
          count: totalFiltered,
          total: totalAll,
          exercises: pluralForm(totalAll, 'ćwiczenia', 'ćwiczeń', 'ćwiczeń'),
        });

  return (
    <div className="page h-full flex flex-col">
      <AdSlot placement="exercises" className="mb-3 flex-shrink-0" />
      <div className="mb-3 flex flex-shrink-0 flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 truncate text-sm text-muted-foreground">{countLabel}</p>
          <div data-tour="exercises-tools" className="flex flex-shrink-0 items-center gap-2">
            {showBulkDelete && allExercises && allExercises.length > 0 && (
              <Button
                onClick={() => setBulkDeleteDialogOpen(true)}
                variant="destructive"
                className="h-10 rounded-full"
              >
                <Trash2 className="h-4 w-4" />
                <span className="sr-only">{t('Usuń wszystkie ({count})', { count: allExercises.length })}</span>
              </Button>
            )}
            {canCreate && (
              <Button onClick={handleCreate} className="h-10 w-10 p-0">
                <Plus className="h-5 w-5" />
                <span className="sr-only">{t('Dodaj ćwiczenie')}</span>
              </Button>
            )}
          </div>
        </div>
        <TourAnchor name="exercises-filters">
          <ExerciseFilters
            filters={filters}
            onChange={setFilters}
            muscleGroupOptions={muscleGroupOptions}
            resultCount={isLoading ? undefined : totalFiltered}
            sort={sort}
            onSortChange={setSort}
            trailing={<ViewModeToggle value={viewMode} onChange={setViewMode} />}
          />
        </TourAnchor>
      </div>

      <ExerciseResults
        exercises={filteredExercises}
        viewMode={viewMode}
        isLoading={isLoading}
        isLoadingMore={isLoadingMore}
        error={error}
        hasMore={hasMore}
        loadMore={loadMore}
        queryKey={queryKey}
        onRetry={refetchExercises}
        getCardProps={(exercise) => ({
          userId: user?.uid,
          canEdit,
          canDelete,
          showProgress,
          showOwnerBadge,
          onEdit: handleEdit,
          onDelete: handleDelete,
          onShowProgress: handleShowProgress,
          onClick: handleShowDetail,
          allowNonOwnerEdit: role === 'admin',
          allowNonOwnerDelete: role === 'admin',
          isFavorite: favoriteSet.has(exercise.id),
          onToggleFavorite: showFavorites ? handleToggleFavorite : undefined,
        })}
        wrapCard={
          groupVariants
            ? (card, exercise) =>
                wrapExerciseVariantCard({
                  card,
                  exercise,
                  viewMode,
                  variantParent,
                  matchingVariantIds,
                  variants,
                  isFiltering,
                })
            : undefined
        }
        empty={
          <Card className="flex flex-col items-center justify-center rounded-2xl border-dashed py-16">
            <CardContent className="text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
                <Dumbbell className="h-8 w-8 text-primary" />
              </div>
              <h3 className="font-headline text-xl font-semibold mb-2">{t('Brak ćwiczeń')}</h3>
              <p className="mx-auto mb-4 max-w-sm text-sm text-muted-foreground">{emptyMessage}</p>
              {canCreate && (
                <Button variant="outline"  onClick={handleCreate}>
                  <PlusCircle className="mr-2 h-4 w-4" />
                  {t('Dodaj Ćwiczenie')}
                </Button>
              )}
            </CardContent>
          </Card>
        }
      />

      {/* Form Dialog */}
      <ExerciseFormDialog
        exercise={selectedExercise}
        isOpen={isFormDialogOpen}
        onClose={() => {
          setFormDialogOpen(false);
          setSelectedExercise(null);
        }}
        onSubmit={handleFormSubmit}
        isSubmitting={isSubmitting}
        muscleGroupOptions={muscleGroupOptions}
        showImageUpload={canCreate || role === 'admin'}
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
        onShowProgress={showProgress ? handleDetailProgress : undefined}
        onEdit={selectedExercise && canEditExercise(selectedExercise) ? handleDetailEdit : undefined}
        isFavorite={!!selectedExercise && favoriteSet.has(selectedExercise.id)}
        onToggleFavorite={showFavorites ? handleToggleFavorite : undefined}
      />

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('Czy na pewno chcesz usunąć to ćwiczenie?')}</AlertDialogTitle>
            <AlertDialogDescription>
              {tx('Tej operacji nie można cofnąć. To spowoduje trwałe usunięcie ćwiczenia <b>"{name}"</b> z bazy danych.', {
                name: selectedExercise?.name ?? '',
                b: (children) => <span className="font-semibold">{children}</span>,
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setSelectedExercise(null)} disabled={isSubmitting}>
              {t('Anuluj')}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteConfirm}
              disabled={isSubmitting}
              className="bg-destructive hover:bg-destructive/90"
            >
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t('Usuń')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Bulk Delete Confirmation Dialog */}
      <AlertDialog open={isBulkDeleteDialogOpen} onOpenChange={setBulkDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('Czy na pewno chcesz usunąć WSZYSTKIE ćwiczenia?')}</AlertDialogTitle>
            <AlertDialogDescription>
              {tx('Tej operacji nie można cofnąć. To spowoduje trwałe usunięcie <b>{count} {exercises}</b> z bazy danych.', {
                count: allExercises?.length || 0,
                exercises: pluralForm(allExercises?.length || 0, 'ćwiczenia', 'ćwiczeń', 'ćwiczeń'),
                b: (children) => <span className="font-semibold">{children}</span>,
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isSubmitting}>{t('Anuluj')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleBulkDeleteConfirm}
              disabled={isSubmitting}
              className="bg-destructive hover:bg-destructive/90"
            >
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t('Usuń wszystkie')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}