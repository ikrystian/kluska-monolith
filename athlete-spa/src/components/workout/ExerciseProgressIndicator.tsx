'use client';

import { differenceInCalendarDays } from 'date-fns';
import { t, plural } from '@/i18n';

export interface ExerciseHistoryBadgeProps {
    lastWorkoutDate: Date;
    lastWorkoutName?: string;
}

/**
 * Badge showing when this exercise was last performed
 */
export function ExerciseHistoryBadge({ lastWorkoutDate, lastWorkoutName }: ExerciseHistoryBadgeProps) {
    const daysAgo = differenceInCalendarDays(new Date(), lastWorkoutDate);

    let text: string;
    if (daysAgo === 0) {
        text = t('Ostatnio dziś');
    } else if (daysAgo === 1) {
        text = t('Ostatnio wczoraj');
    } else if (daysAgo < 7) {
        text = t('Ostatnio {ago}', { ago: plural(daysAgo, 'dzień temu', 'dni temu', 'dni temu') });
    } else if (daysAgo < 30) {
        const weeks = Math.floor(daysAgo / 7);
        text = t('Ostatnio {ago}', { ago: plural(weeks, 'tydzień temu', 'tygodnie temu', 'tygodni temu') });
    } else {
        const months = Math.floor(daysAgo / 30);
        text = t('Ostatnio {ago}', { ago: plural(months, 'miesiąc temu', 'miesiące temu', 'miesięcy temu') });
    }

    return (
        <span>{text}</span>
    );
}
