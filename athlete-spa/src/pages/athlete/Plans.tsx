import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { EmptyState } from '@/components/ui/section';
import { Skeleton } from '@/components/ui/skeleton';
import { LoadError } from '@/components/ui/states';
import { StartPublicPlanSheet } from '@/components/workout/PublicPlans';
import { PlanBento } from '@/components/workout/start/PlanBento';
import { useCollection, useUser } from '@/lib/db-hooks';
import { photos } from '@/lib/photos';
import { findActivePublicPlan } from '@/lib/public-plan';
import type { TrainingPlan } from '@/lib/types';
import { t } from '@/i18n';

/** Every public plan, whether or not the athlete already runs one. */
export default function PlansPage() {
  const { user } = useUser();
  const navigate = useNavigate();
  const [selected, setSelected] = useState<TrainingPlan | null>(null);

  const publicPlans = useCollection<TrainingPlan>(user?.uid ? 'workoutPlans' : null, { isPublic: true });
  // Only one plan can run at a time, so the sheet has to know about the current one.
  const copies = useCollection<TrainingPlan>(
    user?.uid ? 'workoutPlans' : null,
    { trainerId: user?.uid, sourcePlanId: { $exists: true } }
  );
  const activePlan = useMemo(() => findActivePublicPlan(copies.data), [copies.data]);

  const plans = publicPlans.data;
  const failed = (publicPlans.error && !plans) || (copies.error && !copies.data);

  return (
    <div className="page">
      {failed ? (
        <LoadError onRetry={() => { publicPlans.refetch(); copies.refetch(); }} />
      ) : !plans || !copies.data ? (
        <div className="grid auto-rows-[9.5rem] grid-cols-2 gap-2.5">
          <Skeleton className="col-span-2 row-span-2 rounded-2xl" />
          <Skeleton className="row-span-2 rounded-2xl" />
          <Skeleton className="rounded-2xl" />
          <Skeleton className="rounded-2xl" />
        </div>
      ) : plans.length === 0 ? (
        <EmptyState photo={photos.gymBench} title={t('Plany')} description={t('Nie ma jeszcze planów publicznych.')} />
      ) : (
        <div data-tour="plans-list">
          <PlanBento plans={plans} onSelect={setSelected} shine />
        </div>
      )}

      <StartPublicPlanSheet
        plan={selected}
        activePlan={activePlan}
        open={!!selected}
        onOpenChange={open => { if (!open) setSelected(null); }}
        onStarted={() => navigate('/athlete/workout-plans')}
        playGifOnce
      />
    </div>
  );
}
