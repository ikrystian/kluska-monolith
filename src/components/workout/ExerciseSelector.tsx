import React, { useState, useCallback } from 'react';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Eye } from 'lucide-react';
import { Exercise, MuscleGroupName } from '@/lib/types';
import { ExerciseType } from '@/lib/set-type-config';
import { cn } from '@/lib/utils';
import { useExerciseVariantGroups } from '@/hooks/useExerciseVariantGroups';
import { ExercisePreviewCard } from './ExercisePreviewCard';
import { ExerciseVariantsToggle } from './ExerciseVariantsToggle';

interface ExerciseSelectorProps {
    exercises: Exercise[];
    selectedId?: string;
    onSelect: (exerciseId: string) => void;
}

interface ExerciseRowProps {
    exercise: Exercise;
    selected: boolean;
    onSelect: () => void;
    onPreview: () => void;
    /** Wariant: wcięty pod ćwiczeniem głównym, mniejsza miniatura. */
    variant?: boolean;
    /** Wariant pasujący do wyszukiwania — wyróżniony. */
    highlighted?: boolean;
    children?: React.ReactNode;
}

function ExerciseRow({ exercise, selected, onSelect, onPreview, variant, highlighted, children }: ExerciseRowProps) {
    return (
        <div
            className={cn(
                "flex items-center gap-3 p-2 rounded-md cursor-pointer transition-colors",
                "hover:bg-secondary/50",
                selected && "bg-primary/10 border border-primary"
            )}
            onClick={onSelect}
            onMouseEnter={onPreview}
        >
            {exercise.mediaUrl && (
                <img
                    src={exercise.mediaUrl}
                    alt={exercise.name}
                    className={cn("object-cover rounded", variant ? "w-10 h-10" : "w-12 h-12")}
                />
            )}
            <div className="flex-1 min-w-0">
                <p className={cn("truncate", variant ? "text-sm" : "font-medium", highlighted && "font-semibold text-primary")}>
                    {exercise.name}
                </p>
                <div className="flex gap-1 flex-wrap items-center">
                    {exercise.mainMuscleGroups?.slice(0, 2).map(mg => (
                        <Badge key={mg.name} variant="secondary" className="text-[10px] px-1 py-0 h-4">
                            {mg.name}
                        </Badge>
                    ))}
                    {children}
                </div>
            </div>
            <Button
                variant="ghost"
                size="icon"
                onClick={(e) => {
                    e.stopPropagation();
                    onPreview();
                }}
            >
                <Eye className="h-4 w-4" />
            </Button>
        </div>
    );
}

export function ExerciseSelector({ exercises, selectedId, onSelect }: ExerciseSelectorProps) {
    const [search, setSearch] = useState('');
    const [filterMuscle, setFilterMuscle] = useState<MuscleGroupName | 'all'>('all');
    const [filterType, setFilterType] = useState<ExerciseType | 'all'>('all');
    const [previewExercise, setPreviewExercise] = useState<Exercise | null>(null);

    const isFiltering = search.trim() !== '' || filterMuscle !== 'all' || filterType !== 'all';
    const matchesMuscle = useCallback(
        (ex: Exercise) => filterMuscle === 'all' || Boolean(ex.mainMuscleGroups?.some(mg => mg.name === filterMuscle)),
        [filterMuscle]
    );
    const matches = useCallback((ex: Exercise) => {
        const matchesSearch = ex.name.toLowerCase().includes(search.toLowerCase());
        const matchesType = filterType === 'all' || (ex.type || 'weight') === filterType;
        return matchesSearch && matchesMuscle(ex) && matchesType;
    }, [search, matchesMuscle, filterType]);

    // Ćwiczenia główne; warianty (np. arnoldki klęcząc pod arnoldkami siedząc) po "Pokaż warianty".
    const { groups, isExpanded, toggle } = useExerciseVariantGroups(
        exercises,
        matches,
        selectedId,
        filterMuscle !== 'all' ? matchesMuscle : undefined
    );

    return (
        <div className="space-y-4">
            {/* Filtry */}
            <div className="flex gap-2 flex-wrap">
                <Input
                    placeholder="Szukaj ćwiczenia..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="flex-1 min-w-[200px]"
                />
                <Select value={filterMuscle} onValueChange={(val) => setFilterMuscle(val as MuscleGroupName | 'all')}>
                    <SelectTrigger className="w-[180px]">
                        <SelectValue placeholder="Grupa mięśniowa" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">Wszystkie grupy</SelectItem>
                        {Object.values(MuscleGroupName).map(mg => (
                            <SelectItem key={mg} value={mg}>{mg}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                <Select value={filterType} onValueChange={(val) => setFilterType(val as ExerciseType | 'all')}>
                    <SelectTrigger className="w-[150px]">
                        <SelectValue placeholder="Typ" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">Wszystkie typy</SelectItem>
                        <SelectItem value="weight">Na ciężar</SelectItem>
                        <SelectItem value="reps">Na powtórzenia</SelectItem>
                        <SelectItem value="duration">Na czas</SelectItem>
                    </SelectContent>
                </Select>
            </div>

            {/* Lista ćwiczeń */}
            <ScrollArea className="h-[300px] border rounded-md">
                <div className="p-2 space-y-1">
                    {groups.length === 0 ? (
                        <div className="p-4 text-center text-muted-foreground text-sm">Brak wyników</div>
                    ) : (
                        groups.map(({ main, variants, matchingVariantIds }) => {
                            const expanded = isExpanded(main.id);
                            return (
                                <div key={main.id}>
                                    <ExerciseRow
                                        exercise={main}
                                        selected={selectedId === main.id}
                                        onSelect={() => onSelect(main.id)}
                                        onPreview={() => setPreviewExercise(main)}
                                    >
                                        {variants.length > 0 && (
                                            <ExerciseVariantsToggle
                                                count={variants.length}
                                                expanded={expanded}
                                                onToggle={() => toggle(main.id)}
                                                matchingCount={isFiltering ? matchingVariantIds.size : undefined}
                                            />
                                        )}
                                    </ExerciseRow>
                                    {expanded && variants.length > 0 && (
                                        <div className="ml-6 mt-1 space-y-1 border-l pl-2">
                                            {variants.map(variant => (
                                                <ExerciseRow
                                                    key={variant.id}
                                                    exercise={variant}
                                                    variant
                                                    highlighted={isFiltering && matchingVariantIds.has(variant.id)}
                                                    selected={selectedId === variant.id}
                                                    onSelect={() => onSelect(variant.id)}
                                                    onPreview={() => setPreviewExercise(variant)}
                                                />
                                            ))}
                                        </div>
                                    )}
                                </div>
                            );
                        })
                    )}
                </div>
            </ScrollArea>

            {/* Podgląd ćwiczenia */}
            {previewExercise && (
                <ExercisePreviewCard
                    exercise={previewExercise}
                    onClose={() => setPreviewExercise(null)}
                    onSelect={() => {
                        onSelect(previewExercise.id);
                        setPreviewExercise(null);
                    }}
                />
            )}
        </div>
    );
}
