'use client';

import { useState, useMemo, useRef } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { format, startOfWeek, addDays, isSameDay, startOfMonth, endOfMonth, addMonths, isSameMonth, getDay } from 'date-fns';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import type { Habit, HabitLog, FrequencyType } from '@/lib/types';
import { toast } from '@/hooks/use-toast';
import { PlusCircle, MoreVertical, Edit, Trash2, CheckSquare, Flame, Calendar, CalendarDays } from '@/components/icons';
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
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
    Form,
    FormControl,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
    useUser,
    useCollection,
    useCreateDoc,
    useUpdateDoc,
    useDeleteDoc,
} from '@/lib/db-hooks';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { AnimatePresence, motion, listItemMotion } from '@/components/motion';
import { Progress } from '@/components/ui/progress';
import { Label } from '@/components/ui/label';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/section';
import { SegmentedControl } from '@/components/ui/segmented';
import { PeriodNav } from '@/components/ui/period-nav';
import { Stat } from '@/components/ui/stat';
import { Chip, ChipRow } from '@/components/ui/filter-chips';
import { formatDate, pluralForm, t } from '@/i18n';
import { WEEKDAYS_SHORT, weekdayLabel } from '@/lib/weekdays';
import { choiceClass } from '@/components/ui/choice-card';
import { failedReads, ScreenLoadError } from '@/components/ui/states';

// --- CONSTANTS ---

const DEFAULT_HABIT_COLOR = '#10b981';

const EMOJI_OPTIONS = ['💪', '📚', '🏃', '💻', '🧘', '🎯', '⏰', '💧', '🥗', '😴', '🎨', '🎵', '🚴', '🏋️', '🧠', '❤️'];

/** `id` is the day as `Date.getDay()` counts it: Monday 1, Sunday 0. */
const WEEK_DAYS = WEEKDAYS_SHORT.map((label, index) => ({ id: (index + 1) % 7, label }));

/** `value` is what the account stores; `shown` is the app's own colour for it, so a habit follows the theme. */
const COLOR_OPTIONS = [
    { value: '#10b981', shown: 'hsl(var(--success))', label: t('Zielony') },
    { value: '#3b82f6', shown: 'hsl(var(--run))', label: t('Niebieski') },
    { value: '#8b5cf6', shown: 'hsl(var(--social))', label: t('Fioletowy') },
    { value: '#f59e0b', shown: 'hsl(var(--gold))', label: t('Żółty') },
    { value: '#ef4444', shown: 'hsl(var(--destructive))', label: t('Czerwony') },
    { value: '#ec4899', shown: 'hsl(var(--bronze))', label: t('Brązowy') },
    { value: '#06b6d4', shown: 'hsl(var(--ride))', label: t('Turkusowy') },
];

const habitColor = (stored?: string) => COLOR_OPTIONS.find((option) => option.value === (stored || DEFAULT_HABIT_COLOR))?.shown ?? stored!;

// --- SCHEMAS ---

const habitSchema = z.object({
    name: z.string().min(1, t('Nazwa jest wymagana.')),
    icon: z.string().default('💪'),
    color: z.string().default(DEFAULT_HABIT_COLOR),
    frequencyType: z.enum(['daily', 'specific_days', 'every_x_days']).default('daily'),
    selectedDays: z.array(z.number()).default([]),
    repeatInterval: z.number().min(2).max(365).default(2),
    hasDuration: z.boolean().default(false),
    duration: z.number().min(1).max(365).default(30),
});

type HabitFormValues = z.infer<typeof habitSchema>;

// --- HABIT FORM ---
function HabitForm({
    onFormSubmit,
    habit,
    onDialogClose,
    isLoading,
}: {
    onFormSubmit: (data: HabitFormValues) => Promise<void>;
    habit?: Habit | null;
    onDialogClose: () => void;
    isLoading: boolean;
}) {
    const isEditMode = !!habit;

    const form = useForm<HabitFormValues>({
        // The schema coerces inputs and fills defaults, so its input type is looser than the form's values.
        resolver: zodResolver(habitSchema) as Resolver<HabitFormValues>,
        defaultValues: isEditMode && habit
            ? {
                name: habit.name,
                icon: habit.icon || '💪',
                color: habit.color || DEFAULT_HABIT_COLOR,
                frequencyType: habit.frequency?.type || 'daily',
                selectedDays: habit.frequency?.daysOfWeek || [],
                repeatInterval: habit.frequency?.repeatEvery || 2,
                hasDuration: !!habit.duration,
                duration: habit.duration || 30,
            }
            : {
                name: '',
                icon: '💪',
                color: DEFAULT_HABIT_COLOR,
                frequencyType: 'daily',
                selectedDays: [],
                repeatInterval: 2,
                hasDuration: false,
                duration: 30,
            },
    });

    const frequencyType = form.watch('frequencyType');
    const selectedDays = form.watch('selectedDays');
    const hasDuration = form.watch('hasDuration');

    const toggleDay = (dayId: number) => {
        const current = form.getValues('selectedDays');
        if (current.includes(dayId)) {
            form.setValue('selectedDays', current.filter((d) => d !== dayId));
        } else {
            form.setValue('selectedDays', [...current, dayId]);
        }
    };

    const handleSubmit = async (data: HabitFormValues) => {
        try {
            await onFormSubmit(data);
            form.reset();
            onDialogClose();
        } catch (error) {
            console.error('Error submitting habit:', error);
        }
    };

    const isSubmitDisabled =
        form.formState.isSubmitting ||
        isLoading ||
        (frequencyType === 'specific_days' && selectedDays.length === 0);

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
                <DialogHeader>
                    <DialogTitle>
                        {isEditMode ? t('Edytuj nawyk') : t('Nowy nawyk')}
                    </DialogTitle>
                    <DialogDescription>
                        {isEditMode
                            ? t('Zaktualizuj szczegóły swojego nawyku.')
                            : t('Zdefiniuj nawyk, który chcesz śledzić.')}
                    </DialogDescription>
                </DialogHeader>

                <div className="grid gap-4">
                    {/* Name */}
                    <FormField
                        control={form.control}
                        name="name"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>{t('Nazwa nawyku')}</FormLabel>
                                <FormControl>
                                    <Input
                                        placeholder={t('np. Medytacja 10 minut')}
                                        {...field}
                                        disabled={form.formState.isSubmitting}
                                        autoFocus
                                    />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />

                    {/* Frequency Type */}
                    <FormField
                        control={form.control}
                        name="frequencyType"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>{t('Częstotliwość')}</FormLabel>
                                <FormControl>
                                    <SegmentedControl
                                        label={t('Częstotliwość')}
                                        options={[
                                            { value: 'daily', label: t('Codziennie') },
                                            { value: 'specific_days', label: t('Wybrane dni') },
                                            { value: 'every_x_days', label: t('Co X dni') },
                                        ]}
                                        value={field.value}
                                        onChange={field.onChange}
                                    />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />

                    {/* Days Selector (for specific_days) */}
                    {frequencyType === 'specific_days' && (
                        <div className="space-y-2">
                            <Label>{t('Wybierz dni tygodnia')}</Label>
                            <ChipRow wrap label={t('Wybierz dni tygodnia')}>
                                {WEEK_DAYS.map((day) => (
                                    <Chip
                                        key={day.id}
                                        active={selectedDays.includes(day.id)}
                                        onClick={() => toggleDay(day.id)}
                                        className="w-12 px-0"
                                    >
                                        {day.label}
                                    </Chip>
                                ))}
                            </ChipRow>
                            {selectedDays.length === 0 && (
                                <p className="text-sm text-destructive">{t('Wybierz przynajmniej jeden dzień')}</p>
                            )}
                        </div>
                    )}

                    {/* Interval Selector (for every_x_days) */}
                    {frequencyType === 'every_x_days' && (
                        <FormField
                            control={form.control}
                            name="repeatInterval"
                            render={({ field }) => (
                                <FormItem>
                                    <div className="flex items-center gap-2">
                                        <span className="text-sm">{t('Powtarzaj co')}</span>
                                        <Input
                                            type="number"
                                            min={2}
                                            max={365}
                                            className="w-20"
                                            {...field}
                                            onChange={(e) => field.onChange(Math.max(2, parseInt(e.target.value) || 2))}
                                        />
                                        <span className="text-sm">{pluralForm(field.value, 'dzień', 'dni', 'dni')}</span>
                                    </div>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                    )}

                    {/* Duration Goal */}
                    <div className="space-y-3">
                        <Label>{t('Cel (opcjonalne)')}</Label>
                        <SegmentedControl
                            label={t('Cel (opcjonalne)')}
                            options={[
                                { value: 'infinite', label: t('Bezterminowo') },
                                { value: 'duration', label: t('Cel dniowy') },
                            ]}
                            value={hasDuration ? 'duration' : 'infinite'}
                            onChange={(value) => form.setValue('hasDuration', value === 'duration')}
                        />

                        {hasDuration && (
                            <FormField
                                control={form.control}
                                name="duration"
                                render={({ field }) => (
                                    <div className="flex items-center gap-2">
                                        <span className="text-sm">{t('Wykonaj przez')}</span>
                                        <Input
                                            type="number"
                                            min={1}
                                            max={365}
                                            className="w-20"
                                            {...field}
                                            onChange={(e) => field.onChange(Math.max(1, parseInt(e.target.value) || 1))}
                                        />
                                        <span className="text-sm">{pluralForm(field.value, 'dzień', 'dni', 'dni')}</span>
                                    </div>
                                )}
                            />
                        )}
                    </div>

                    {/* Emoji Icon */}
                    <FormField
                        control={form.control}
                        name="icon"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>{t('Wybierz ikonę')}</FormLabel>
                                <FormControl>
                                    <div className="grid grid-cols-8 gap-2">
                                        {EMOJI_OPTIONS.map((emoji) => (
                                            <button
                                                key={emoji}
                                                type="button"
                                                onClick={() => field.onChange(emoji)}
                                                className={cn(
                                                    'press hit grid aspect-square w-full place-items-center text-xl',
                                                    choiceClass(field.value === emoji),
                                                    'rounded-md'
                                                )}
                                                disabled={form.formState.isSubmitting}
                                            >
                                                {emoji}
                                            </button>
                                        ))}
                                    </div>
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />

                    {/* Color */}
                    <FormField
                        control={form.control}
                        name="color"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>{t('Kolor')}</FormLabel>
                                <FormControl>
                                    <div className="flex flex-wrap gap-3">
                                        {COLOR_OPTIONS.map((color) => (
                                            <button
                                                key={color.value}
                                                type="button"
                                                onClick={() => field.onChange(color.value)}
                                                className={cn(
                                                    'press hit h-8 w-8 rounded-full',
                                                    field.value === color.value
                                                        ? 'ring-2 ring-foreground ring-offset-2 ring-offset-popover'
                                                        : undefined
                                                )}
                                                style={{ backgroundColor: color.shown }}
                                                aria-label={color.label}
                                                aria-pressed={field.value === color.value}
                                                disabled={form.formState.isSubmitting}
                                            />
                                        ))}
                                    </div>
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                </div>

                <DialogFooter>
                    <Button type="submit" disabled={isSubmitDisabled} loading={form.formState.isSubmitting || isLoading}>
                        {isEditMode ? t('Zapisz zmiany') : t('Dodaj nawyk')}
                    </Button>
                    <DialogClose asChild>
                        <Button type="button" variant="outline" disabled={form.formState.isSubmitting}>
                            {t('Anuluj')}
                        </Button>
                    </DialogClose>
                </DialogFooter>
            </form>
        </Form>
    );
}

// --- MAIN PAGE COMPONENT ---

/** Icon, name and rhythm of a habit, with its menu; the same over the week and the month. */
function HabitHeader({ habit, frequency, onEdit, onDelete }: { habit: Habit; frequency: string; onEdit: () => void; onDelete: () => void }) {
    return (
        <div className="flex items-center gap-3 border-b border-border/60 p-3">
            <span
                aria-hidden
                className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-lg"
                style={{ backgroundColor: `color-mix(in srgb, ${habitColor(habit.color)} 16%, transparent)` }}
            >
                {habit.icon || '💪'}
            </span>
            <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-semibold">{habit.name}</p>
                <p className="text-xs text-muted-foreground">{frequency}</p>
            </div>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="shrink-0" aria-label={t('Opcje')}>
                        <MoreVertical />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={onEdit}>
                        <Edit className="h-4 w-4" />
                        {t('Edytuj')}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={onDelete} className="text-destructive focus:text-destructive">
                        <Trash2 className="h-4 w-4" />
                        {t('Usuń')}
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        </div>
    );
}

/** Tick for one day: the result colour, like everything done; the habit's own colour is on its icon. */
function HabitCheck({ habit, checked, disabled, onToggle, className }: { habit: Habit; checked: boolean; disabled: boolean; onToggle: () => void; className?: string }) {
    return (
        <Checkbox
            aria-label={habit.name}
            checked={checked}
            onCheckedChange={onToggle}
            disabled={disabled}
            className={cn(
                'data-[state=checked]:border-lime data-[state=checked]:bg-lime data-[state=checked]:text-lime-foreground',
                className
            )}
        />
    );
}

export default function HabitsPage() {
    const [isHabitDialogOpen, setHabitDialogOpen] = useState(false);
    const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
    const [habitToDelete, setHabitToDelete] = useState<Habit | null>(null);
    const [viewMode, setViewMode] = useState<'week' | 'month'>('week');
    const [currentWeekStart, setCurrentWeekStart] = useState(() =>
        startOfWeek(new Date(), { weekStartsOn: 1 })
    );
    const [currentMonthStart, setCurrentMonthStart] = useState(() =>
        startOfMonth(new Date())
    );

    const { user } = useUser();
    const { createDoc, isLoading: isCreating } = useCreateDoc();
    const { updateDoc, isLoading: isUpdating } = useUpdateDoc();
    const { deleteDoc, isLoading: isDeleting } = useDeleteDoc();

    // Fetch Habits
    const {
        data: habits,
        isLoading: habitsLoading,
        error: habitsError,
        refetch: refetchHabits,
    } = useCollection<Habit>(user ? 'habits' : null, {
        ownerId: user?.uid,
        isActive: true,
    });

    // Week dates
    const weekDates = useMemo(() => {
        return Array.from({ length: 7 }, (_, i) => addDays(currentWeekStart, i));
    }, [currentWeekStart]);

    const weekDateStrings = useMemo(() => {
        return weekDates.map((d) => format(d, 'yyyy-MM-dd'));
    }, [weekDates]);

    // Month dates (build full calendar grid including padding days)
    const monthDates = useMemo(() => {
        const monthEnd = endOfMonth(currentMonthStart);
        const dates: Date[] = [];

        // Get the first day of the month
        const firstDayOfWeek = getDay(currentMonthStart);
        // Adjust for Monday start (0 = Monday in our case, but getDay returns 0 = Sunday)
        const daysFromMonday = firstDayOfWeek === 0 ? 6 : firstDayOfWeek - 1;

        // Add padding days from previous month
        for (let i = daysFromMonday - 1; i >= 0; i--) {
            dates.push(addDays(currentMonthStart, -i - 1));
        }

        // Add all days of the current month
        let currentDate = currentMonthStart;
        while (currentDate <= monthEnd) {
            dates.push(currentDate);
            currentDate = addDays(currentDate, 1);
        }

        // Add padding days to complete the last week
        const remainingDays = 7 - (dates.length % 7);
        if (remainingDays < 7) {
            for (let i = 1; i <= remainingDays; i++) {
                dates.push(addDays(monthEnd, i));
            }
        }

        return dates;
    }, [currentMonthStart]);

    const {
        data: habitLogs,
        isLoading: logsLoading,
        error: logsError,
        refetch: refetchLogs,
    } = useCollection<HabitLog>(user ? 'habitlogs' : null, {
        ownerId: user?.uid,
    });

    const isLoading = (habitsLoading && !habits) || (logsLoading && !habitLogs);

    // Group logs by habitId and date for quick lookup
    const logsByHabitAndDate = useMemo(() => {
        const map = new Map<string, boolean>();
        habitLogs?.forEach((log) => {
            if (log.completed) {
                map.set(`${log.habitId}-${log.date}`, true);
            }
        });
        return map;
    }, [habitLogs]);

    // Optimistic updates state for instant UI feedback
    const [optimisticUpdates, setOptimisticUpdates] = useState<Map<string, boolean>>(new Map());

    // To track logs created but not yet synced with server/habitLogs
    const pendingLogIds = useRef<Map<string, string>>(new Map());
    // To track deletion requests when log ID is not yet known (creation in flight)
    const pendingDeletions = useRef<Set<string>>(new Set());

    // Combined lookup with optimistic updates taking priority
    const isHabitCompleted = (habitId: string, date: string): boolean => {
        const key = `${habitId}-${date}`;
        if (optimisticUpdates.has(key)) {
            return optimisticUpdates.get(key)!;
        }
        return logsByHabitAndDate.get(key) || false;
    };

    // Check if habit should be active on a given day
    const isHabitActiveOnDay = (habit: Habit, dateStr: string): boolean => {
        const date = new Date(dateStr);
        const dayOfWeek = date.getDay(); // 0 = Sunday

        if (!habit.frequency || habit.frequency.type === 'daily') {
            return true;
        }

        if (habit.frequency.type === 'specific_days') {
            return habit.frequency.daysOfWeek?.includes(dayOfWeek) ?? false;
        }

        // For every_x_days, we'd need the habit creation date to calculate
        // For simplicity, we'll show it as active always
        return true;
    };

    // Calculate stats
    const stats = useMemo(() => {
        if (!habits || habits.length === 0) return { completionRate: 0, totalCompleted: 0, totalPossible: 0 };

        const today = format(new Date(), 'yyyy-MM-dd');
        let totalPossible = 0;
        let totalCompleted = 0;

        weekDateStrings.forEach((date) => {
            if (date <= today) {
                habits.forEach((habit) => {
                    if (isHabitActiveOnDay(habit, date)) {
                        totalPossible++;
                        if (isHabitCompleted(habit.id, date)) {
                            totalCompleted++;
                        }
                    }
                });
            }
        });

        const completionRate =
            totalPossible > 0 ? Math.round((totalCompleted / totalPossible) * 100) : 0;

        return { completionRate, totalCompleted, totalPossible };
    }, [habits, weekDateStrings, logsByHabitAndDate]);

    const handleHabitDialogClose = () => {
        setEditingHabit(null);
        setHabitDialogOpen(false);
    };

    const handleHabitFormSubmit = async (data: HabitFormValues) => {
        if (!user) return;

        const habitData = {
            name: data.name,
            icon: data.icon,
            color: data.color,
            frequency: {
                type: data.frequencyType as FrequencyType,
                daysOfWeek: data.frequencyType === 'specific_days' ? data.selectedDays : undefined,
                repeatEvery: data.frequencyType === 'every_x_days' ? data.repeatInterval : undefined,
            },
            duration: data.hasDuration ? data.duration : undefined,
        };

        try {
            if (editingHabit) {
                await updateDoc('habits', editingHabit.id, habitData);
                toast({ title: t('Nawyk „{name}” zapisany', { name: data.name }), variant: 'success' });
            } else {
                await createDoc('habits', {
                    ...habitData,
                    ownerId: user.uid,
                    isActive: true,
                });
                toast({ title: t('Nawyk „{name}” dodany', { name: data.name }), variant: 'success' });
            }
            refetchHabits();
        } catch (error) {
            console.error('Error saving habit:', error);
            toast({ title: t('Nie udało się zapisać nawyku'), variant: 'destructive' });
            // The form stays open with what was typed.
            throw error;
        }
    };

    const handleDeleteHabit = async () => {
        if (!habitToDelete || !user) return;
        try {
            await deleteDoc('habits', habitToDelete.id);
            toast({ title: t('Nawyk „{name}” usunięty', { name: habitToDelete.name }), variant: 'success' });
            setHabitToDelete(null);
            refetchHabits();
        } catch (error) {
            console.error('Error deleting habit:', error);
            toast({ title: t('Nie udało się usunąć nawyku'), variant: 'destructive' });
        }
    };

    const toggleHabitCompletion = async (habitId: string, date: string) => {
        if (!user) return;
        const key = `${habitId}-${date}`;
        const isCurrentlyCompleted = isHabitCompleted(habitId, date);
        const newState = !isCurrentlyCompleted;

        // Optimistic update
        setOptimisticUpdates((prev) => {
            const newMap = new Map(prev);
            newMap.set(key, newState);
            return newMap;
        });

        // Toast feedback
        if (newState) {
            toast({ title: t('Nawyk zaznaczony'), variant: 'success' });
        } else {
            toast({ title: t('Nawyk odznaczony'), variant: 'success' });
        }

        try {
            if (isCurrentlyCompleted) {
                // Unchecking - delete the log
                let logId = habitLogs?.find(
                    (log) => log.habitId === habitId && log.date === date
                )?.id;

                // If not found in server logs, check our pending logs
                if (!logId) {
                    logId = pendingLogIds.current.get(key);
                }

                if (logId) {
                    try {
                        await deleteDoc('habitlogs', logId);
                        // Clean up pending ID if it was one
                        pendingLogIds.current.delete(key);
                    } catch (err) {
                        // Ignore 404/Not Found errors as the document is already deleted
                        const errorMessage = err instanceof Error ? err.message : String(err);
                        if (!errorMessage.includes('Not Found') && !errorMessage.includes('404')) {
                            throw err;
                        }
                    }
                } else {
                    // Log exists essentially (optimistically) but we don't have ID yet.
                    // Mark for deletion as soon as creation finishes.
                    pendingDeletions.current.add(key);
                }
            } else {
                // Checking - create a new log

                // If we marked this for pending deletion (user unchecked while creating),
                // but now user checks again, we cancel that pending deletion.
                if (pendingDeletions.current.has(key)) {
                    pendingDeletions.current.delete(key);
                }

                const newLog = await createDoc('habitlogs', {
                    habitId,
                    ownerId: user.uid,
                    date,
                    completed: true,
                });

                // Check if user decided to delete/uncheck while we were creating
                if (pendingDeletions.current.has(key)) {
                    // Delete the just-created log
                    await deleteDoc('habitlogs', newLog.id || newLog._id);
                    pendingDeletions.current.delete(key);
                } else {
                    // Store the ID for potential immediate deletion
                    pendingLogIds.current.set(key, newLog.id || newLog._id);
                }
            }

            // Sync with server logic logic remains similar, but now we have handled the ID race condition
            // We wait a bit to let server propagate if needed, or just rely on SWR refetch
            await refetchLogs();

            // Only clear optimistic update if we didn't do another interaction in the meantime?
            // Actually, keep it simple. Clearing optimistic update usually flashes content if refetch is slow.
            // But if we don't clear, we diverge.
            // With pendingLogIds, we are safer.
            setOptimisticUpdates((prev) => {
                const newMap = new Map(prev);
                newMap.delete(key);
                return newMap;
            });
        } catch (error) {
            console.error('Error toggling habit:', error);
            // Revert optimistic update
            setOptimisticUpdates((prev) => {
                const newMap = new Map(prev);
                newMap.delete(key);
                return newMap;
            });

            toast({ title: t('Nie udało się zapisać nawyku'), variant: 'destructive' });
        }
    };

    const goToPreviousWeek = () => {
        setCurrentWeekStart((prev) => addDays(prev, -7));
    };

    const goToNextWeek = () => {
        setCurrentWeekStart((prev) => addDays(prev, 7));
    };

    const goToCurrentWeek = () => {
        setCurrentWeekStart(startOfWeek(new Date(), { weekStartsOn: 1 }));
    };

    const isCurrentWeek =
        format(currentWeekStart, 'yyyy-MM-dd') ===
        format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd');

    // Month navigation
    const goToPreviousMonth = () => {
        setCurrentMonthStart((prev) => addMonths(prev, -1));
    };

    const goToNextMonth = () => {
        setCurrentMonthStart((prev) => addMonths(prev, 1));
    };

    const goToCurrentMonth = () => {
        setCurrentMonthStart(startOfMonth(new Date()));
    };

    const isCurrentMonth =
        format(currentMonthStart, 'yyyy-MM') ===
        format(startOfMonth(new Date()), 'yyyy-MM');

    // Get frequency label for display
    const getFrequencyLabel = (habit: Habit): string => {
        if (!habit.frequency) return t('Codziennie');
        switch (habit.frequency.type) {
            case 'daily':
                return t('Codziennie');
            case 'specific_days':
                const days = habit.frequency.daysOfWeek?.map((d) => WEEK_DAYS.find((wd) => wd.id === d)?.label).join(', ');
                return days || t('Wybrane dni');
            case 'every_x_days':
                return t('Co {count} dni', { count: habit.frequency.repeatEvery ?? 2 });
            default:
                return t('Codziennie');
        }
    };

    const openNewHabit = () => {
        setEditingHabit(null);
        setHabitDialogOpen(true);
    };
    const retry = failedReads({ data: habits, error: habitsError, refetch: refetchHabits }, { data: habitLogs, error: logsError, refetch: refetchLogs });
    if (retry) return <ScreenLoadError onRetry={retry} />;

    const hasHabits = !!habits && habits.length > 0;
    const isWeek = viewMode === 'week';
    const todayStr = format(new Date(), 'yyyy-MM-dd');

    return (
        <>
            <ConfirmDialog
                open={!!habitToDelete}
                keepOpen
                busy={isDeleting}
                onOpenChange={(open) => !open && setHabitToDelete(null)}
                title={t('Usunąć nawyk?')}
                description={t('„{name}” zniknie razem z całą historią. Tego nie da się cofnąć.', { name: habitToDelete?.name ?? '' })}
                confirmLabel={t('Usuń')}
                onConfirm={handleDeleteHabit}
            />

            <Dialog open={isHabitDialogOpen} onOpenChange={setHabitDialogOpen}>
                <DialogContent>
                    <HabitForm
                        onFormSubmit={handleHabitFormSubmit}
                        habit={editingHabit}
                        onDialogClose={handleHabitDialogClose}
                        isLoading={isCreating || isUpdating}
                    />
                </DialogContent>
            </Dialog>

            <div className="page space-y-6">
                <Button data-tour="habits-add" className="w-full" onClick={openNewHabit}>
                    <PlusCircle />
                    {t('Dodaj nawyk')}
                </Button>

                {hasHabits && (
                    <section data-tour="habits-stats" className="rounded-2xl bg-card p-4">
                        <Stat label={t('Wykonanie w tym tygodniu')} icon={Flame} color="hsl(var(--primary))" value={stats.completionRate} unit="%" />
                        <Progress className="mt-3" value={stats.completionRate} aria-label={t('Wykonanie w tym tygodniu')} />
                        <p className="mt-2 text-xs text-muted-foreground">
                            {t('{done} / {total} wykonanych', { done: stats.totalCompleted, total: stats.totalPossible })}
                        </p>
                    </section>
                )}

                <div data-tour="habits-view" className="space-y-3">
                    <SegmentedControl
                        label={t('Widok')}
                        options={[
                            { value: 'week', label: t('Tydzień'), icon: CalendarDays },
                            { value: 'month', label: t('Miesiąc'), icon: Calendar },
                        ]}
                        value={viewMode}
                        onChange={setViewMode}
                    />
                    <PeriodNav
                        onPrevious={isWeek ? goToPreviousWeek : goToPreviousMonth}
                        onNext={isWeek ? goToNextWeek : goToNextMonth}
                        previousLabel={isWeek ? t('Poprzedni tydzień') : t('Poprzedni miesiąc')}
                        nextLabel={isWeek ? t('Następny tydzień') : t('Następny miesiąc')}
                    >
                        {isWeek
                            ? `${formatDate(weekDates[0], 'd MMM')} – ${formatDate(weekDates[6], 'd MMM')}`
                            : formatDate(currentMonthStart, 'LLLL yyyy')}
                    </PeriodNav>
                    {!(isWeek ? isCurrentWeek : isCurrentMonth) && (
                        <Button variant="ghost" size="sm" className="w-full" onClick={isWeek ? goToCurrentWeek : goToCurrentMonth}>
                            {t('Dziś')}
                        </Button>
                    )}
                </div>

                {isLoading ? (
                    <div className="space-y-3">
                        {Array.from({ length: 3 }).map((_, i) => (
                            <Skeleton key={i} className="h-40 w-full rounded-2xl" />
                        ))}
                    </div>
                ) : hasHabits ? (
                    <div data-tour="habits-list" className="space-y-3">
                        <AnimatePresence>
                            {habits.map((habit, index) => (
                                <motion.article key={habit.id} custom={index} {...listItemMotion} className="overflow-hidden rounded-2xl bg-card">
                                    <HabitHeader
                                        habit={habit}
                                        frequency={getFrequencyLabel(habit)}
                                        onEdit={() => {
                                            setEditingHabit(habit);
                                            setHabitDialogOpen(true);
                                        }}
                                        onDelete={() => setHabitToDelete(habit)}
                                    />
                                    {isWeek ? (
                                        <div className="grid grid-cols-7 gap-1 p-2">
                                            {weekDates.map((date, idx) => {
                                                const dateStr = weekDateStrings[idx];
                                                const isToday = isSameDay(date, new Date());
                                                return (
                                                    <div key={dateStr} className="flex flex-col items-center gap-1">
                                                        <span className={cn('text-xs font-medium', isToday ? 'text-primary' : 'text-muted-foreground')}>
                                                            {weekdayLabel(date)}
                                                        </span>
                                                        <span
                                                            className={cn(
                                                                'grid h-6 w-6 place-items-center rounded-full text-xs font-bold',
                                                                isToday && 'bg-primary text-primary-foreground'
                                                            )}
                                                        >
                                                            {format(date, 'd')}
                                                        </span>
                                                        {isHabitActiveOnDay(habit, dateStr) ? (
                                                            <HabitCheck
                                                                habit={habit}
                                                                checked={!!isHabitCompleted(habit.id, dateStr)}
                                                                disabled={dateStr > todayStr}
                                                                onToggle={() => toggleHabitCompletion(habit.id, dateStr)}
                                                                className="h-8 w-8 rounded-md"
                                                            />
                                                        ) : (
                                                            <span aria-hidden className="grid h-7 w-7 place-items-center text-xs text-muted-foreground">
                                                                —
                                                            </span>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    ) : (
                                        <div className="p-3">
                                            <div className="mb-1 grid grid-cols-7 gap-1">
                                                {WEEKDAYS_SHORT.map((day) => (
                                                    <div key={day} className="py-1 text-center text-xs font-medium text-muted-foreground">
                                                        {day}
                                                    </div>
                                                ))}
                                            </div>
                                            <div className="grid grid-cols-7 gap-1">
                                                {monthDates.map((date) => {
                                                    const dateStr = format(date, 'yyyy-MM-dd');
                                                    const inMonth = isSameMonth(date, currentMonthStart);
                                                    return (
                                                        <div
                                                            key={dateStr}
                                                            className={cn('flex aspect-square flex-col items-center justify-center text-xs', !inMonth && 'text-muted-foreground')}
                                                        >
                                                            <span
                                                                className={cn(
                                                                    'mb-0.5 grid h-5 w-5 place-items-center rounded-full text-[11px]',
                                                                    isSameDay(date, new Date()) && 'bg-primary font-bold text-primary-foreground'
                                                                )}
                                                            >
                                                                {format(date, 'd')}
                                                            </span>
                                                            {inMonth && isHabitActiveOnDay(habit, dateStr) ? (
                                                                <HabitCheck
                                                                    habit={habit}
                                                                    checked={!!isHabitCompleted(habit.id, dateStr)}
                                                                    disabled={dateStr > todayStr}
                                                                    onToggle={() => toggleHabitCompletion(habit.id, dateStr)}
                                                                    className="h-5 w-5"
                                                                />
                                                            ) : (
                                                                <span aria-hidden className="h-5 w-5" />
                                                            )}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    )}
                                </motion.article>
                            ))}
                        </AnimatePresence>
                    </div>
                ) : (
                    <EmptyState
                        icon={CheckSquare}
                        title={t('Brak nawyków')}
                        description={t('Dodaj swój pierwszy nawyk, aby zacząć śledzić postępy.')}
                        action={
                            <Button size="sm" onClick={openNewHabit}>
                                <PlusCircle />
                                {t('Dodaj pierwszy nawyk')}
                            </Button>
                        }
                    />
                )}
            </div>
        </>
    );
}
