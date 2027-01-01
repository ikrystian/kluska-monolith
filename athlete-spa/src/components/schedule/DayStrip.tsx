'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    addMonths,
    subMonths,
    startOfMonth,
    endOfMonth,
    eachDayOfInterval,
    format,
    isSameDay,
    isToday,
    parseISO,
} from 'date-fns';
import { Button } from '@/components/ui/button';
import { formatDate, t } from '@/i18n';
import type { CalendarEvent } from './FullCalendarWrapper';
import { DayTile } from '@/components/ui/day-tile';
import { weekdayLabel } from '@/lib/weekdays';

interface DayStripProps {
    events: CalendarEvent[];
    selectedDate: Date;
    onDateSelect: (date: Date) => void;
    monthsBack?: number;
    monthsForward?: number;
    className?: string;
}

const MAX_DOTS = 3;

export function DayStrip({
    events,
    selectedDate,
    onDateSelect,
    monthsBack = 3,
    monthsForward = 12,
    className,
}: DayStripProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const rafRef = useRef<number>(0);

    const days = useMemo(() => {
        const today = new Date();
        return eachDayOfInterval({
            start: startOfMonth(subMonths(today, monthsBack)),
            end: endOfMonth(addMonths(today, monthsForward)),
        });
    }, [monthsBack, monthsForward]);

    const [visibleMonth, setVisibleMonth] = useState<Date>(selectedDate);

    // Kolory kropek wydarzeń pogrupowane po dniu (yyyy-MM-dd)
    const dotsByDay = useMemo(() => {
        const map = new Map<string, { fill: string; border: string }[]>();
        events.forEach(event => {
            const key = format(new Date(event.start), 'yyyy-MM-dd');
            const dots = map.get(key) ?? [];
            if (dots.length < MAX_DOTS) {
                const fill = event.backgroundColor ?? 'hsl(var(--primary))';
                dots.push({ fill, border: event.borderColor ?? fill });
            }
            map.set(key, dots);
        });
        return map;
    }, [events]);

    const centerOnDate = useCallback((date: Date, behavior: ScrollBehavior = 'auto') => {
        const container = containerRef.current;
        if (!container) return;
        const cell = container.querySelector<HTMLElement>(
            `[data-date="${format(date, 'yyyy-MM-dd')}"]`
        );
        if (!cell) return;
        container.scrollTo({
            left: cell.offsetLeft - (container.clientWidth - cell.offsetWidth) / 2,
            behavior,
        });
    }, []);

    const mountedRef = useRef(false);

    // Wyśrodkuj wybrany dzień przy pierwszym renderze i po zewnętrznej zmianie daty
    useEffect(() => {
        centerOnDate(selectedDate, mountedRef.current ? 'smooth' : 'auto');
        setVisibleMonth(selectedDate);
        mountedRef.current = true;
    }, [selectedDate, centerOnDate]);

    // Aktualizuj etykietę miesiąca na podstawie dnia znajdującego się na środku widoku
    const handleScroll = useCallback(() => {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = requestAnimationFrame(() => {
            const container = containerRef.current;
            if (!container) return;
            const center = container.scrollLeft + container.clientWidth / 2;
            const cells = container.querySelectorAll<HTMLElement>('[data-date]');
            for (const cell of cells) {
                if (cell.offsetLeft + cell.offsetWidth >= center) {
                    setVisibleMonth(parseISO(cell.dataset.date!));
                    break;
                }
            }
        });
    }, []);

    useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

    const handleTodayClick = () => {
        const today = new Date();
        onDateSelect(today);
        centerOnDate(today, 'smooth');
    };

    return (
        <div className={className}>
            <div className="mb-3 flex items-center justify-between px-1">
                <p className="text-[15px] font-semibold first-letter:uppercase">
                    {formatDate(visibleMonth, 'LLLL yyyy')}
                </p>
                <Button size="sm" variant="secondary" className="px-3" onClick={handleTodayClick}>
                    {t('Dziś')}
                </Button>
            </div>
            <div
                ref={containerRef}
                onScroll={handleScroll}
                className="no-scrollbar flex snap-x gap-1 overflow-x-auto"
            >
                {days.map(day => {
                    const key = format(day, 'yyyy-MM-dd');
                    const isSelected = isSameDay(day, selectedDate);
                    const dots = dotsByDay.get(key) ?? [];
                    const isFirstOfMonth = day.getDate() === 1;

                    return (
                        <div key={key} className="flex shrink-0 items-stretch gap-1">
                            {isFirstOfMonth && (
                                <div className="flex items-center">
                                    <span className="[writing-mode:vertical-rl] rotate-180 text-xs font-semibold text-muted-foreground">
                                        {formatDate(day, 'LLL')}
                                    </span>
                                </div>
                            )}
                            <DayTile
                                data-date={key}
                                aria-pressed={isSelected}
                                selected={isSelected}
                                onClick={() => onDateSelect(day)}
                                className="min-w-12 snap-center"
                                label={isToday(day) ? t('dziś') : weekdayLabel(day)}
                                value={format(day, 'd')}
                                hint={<>
                                    {dots.map(({ fill, border }, i) => (
                                        <span
                                            key={i}
                                            className="h-1.5 w-1.5 rounded-full border-[1.5px]"
                                            style={{
                                                backgroundColor: isSelected && fill !== 'transparent' ? 'currentColor' : fill,
                                                borderColor: isSelected ? 'currentColor' : border,
                                            }}
                                        />
                                    ))}</>}
                            />
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
