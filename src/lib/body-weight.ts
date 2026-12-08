import { BodyMeasurement } from '@/models/BodyMeasurement';
import { User } from '@/models/User';

/**
 * The weight on the profile follows the latest body measurement: whatever the
 * athlete logged last wins over the figure typed in at onboarding. With no
 * measurements left the profile keeps its last value.
 */
export async function syncProfileWeight(ownerId: string): Promise<void> {
  const latest = await BodyMeasurement.findOne({ ownerId }).sort({ date: -1 }).select('weight').lean<{ weight?: number }>();
  if (latest?.weight && latest.weight > 0) {
    await User.updateOne({ _id: ownerId }, { $set: { weight: latest.weight } });
  }
}
