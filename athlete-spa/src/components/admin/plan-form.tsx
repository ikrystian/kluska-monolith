'use client';

import { useState } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { TrainingPlan, TrainingLevel, Workout, DayPlan } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
    Form,
    FormControl,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from '@/components/ui/form';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Plus, Trash2, Loader2, Calendar } from 'lucide-react';
import { useCollection } from '@/lib/db-hooks';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { t, tc } from '@/i18n';

const planSchema = z.object({
    name: z.string().min(1, t('Nazwa jest wymagana.')),
    level: z.nativeEnum(TrainingLevel, { required_error: t('Poziom jest wymagany.') }),
    description: z.string().optional(),
    stages: z.array(z.object({
        name: z.string().min(1, t('Nazwa etapu jest wymagana.')),
        weeks: z.array(z.object({
            days: z.array(z.string()).length(7), // storing workout IDs or 'Rest Day'
        })).min(1, t('Przynajmniej jeden tydzień jest wymagany.')),
    })).min(1, t('Przynajmniej jeden etap jest wymagany.')),
});

type PlanFormValues = z.infer<typeof planSchema>;

// The enum values are stored data; this is only what the user reads.
const LEVEL_LABELS: Record<TrainingLevel, string> = {
    [TrainingLevel.Beginner]: t('Początkujący'),
    [TrainingLevel.Intermediate]: t('Średniozaawansowany'),
    [TrainingLevel.Advanced]: t('Zaawansowany'),
};

interface PlanFormProps {
    initialData?: TrainingPlan;
    onSubmit: (data: TrainingPlan) => Promise<void>;
    isLoading?: boolean;
}

export function PlanForm({ initialData, onSubmit, isLoading }: PlanFormProps) {
    const { data: workouts, isLoading: workoutsLoading } = useCollection<Workout>('workouts');

    const form = useForm<PlanFormValues>({
        resolver: zodResolver(planSchema),
        defaultValues: {
            name: initialData?.name || '',
            level: initialData?.level || TrainingLevel.Beginner,
            description: initialData?.description || '',
            stages: initialData?.stages?.map(stage => ({
                name: stage.name,
                weeks: stage.weeks.map(week => ({
                    days: week.days.map(day => (typeof day === 'string' ? day : day.id)),
                })),
            })) || [{ name: t('Etap {n}', { n: 1 }), weeks: [{ days: Array(7).fill('Rest Day') }] }],
        },
    });

    const { fields: stageFields, append: appendStage, remove: removeStage } = useFieldArray({
        control: form.control,
        name: 'stages',
    });

    const handleSubmit = async (data: PlanFormValues) => {
        if (!workouts) return;

        // Map form data back to TrainingPlan structure
        const mappedStages = data.stages.map(stage => ({
            name: stage.name,
            weeks: stage.weeks.map(week => ({
                days: week.days.map(dayId => {
                    if (dayId === 'Rest Day') return 'Rest Day';
                    const workout = workouts.find(w => w.id === dayId);
                    // If workout not found (deleted?), fallback to Rest Day or keep ID? 
                    // Ideally we should store the full workout object in the plan to be immutable or reference?
                    // data.ts implies full object. Let's store full object.
                    return workout || 'Rest Day';
                }) as [DayPlan, DayPlan, DayPlan, DayPlan, DayPlan, DayPlan, DayPlan]
            }))
        }));

        const planData: any = {
            ...initialData,
            name: data.name,
            level: data.level,
            description: data.description,
            stages: mappedStages,
        };

        await onSubmit(planData);
    };

    const daysOfWeek = [t('Poniedziałek'), t('Wtorek'), t('Środa'), t('Czwartek'), t('Piątek'), t('Sobota'), t('Niedziela')];

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-8">
                <Card>
                    <CardHeader>
                        <CardTitle>{t('Szczegóły Planu')}</CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-4">
                        <FormField
                            control={form.control}
                            name="name"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>{t('Nazwa Planu')}</FormLabel>
                                    <FormControl><Input {...field} disabled={isLoading} /></FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="level"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>{t('Poziom')}</FormLabel>
                                    <Select onValueChange={field.onChange} defaultValue={field.value} disabled={isLoading}>
                                        <FormControl>
                                            <SelectTrigger>
                                                <SelectValue placeholder={t('Wybierz poziom')} />
                                            </SelectTrigger>
                                        </FormControl>
                                        <SelectContent>
                                            {Object.values(TrainingLevel).map((level) => (
                                                <SelectItem key={level} value={level}>{LEVEL_LABELS[level]}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="description"
                            render={({ field }) => (
                                <FormItem >
                                    <FormLabel>{t('Opis (opcjonalny)')}</FormLabel>
                                    <FormControl><Textarea {...field} disabled={isLoading} /></FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                    </CardContent>
                </Card>

                <div className="space-y-4">
                    <div className="flex items-center justify-between">
                        <h2 className="text-xl font-semibold">{t('Etapy Treningowe')}</h2>
                        <Button type="button" onClick={() => appendStage({ name: t('Etap {n}', { n: stageFields.length + 1 }), weeks: [{ days: Array(7).fill('Rest Day') }] })} variant="outline">
                            <Plus className="mr-2 h-4 w-4" /> {t('Dodaj Etap')}
                        </Button>
                    </div>

                    {stageFields.map((stageField, stageIndex) => (
                        <Card key={stageField.id}>
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <div className="flex items-center gap-4 w-full">
                                    <FormField
                                        control={form.control}
                                        name={`stages.${stageIndex}.name`}
                                        render={({ field }) => (
                                            <FormItem className="flex-grow">
                                                <FormControl><Input {...field} placeholder={t('Nazwa etapu')} className="font-semibold text-lg" disabled={isLoading} /></FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                </div>
                                <Button type="button" variant="ghost" size="sm" onClick={() => removeStage(stageIndex)} disabled={isLoading}>
                                    <Trash2 className="h-4 w-4 text-destructive" />
                                </Button>
                            </CardHeader>
                            <CardContent>
                                <StageWeeks
                                    stageIndex={stageIndex}
                                    form={form}
                                    workouts={workouts || []}
                                    daysOfWeek={daysOfWeek}
                                    isLoading={isLoading}
                                />
                            </CardContent>
                        </Card>
                    ))}
                </div>

                <div className="flex justify-end">
                    <Button type="submit" size="lg" disabled={isLoading}>
                        {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        {t('Zapisz Plan')}
                    </Button>
                </div>
            </form>
        </Form>
    );
}

function StageWeeks({ stageIndex, form, workouts, daysOfWeek, isLoading }: any) {
    const { fields: weekFields, append: appendWeek, remove: removeWeek } = useFieldArray({
        control: form.control,
        name: `stages.${stageIndex}.weeks`,
    });

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between">
                <h4 className="text-sm font-medium text-muted-foreground">{t('Tygodnie w tym etapie')}</h4>
                <Button type="button" variant="secondary" size="sm" onClick={() => appendWeek({ days: Array(7).fill('Rest Day') })} disabled={isLoading}>
                    <Plus className="mr-2 h-3 w-3" /> {t('Dodaj Tydzień')}
                </Button>
            </div>
            <Tabs defaultValue="week-0" className="w-full">
                <TabsList className="w-full justify-start overflow-x-auto">
                    {weekFields.map((_, index) => (
                        <TabsTrigger key={index} value={`week-${index}`}>{t('Tydzień {n}', { n: index + 1 })}</TabsTrigger>
                    ))}
                </TabsList>
                {weekFields.map((weekField, weekIndex) => (
                    <TabsContent key={weekField.id} value={`week-${weekIndex}`} className="space-y-4 mt-4">
                        <div className="flex justify-end">
                            <Button type="button" variant="ghost" size="sm" onClick={() => removeWeek(weekIndex)} disabled={weekFields.length === 1 || isLoading} className="text-destructive">
                                <Trash2 className="mr-2 h-3 w-3" /> {t('Usuń Tydzień')}
                            </Button>
                        </div>
                        <div className="grid grid-cols-1 gap-4">
                            {daysOfWeek.map((dayName: string, dayIndex: number) => (
                                <Card key={dayIndex} className="border-dashed">
                                    <CardHeader className="p-4 pb-2">
                                        <CardTitle className="text-sm font-medium flex items-center">
                                            <Calendar className="mr-2 h-3 w-3" />
                                            {dayName}
                                        </CardTitle>
                                    </CardHeader>
                                    <CardContent className="p-4 pt-2">
                                        <FormField
                                            control={form.control}
                                            name={`stages.${stageIndex}.weeks.${weekIndex}.days.${dayIndex}`}
                                            render={({ field }) => (
                                                <FormItem>
                                                    <Select onValueChange={field.onChange} defaultValue={field.value} disabled={isLoading}>
                                                        <FormControl>
                                                            <SelectTrigger>
                                                                <SelectValue placeholder={t('Wybierz trening')} />
                                                            </SelectTrigger>
                                                        </FormControl>
                                                        <SelectContent>
                                                            <SelectItem value="Rest Day">{tc('dzień w planie', 'Odpoczynek')}</SelectItem>
                                                            {workouts.map((workout: Workout) => (
                                                                <SelectItem key={workout.id} value={workout.id}>{workout.name}</SelectItem>
                                                            ))}
                                                        </SelectContent>
                                                    </Select>
                                                </FormItem>
                                            )}
                                        />
                                    </CardContent>
                                </Card>
                            ))}
                        </div>
                    </TabsContent>
                ))}
            </Tabs>
        </div>
    )
}
