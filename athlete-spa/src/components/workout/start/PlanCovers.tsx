import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { ArrowRight, CalendarDays } from '@/components/icons';
import { PlanCover, PlanImageThumb } from '@/components/workout/PlanImage';
import { levelLabel } from '@/components/workouts/workout-format';
import { type TrainingPlan } from '@/lib/types';
import { cn } from '@/lib/utils';
import { IconTile } from '@/components/ui/icon-tile';

type PosterPlan = Pick<TrainingPlan, 'name' | 'description' | 'imageUrl' | 'level'>;

/** The picture of a plan with its name over it; shared by every poster of a plan. */
function PlanPosterText({ plan, label, children }: { plan: PosterPlan; label?: string; children?: ReactNode }) {
  const kicker = [label, plan.level ? levelLabel(plan.level) : null].filter(Boolean).join(' · ');
  return (
    <>
      <PlanCover imageUrl={plan.imageUrl} planName={plan.name} />
      <span className="relative block">
        {kicker && <span className="eyebrow block !text-foreground">{kicker}</span>}
        <span className="font-poster line-clamp-3 break-words pt-[0.15em] text-[2.75rem]">{plan.name}</span>
        {plan.description && <span className="mt-2 line-clamp-2 text-sm leading-snug text-foreground/85">{plan.description}</span>}
        {children}
      </span>
    </>
  );
}

/** Top of an opened plan: the same poster as on its card, without being a button. */
export function PlanPoster({ plan, label, children }: { plan: PosterPlan; label?: string; children?: ReactNode }) {
  return (
    <div className="on-photo relative isolate flex min-h-64 flex-col justify-end overflow-hidden bg-neutral-900 p-5">
      <PlanPosterText plan={plan} label={label}>{children}</PlanPosterText>
    </div>
  );
}

/** A plan in a row of a list. */
export function PlanThumb({ plan }: { plan: Pick<TrainingPlan, 'imageUrl'> }) {
  return <PlanImageThumb imageUrl={plan.imageUrl} fallback={<IconTile icon={CalendarDays} color="hsl(var(--primary))" size="md" />} />;
}

/** A plan as a poster: its picture fills the card, the name and facts lie on it. The whole card opens the plan. */
export const PlanCoverCard = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { plan: TrainingPlan; facts: string; action: string }
>(({ plan, facts, action, className, ...props }, ref) => {
  return (
    <button
      ref={ref}
      type="button"
      className={cn('on-photo press-card relative isolate flex aspect-[4/5] w-full flex-col justify-end overflow-hidden rounded-2xl bg-neutral-900 p-5 text-left', className)}
      {...props}
    >
      <PlanPosterText plan={plan}>
        <span className="mt-4 flex items-center justify-between gap-3 border-t border-white/25 pt-3">
          <span className="min-w-0 truncate text-[13px] font-semibold">{facts}</span>
          <span className="flex shrink-0 items-center gap-1 text-[13px] font-semibold">
            {action} <ArrowRight className="h-4 w-4" />
          </span>
        </span>
      </PlanPosterText>
    </button>
  );
});
PlanCoverCard.displayName = 'PlanCoverCard';

/**
 * Covers side by side, edge to edge; the next one peeks in so it is clear there
 * is more. A single plan takes the full width. `end` is the last, narrow slide.
 */
export function PlanCarousel({ plans, renderPlan, end }: { plans: TrainingPlan[]; renderPlan: (plan: TrainingPlan) => ReactNode; end?: ReactNode }) {
  return (
    <ul className="stagger-rise no-scrollbar -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4">
      {plans.map(plan => (
        <li key={plan.id} className={cn('shrink-0 snap-start', plans.length > 1 || end ? 'w-[86%]' : 'w-full')}>
          {renderPlan(plan)}
        </li>
      ))}
      {end && <li className="flex w-[40%] shrink-0 snap-end">{end}</li>}
    </ul>
  );
}
