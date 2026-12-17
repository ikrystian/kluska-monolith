import type { PlannedWorkout, WorkoutLog } from '@/lib/types';
import { t } from '@/i18n';
import type { TrainingSessionData } from './SessionDetailsDialog';

export interface AgendaRun {
    id: string;
    date: Date;
    title: string;
    distanceKm: number;
    durationMin: number;
    avgPace: number;
    isClickable: boolean;
    href: string;
}

export interface AgendaRide {
    id: string;
    date: Date;
    title: string;
    durationMin: number;
    distanceKm?: number;
    /** km/h */
    avgSpeed?: number;
    avgPower?: number;
    href: string;
}

/** One entry of the day agenda; `kind` decides colour, card content and the detail sheet. */
export type AgendaEvent =
    | { kind: 'trainer'; id: string; date: Date; session: TrainingSessionData }
    | { kind: 'completed'; id: string; date: Date; log: WorkoutLog }
    | { kind: 'planned'; id: string; date: Date; plan: PlannedWorkout }
    | { kind: 'run'; id: string; date: Date; run: AgendaRun }
    | { kind: 'ride'; id: string; date: Date; ride: AgendaRide };

export const KIND_COLOR: Record<AgendaEvent['kind'], string> = {
    trainer: 'hsl(var(--social))',
    completed: 'hsl(var(--volt))',
    planned: 'hsl(var(--primary))',
    run: 'hsl(var(--run))',
    ride: 'hsl(var(--ride))',
};

export const KIND_LABEL: Record<AgendaEvent['kind'], string> = {
    trainer: t('Z trenerem'),
    completed: t('Ukończony'),
    planned: t('Zaplanowany'),
    run: t('Bieg'),
    ride: t('Rower'),
};

export const formatRunPace = (pace: number) => {
    if (!pace || !Number.isFinite(pace)) return `0'00"/km`;
    const paceMinutes = Math.floor(pace);
    const paceSeconds = Math.round((pace - paceMinutes) * 60);
    return `${paceMinutes}'${paceSeconds.toString().padStart(2, '0')}"/km`;
};
