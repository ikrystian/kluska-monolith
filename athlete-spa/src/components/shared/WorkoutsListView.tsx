'use client';

import { useState } from 'react';
import { useUser, useCollection, useDeleteDoc } from '@/lib/db-hooks';
import { Workout, TrainingLevel, Exercise } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { PlusCircle, Dumbbell, Clock, Signal, Search, Plus, Edit, Trash2, BarChart } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useToast } from '@/hooks/use-toast';
import { AnimatePresence, AnimatedCard } from '@/components/motion';
import { resolveWorkoutImageUrl } from '@/components/workout/template-meta';
import { plural, t } from '@/i18n';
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

export type WorkoutsListRole = 'trainer' | 'athlete' | 'admin';

// The enum values are stored data; this is only what the user reads.
const levelName = (level: TrainingLevel) => {
    switch (level) {
        case TrainingLevel.Beginner:
            return t('Początkujący');
        case TrainingLevel.Intermediate:
            return t('Średniozaawansowany');
        case TrainingLevel.Advanced:
            return t('Zaawansowany');
        default:
            return level;
    }
};

export interface WorkoutsListViewProps {
    /** The role determines query filters and UI variations */
    role: WorkoutsListRole;
    /** URL for creating new workouts */
    createHref: string;
    /** Base path for workout details (e.g., '/trainer/workouts' - id will be appended) */
    detailsBasePath: string;
    /** Page title */
    title?: string;
    /** Page description */
    description?: string;
    /** Show search input (default: true for admin, false for others) */
    showSearch?: boolean;
    /** Show delete button (default: true for admin) */
    showDelete?: boolean;
    /** Show owner badge for athlete view */
    showOwnerBadge?: boolean;
    /** Button text for create action */
    createButtonText?: string;
    /** Button text for card action */
    cardActionText?: string;
    /** Empty state message */
    emptyMessage?: string;
    /** Empty state description */
    emptyDescription?: string;
}

/**
 * Shared component for displaying workout lists.
 * Handles different configurations for trainer, athlete, and admin roles.
 */
export function WorkoutsListView({
    role,
    createHref,
    detailsBasePath,
    title,
    description,
    showSearch,
    showDelete,
    showOwnerBadge,
    createButtonText = t('Utwórz Trening'),
    cardActionText,
    emptyMessage = t('Brak treningów'),
    emptyDescription,
}: WorkoutsListViewProps) {
    const { user } = useUser();
    const { toast } = useToast();
    const [searchTerm, setSearchTerm] = useState('');
    const { deleteDoc, isLoading: isDeleting } = useDeleteDoc();
    const [workoutToDelete, setWorkoutToDelete] = useState<Workout | null>(null);

    // Determine default values based on role
    const defaultTitle = {
        trainer: t('Baza Treningów'),
        athlete: t('Moje Treningi'),
        admin: t('Wszystkie Treningi'),
    }[role];

    const defaultDescription = {
        trainer: t('Zarządzaj treningami, które możesz przypisywać podopiecznym.'),
        athlete: t('Przeglądaj i zarządzaj swoimi planami treningowymi.'),
        admin: t('Zarządzaj wszystkimi treningami w systemie.'),
    }[role];

    const defaultCardActionText = {
        trainer: t('Edytuj'),
        athlete: t('Szczegóły'),
        admin: t('Edytuj'),
    }[role];

    const defaultEmptyDescription = {
        trainer: t('Nie stworzyłeś jeszcze żadnych treningów.'),
        athlete: t('Nie masz jeszcze żadnych treningów. Utwórz pierwszy!'),
        admin: t('Brak treningów w systemie.'),
    }[role];

    // Determine query filter based on role
    const getQueryFilter = () => {
        if (!user) return undefined;

        switch (role) {
            case 'trainer':
                return { ownerId: user.uid };
            case 'athlete':
                return {
                    $or: [
                        { ownerId: 'public' },
                        { ownerId: user.uid }
                    ]
                };
            case 'admin':
                return undefined; // Fetch all workouts
            default:
                return undefined;
        }
    };

    const { data: workouts, isLoading, refetch } = useCollection<Workout>(
        user ? 'workouts' : null,
        getQueryFilter()
    );

    // Fetch exercises to check if any exist (only for trainer)
    const { data: exercises, isLoading: exercisesLoading } = useCollection<Exercise>(
        role === 'trainer' && user?.uid ? 'exercises' : null,
        role === 'trainer' && user?.uid ? { ownerId: { $in: ['public', user.uid] } } : undefined,
        { limit: 1 }
    );

    // Apply search filter for admin
    const filteredWorkouts = (showSearch ?? role === 'admin') && searchTerm
        ? workouts?.filter(workout =>
            workout.name.toLowerCase().includes(searchTerm.toLowerCase())
        )
        : workouts;

    const handleDeleteWorkout = async () => {
        if (!workoutToDelete) return;
        try {
            await deleteDoc('workouts', workoutToDelete.id);
            toast({ title: t('Sukces!'), description: t('Trening został usunięty.'), variant: 'destructive' });
            setWorkoutToDelete(null);
            refetch();
        } catch (error) {
            toast({
                title: t('Błąd'),
                description: t('Nie udało się usunąć treningu.'),
                variant: "destructive"
            });
        }
    };

    const getLevelBadge = (level: TrainingLevel) => {
        switch (level) {
            case TrainingLevel.Beginner:
                return <Badge variant="secondary" className="bg-volt/10 text-volt hover:bg-volt/10">{levelName(level)}</Badge>;
            case TrainingLevel.Intermediate:
                return <Badge variant="secondary" className="bg-run/10 text-run hover:bg-run/10">{levelName(level)}</Badge>;
            case TrainingLevel.Advanced:
                return <Badge variant="secondary" className="bg-destructive/10 text-destructive hover:bg-destructive/10">{levelName(level)}</Badge>;
            default:
                return <Badge variant="outline">{level}</Badge>;
        }
    };

    const shouldShowSearch = showSearch ?? role === 'admin';
    const shouldShowDelete = showDelete ?? role === 'admin';
    const shouldShowOwnerBadge = showOwnerBadge ?? role === 'athlete';

    // Check if trainer has no exercises
    const showNoExercisesMessage = role === 'trainer' && !exercisesLoading && exercises && exercises.length === 0;

    if (showNoExercisesMessage) {
        return (
            <div className="page">
                <Card className="border-dashed border-2">
                    <CardHeader className="text-center">
                        <div className="mx-auto bg-primary/10 p-4 rounded-full w-fit mb-4">
                            <Dumbbell className="w-12 h-12 text-primary" />
                        </div>
                        <CardTitle className="text-xl mb-2">{t('Najpierw dodaj ćwiczenia')}</CardTitle>
                        <CardDescription className="max-w-md mx-auto">
                            {t('Twój trening składa się z pojedynczych ćwiczeń. Aby utworzyć trening, najpierw musisz dodać ćwiczenia do swojej bazy.')}
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="flex justify-center pb-8">
                        <Link to="/trainer/exercises">
                            <Button size="lg" className="mt-4">
                                <PlusCircle className="mr-2 h-4 w-4" />
                                {t('Dodaj pierwsze ćwiczenie')}
                            </Button>
                        </Link>
                    </CardContent>
                </Card>
            </div>
        );
    }

    return (
        <div className="page">
            <div className="flex flex-col justify-between items-start mb-8 gap-4">
                <div className="flex flex-col gap-2">
                    {shouldShowSearch && (
                        <div className="relative w-full">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input
                                type="search"
                                placeholder={t('Szukaj treningów...')}
                                className="pl-9"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </div>
                    )}
                    <Link to={createHref}>
                        <Button>
                            {role === 'admin' ? (
                                <Plus className="mr-2 h-4 w-4" />
                            ) : (
                                <PlusCircle className="mr-2 h-4 w-4" />
                            )}
                            {role === 'admin' ? t('Nowy Trening') : createButtonText}
                        </Button>
                    </Link>
                </div>
            </div>

            <div className="grid grid-cols-1 gap-6">
                {isLoading ? (
                    Array.from({ length: role === 'admin' ? 8 : 6 }).map((_, i) => (
                        <Card key={i} className="overflow-hidden">
                            {role !== 'admin' && <Skeleton className="h-48 w-full" />}
                            <CardHeader>
                                <Skeleton className="h-6 w-3/4" />
                                <Skeleton className="h-4 w-1/2" />
                            </CardHeader>
                            {role === 'admin' && (
                                <CardContent>
                                    <Skeleton className="h-4 w-full" />
                                </CardContent>
                            )}
                        </Card>
                    ))
                ) : filteredWorkouts && filteredWorkouts.length > 0 ? (
                    <AnimatePresence mode="popLayout">
                    {filteredWorkouts.map((workout, index) => (
                        <AnimatedCard key={workout.id} custom={index} className="overflow-hidden flex flex-col transition-shadow">
                            {/* Image section - not shown for admin */}
                            {role !== 'admin' && (() => {
                                const imageUrl = resolveWorkoutImageUrl(workout.imageUrl);
                                return (
                                <div className="relative h-48 w-full bg-muted">
                                    {imageUrl ? (
                                        <img
                                            src={imageUrl}
                                            alt={workout.name}
                                            loading="lazy"
                                            decoding="async"
                                            className="absolute inset-0 w-full h-full object-cover"
                                        />
                                    ) : (
                                        <div className="flex items-center justify-center h-full text-muted-foreground">
                                            <Dumbbell className="h-12 w-12 opacity-20" />
                                        </div>
                                    )}
                                    {/* Owner badge for athlete view */}
                                    {shouldShowOwnerBadge && (
                                        <div className="absolute top-2 right-2">
                                            {workout.ownerId === 'public' ? (
                                                <Badge variant="secondary">{t('Publiczny')}</Badge>
                                            ) : (
                                                <Badge variant="default">{t('Mój')}</Badge>
                                            )}
                                        </div>
                                    )}
                                </div>
                                );
                            })()}

                            <CardHeader>
                                <CardTitle className={role === 'admin' ? 'font-headline' : 'line-clamp-1'}>
                                    {workout.name}
                                </CardTitle>
                                {role === 'admin' ? (
                                    <div className="flex flex-wrap gap-2 pt-2">
                                        {getLevelBadge(workout.level)}
                                    </div>
                                ) : (
                                    <CardDescription className="flex items-center gap-2">
                                        <Signal className="h-3 w-3" /> {levelName(workout.level)}
                                    </CardDescription>
                                )}
                            </CardHeader>

                            <CardContent className="flex-grow flex flex-col">
                                <div className="flex items-center text-sm text-muted-foreground mb-2">
                                    <Clock className="h-4 w-4 mr-1" /> {workout.durationMinutes} min
                                    {role === 'admin' && (
                                        <>
                                            <span className="mx-2">•</span>
                                            <BarChart className="mr-1 h-4 w-4" />
                                        </>
                                    )}
                                </div>
                                <p className="text-sm text-muted-foreground">
                                    {plural(workout.exerciseSeries?.length || 0, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')}
                                </p>
                            </CardContent>

                            <CardFooter className={role === 'admin' ? '' : ''}>
                                {shouldShowDelete ? (
                                    <div className="mt-auto flex gap-2 w-full">
                                        <Button variant="outline" size="sm" className="w-full" asChild>
                                            <Link to={`${detailsBasePath}/${workout.id}`}>
                                                <Edit className="mr-2 h-3 w-3" />
                                                {cardActionText ?? defaultCardActionText}
                                            </Link>
                                        </Button>
                                        <AlertDialog>
                                            <AlertDialogTrigger asChild>
                                                <Button
                                                    variant="destructive"
                                                    size="sm"
                                                    className="w-full"
                                                    onClick={() => setWorkoutToDelete(workout)}
                                                >
                                                    <Trash2 className="mr-2 h-3 w-3" />
                                                    {t('Usuń')}
                                                </Button>
                                            </AlertDialogTrigger>
                                            <AlertDialogContent>
                                                <AlertDialogHeader>
                                                    <AlertDialogTitle>{t('Czy na pewno chcesz usunąć ten trening?')}</AlertDialogTitle>
                                                    <AlertDialogDescription>
                                                        {t('Tej operacji nie można cofnąć.')}
                                                    </AlertDialogDescription>
                                                </AlertDialogHeader>
                                                <AlertDialogFooter>
                                                    <AlertDialogCancel onClick={() => setWorkoutToDelete(null)}>{t('Anuluj')}</AlertDialogCancel>
                                                    <AlertDialogAction
                                                        onClick={handleDeleteWorkout}
                                                        className="bg-destructive hover:bg-destructive/90"
                                                    >
                                                        {t('Usuń')}
                                                    </AlertDialogAction>
                                                </AlertDialogFooter>
                                            </AlertDialogContent>
                                        </AlertDialog>
                                    </div>
                                ) : (
                                    <Link to={`${detailsBasePath}/${workout.id}`} className="w-full">
                                        <Button variant="outline" className="w-full">
                                            {role === 'trainer' && <Edit className="mr-2 h-3 w-3" />}
                                            {cardActionText ?? defaultCardActionText}
                                        </Button>
                                    </Link>
                                )}
                            </CardFooter>
                        </AnimatedCard>
                    ))}
                    </AnimatePresence>
                ) : (
                    role === 'admin' ? (
                        <Card className="text-center py-20">
                            <p>{emptyMessage}</p>
                        </Card>
                    ) : (
                        <div className="col-span-full text-center py-12 border-2 border-dashed rounded-lg">
                            <Dumbbell className="h-12 w-12 mx-auto text-muted-foreground mb-4 opacity-50" />
                            <h3 className="text-lg font-semibold mb-2">{emptyMessage}</h3>
                            <p className="text-muted-foreground mb-4">{emptyDescription ?? defaultEmptyDescription}</p>
                            <Link to={createHref}>
                                <Button variant="outline">{createButtonText}</Button>
                            </Link>
                        </div>
                    )
                )}
            </div>
        </div>
    );
}