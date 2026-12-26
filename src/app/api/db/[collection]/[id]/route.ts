import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser } from '@/lib/api-auth';
import { activityDetailsLink, describeFinishedActivity, notifyFriendsOfActivity } from '@/lib/friends';
import { notifyLike } from '@/lib/social-likes';
import { connectToDatabase } from '@/lib/mongodb';
import { isValidObjectId } from 'mongoose';
import { jsonWithEtag } from '@/lib/http-cache';
import { cascadeDeleteUserData } from '@/lib/user-cascade-delete';
import { linkWorkoutLogExercises } from '@/lib/workout-log-exercises';
import { notifyAssignedAthletes } from '@/lib/surveys';
import { onActivityLogged, onWorkoutCompleted } from '@/lib/gamification';
import { maybeArchiveCompletedPublicPlan } from '@/lib/plan-completion';
import { syncProfileWeight } from '@/lib/body-weight';
import { removeRecipeMeal, syncRecipeMeal } from '@/lib/recipe-meal';
import { isInvalidData } from '@/lib/repeated-create';
import {
  AccessContext,
  AccessError,
  presentDocument,
  sanitizeBody,
  scopeRead,
  scopeWrite,
  trainerAssignmentUpdate,
  assertPublicPlanShape,
  assertSingleActivePublicPlan,
} from '@/lib/db-access';

// Import all models
import { User } from '@/models/User';
import { Article } from '@/models/Article';
import { Exercise } from '@/models/Exercise';
import { WorkoutLog } from '@/models/WorkoutLog';
import { WorkoutPlan } from '@/models/WorkoutPlan';
import { Conversation } from '@/models/Conversation';
import { Message } from '@/models/Message';
import { BodyMeasurement } from '@/models/BodyMeasurement';
import { RunningSession } from '@/models/RunningSession';
import { RunningProgram } from '@/models/RunningProgram';
import { CyclingSession } from '@/models/CyclingSession';
import { PushupSession } from '@/models/PushupSession';
import { IntervalTimer } from '@/models/IntervalTimer';
import { WaterEntry } from '@/models/WaterEntry';
import { Goal } from '@/models/Goal';
import { MuscleGroup } from '@/models/MuscleGroup';
import { Gym } from '@/models/Gym';
import {
  ArticleCategory,
  PlannedWorkout,
  TrainerRequest,
  Meal,
  Achievement,
  Workout,
  SocialProfile,
  SocialPost,
  Habit,
  HabitLog,
  ShoppingItem,
  Survey,
  SurveyResponse
} from '@/models';

const modelMap: Record<string, any> = {
  users: User,
  articles: Article,
  articleCategories: ArticleCategory,
  exercises: Exercise,
  workoutLogs: WorkoutLog,
  goals: Goal,
  workoutPlans: WorkoutPlan,
  plannedWorkouts: PlannedWorkout,
  muscleGroups: MuscleGroup,
  conversations: Conversation,
  messages: Message,
  bodyMeasurements: BodyMeasurement,
  trainerRequests: TrainerRequest,
  meals: Meal,
  runningSessions: RunningSession,
  runningPrograms: RunningProgram,
  cyclingSessions: CyclingSession,
  pushupSessions: PushupSession,
  intervalTimers: IntervalTimer,
  waterEntries: WaterEntry,
  achievements: Achievement,
  gyms: Gym,
  workouts: Workout,
  socialProfiles: SocialProfile,
  socialPosts: SocialPost,
  habits: Habit,
  habitlogs: HabitLog,
  shoppingItems: ShoppingItem,
  surveys: Survey,
  surveyResponses: SurveyResponse,
};

// GET - Fetch single document by ID
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ collection: string; id: string }> }
) {
  try {
    const user = await getRequestUser(request);

    await connectToDatabase();

    const { collection, id } = await params;

    const Model = modelMap[collection];

    if (!Model) {
      return NextResponse.json({ error: 'Collection not found' }, { status: 404 });
    }

    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid ID format' }, { status: 400 });
    }

    // A document outside the caller's scope is reported as missing.
    const ctx = new AccessContext(user);
    const doc = await Model.findOne(await scopeRead(ctx, collection, { _id: id })).exec();

    if (!doc) {
      return NextResponse.json({ error: 'Document not found' }, { status: 404 });
    }

    return jsonWithEtag(request, { data: presentDocument(ctx, collection, doc.toJSON()) });
  } catch (error) {
    if (error instanceof AccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('GET /api/db/[collection]/[id] error:', error);
    return NextResponse.json(
      { error: 'Internal server error', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}

// PATCH - Update single document by ID
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ collection: string; id: string }> }
) {
  try {
    const user = await getRequestUser(request);

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    await connectToDatabase();

    const { collection, id } = await params;
    const Model = modelMap[collection];

    if (!Model) {
      return NextResponse.json({ error: 'Collection not found' }, { status: 404 });
    }

    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid ID format' }, { status: 400 });
    }

    const ctx = new AccessContext(user);
    const rawBody = await request.json();

    // Special handling for socialPosts - toggle like functionality. Anyone who
    // can see a post may like it, but only on their own behalf.
    if (collection === 'socialPosts' && rawBody.toggleLike && rawBody.userId) {
      if (rawBody.userId !== user.id) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }

      const post = await Model.findOne(await scopeRead(ctx, collection, { _id: id })).exec();
      if (!post) {
        return NextResponse.json({ error: 'Post not found' }, { status: 404 });
      }

      const userId = user.id;
      const likes = post.likes || [];
      // `liked` is the state the caller wants. Older apps send only the toggle,
      // which flips back when a request is repeated.
      const isLiked = typeof rawBody.liked === 'boolean' ? !rawBody.liked : likes.includes(userId);

      if (isLiked) {
        // Remove like
        post.likes = likes.filter((id: string) => id !== userId);
      } else if (!likes.includes(userId)) {
        // Add like
        post.likes = [...likes, userId];
      }

      await post.save();
      if (!isLiked && !likes.includes(userId)) {
        void notifyLike(
          userId,
          { ownerId: post.authorId, label: 'Twój post', link: '/athlete/social?tab=discover' },
          `post:${post._id}`
        );
      }
      return NextResponse.json({ data: post.toJSON() });
    }

    let body;
    if (collection === 'users') {
      const target = await Model.findOne(await scopeWrite(ctx, collection, { _id: id }))
        .select('role trainerId')
        .lean()
        .exec();
      if (!target) {
        return NextResponse.json({ error: 'Document not found' }, { status: 404 });
      }
      // A trainer editing someone else may only (un)assign them as their athlete.
      body = (await trainerAssignmentUpdate(ctx, target, rawBody)) ?? (await sanitizeBody(ctx, collection, rawBody, false, id));
    } else {
      body = await sanitizeBody(ctx, collection, rawBody, false, id);
    }

    // Special validation for users collection - check email uniqueness
    if (collection === 'users' && body.email) {
      const existingUser = await Model.findOne({
        email: body.email,
        _id: { $ne: id } // Exclude current user from the check
      }).exec();

      if (existingUser) {
        return NextResponse.json(
          { error: 'Email address is already in use by another user' },
          { status: 400 }
        );
      }
    }

    if (collection === 'workoutPlans' && ('isPublic' in body || 'stages' in body || body.isActive === true)) {
      const existing = (await Model.findById(id)
        .select('isPublic stages trainerId sourcePlanId assignedFromTrainerId isActive')
        .lean()) as {
          isPublic?: boolean;
          stages?: unknown;
          trainerId?: string;
          sourcePlanId?: string;
          assignedFromTrainerId?: string;
          isActive?: boolean;
        } | null;
      assertPublicPlanShape({
        isPublic: 'isPublic' in body ? body.isPublic : existing?.isPublic,
        stages: 'stages' in body ? body.stages : existing?.stages,
      });
      if (body.isActive === true && existing) {
        await assertSingleActivePublicPlan(
          String(existing.trainerId ?? user.id),
          {
            isActive: true,
            sourcePlanId: 'sourcePlanId' in body ? body.sourcePlanId : existing.sourcePlanId,
            assignedFromTrainerId:
              'assignedFromTrainerId' in body ? body.assignedFromTrainerId : existing.assignedFromTrainerId,
          },
          id
        );
      }
    }

    if (collection === 'workoutLogs' && Array.isArray(body.exercises)) {
      body.exercises = await linkWorkoutLogExercises(body.exercises);
    }

    // Only the in-progress -> completed transition announces a workout to friends.
    const wasCompleted =
      collection === 'workoutLogs' && body.status === 'completed'
        ? (await Model.findById(id).select('status').lean())?.status === 'completed'
        : true;

    // Ankieta: sportowcy, którzy już ją dostali, nie dostają powiadomienia drugi raz.
    const previousSurvey = collection === 'surveys'
      ? (await Model.findById(id).select('status assignedAthleteIds').lean()) as { status?: string; assignedAthleteIds?: string[] } | null
      : null;

    const doc = await Model.findOneAndUpdate(await scopeWrite(ctx, collection, { _id: id }), body, { new: true }).exec();

    if (!doc) {
      return NextResponse.json({ error: 'Document not found' }, { status: 404 });
    }

    if (collection === 'articles') await syncRecipeMeal(doc.toObject());

    if (collection === 'surveys') {
      const alreadyNotified = previousSurvey?.status === 'active' ? previousSurvey.assignedAthleteIds ?? [] : [];
      notifyAssignedAthletes(doc.toObject(), alreadyNotified);
    }

    if (!wasCompleted && doc.athleteId === user.id) {
      const activity = describeFinishedActivity(collection, doc.toObject());
      if (activity) void notifyFriendsOfActivity(user.id, activity, activityDetailsLink(collection, doc.toObject()));
    }

    // Nagrody za przejście in-progress -> completed (także gdy trening zamyka trener).
    // Czekamy na wynik, żeby ekran podsumowania od razu miał `rewards`; błąd nagród
    // nie może wywrócić zapisanego już treningu.
    if (collection === 'workoutLogs' && !wasCompleted) {
      let rewards = null;
      try {
        rewards = await onWorkoutCompleted(doc.toObject(), { actorId: user.id });
      } catch (error) {
        console.error('Failed to award workout rewards:', error);
      }
      const archived = await maybeArchiveCompletedPublicPlan(doc.toObject());
      if (rewards || archived.archived) {
        return NextResponse.json({
          data: {
            ...doc.toJSON(),
            ...(rewards ? { rewards, newRecords: rewards.newRecords } : {}),
            ...(archived.archived ? { archivedPlan: { id: archived.planId, name: archived.planName } } : {}),
          },
        });
      }
    } else if (collection === 'bodyMeasurements' && doc.ownerId) {
      void onActivityLogged(doc.ownerId);
      void syncProfileWeight(doc.ownerId).catch(err => console.error('Profile weight sync failed:', err));
    } else if (collection === 'habitlogs' && doc.ownerId) {
      void onActivityLogged(doc.ownerId);
    }

    return NextResponse.json({ data: presentDocument(ctx, collection, doc.toJSON()) });
  } catch (error) {
    if (error instanceof AccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (isInvalidData(error)) {
      return NextResponse.json({ error: 'Nieprawidłowe dane.', details: error.message }, { status: 400 });
    }
    console.error('PATCH /api/db/[collection]/[id] error:', error);
    return NextResponse.json(
      { error: 'Internal server error', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}

// DELETE - Delete single document by ID
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ collection: string; id: string }> }
) {
  try {
    const user = await getRequestUser(request);

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    await connectToDatabase();

    const { collection, id } = await params;
    const Model = modelMap[collection];

    if (!Model) {
      return NextResponse.json({ error: 'Collection not found' }, { status: 404 });
    }

    if (collection === 'users' && user.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: 'Invalid ID format' }, { status: 400 });
    }

    // Deleting a user also removes everything the app stores about them —
    // their own records plus anything tying them to another user (chats,
    // challenges, client plans). Runs before the User doc itself is removed
    // so a failure here leaves the account intact rather than orphaning data.
    if (collection === 'users') {
      await cascadeDeleteUserData(id);
    }

    const doc = await Model.findOneAndDelete(await scopeWrite(new AccessContext(user), collection, { _id: id })).exec();

    if (!doc) {
      return NextResponse.json({ error: 'Document not found' }, { status: 404 });
    }

    if (collection === 'bodyMeasurements' && doc.ownerId) {
      void syncProfileWeight(doc.ownerId).catch(err => console.error('Profile weight sync failed:', err));
    }

    if (collection === 'articles') await removeRecipeMeal(id);

    // Messages only exist inside their conversation.
    if (collection === 'conversations') {
      await Message.deleteMany({ conversationId: id }).exec();
    }

    // Deleting an archived copy of a trainer-assigned plan detaches the athlete
    // from the source plan so it does not reappear as an active assigned plan.
    if (
      collection === 'workoutPlans' &&
      doc.assignedFromTrainerId &&
      doc.sourcePlanId &&
      String(doc.trainerId) === user.id &&
      isValidObjectId(String(doc.sourcePlanId))
    ) {
      await WorkoutPlan.updateOne(
        { _id: doc.sourcePlanId },
        { $pull: { assignedAthleteIds: user.id } }
      ).exec();
    }

    return NextResponse.json({ message: 'Document deleted successfully' });
  } catch (error) {
    if (error instanceof AccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('DELETE /api/db/[collection]/[id] error:', error);
    return NextResponse.json(
      { error: 'Internal server error', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
