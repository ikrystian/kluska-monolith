'use client';

import { useMemo } from 'react';
import { WorkoutLog } from '@/lib/types';
import { useCollection } from '@/lib/db-hooks';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { NoData } from '@/components/ui/states';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { ProgressDialogProps } from './types';
import { formatDate, t, formatNumber } from '@/i18n';
import { Skeleton } from '@/components/ui/skeleton';
import { GRID, X_AXIS, Y_AXIS, MARGIN, LINE_CURSOR } from '@/components/ui/chart-axes';
import { ChartContainer } from '@/components/ui/chart';
import { ChartTooltipBox } from '@/components/ui/chart-tooltip';

export function ProgressDialog({
  exercise,
  userId,
  open,
  onOpenChange,
}: ProgressDialogProps) {
  // Only while the dialog is open: it reads the whole training history, and
  // the dialog is mounted (closed) next to every exercise list.
  const { data: logs, isLoading } = useCollection<WorkoutLog>(
    userId && open ? 'workoutLogs' : null,
    userId && open ? { athleteId: userId, status: 'completed' } : undefined
  );

  const chartData = useMemo(() => {
    if (!logs || !exercise) {
      return [];
    }

    // Filter logs that contain this exercise
    const relevantLogs = logs.filter(log => {
      if (!log.exercises || !Array.isArray(log.exercises)) {
        return false;
      }

      return log.exercises.some(ex => {
        // Check multiple possible ID locations for compatibility
        const exId = ex.exercise?.id || ex.exerciseId;
        return exId === exercise.id;
      });
    });

    const data = relevantLogs
      .map(log => {
        // Find the exercise in this log
        const exLog = log.exercises.find(ex => {
          const exId = ex.exercise?.id || ex.exerciseId;
          return exId === exercise.id;
        });

        if (!exLog || !exLog.sets || !Array.isArray(exLog.sets)) {
          return null;
        }

        // Calculate max value based on exercise type
        let value = 0;
        const sets = exLog.sets;

        if (exercise.type === 'weight' || !exercise.type) {
          // For weight exercises, find max weight
          const weights = sets.map(s => s.weight || 0).filter(w => w > 0);
          value = weights.length > 0 ? Math.max(...weights) : 0;
        } else if (exercise.type === 'reps') {
          // For rep-based exercises, find max reps
          const reps = sets.map(s => s.reps || 0).filter(r => r > 0);
          value = reps.length > 0 ? Math.max(...reps) : 0;
        } else if (exercise.type === 'duration') {
          // For duration exercises, find max duration
          const durations = sets.map(s => s.duration || 0).filter(d => d > 0);
          value = durations.length > 0 ? Math.max(...durations) : 0;
        }

        if (value === 0) {
          return null;
        }

        return {
          rawDate: new Date(log.endTime as unknown as string),
          date: formatDate(new Date(log.endTime as unknown as string), 'd MMM'),
          value: value
        };
      })
      .filter((item): item is { rawDate: Date; date: string; value: number } => item !== null)
      .sort((a, b) => a.rawDate.getTime() - b.rawDate.getTime());

    return data;
  }, [logs, exercise]);

  if (!exercise) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="z-[70]">
        <DialogHeader>
          <DialogTitle>{t('Postęp: {name}', { name: exercise.name })}</DialogTitle>
          <DialogDescription>
            {t('Twoje najlepsze wyniki w czasie.')}
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <Skeleton className="h-[300px] w-full rounded-md" />
        ) : chartData.length < 2 ? (
          <NoData
            className="h-[300px]"
            title={t('Za mało danych, aby wyświetlić wykres.')}
            hint={
              chartData.length === 0
                ? t('Nie znaleziono żadnych ukończonych treningów z tym ćwiczeniem.')
                : t('Znaleziono 1 trening. Dodaj jeszcze jeden, aby zobaczyć wykres.')
            }
          />
        ) : (
          <ChartContainer config={{ value: { label: t('Wynik'), color: 'hsl(var(--chart-1))' } }} className="aspect-auto h-[300px] w-full">
              <LineChart data={chartData} margin={MARGIN}>
                <CartesianGrid {...GRID} />
                <XAxis {...X_AXIS} dataKey="date" />
                <YAxis {...Y_AXIS} />
                <Tooltip
                  cursor={LINE_CURSOR}
                  content={({ active, payload }) => {
                    const point = payload?.[0]?.payload as { rawDate: Date; value: number } | undefined;
                    if (!active || !point) return null;
                    return (
                      <ChartTooltipBox>
                        <p className="font-semibold first-letter:uppercase">{formatDate(point.rawDate, 'EEEE, d MMMM')}</p>
                        <p className="mt-0.5 tabular-nums text-muted-foreground">
                          {formatNumber(point.value)} {exercise.type === 'duration' ? 's' : exercise.type === 'reps' ? t('powt.') : 'kg'}
                        </p>
                      </ChartTooltipBox>
                    );
                  }}
                />
                <Line type="monotone" dataKey="value" stroke="var(--color-value)" strokeWidth={2.5} dot={chartData.length <= 24} activeDot={{ r: 5 }} />
              </LineChart>
          </ChartContainer>
        )}
      </DialogContent>
    </Dialog>
  );
}
