import type { ReactNode } from 'react';
import { Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { WorkoutExercisesPreview } from '@/components/workout/TemplateCards';
import type { ExerciseSeries } from '@/lib/types';
import { cn } from '@/lib/utils';

/** "Co mnie czeka": exercises at a glance in a sheet, with the start button under the thumb. */
export function WorkoutPreviewSheet({ trigger, title, description, exerciseSeries, actionLabel, onAction, secondaryAction }: {
  trigger: ReactNode;
  title: string;
  description: string;
  exerciseSeries: ExerciseSeries[] | undefined;
  actionLabel: string;
  onAction: () => void;
  /** Dodatkowy przycisk nad głównym, np. „Oznacz jako wykonany”. */
  secondaryAction?: { label: string; icon?: ReactNode; onClick: () => void };
}) {
  return (
    <Sheet>
      <SheetTrigger asChild>{trigger}</SheetTrigger>
      <SheetContent side="bottom" className="template-preview-sheet flex flex-col">
        <SheetHeader>
          <SheetTitle className="font-display text-[2rem] font-bold uppercase leading-none">{title}</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
        <div className="no-scrollbar mt-2 min-h-0 flex-1 overflow-y-auto">
          <WorkoutExercisesPreview exerciseSeries={exerciseSeries} />
        </div>
        {secondaryAction && (
          <SheetClose asChild>
            <Button onClick={secondaryAction.onClick} size="lg" variant="secondary" className="mt-3 w-full shrink-0">
              {secondaryAction.icon} {secondaryAction.label}
            </Button>
          </SheetClose>
        )}
        <SheetClose asChild>
          <Button onClick={onAction} size="lg" className={cn('w-full shrink-0', secondaryAction ? 'mt-2' : 'mt-3')}>
            <Play className="fill-current" /> {actionLabel}
          </Button>
        </SheetClose>
      </SheetContent>
    </Sheet>
  );
}
