import { NextRequest, NextResponse } from 'next/server';
import { Model, isValidObjectId } from 'mongoose';
import { getRequestUser } from '@/lib/api-auth';
import { connectToDatabase } from '@/lib/mongodb';
import { byteSize, compact, sendSerialized, serializeJson, type SerializedJson } from '@/lib/http-cache';
import { cached, cacheKeys } from '@/lib/server-cache';
import { activityDetailsLink, describeFinishedActivity, notifyFriendsOfActivity } from '@/lib/friends';
import { refreshUserChallenges } from '@/lib/challenges';
import { notifyAssignedAthletes, validateSurveyAnswers } from '@/lib/surveys';
import {
  AccessContext,
  AccessError,
  assertReadableSort,
  assertSingleActivePublicPlan,
  isPublicCollection,
  presentDocument,
  readScope,
  sanitizeBody,
  scopeRead,
} from '@/lib/db-access';
import { linkWorkoutLogExercises } from '@/lib/workout-log-exercises';
import { onActivityLogged, onRunLogged, onWorkoutCompleted } from '@/lib/gamification';
import { maybeArchiveCompletedPublicPlan } from '@/lib/plan-completion';
import { syncProfileWeight } from '@/lib/body-weight';
import { syncRecipeMeal } from '@/lib/recipe-meal';
import { attachVariantCounts, extractMuscleGroupFilter, IS_MAIN, mainExercisesQuery } from '@/lib/exercise-variant-query';
import { attachWorkoutUsage, getExerciseWorkoutUsage, workoutUsageScore } from '@/lib/exercise-usage';
import { findDuplicateOwner, findEarlierCreate, isInvalidData } from '@/lib/repeated-create';

import {
  User,
  Article,
  ArticleCategory,
  Exercise,
  WorkoutLog,
  WorkoutPlan,
  Conversation,
  Message,
  BodyMeasurement,
  RunningSession,
  RunningProgram,
  CyclingSession,
  PushupSession,
  IntervalTimer,
  WaterEntry,
  Goal,
  MuscleGroup,
  Gym,
  PlannedWorkout,
  TrainerRequest,
  Meal,
  Achievement,
  Workout,
  SocialProfile,
  SocialPost,
  TrainingSession,
  Habit,
  HabitLog,
  ShoppingItem,
  Survey,
  SurveyResponse,
  StravaActivity,
  Challenge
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
  trainingSessions: TrainingSession,
  habits: Habit,
  habitlogs: HabitLog,
  shoppingItems: ShoppingItem,
  surveys: Survey,
  surveyResponses: SurveyResponse,
  stravaActivities: StravaActivity,
  challenges: Challenge,
};

/**
 * Collections every caller reads the same way and that change rarely. Their
 * list reads are answered from lib/server-cache instead of MongoDB; the models
 * drop the cached answers on every write (see `invalidateOnWrite`).
 */
const SHARED_COLLECTIONS = new Set([
  'exercises',
  'muscleGroups',
  'articleCategories',
  'articles',
  'gyms',
  'runningPrograms',
]);
const SHARED_READ_TTL_MS = 60_000;

/**
 * Collections read as plain objects instead of Mongoose documents.
 *
 * Building 5 600 exercise documents and running `toJSON` on each takes about
 * 1.3 s of CPU, during which the server answers nobody else; the same list as
 * plain objects takes about 0.3 s. Each function below reproduces exactly what
 * that model's `toJSON` would have sent: schema defaults for fields missing in
 * the stored document, `id`, and no `__v`.
 */
const LEAN_SHAPERS: Record<string, (doc: any, omitted: string[]) => any> = {
  exercises: ({ __v, ...doc }, omitted) => {
    for (const field of ['mainMuscleGroups', 'secondaryMuscleGroups', 'setup']) {
      if (doc[field] === undefined && !omitted.includes(field)) doc[field] = [];
    }
    if (doc.type === undefined && !omitted.includes('type')) doc.type = 'weight';
    if (doc.published === undefined && !omitted.includes('published')) doc.published = false;
    if (doc.completed === undefined && !omitted.includes('completed')) doc.completed = false;
    doc.id = String(doc._id);
    return doc;
  },
};

// GET - Fetch collection
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ collection: string }> }
) {
  try {
    const user = await getRequestUser(request);

    const { collection } = await params;

    if (!isPublicCollection(collection) && !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    await connectToDatabase();


    const Model = modelMap[collection];

    if (!Model) {
      return NextResponse.json({ error: 'Collection not found' }, { status: 404 });
    }

    const { searchParams } = new URL(request.url);
    const queryParam = searchParams.get('query');
    const sortParam = searchParams.get('sort');
    const limitParam = searchParams.get('limit');
    const skipParam = searchParams.get('skip');
    const countParam = searchParams.get('count');
    // omit=a,b → leave those fields out of every document. Lets list screens skip
    // heavy fields they never show (a run's GPS track, an article's body).
    // Exclusion only, so it can never surface a field a full read would not.
    const omit = (searchParams.get('omit') ?? '')
      .split(',')
      .map((field) => field.trim())
      // `profileVisibility` decides what an account shows, so it always has to be there to check.
      .filter((field) => /^[A-Za-z0-9_.]+$/.test(field) && field !== '_id' && field !== 'profileVisibility');

    // Exercises only (lib/exercise-variant-query):
    // groupVariants=1 → main exercises matching the filter themselves or through
    //   one of their variants, each with `variantCount` and `matchingVariantCount`
    //   (exercise picker);
    // variantCounts=1 → the filter as is, main exercises with `variantCount`.
    const isExercises = collection === 'exercises';
    const groupVariants = isExercises && searchParams.get('groupVariants') === '1';
    const variantCounts = isExercises && (groupVariants || searchParams.get('variantCounts') === '1');
    const nonVariantCount = isExercises && countParam === '1' && searchParams.get('nonVariantCount') === '1';
    const parsedSort = sortParam ? JSON.parse(sortParam) : null;
    const sortByUsage =
      isExercises && (searchParams.get('sortBy') === 'workoutUsage' || Boolean(parsedSort && 'workoutUsage' in parsedSort));
    const usageCounts = isExercises && (sortByUsage || searchParams.get('usageCounts') === '1');

    // The client's filter is narrowed to the documents this user may read.
    const accessContext = new AccessContext(user);
    const clientFilter = queryParam ? JSON.parse(queryParam) : {};
    const filter = await scopeRead(accessContext, collection, clientFilter);
    assertReadableSort(accessContext, collection, parsedSort);
    // Exercises only: queries built from ids of found documents (main exercise, variants) keep the same scope.
    const scope = isExercises && variantCounts ? await readScope(accessContext, collection) : {};

    const load = async (): Promise<SerializedJson> => {
      const muscleFilter = isExercises ? extractMuscleGroupFilter(filter) : null;
      const grouped = groupVariants ? await mainExercisesQuery(Model, filter, muscleFilter, scope) : null;
      const effectiveFilter = grouped?.filter ?? filter;

      // count=1 → return only the number of documents matching the filter.
      // Used for "all vs filtered" totals in paged views (e.g. exercise library).
      if (countParam === '1') {
        const nonVariantFilter = Object.keys(filter).length > 0 ? { $and: [filter, IS_MAIN] } : IS_MAIN;
        const [total, nonVariantTotal] = await Promise.all([
          Model.countDocuments(effectiveFilter),
          nonVariantCount ? Model.countDocuments(nonVariantFilter) : Promise.resolve(undefined),
        ]);
        return serializeJson(nonVariantTotal !== undefined ? { total, nonVariantTotal } : { total });
      }

      const shape = LEAN_SHAPERS[collection];

      if (sortByUsage && shape) {
        const usage = await getExerciseWorkoutUsage();
        const orderedIds = (
          await Model.find(effectiveFilter)
            .sort({ popularity: -1, name: 1, _id: 1 })
            .select('_id')
            .lean()
        ).map((doc: { _id: unknown }) => String(doc._id));

        orderedIds.sort(
          (a: string, b: string) => workoutUsageScore(b, usage, groupVariants) - workoutUsageScore(a, usage, groupVariants)
        );

        const skipNum = Math.max(0, parseInt(skipParam ?? '0', 10) || 0);
        const rawLimit = limitParam !== null ? parseInt(limitParam, 10) : NaN;
        const limitNum = Number.isFinite(rawLimit) && rawLimit > 0 ? rawLimit : orderedIds.length;
        const pageIds = orderedIds.slice(skipNum, skipNum + limitNum);

        if (pageIds.length === 0) {
          return serializeJson({ data: [] });
        }

        let pageQuery = Model.find({ _id: { $in: pageIds } });
        if (omit.length > 0) {
          pageQuery = pageQuery.select(omit.map((field) => `-${field}`).join(' '));
        }
        const rawDocs = await pageQuery.lean().exec();
        const byId = new Map(rawDocs.map((doc: any) => [String(doc._id), shape(doc, omit)]));
        const docs = pageIds.map((id: string) => byId.get(id)).filter(Boolean);
        const withVariants = variantCounts
          ? await attachVariantCounts(Model, docs, grouped?.matchingVariants, muscleFilter, scope)
          : docs;
        return serializeJson({ data: attachWorkoutUsage(withVariants, usage, groupVariants) });
      }

      let query = Model.find(effectiveFilter);

      if (parsedSort) {
        query = query.sort(parsedSort);
      }

      if (skipParam) {
        query = query.skip(parseInt(skipParam, 10) || 0);
      }

      if (limitParam) {
        query = query.limit(parseInt(limitParam));
      }

      if (omit.length > 0) {
        query = query.select(omit.map((field) => `-${field}`).join(' '));
      }

      if (shape) {
        const docs = (await query.lean().exec()).map((doc: any) => shape(doc, omit));
        const withVariants = variantCounts
          ? await attachVariantCounts(Model, docs, grouped?.matchingVariants, muscleFilter, scope)
          : docs;
        const data = usageCounts
          ? attachWorkoutUsage(withVariants, await getExerciseWorkoutUsage(), groupVariants)
          : withVariants;
        return serializeJson({ data });
      }

      const data = await query.exec();

      // Enrich conversations with athlete avatarUrl
      if (collection === 'conversations' && data.length > 0) {
        const athleteIds = [...new Set<string>(data.map((conv: any) => conv.athleteId))];
        const athletes = await User.find({ _id: { $in: athleteIds } }).select('avatarUrl').lean();
        const athleteMap = new Map(athletes.map((a: any) => [a._id.toString(), a]));

        const enrichedData = data.map((conv: any) => {
          const athlete = athleteMap.get(conv.athleteId);
          const convObj = conv.toJSON ? conv.toJSON() : conv;
          return {
            ...convObj,
            athleteAvatarUrl: athlete?.avatarUrl,
          };
        });

        return serializeJson({ data: enrichedData });
      }

      // Accounts: everyone sees their own in full, somebody else's only as its public card.
      // Measurements: the addresses of private photos become links that open them.
      if (collection === 'users' || collection === 'bodyMeasurements') {
        return serializeJson({
          data: data.map((doc: any) => presentDocument(accessContext, collection, doc.toJSON(), clientFilter)),
        });
      }

      return serializeJson({ data });
    };

    // Reference data: the answer depends only on the effective filter (which is
    // part of the key), so one computed response serves every caller.
    const cachePrefix = usageCounts ? `${cacheKeys.exerciseWorkoutUsage}:list:` : cacheKeys.collection(collection);
    const result = SHARED_COLLECTIONS.has(collection)
      ? await cached(
          cachePrefix +
            JSON.stringify([
              filter,
              sortParam,
              skipParam,
              limitParam,
              countParam,
              omit,
              groupVariants,
              variantCounts,
              nonVariantCount,
              sortByUsage,
              usageCounts,
            ]),
          { ttlMs: SHARED_READ_TTL_MS, sizeOf: byteSize },
          async () => compact(await load())
        )
      : await load();

    return sendSerialized(request, result);
  } catch (error) {
    if (error instanceof AccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('GET /api/db/[collection] error:', error);
    return NextResponse.json(
      { error: 'Internal server error', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}

// POST - Create document
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ collection: string }> }
) {
  try {
    const user = await getRequestUser(request);

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    await connectToDatabase();

    const { collection } = await params;
    let Model = modelMap[collection];

    // Robust lookup fallback
    if (!Model && collection === 'workoutPlans') {
      Model = WorkoutPlan;
    }

    if (!Model) {
      return NextResponse.json({ error: 'Collection not found' }, { status: 404 });
    }

    const ctx = new AccessContext(user);
    const body = await sanitizeBody(ctx, collection, await request.json(), true);

    const earlier = await findEarlierCreate(ctx, Model, collection, body._id);
    if (earlier) return NextResponse.json({ data: presentDocument(ctx, collection, earlier.toJSON()) });

    if (collection === 'workoutPlans') {
      await assertSingleActivePublicPlan(String(body.trainerId ?? user.id), body);
    }
    if (collection === 'workoutLogs' && Array.isArray(body.exercises)) {
      body.exercises = await linkWorkoutLogExercises(body.exercises);
    }
    if (collection === 'surveyResponses') {
      // Odpowiedź tylko na aktywną ankietę przypisaną do tego sportowca, z wypełnionymi wymaganymi pytaniami.
      const survey = isValidObjectId(String(body.surveyId))
        ? await Survey.findById(body.surveyId).lean().exec()
        : null;
      if (!survey || survey.status !== 'active' || !survey.assignedAthleteIds.includes(user.id)) {
        return NextResponse.json({ error: 'Ta ankieta nie jest dla Ciebie dostępna.' }, { status: 403 });
      }
      const problem = validateSurveyAnswers(survey, body.answers);
      if (problem) return NextResponse.json({ error: problem }, { status: 400 });
      body.athleteId = user.id;
      body.athleteName = user.name;
    }
    const doc = new Model(body);
    try {
      await doc.save();
    } catch (error) {
      const existing = await findDuplicateOwner(ctx, Model, collection, error);
      return NextResponse.json({ data: presentDocument(ctx, collection, existing.toJSON()) });
    }

    if (collection === 'surveys') {
      notifyAssignedAthletes(doc.toObject());
    }

    if (collection === 'articles') await syncRecipeMeal(doc.toObject());

    // A workout saved as already completed, or a recorded run: tell friends.
    const activity = describeFinishedActivity(collection, doc.toObject());
    if (activity) void notifyFriendsOfActivity(user.id, activity, activityDetailsLink(collection, doc.toObject()));

    // Nagrody: trening zapisany od razu jako ukończony, bieg albo pomiar.
    if (collection === 'workoutLogs' && doc.status === 'completed') {
      let rewards = null;
      try {
        rewards = await onWorkoutCompleted(doc.toObject(), { actorId: user.id });
      } catch (error) {
        console.error('Failed to award workout rewards:', error);
      }
      const archived = await maybeArchiveCompletedPublicPlan(doc.toObject());
      if (rewards || archived.archived) {
        return NextResponse.json(
          {
            data: {
              ...doc.toJSON(),
              ...(rewards ? { rewards, newRecords: rewards.newRecords } : {}),
              ...(archived.archived ? { archivedPlan: { id: archived.planId, name: archived.planName } } : {}),
            },
          },
          { status: 201 }
        );
      }
    } else if (collection === 'runningSessions' && doc.ownerId) {
      // A run may decide a challenge (or take the lead in one) — settle it now, not on the next read.
      void refreshUserChallenges(doc.ownerId);
      // Czekamy na nagrody, żeby ekran podsumowania biegu dostał je od razu w odpowiedzi.
      const rewards = await onRunLogged(doc.ownerId, doc.toObject());
      if (rewards) return NextResponse.json({ data: { ...doc.toJSON(), rewards } }, { status: 201 });
    } else if (collection === 'bodyMeasurements' && doc.ownerId) {
      void onActivityLogged(doc.ownerId);
      void syncProfileWeight(doc.ownerId).catch(err => console.error('Profile weight sync failed:', err));
    } else if (collection === 'habitlogs' && doc.ownerId) {
      void onActivityLogged(doc.ownerId);
    }

    return NextResponse.json({ data: presentDocument(ctx, collection, doc.toJSON()) }, { status: 201 });
  } catch (error) {
    if (error instanceof AccessError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    if (isInvalidData(error)) {
      return NextResponse.json({ error: 'Nieprawidłowe dane.', details: error.message }, { status: 400 });
    }
    console.error('POST /api/db/[collection] error:', error);
    return NextResponse.json(
      { error: 'Internal server error', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}

