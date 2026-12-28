import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/db';
import { getRequestUser } from '@/lib/api-auth';
import { getUserSummaries } from '@/lib/friends';
import { byteSize, sendSerialized, serializeJson, type SerializedJson } from '@/lib/http-cache';
import { audienceOf, canSeeProfile, type ProfileAudience } from '@/lib/profile-visibility';
import { cached, cacheKeys } from '@/lib/server-cache';
import { User } from '@/models/User';
import { WorkoutLog } from '@/models/WorkoutLog';
import { calculateLevelFromXP } from '@/lib/gamification/point-calculator';
import type { Rarity } from '@/lib/gamification/catalog';
import { getCatalog } from '@/lib/gamification/catalog-store';
import { AchievementBadge } from '@/models/AchievementBadge';
import { isValidObjectId } from 'mongoose';
import { GamificationProfile } from '@/models/GamificationProfile';
import { Gym } from '@/models/Gym';
import { PersonalRecord } from '@/models/PersonalRecord';
import { SocialProfile } from '@/models/SocialProfile';
import { SocialPost } from '@/models/SocialPost';
import { RunningSession } from '@/models/RunningSession';
import { StravaActivity } from '@/models/StravaActivity';
import { Exercise } from '@/models/Exercise';
import { BodyMeasurement } from '@/models/BodyMeasurement';
import { WorkoutPlan } from '@/models/WorkoutPlan';
import { Workout } from '@/models/Workout';
import { resolveExerciseMuscleWeights } from '@/lib/opengym-muscle-map';

interface VolumeTrend {
    date: string;
    volume: number;
}

interface TopExercise {
    name: string;
    volume: number;
}

interface PersonalRecordData {
    exerciseName: string;
    type: string;
    value: number;
    reps?: number;
    achievedAt: string;
}

interface ProfileWorkoutSet {
    w?: number;
    r?: number;
    min?: number;
    rpe?: number;
    isWarmup?: boolean;
    isFailure?: boolean;
}

interface ProfileWorkoutEntry {
    id: string;
    name: string;
    original_name?: string;
    translations?: {
        en?: { name?: string };
        pl?: { name?: string };
        de?: { name?: string };
    };
    type?: 'weight' | 'duration' | 'reps';
    isBodyweight?: boolean;
    isCardio?: boolean;
    assisted?: boolean;
    muscleWeights: Record<string, number>;
    primaries: string[];
    sets: ProfileWorkoutSet[];
}

interface ProfileWorkoutSession {
    at: string;
    d: string;
    entries: ProfileWorkoutEntry[];
}

interface PublicProfileResponse {
    user: {
        id: string;
        name: string;
        avatarUrl?: string;
        location?: string;
        bio?: string;
        nickname?: string;
        socialLinks?: {
            instagram?: string;
            facebook?: string;
            twitter?: string;
        };
        trainingLevel?: string;
        /** Draws the right figure in the app's muscle map; not sent to visitors without an account. */
        gender?: 'male' | 'female' | 'other';
        /** Only for the athlete and their trainer. */
        bodyweightKg?: number;
        memberSince: string;
        daysInApp: number;
    };
    stats: {
        totalWorkouts: number;
        totalTonnage: number;
        currentStreak: number;
        personalRecordsCount: number;
        avgWorkoutsPerWeek: number;
        bestWorkoutTonnage: number;
        longestStreak: number;
        totalRunningKm: number;
        earthEquatorPercentage: number;
    };
    gamification: {
        level: number;
        /** XP collected within the current level (not the all-time total). */
        experiencePoints: number;
        experienceToNextLevel: number;
        /** Names of unlocked achievements. */
        achievements: string[];
        achievementBadges: Array<{ id: string; name: string; icon?: string; iconUrl?: string; rarity: Rarity }>;
        totalPointsEarned: number;
        currentFitCoins: number;
    };
    personalRecords: PersonalRecordData[];
    favoriteGyms: Array<{
        id: string;
        name: string;
        address: string;
        rating?: number;
        photoUrl?: string;
    }>;
    volumeTrends: VolumeTrend[];
    topExercises: TopExercise[];
    activityCalendar: string[]; // Array of dates with workouts for heatmap
    recentWorkouts: Array<{
        name: string;
        date: string;
        duration?: number;
        exerciseCount: number;
    }>;
    socialPhotos: Array<{
        id: string;
        imageUrl?: string;
        videoUrl?: string;
        description: string;
        likesCount: number;
        createdAt: string;
    }>;
    workoutSessions?: ProfileWorkoutSession[];
    plannedMuscleLoad?: Record<string, number>;
}

function formatDate(date: Date): string {
    return date.toISOString().split('T')[0];
}

function calculateDaysInApp(createdAt: Date): number {
    const now = new Date();
    const diffTime = Math.abs(now.getTime() - createdAt.getTime());
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
}

type ResolvedAchievement = { id: string; name: string; icon?: string; iconUrl?: string; rarity: Rarity };

/** Unlocked achievements by id: the achievement catalog plus badges stored in the database. */
async function resolveAchievements(ids: string[]): Promise<ResolvedAchievement[]> {
    const catalog = (await getCatalog()).byKey;
    const databaseIds = ids.filter(id => !catalog.has(id) && isValidObjectId(id));
    const stored = databaseIds.length > 0
        ? await AchievementBadge.find({ _id: { $in: databaseIds } }).select('name rarity iconUrl').lean()
        : [];
    const badges = new Map(stored.map(badge => [String(badge._id), badge]));

    return ids.flatMap((id): ResolvedAchievement[] => {
        const entry = catalog.get(id);
        if (entry) return [{ id, name: entry.name, icon: entry.icon, rarity: entry.rarity }];
        const badge = badges.get(id);
        return badge ? [{ id, name: badge.name, iconUrl: badge.iconUrl || undefined, rarity: badge.rarity as Rarity }] : [];
    });
}

/**
 * Building a profile walks the athlete's whole training history, so one build
 * is shared for a minute by everybody who gets the same version of it.
 */
const PROFILE_TTL_MS = 60_000;

const notFound = () => NextResponse.json({ error: 'Athlete not found' }, { status: 404 });

export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id: athleteId } = await params;
        if (!isValidObjectId(athleteId)) return notFound();

        await dbConnect();

        const [viewer, account] = await Promise.all([
            getRequestUser(request),
            User.findById(athleteId).select('role trainerId profileVisibility').lean(),
        ]);
        // Only athletes have public profiles
        if (!account || account.role !== 'athlete') return notFound();

        if (!(await canSeeProfile(viewer, account))) {
            // Members already see each other's name and photo in the community; a visitor learns nothing.
            const user = viewer ? (await getUserSummaries([athleteId])).get(athleteId) : undefined;
            return NextResponse.json(
                { error: 'Ten profil jest prywatny', visibility: account.profileVisibility, user },
                { status: 403 }
            );
        }

        const audience = audienceOf(viewer, account);
        const profile = await cached(
            `${cacheKeys.publicProfile(athleteId)}:${audience}`,
            { ttlMs: PROFILE_TTL_MS, sizeOf: (value) => (value ? byteSize(value) : 64) },
            () => buildProfile(athleteId, audience)
        );
        if (!profile) return notFound();

        // The answer depends on who asks, so no shared cache may keep it.
        return sendSerialized(request, profile);
    } catch (error) {
        console.error('Error fetching public profile:', error);
        return NextResponse.json(
            { error: 'Failed to fetch profile' },
            { status: 500 }
        );
    }
}

/**
 * `null` when there is no such athlete. Only the fields the page shows are loaded.
 * What came from Strava counts only for the athlete: its API terms allow showing
 * that data, totals included, to nobody else.
 */
async function buildProfile(athleteId: string, audience: ProfileAudience): Promise<SerializedJson | null> {
    const isOwner = audience === 'owner';
    const seesWeight = isOwner || audience === 'trainer';

    // Everything below keys off athleteId alone, so fetch it in one parallel
    // round trip instead of paying Atlas latency once per query.
    const [
        user,
        socialProfile,
        workoutLogs,
        gamificationProfile,
        personalRecords,
        personalRecordsCount,
        socialPosts,
        runningSessions,
        stravaActivities,
        latestMeasurement,
        activeWorkoutPlan,
    ] = await Promise.all([
        User.findById(athleteId)
            .select('name avatarUrl location socialLinks trainingLevel gender weight createdAt favoriteGymIds')
            .lean(),
        // Social profile for bio
        SocialProfile.findOne({ userId: athleteId }).select('avatarUrl bio nickname').lean(),
        // Workout logs (completed only)
        WorkoutLog.find({
            athleteId,
            status: 'completed',
        })
            // Without full instructions/media — include muscle & effort fields needed for Stats.
            .select(
                'startTime endTime workoutName duration exercises.exerciseId exercises.exercise._id exercises.exercise.name exercises.exercise.original_name exercises.exercise.translations exercises.exercise.type exercises.exercise.mainMuscleGroups exercises.exercise.secondaryMuscleGroups exercises.exercise.muscleGroup exercises.exercise.bodyPart exercises.exercise.equipment exercises.exercise.assisted exercises.exercise.track exercises.exercise.muscleMap exercises.sets.completed exercises.sets.weight exercises.sets.reps exercises.sets.rpe exercises.sets.weightUnit exercises.sets.type exercises.sets.duration'
            )
            .sort({ endTime: -1 })
            .lean(),
        // Without the point history (up to 200 entries).
        GamificationProfile.findOne({ userId: athleteId })
            .select('experiencePoints totalPointsEarned currentFitCoins achievements streaks lifetimeStats.longestStreakDays')
            .lean(),
        // Personal records (top 6)
        PersonalRecord.find({ athleteId })
            .sort({ achievedAt: -1 })
            .limit(6)
            .lean(),
        PersonalRecord.countDocuments({ athleteId }),
        // Social photos (last 12)
        SocialPost.find({ authorId: athleteId })
            .select('imageUrl videoUrl description likesCount createdAt')
            .sort({ createdAt: -1 })
            .limit(12)
            .lean(),
        // Running statistics
        // Dates and distances only: a session also stores its whole GPS track.
        RunningSession.find({ ownerId: athleteId }).select('date distance').lean(),
        isOwner ? StravaActivity.find({ ownerId: athleteId }).select('date distance').lean() : [],
        seesWeight ? BodyMeasurement.findOne({ ownerId: athleteId }).sort({ date: -1 }).select('weight').lean() : null,
        WorkoutPlan.findOne({
            isDraft: { $ne: true },
            $or: [
                { trainerId: athleteId, isActive: true },
                { assignedAthleteIds: athleteId },
            ],
        })
            .sort({ isActive: -1, updatedAt: -1 })
            .select('stages startedAt')
            .lean(),
    ]);

    if (!user) return null;

    // Calculate total tonnage and volume trends
    let totalTonnage = 0;
    let bestWorkoutTonnage = 0;
    const volumeByDate: Record<string, number> = {};
    const exerciseVolumes: Record<string, number> = {};
    const activityDates: Set<string> = new Set();

    for (const log of workoutLogs) {
        if (!log.endTime) continue;
        const dateKey = formatDate(new Date(log.endTime));
        activityDates.add(dateKey);

        if (!volumeByDate[dateKey]) {
            volumeByDate[dateKey] = 0;
        }

        let workoutTonnage = 0;
        for (const exerciseSeries of log.exercises) {
            const exercise = exerciseSeries.exercise;
            if (!exercise) continue;

            for (const set of exerciseSeries.sets) {
                if (set.completed && set.weight && set.reps) {
                    const volume = set.weight * set.reps;
                    totalTonnage += volume;
                    workoutTonnage += volume;
                    volumeByDate[dateKey] += volume;

                    const exerciseName = exercise.name || 'Unknown';
                    exerciseVolumes[exerciseName] = (exerciseVolumes[exerciseName] || 0) + volume;
                }
            }
        }

        if (workoutTonnage > bestWorkoutTonnage) {
            bestWorkoutTonnage = workoutTonnage;
        }
    }

    // Runs count as workouts too. Only runs are imported from Strava.
    const runs = [...runningSessions, ...stravaActivities];
    for (const run of runs) {
        activityDates.add(formatDate(new Date(run.date)));
    }
    const totalWorkouts = workoutLogs.length + runs.length;

    // Calculate avg workouts per week
    const daysInApp = calculateDaysInApp(new Date(user.createdAt));
    const weeksInApp = Math.max(1, daysInApp / 7);
    const avgWorkoutsPerWeek = Math.round((totalWorkouts / weeksInApp) * 10) / 10;

    // Get last 90 days of volume trends (extended from 30)
    const ninetyDaysAgo = new Date();
    ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);

    const volumeTrends: VolumeTrend[] = Object.entries(volumeByDate)
        .filter(([date]) => new Date(date) >= ninetyDaysAgo)
        .map(([date, volume]) => ({ date, volume: Math.round(volume) }))
        .sort((a, b) => a.date.localeCompare(b.date));

    // Top exercises
    const topExercises: TopExercise[] = Object.entries(exerciseVolumes)
        .sort(([, a], [, b]) => b - a)
        .slice(0, 8) // Increased from 5 to 8
        .map(([name, volume]) => ({ name, volume: Math.round(volume) }));

    // Calculate longest streak from history (simplified - using current)
    const longestStreak = Math.max(
        gamificationProfile?.lifetimeStats?.longestStreakDays || 0,
        gamificationProfile?.streaks?.workout || 0,
        gamificationProfile?.streaks?.goals || 0,
        gamificationProfile?.streaks?.checkins || 0
    );

    // Fetch favorite gyms
    const favoriteGymIds = user.favoriteGymIds || [];
    const favoriteGyms = favoriteGymIds.length > 0
        ? await Gym.find({ _id: { $in: favoriteGymIds } }).select('name address rating photoUrls').lean()
        : [];

    // Recent workouts (last 5)
    const recentWorkouts = workoutLogs.slice(0, 5).map(log => ({
        name: log.workoutName,
        date: log.endTime ? formatDate(new Date(log.endTime)) : '',
        duration: log.duration,
        exerciseCount: log.exercises.length,
    }));

    // Activity calendar (last 365 days)
    const oneYearAgo = new Date();
    oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
    const activityCalendar = Array.from(activityDates)
        .filter(date => new Date(date) >= oneYearAgo)
        .sort();

    // Poziom liczony z XP — pole `level` w starszych profilach nigdy nie było zapisywane.
    const levelInfo = calculateLevelFromXP(gamificationProfile?.experiencePoints || 0);
    const achievementBadges = await resolveAchievements(gamificationProfile?.achievements || []);

    const totalRunningKm =
        runningSessions.reduce((sum, session) => sum + session.distance, 0) +
        // Strava stores meters.
        stravaActivities.reduce((sum, activity) => sum + activity.distance / 1000, 0);

    const EARTH_EQUATOR_KM = 40075;
    const earthEquatorPercentage = (totalRunningKm / EARTH_EQUATOR_KM) * 100;

    // Resolve authoritative exercise metadata (muscleMap, equipment, assisted, translations)
    // for all exercises referenced in workoutLogs and the active workout plan.
    const exerciseIdsToLoad = new Set<string>();
    for (const log of workoutLogs) {
        for (const series of log.exercises || []) {
            const eid = String(series.exerciseId || series.exercise?._id || '');
            if (isValidObjectId(eid)) exerciseIdsToLoad.add(eid);
        }
    }

    // Collect active plan's current week days (or first week if not started/dated).
    const planDaysRaw: any[] = [];
    if (activeWorkoutPlan?.stages?.[0]?.weeks?.length) {
        const weeks = activeWorkoutPlan.stages[0].weeks;
        let weekIdx = 0;
        if (activeWorkoutPlan.startedAt && weeks.length > 1) {
            const elapsedWeeks = Math.floor((Date.now() - new Date(activeWorkoutPlan.startedAt).getTime()) / (7 * 86400000));
            weekIdx = Math.min(weeks.length - 1, Math.max(0, elapsedWeeks));
        }
        for (const day of weeks[weekIdx]?.days || []) {
            planDaysRaw.push(day);
        }
    }

    const planWorkoutIds = planDaysRaw
        .filter((d): d is string => typeof d === 'string' && isValidObjectId(d));
    const loadedPlanWorkouts = planWorkoutIds.length > 0
        ? await Workout.find({ _id: { $in: planWorkoutIds } }).select('exerciseSeries').lean()
        : [];
    const planWorkoutById = new Map(loadedPlanWorkouts.map((w: any) => [String(w._id), w]));

    const resolvedPlanDays: any[] = planDaysRaw
        .map((d) => (typeof d === 'string' ? planWorkoutById.get(d) : d))
        .filter((d): d is Record<string, any> => Boolean(d && typeof d === 'object' && Array.isArray(d.exerciseSeries)));

    for (const day of resolvedPlanDays) {
        for (const series of day.exerciseSeries || []) {
            const eid = String(series.exercise?._id || series.exercise?.id || '');
            if (isValidObjectId(eid)) exerciseIdsToLoad.add(eid);
        }
    }

    const loadedExercises = exerciseIdsToLoad.size > 0
        ? await Exercise.find({ _id: { $in: Array.from(exerciseIdsToLoad) } })
            .select('name original_name type mainMuscleGroups secondaryMuscleGroups muscleGroup bodyPart equipment assisted track muscleMap translations')
            .lean()
        : [];
    const exerciseById = new Map(loadedExercises.map((ex: any) => [String(ex._id), ex]));

    const resolvedMetaCache = new Map<string, {
        weights: Record<string, number>;
        primaries: string[];
        isBodyweight: boolean;
        isCardio: boolean;
        assisted: boolean;
        name: string;
        original_name?: string;
        translations?: any;
        type?: 'weight' | 'duration' | 'reps';
    }>();

    const getExerciseMeta = (exId: string, snapshot: any) => {
        const lib = exerciseById.get(exId);
        const cacheKey = lib ? `lib:${exId}` : `snap:${exId}:${snapshot?.name || ''}`;
        const hit = resolvedMetaCache.get(cacheKey);
        if (hit) return hit;

        const source = lib || snapshot || {};
        const { weights, primaries } = resolveExerciseMuscleWeights(source);
        const bp = String(source.muscleMap?.bodyPart || source.bodyPart || '').toLowerCase();
        const eq = String(source.equipment || '').toLowerCase();
        const isCardio = bp === 'cardio' || source.track === 'distance';
        const isBodyweight = eq === 'body weight' || eq === 'bodyweight' || (!eq && source.type === 'reps');

        const meta = {
            weights,
            primaries,
            isBodyweight,
            isCardio,
            assisted: Boolean(source.assisted),
            name: source.name || snapshot?.name || 'Unknown',
            original_name: source.original_name || snapshot?.original_name,
            translations: source.translations || snapshot?.translations,
            type: (source.type || snapshot?.type) as 'weight' | 'duration' | 'reps' | undefined,
        };
        resolvedMetaCache.set(cacheKey, meta);
        return meta;
    };

    const workoutSessions: ProfileWorkoutSession[] = [];
    for (const log of workoutLogs) {
        const atDate = log.endTime || log.startTime;
        if (!atDate) continue;
        const atIso = new Date(atDate).toISOString();
        const dateKey = formatDate(new Date(atDate));
        const entries: ProfileWorkoutEntry[] = [];

        for (const series of log.exercises || []) {
            const snap = series.exercise as any;
            const exId = String(series.exerciseId || snap?._id || snap?.name || '');
            if (!exId) continue;
            const meta = getExerciseMeta(exId, snap);

            const sets: ProfileWorkoutSet[] = [];
            for (const s of series.sets || []) {
                if (!s.completed) continue;
                const setType = String(s.type || '');
                const isWarmup = setType === 'Warm-up set';
                const isFailure = setType === 'Failure set';
                const w = s.weightUnit === 'rpe' ? undefined : (typeof s.weight === 'number' && s.weight > 0 ? s.weight : undefined);
                const r = typeof s.reps === 'number' && s.reps > 0 ? s.reps : undefined;
                const min = typeof s.duration === 'number' && s.duration > 0 ? Math.round((s.duration / 60) * 100) / 100 : undefined;
                const rpe = typeof s.rpe === 'number' && s.rpe > 0 ? s.rpe
                    : (s.weightUnit === 'rpe' && typeof s.weight === 'number' && s.weight > 0 ? s.weight : undefined);

                sets.push({
                    ...(w !== undefined ? { w } : {}),
                    ...(r !== undefined ? { r } : {}),
                    ...(min !== undefined ? { min } : {}),
                    ...(rpe !== undefined ? { rpe } : {}),
                    ...(isWarmup ? { isWarmup: true } : {}),
                    ...(isFailure ? { isFailure: true } : {}),
                });
            }
            if (sets.length === 0) continue;

            entries.push({
                id: exId,
                name: meta.name,
                ...(meta.original_name ? { original_name: meta.original_name } : {}),
                ...(meta.translations ? {
                    translations: {
                        ...(meta.translations.en?.name ? { en: { name: meta.translations.en.name } } : {}),
                        ...(meta.translations.pl?.name ? { pl: { name: meta.translations.pl.name } } : {}),
                        ...(meta.translations.de?.name ? { de: { name: meta.translations.de.name } } : {}),
                    },
                } : {}),
                ...(meta.type ? { type: meta.type } : {}),
                ...(meta.isBodyweight ? { isBodyweight: true } : {}),
                ...(meta.isCardio ? { isCardio: true } : {}),
                ...(meta.assisted ? { assisted: true } : {}),
                muscleWeights: meta.weights,
                primaries: meta.primaries,
                sets,
            });
        }

        if (entries.length > 0) {
            workoutSessions.push({ at: atIso, d: dateKey, entries });
        }
    }

    const plannedMuscleLoad: Record<string, number> = {};
    for (const day of resolvedPlanDays) {
        for (const series of day.exerciseSeries || []) {
            const snap = series.exercise as any;
            const exId = String(snap?._id || snap?.id || snap?.name || '');
            if (!exId) continue;
            const meta = getExerciseMeta(exId, snap);
            const workingSets = (series.sets || []).filter((s: any) => String(s?.type || '') !== 'Warm-up set').length;
            if (workingSets <= 0) continue;
            for (const [slug, weight] of Object.entries(meta.weights)) {
                plannedMuscleLoad[slug] = Math.round(((plannedMuscleLoad[slug] || 0) + weight * workingSets) * 100) / 100;
            }
        }
    }

    const bodyweightKg = seesWeight ? latestMeasurement?.weight || user.weight || undefined : undefined;

    const response: PublicProfileResponse = {
        user: {
            id: athleteId,
            name: user.name,
            avatarUrl: user.avatarUrl || socialProfile?.avatarUrl,
            location: user.location,
            bio: socialProfile?.bio,
            nickname: socialProfile?.nickname,
            socialLinks: user.socialLinks,
            trainingLevel: user.trainingLevel,
            ...(user.gender && audience !== 'visitor' ? { gender: user.gender } : {}),
            ...(bodyweightKg ? { bodyweightKg } : {}),
            memberSince: user.createdAt.toISOString(),
            daysInApp,
        },
        stats: {
            totalWorkouts,
            totalTonnage: Math.round(totalTonnage),
            currentStreak: gamificationProfile?.streaks?.workout || 0,
            personalRecordsCount,
            avgWorkoutsPerWeek,
            bestWorkoutTonnage: Math.round(bestWorkoutTonnage),
            longestStreak,
            totalRunningKm: Math.round(totalRunningKm * 100) / 100,
            earthEquatorPercentage: Math.round(earthEquatorPercentage * 100) / 100,
        },
        gamification: {
            level: levelInfo.level,
            experiencePoints: levelInfo.currentXP,
            experienceToNextLevel: levelInfo.xpForNextLevel,
            achievements: achievementBadges.map(badge => badge.name),
            achievementBadges,
            totalPointsEarned: gamificationProfile?.totalPointsEarned || 0,
            currentFitCoins: gamificationProfile?.currentFitCoins || 0,
        },
        personalRecords: personalRecords.map(pr => ({
            exerciseName: pr.exerciseName,
            type: pr.type,
            value: pr.value,
            reps: pr.reps,
            achievedAt: pr.achievedAt.toISOString(),
        })),
        favoriteGyms: favoriteGyms.map(gym => ({
            id: gym._id.toString(),
            name: gym.name,
            address: gym.address,
            rating: gym.rating,
            photoUrl: gym.photoUrls?.[0],
        })),
        volumeTrends,
        topExercises,
        activityCalendar,
        recentWorkouts,
        socialPhotos: socialPosts.map(post => ({
            id: post._id.toString(),
            imageUrl: post.imageUrl,
            videoUrl: post.videoUrl,
            description: post.description,
            likesCount: post.likesCount,
            createdAt: post.createdAt.toISOString(),
        })),
        // Every set of every workout, for the app's muscle map. The shared web page doesn't draw it.
        ...(audience !== 'visitor' ? { workoutSessions } : {}),
        ...(audience !== 'visitor' && Object.keys(plannedMuscleLoad).length > 0 ? { plannedMuscleLoad } : {}),
    };

    return serializeJson(response);
}

