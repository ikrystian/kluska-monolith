import { isValidObjectId } from 'mongoose';
import { WorkoutLog } from '@/models/WorkoutLog';
import { WorkoutPlan } from '@/models/WorkoutPlan';

export interface ArchivedPlanSummary {
  archived: boolean;
  planId?: string;
  planName?: string;
}

/**
 * Checks whether a completed workout log finishes the athlete's active public plan copy.
 * When every training day in the plan has a completed log, archives the plan automatically.
 * Trainer-assigned copies (`assignedFromTrainerId`) are only archived manually by the athlete.
 */
export async function maybeArchiveCompletedPublicPlan(log: {
  athleteId?: unknown;
  status?: unknown;
  planDay?: { planId?: unknown; stage?: number; week?: number; day?: number } | null;
}): Promise<ArchivedPlanSummary> {
  if (log.status !== 'completed' || !log.athleteId || !log.planDay?.planId) {
    return { archived: false };
  }

  const athleteId = String(log.athleteId);
  const planId = String(log.planDay.planId);
  if (!isValidObjectId(planId)) return { archived: false };

  try {
    const plan = (await WorkoutPlan.findOne({
      _id: planId,
      trainerId: athleteId,
      isActive: true,
      sourcePlanId: { $exists: true, $ne: null },
      $or: [{ assignedFromTrainerId: { $exists: false } }, { assignedFromTrainerId: null }],
    })
      .select('name stages')
      .lean()
      .exec()) as { name?: string; stages?: { weeks?: { days?: unknown[] }[] }[] } | null;

    if (!plan) return { archived: false };

    const requiredKeys: string[] = [];
    (plan.stages ?? []).forEach((stage, stageIndex) => {
      (stage.weeks ?? []).forEach((week, weekIndex) => {
        (week.days ?? []).forEach((day, dayIndex) => {
          if (typeof day === 'object' && day !== null) {
            requiredKeys.push(`${stageIndex}-${weekIndex}-${dayIndex}`);
          }
        });
      });
    });

    if (requiredKeys.length === 0) return { archived: false };

    const completedLogs = (await WorkoutLog.find({
      athleteId,
      status: 'completed',
      'planDay.planId': planId,
    })
      .select('planDay')
      .lean()
      .exec()) as { planDay?: { stage?: number; week?: number; day?: number } }[];

    const doneKeys = new Set(
      completedLogs
        .filter((item) => item.planDay !== undefined)
        .map((item) => `${item.planDay!.stage}-${item.planDay!.week}-${item.planDay!.day}`)
    );

    if (!requiredKeys.every((key) => doneKeys.has(key))) {
      return { archived: false };
    }

    await WorkoutPlan.updateOne(
      { _id: planId, isActive: true },
      { $set: { isActive: false, completedAt: new Date() } }
    ).exec();

    return { archived: true, planId, planName: plan.name };
  } catch (error) {
    console.error('Failed to auto-archive completed public plan:', error);
    return { archived: false };
  }
}
