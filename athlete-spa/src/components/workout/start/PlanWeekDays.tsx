import { CheckCircle2, Play, RotateCcw } from 'lucide-react';
import { RowChevron } from '@/components/ui/pill';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { exercisesLabel } from '@/lib/plural';
import { planDayKey } from '@/lib/public-plan';
import type { DayPlan, PlanDayRef, TrainingPlan, Workout } from '@/lib/types';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';
import { WorkoutPreviewSheet } from './WorkoutPreviewSheet';

/**
 * Czy plan jest challenge. Plany zapisane przed zmianą mają flagę na dniach zamiast na planie —
 * wtedy też uznajemy je za challenge, dopóki trener ich nie zapisze ponownie.
 */
export function isChallengePlan(plan: TrainingPlan) {
  return plan.isChallenge ?? !!plan.stages?.some(stage =>
    stage.weeks?.some(week => week.days?.some(day => typeof day === 'object' && !!day?.isChallenge))
  );
}

/** Ile treningów planu (challenge = wszystkie dni treningowe) sportowiec już wykonał. */
export function challengeProgress(plan: TrainingPlan, completedDays?: Set<string>) {
  let total = 0;
  let done = 0;
  if (!isChallengePlan(plan)) return { total, done };
  plan.stages?.forEach((stage, s) => stage.weeks?.forEach((week, w) => week.days?.forEach((day, d) => {
    if (typeof day === 'object' && day) {
      total += 1;
      if (completedDays?.has(planDayKey(s, w, d))) done += 1;
    }
  })));
  return { total, done };
}

/** Sposób oznaczania dni planu: szybkie oznaczenie i jego cofnięcie (tylko w aktywnym planie). */
export interface PlanDayActions {
  onStartWorkout: (workout: Workout, planDay: PlanDayRef) => void;
  /** Dni planu już wykonane przez sportowca (`planDayKey`). */
  completedDays?: Set<string>;
  /** Pokazuje ✓ przy wykonanych dniach także poza challenge. */
  trackProgress?: boolean;
  onQuickComplete?: (workout: Workout, planDay: PlanDayRef) => void;
  /** Dni oznaczone bez sesji, które można cofnąć (`planDayKey`). */
  quickDays?: Set<string>;
  onUndoQuick?: (planDay: PlanDayRef) => void;
  /** Wyróżniony dzień — najbliższy trening do zrobienia (`planDayKey`). */
  highlightDay?: string;
  /** Nazwy dni tygodnia zamiast „Dzień N”. */
  weekdayLabels?: string[];
}

/** Dni jednego tygodnia planu; dzień treningowy otwiera podgląd z przyciskiem startu. */
export function PlanWeekDays({ plan, stageIndex, weekIndex, days, onStartWorkout, completedDays, trackProgress, onQuickComplete, quickDays, onUndoQuick, highlightDay, weekdayLabels }: PlanDayActions & {
  plan: TrainingPlan;
  stageIndex: number;
  weekIndex: number;
  days: DayPlan[] | undefined;
}) {
  const planIsChallenge = isChallengePlan(plan);
  const dayLabel = (dayIndex: number) => weekdayLabels?.[dayIndex] ?? t('Dzień {number}', { number: dayIndex + 1 });
  return (
    <div className="divide-y divide-border/50 overflow-hidden rounded-xl bg-secondary/50">
      {days?.map((day, dayIndex) => {
        if (day === 'Rest Day') {
          return (
            <div key={dayIndex} className="flex justify-between px-3 py-2.5 text-sm text-muted-foreground">
              <span>{dayLabel(dayIndex)}</span>
              <span>{t('Odpoczynek')}</span>
            </div>
          );
        }
        // It's a Workout object
        const planDay: PlanDayRef = { planId: plan.id, stage: stageIndex, week: weekIndex, day: dayIndex };
        const key = planDayKey(stageIndex, weekIndex, dayIndex);
        const challenge = planIsChallenge;
        const done = (challenge || !!trackProgress) && !!completedDays?.has(key);
        const highlighted = !done && highlightDay === key;
        const exercises = exercisesLabel(day.exerciseSeries?.length || 0);
        const secondaryAction = done
          ? (onUndoQuick && quickDays?.has(key)
            ? { label: t('Cofnij oznaczenie'), icon: <RotateCcw />, onClick: () => onUndoQuick(planDay) }
            : undefined)
          : (onQuickComplete
            ? { label: t('Oznacz jako wykonany'), icon: <CheckCircle2 />, onClick: () => onQuickComplete(day, planDay) }
            : undefined);
        return (
          <WorkoutPreviewSheet
            key={dayIndex}
            title={day.name}
            description={challenge
              ? t('{day} · {exercises} · Challenge', { day: dayLabel(dayIndex), exercises })
              : t('{day} · {exercises}', { day: dayLabel(dayIndex), exercises })}
            exerciseSeries={day.exerciseSeries}
            actionLabel={done ? t('Zrób ponownie') : t('Rozpocznij')}
            onAction={() => onStartWorkout(day, planDay)}
            secondaryAction={secondaryAction}
            trigger={
              <button
                type="button"
                className={cn(
                  'row-tap flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left',
                  challenge && 'bg-primary/10',
                  highlighted && 'bg-primary/10 ring-1 ring-inset ring-primary',
                  done && 'bg-primary/20'
                )}
              >
                <span className="min-w-0">
                  <span className="flex items-center gap-2">
                    <span className="block truncate text-sm font-semibold">{t('{day}: {name}', { day: dayLabel(dayIndex), name: day.name })}</span>
                    {challenge && (
                      <span className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary-foreground">
                        {t('Challenge')}
                      </span>
                    )}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {done ? t('Wykonany') : highlighted ? t('Następny trening · {exercises}', { exercises }) : exercises}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  {done
                    ? <CheckCircle2 className="h-5 w-5 text-primary" />
                    : <Play className="h-4 w-4 text-primary" />}
                  <RowChevron />
                </span>
              </button>
            }
          />
        );
      })}
    </div>
  );
}

/** Etapy (domyślnie rozwinięte) → tygodnie → dni planu; dzień można od razu rozpocząć. Challenge jest wyróżniony, a wykonany oznaczony. */
export function PlanStagesAccordion({ plan, ...actions }: PlanDayActions & {
  plan: TrainingPlan;
}) {
  return (
    <Accordion type="multiple" defaultValue={plan.stages?.map((_, index) => `stage-${index}`)} className="w-full">
      {plan.stages?.map((stage, stageIndex) => (
        <AccordionItem value={`stage-${stageIndex}`} key={stageIndex}>
          <AccordionTrigger>{stage.name}</AccordionTrigger>
          <AccordionContent>
            <div className="space-y-4">
              {stage.weeks?.map((week, weekIndex) => (
                <div key={weekIndex}>
                  <h4 className="eyebrow mb-1.5">{t('Tydzień {number}', { number: weekIndex + 1 })}</h4>
                  <PlanWeekDays plan={plan} stageIndex={stageIndex} weekIndex={weekIndex} days={week.days} {...actions} />
                </div>
              ))}
            </div>
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}
