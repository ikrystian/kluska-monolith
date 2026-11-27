'use client';

import { useCallback, useState } from 'react';
import { Check } from 'lucide-react';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import type { Exercise } from '@/lib/types';
import { cn } from '@/lib/utils';
import { useExerciseVariantGroups } from '@/hooks/useExerciseVariantGroups';
import { ExerciseVariantsToggle } from './ExerciseVariantsToggle';

interface ExerciseCommandListProps {
    exercises: Exercise[];
    selectedId?: string;
    onSelect: (exercise: Exercise) => void;
}

/**
 * Wyszukiwarka ćwiczenia do popovera (combobox). Pokazuje ćwiczenia główne,
 * a ich warianty po kliknięciu "Pokaż warianty". Filtruje sama (cmdk filtrowałby
 * każdy element osobno i gubił grupy).
 */
export function ExerciseCommandList({ exercises, selectedId, onSelect }: ExerciseCommandListProps) {
    const [search, setSearch] = useState('');
    const term = search.trim().toLowerCase();
    const matches = useCallback((exercise: Exercise) => exercise.name.toLowerCase().includes(term), [term]);
    const { groups, isExpanded, toggle } = useExerciseVariantGroups(exercises, matches, selectedId);

    return (
        <Command shouldFilter={false}>
            <CommandInput placeholder="Szukaj ćwiczenia..." value={search} onValueChange={setSearch} />
            <CommandList>
                <CommandEmpty>Nie znaleziono ćwiczenia.</CommandEmpty>
                <CommandGroup>
                    {groups.map(({ main, variants, matchingVariantIds }) => {
                        const expanded = isExpanded(main.id);
                        return [
                            <CommandItem key={main.id} value={main.id} onSelect={() => onSelect(main)} className="items-start">
                                <Check className={cn('mr-2 mt-0.5 h-4 w-4 shrink-0', main.id === selectedId ? 'opacity-100' : 'opacity-0')} />
                                <div className="min-w-0 flex-1">
                                    <span>{main.name}</span>
                                    {variants.length > 0 && (
                                        <ExerciseVariantsToggle
                                            className="mt-1 flex w-fit"
                                            count={variants.length}
                                            expanded={expanded}
                                            onToggle={() => toggle(main.id)}
                                            matchingCount={term ? matchingVariantIds.size : undefined}
                                        />
                                    )}
                                </div>
                            </CommandItem>,
                            ...(expanded
                                ? variants.map((variant) => (
                                      <CommandItem
                                          key={variant.id}
                                          value={variant.id}
                                          onSelect={() => onSelect(variant)}
                                          className="ml-6 border-l pl-2 text-[13px]"
                                      >
                                          <Check className={cn('mr-2 h-3.5 w-3.5 shrink-0', variant.id === selectedId ? 'opacity-100' : 'opacity-0')} />
                                          <span className={cn(term && matchingVariantIds.has(variant.id) && 'font-semibold text-primary')}>
                                              {variant.name}
                                          </span>
                                      </CommandItem>
                                  ))
                                : []),
                        ];
                    })}
                </CommandGroup>
            </CommandList>
        </Command>
    );
}
