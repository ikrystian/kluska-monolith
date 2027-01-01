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
import { Label } from '@/components/ui/label';
import { DayTile } from '@/components/ui/day-tile';
import { weekdayLabel } from '@/lib/weekdays';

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

            toast({ title: t('Trening został zaplanowany'), variant: 'success' });
            onOpenChange(false);
        } catch (error) {
            console.error('Error scheduling workout:', error);
            toast({ title: t('Nie udało się zaplanować treningu'), variant: 'destructive' });
        }
    };

    const handleMonthChange = (increment: number) => {
        const newDate = new Date(currentMonthDate);
        newDate.setMonth(newDate.getMonth() + increment);
        setCurrentMonthDate(newDate);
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
                        "flex overflow-x-auto pb-4 px-5 gap-2 scrollbar-hide snap-x scroll-px-5 cursor-grab active:cursor-grabbing",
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
                            <DayTile
                                key={date.toISOString()}
                                aria-pressed={isSelected}
                                selected={isSelected}
                                onClick={() => setSelectedDate(date)}
                                label={weekdayLabel(date)}
                                value={format(date, 'd')}
                            />
                        );
                    })}
                </div>

                <div className="px-5">
                    <Label htmlFor="schedule-time" className="mb-2 block">{t('Godzina')}</Label>
                    <Input
                        id="schedule-time"
                        type="time"
                        value={`${hour}:${minute}`}
                        onChange={event => {
                            const [h, m] = event.target.value.split(':');
                            if (!h || !m) return;
                            setHour(h);
                            setMinute(m);
                        }}
                    />
                </div>

                <div className="p-5 pt-3">
                    <Button
                        onClick={handleSchedule}
                        disabled={!selectedDate}
                        loading={isLoading}
                        className="w-full"
                    >
                        {t('Zaplanuj trening')}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
