import { connectToDatabase } from '@/lib/mongodb';
import { deleteHealthData } from '@/lib/health/delete';
import { healthLogError } from '@/lib/health/log';
import { deleteAttachments } from '@/lib/chat-attachments';
import { collectUserFiles, deleteUserFiles } from '@/lib/user-files';
import { User } from '@/models/User';
import { Article } from '@/models/Article';
import { Friendship } from '@/models/Friendship';
import { Pet } from '@/models/Pet';
import { PetProfile } from '@/models/PetProfile';
import { PushSubscription } from '@/models/PushSubscription';
import { SocialStatus } from '@/models/SocialStatus';
import { TrainerReview } from '@/models/TrainerReview';
import { Achievement } from '@/models/Achievement';
import { BodyMeasurement } from '@/models/BodyMeasurement';
import { Challenge } from '@/models/Challenge';
import { Conversation } from '@/models/Conversation';
import CustomProduct from '@/models/CustomProduct';
import { DietPlan } from '@/models/DietPlan';
import { Exercise } from '@/models/Exercise';
import { FoodDiaryEntry } from '@/models/FoodDiaryEntry';
import { GamificationProfile } from '@/models/GamificationProfile';
import { Goal } from '@/models/Goal';
import { Habit } from '@/models/Habit';
import { HabitLog } from '@/models/HabitLog';
import { ShoppingItem } from '@/models/ShoppingItem';
import { Meal } from '@/models/Meal';
import { Message } from '@/models/Message';
import { Notification } from '@/models/Notification';
import { NutritionGoal } from '@/models/NutritionGoal';
import { PersonalRecord } from '@/models/PersonalRecord';
import { PlannedWorkout } from '@/models/PlannedWorkout';
import { RunningSession } from '@/models/RunningSession';
import { CyclingSession } from '@/models/CyclingSession';
import { PushupSession } from '@/models/PushupSession';
import { IntervalTimer } from '@/models/IntervalTimer';
import { WaterEntry } from '@/models/WaterEntry';
import { ConsentRecord } from '@/models/ConsentRecord';
import { FeedbackReport } from '@/models/FeedbackReport';
import { SavedMeal } from '@/models/SavedMeal';
import { SocialLike } from '@/models/SocialLike';
import { SocialPost } from '@/models/SocialPost';
import { SocialProfile } from '@/models/SocialProfile';
import { SpotifyAccount } from '@/models/SpotifyAccount';
import { StravaActivity } from '@/models/StravaActivity';
import { Survey } from '@/models/Survey';
import { SurveyResponse } from '@/models/SurveyResponse';
import { TrainerRequest } from '@/models/TrainerRequest';
import { TrainingSession } from '@/models/TrainingSession';
import { Workout } from '@/models/Workout';
import { WorkoutLog } from '@/models/WorkoutLog';
import { WorkoutPlan } from '@/models/WorkoutPlan';

/**
 * Deletes every piece of data this app associates with a user — their own
 * records (as an athlete), anything they authored as a trainer (plans, diet
 * plans, surveys, meals assigned to clients), and anything that pairs them
 * with another user (conversations, messages, challenges, trainer requests).
 *
 * Called before the User document itself is removed, from the admin "delete
 * user" action and from the owner's own request (api/account/delete).
 */
export async function cascadeDeleteUserData(userId: string): Promise<void> {
  await connectToDatabase();

  // Read now: the records naming these files are about to disappear.
  const files = await collectUserFiles(userId);

  // Conversations are strictly 1:1 trainer<->athlete — remove the pair and
  // every message in it, not just the ones this user sent.
  const conversations = await Conversation.find({
    $or: [{ trainerId: userId }, { athleteId: userId }, { participants: userId }],
  }).select('conversationId').lean();
  // Messages point at the conversation's document id; old ones used its key.
  const conversationIds = conversations.flatMap((c) => [String(c._id), c.conversationId]);
  if (conversationIds.length > 0) {
    await Message.deleteMany({ conversationId: { $in: conversationIds } });
  }
  await Conversation.deleteMany({ _id: { $in: conversations.map((c) => c._id) } });
  await Promise.all(conversations.map((c) => deleteAttachments(String(c._id))));
  // Any other message this user sent (shouldn't exist outside the conversations
  // above, since conversations are 1:1, but cleaned up defensively).
  await Message.deleteMany({ senderId: userId });

  // Health data has its own order of deletion (connections, rows, then the
  // Google grant is revoked while its token still exists), so it goes through
  // the one function that knows it. A failure here must not keep the rest of
  // the account alive.
  try {
    await deleteHealthData(userId, { wipeAccount: true, reason: 'account_deleted' });
  } catch (error) {
    healthLogError('account_wipe_failed', error, { userId });
  }

  await Promise.all([
    Achievement.deleteMany({ ownerId: userId }),
    // Published articles stay for their readers, without the author's name.
    Article.updateMany({ authorId: userId }, { $set: { authorName: 'Usunięte konto' } }),
    BodyMeasurement.deleteMany({ ownerId: userId }),
    Challenge.deleteMany({ $or: [{ challengerId: userId }, { challengedId: userId }] }),
    CustomProduct.deleteMany({ trainerId: userId }),
    DietPlan.deleteMany({ trainerId: userId }),
    Exercise.deleteMany({ ownerId: userId }),
    FoodDiaryEntry.deleteMany({ ownerId: userId }),
    Friendship.deleteMany({ $or: [{ requesterId: userId }, { recipientId: userId }] }),
    GamificationProfile.deleteOne({ userId }),
    Goal.deleteMany({ ownerId: userId }),
    Habit.deleteMany({ ownerId: userId }),
    HabitLog.deleteMany({ ownerId: userId }),
    ShoppingItem.deleteMany({ ownerId: userId }),
    Meal.deleteMany({ $or: [{ ownerId: userId }, { trainerId: userId }] }),
    // Including other people's notifications about this user: they carry their name.
    Notification.deleteMany({ $or: [{ userId }, { actorId: userId }] }),
    NutritionGoal.deleteMany({ $or: [{ ownerId: userId }, { trainerId: userId }] }),
    Pet.deleteMany({ userId }),
    PetProfile.deleteOne({ userId }),
    PushSubscription.deleteMany({ userId }),
    PersonalRecord.deleteMany({ athleteId: userId }),
    PlannedWorkout.deleteMany({ ownerId: userId }),
    RunningSession.deleteMany({ ownerId: userId }),
    CyclingSession.deleteMany({ ownerId: userId }),
    PushupSession.deleteMany({ ownerId: userId }),
    IntervalTimer.deleteMany({ ownerId: userId }),
    WaterEntry.deleteMany({ ownerId: userId }),
    // Consent evidence (IP, device) goes with the account. To keep it for the limitation
    // period instead (art. 17(3)(e) GDPR), drop this line and say so in the privacy policy.
    ConsentRecord.deleteMany({ userId }),
    FeedbackReport.deleteMany({ userId }),
    SavedMeal.deleteMany({ trainerId: userId }),
    SocialLike.deleteMany({ $or: [{ userId }, { ownerId: userId }] }),
    SocialPost.deleteMany({ authorId: userId }),
    SocialPost.updateMany({ likes: userId }, { $pull: { likes: userId }, $inc: { likesCount: -1 } }),
    SocialProfile.deleteOne({ userId }),
    SocialStatus.deleteMany({ authorId: userId }),
    SpotifyAccount.deleteOne({ userId }),
    StravaActivity.deleteMany({ ownerId: userId }),
    Survey.deleteMany({ trainerId: userId }),
    Survey.updateMany({ assignedAthleteIds: userId }, { $pull: { assignedAthleteIds: userId } }),
    SurveyResponse.deleteMany({ athleteId: userId }),
    TrainerRequest.deleteMany({ $or: [{ athleteId: userId }, { trainerId: userId }] }),
    TrainerReview.deleteMany({ $or: [{ athleteId: userId }, { trainerId: userId }] }),
    TrainingSession.deleteMany({ $or: [{ trainerId: userId }, { athleteId: userId }] }),
    Workout.deleteMany({ ownerId: userId }),
    WorkoutLog.deleteMany({ athleteId: userId }),
    WorkoutPlan.deleteMany({ trainerId: userId }),
    WorkoutPlan.updateMany({ assignedAthleteIds: userId }, { $pull: { assignedAthleteIds: userId } }),
    // Athletes whose trainer is the deleted user lose that assignment rather
    // than being deleted themselves.
    User.updateMany({ trainerId: userId }, { $unset: { trainerId: '' } }),
  ]);

  await deleteUserFiles(userId, files);
}
