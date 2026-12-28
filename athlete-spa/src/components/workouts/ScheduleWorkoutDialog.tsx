'use client';

import { useState, useRef, useEffect } from 'react';
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameDay } from 'date-fns';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PeriodNav } from '@/components/ui/period-nav';
import { useCreateDoc, useUser } from '@/lib/db-hooks';
import { useToast } from '@/hooks/use-toast';
import { Workout } from '@/lib/types';
import { cn } from '@/lib/utils';
import { formatDate, t } from '@/i18n';

interface ScheduleWorkoutDialogProps {
    workout: Workout;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

export function ScheduleWorkoutDialog({
    workout,
    open,
    onOpenChange,
}: ScheduleWorkoutDialogProps) {
    const { user } = useUser();
    const { toast } = useToast();
    const { createDoc, isLoading } = useCreateDoc();

    // Initialize with today's date
    const [selectedDate, setSelectedDate] = useState<Date>(new Date());
    const [hour, setHour] = useState('04');
    const [minute, setMinute] = useState('00');

    // Generate days for the current month view
    // For simplicity and "infinite" feel, let's generate a range around the selected date or just next 30 days?
    // The image shows "December" and a list of days. Let's show the current month of the selected date.
    const [currentMonthDate, setCurrentMonthDate] = useState(new Date());

    const daysInMonth = eachDayOfInterval({
        start: startOfMonth(currentMonthDate),
        end: endOfMonth(currentMonthDate),
    });

    const scrollContainerRef = useRef<HTMLDivElement>(null);
    const [isDragging, setIsDragging] = useState(false);
    const [startX, setStartX] = useState(0);
    const [scrollLeft, setScrollLeft] = useState(0);

    // Scroll to selected date on open
    useEffect(() => {
        if (open && scrollContainerRef.current) {
            // Find the selected date element index
            const selectedIndex = daysInMonth.findIndex(d => isSameDay(d, selectedDate));
            if (selectedIndex !== -1) {
                const itemWidth = 78; // 70px width + 8px gap roughly
                const containerWidth = scrollContainerRef.current.clientWidth;
                const scrollPos = (selectedIndex * itemWidth) - (containerWidth / 2) + (itemWidth / 2);
                scrollContainerRef.current.scrollLeft = scrollPos;
            }
        }
    }, [open, currentMonthDate]); // Re-run when month changes too

    const handleMouseDown = (e: React.MouseEvent) => {
        if (!scrollContainerRef.current) return;
        setIsDragging(true);
        setStartX(e.pageX - scrollContainerRef.current.offsetLeft);
        setScrollLeft(scrollContainerRef.current.scrollLeft);
    };

    const handleMouseLeave = () => {
        setIsDragging(false);
    };

    const handleMouseUp = () => {
        setIsDragging(false);
    };

    const handleMouseMove = (e: React.MouseEvent) => {
        if (!isDragging || !scrollContainerRef.current) return;
        e.preventDefault();
        const x = e.pageX - scrollContainerRef.current.offsetLeft;
        const walk = (x - startX) * 2; // Scroll-fast
        scrollContainerRef.current.scrollLeft = scrollLeft - walk;
    };

    const handleSchedule = async () => {
        if (!user || !selectedDate) return;

        try {
            const scheduledDate = new Date(selectedDate);
            scheduledDate.setHours(parseInt(hour), parseInt(minute));

            const plannedWorkout = {
                date: scheduledDate.toISOString(),
                workoutName: workout.name,
                exercises: workout.exerciseSeries.map((series) => ({
                    name: series.exercise.name,
                    sets: series.sets.length.toString(),
                    reps: series.sets.map((s) => s.reps).join(','),
                })),
                ownerId: user.uid,
                workoutId: workout.id,
            };

            await createDoc('plannedWorkouts', plannedWorkout);

            toast({
                title: t('Sukces'),
                description: t('Trening został zaplanowany'),
            });
            onOpenChange(false);
        } catch (error) {
            console.error('Error scheduling workout:', error);
            toast({
                title: t('Błąd'),
                description: t('Nie udało się zaplanować treningu'),
                variant: 'destructive',
            });
        }
    };

    const handleMonthChange = (increment: number) => {
        const newDate = new Date(currentMonthDate);
        newDate.setMonth(newDate.getMonth() + increment);
        setCurrentMonthDate(newDate);
    };

    // Helper to format day name (e.g., "PON")
    const formatDayName = (date: Date) => {
        const dayName = formatDate(date, 'EEE');
        return dayName.toUpperCase().replace('.', '');
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="gap-0 overflow-hidden p-0">
                <div className="p-5 pb-0">
                    <DialogHeader>
                        <DialogTitle>{t('Zaplanuj trening')}</DialogTitle>
                        <DialogDescription>
                            {t('Wybierz czas, aby zaplanować trening')}
                        </DialogDescription>
                    </DialogHeader>

                    {/* Month Navigation */}
                    <PeriodNav
                        className="mb-3 mt-4"
                        onPrevious={() => handleMonthChange(-1)}
                        onNext={() => handleMonthChange(1)}
                        previousLabel={t('Poprzedni miesiąc')}
                        nextLabel={t('Następny miesiąc')}
                    >
                        {formatDate(currentMonthDate, 'LLLL')}
                    </PeriodNav>
                </div>

                {/* Horizontal Date Picker */}
                <div
                    ref={scrollContainerRef}
                    className={cn(
                        "flex overflow-x-auto pb-4 px-5 gap-2 scrollbar-hide snap-x cursor-grab active:cursor-grabbing",
                        isDragging && "snap-none" // Disable snap while dragging for smoothness
                    )}
                    style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
                    onMouseDown={handleMouseDown}
                    onMouseLeave={handleMouseLeave}
                    onMouseUp={handleMouseUp}
                    onMouseMove={handleMouseMove}
                >
                    {daysInMonth.map((date) => {
                        const isSelected = isSameDay(date, selectedDate);
                        return (
                            <button
                                key={date.toISOString()}
                                onClick={() => setSelectedDate(date)}
                                type="button"
                                aria-pressed={isSelected}
                                className={cn(
                                    'press-card flex h-20 min-w-16 snap-start flex-col items-center justify-center gap-1 rounded-xl',
                                    isSelected ? 'bg-foreground text-background' : 'bg-secondary text-muted-foreground'
                                )}
                            >
                                <span className="num text-[1.625rem]">{format(date, 'd')}</span>
                                <span className="text-xs font-semibold">{formatDayName(date)}</span>
                            </button>
                        );
                    })}
                </div>

                {/* Time Picker */}
                <div className="flex items-center justify-center gap-3 px-5 py-2">
                    <div className="relative">
                        <Input
                            type="text"
                            inputMode="numeric"
                            value={hour}
                            onChange={(e) => {
                                let val = e.target.value.replace(/\D/g, '');
                                if (val.length > 2) val = val.slice(0, 2);
                                if (parseInt(val) > 23) val = '23';
                                setHour(val);
                            }}
                            onBlur={() => setHour(hour.padStart(2, '0'))}
                            className="num h-16 w-24 text-center text-[2rem]"
                        />
                    </div>
                    <span className="num text-[2rem] text-muted-foreground">:</span>
                    <div className="relative">
                        <Input
                            type="text"
                            inputMode="numeric"
                            value={minute}
                            onChange={(e) => {
                                let val = e.target.value.replace(/\D/g, '');
                                if (val.length > 2) val = val.slice(0, 2);
                                if (parseInt(val) > 59) val = '59';
                                setMinute(val);
                            }}
                            onBlur={() => setMinute(minute.padStart(2, '0'))}
                            className="num h-16 w-24 text-center text-[2rem]"
                        />
                    </div>
                </div>

                <div className="p-5 pt-3">
                    <Button
                        onClick={handleSchedule}
                        disabled={!selectedDate || isLoading}
                        className="w-full"
                    >
                        {isLoading ? t('Planowanie...') : t('Zaplanuj trening')}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
