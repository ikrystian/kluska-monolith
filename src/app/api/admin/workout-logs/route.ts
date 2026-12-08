import mongoose from 'mongoose';
import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/mongodb';
import { AdminApiError, adminErrorResponse, requireAdmin } from '@/lib/admin/guard';
import { deleteRecord, resolveResource, updateRecord } from '@/lib/admin/records';
import { WorkoutLog, User } from '@/models';

const MAX_BULK = 200;
const VALID_STATUSES = new Set(['in-progress', 'completed', 'cancelled']);
const SORT_FIELDS = new Set(['startTime', 'workoutName', 'duration', 'status', 'athleteName', 'createdAt']);
const LIST_FIELDS = ['athleteId', 'workoutName', 'startTime', 'endTime', 'duration', 'status', 'gymId', 'gymName', 'feedback'] as const;

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function parseDateBound(raw: string | null, bound: 'start' | 'end'): Date | null {
    if (!raw) return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
        const suffix = bound === 'start' ? 'T00:00:00.000Z' : 'T23:59:59.999Z';
        const parsed = new Date(`${trimmed}${suffix}`);
        return Number.isNaN(parsed.getTime()) ? null : parsed;
    }
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export async function GET(request: NextRequest) {
    try {
        await requireAdmin(request);
        await connectToDatabase();

        const { searchParams } = new URL(request.url);
        const limit = Math.min(200, Math.max(1, parseInt(searchParams.get('limit') || '25', 10) || 25));
        const rawPage = searchParams.get('page');
        const rawSkip = searchParams.get('skip');
        const page = rawPage ? Math.max(1, parseInt(rawPage, 10) || 1) : 1;
        const skip = rawPage ? (page - 1) * limit : Math.max(0, parseInt(rawSkip || '0', 10) || 0);

        const q = searchParams.get('q')?.trim() ?? '';
        const status = searchParams.get('status')?.trim() ?? '';
        const athleteId = searchParams.get('athleteId')?.trim() ?? '';
        const dateFrom = parseDateBound(searchParams.get('dateFrom'), 'start');
        const dateTo = parseDateBound(searchParams.get('dateTo'), 'end');
        const rawSort = searchParams.get('sort')?.trim() ?? 'startTime';
        const sortField = SORT_FIELDS.has(rawSort) ? rawSort : 'startTime';
        const direction = searchParams.get('dir') === 'asc' ? 1 : -1;

        const clauses: Record<string, unknown>[] = [];

        if (status && status !== 'all') {
            if (!VALID_STATUSES.has(status)) {
                throw new AdminApiError(400, 'Nieprawidłowy status treningu.');
            }
            clauses.push({ status });
        }

        if (athleteId) {
            clauses.push({ athleteId });
        }

        if (dateFrom || dateTo) {
            const range: Record<string, Date> = {};
            if (dateFrom) range.$gte = dateFrom;
            if (dateTo) range.$lte = dateTo;
            clauses.push({ startTime: range });
        }

        if (q) {
            const pattern = new RegExp(escapeRegex(q), 'i');
            const searchClauses: Record<string, unknown>[] = [
                { workoutName: pattern },
                { gymName: pattern },
                { feedback: pattern },
            ];
            if (mongoose.isValidObjectId(q)) {
                searchClauses.push({ _id: new mongoose.Types.ObjectId(q) });
            }
            if (q.length >= 2) {
                const matchedUsers = await User.find({ $or: [{ name: pattern }, { email: pattern }] })
                    .select('_id')
                    .limit(100)
                    .lean();
                const userIds = matchedUsers.map((u) => String(u._id));
                if (userIds.length > 0) {
                    searchClauses.push({ athleteId: { $in: userIds } });
                }
            }
            clauses.push({ $or: searchClauses });
        }

        const filter = clauses.length === 0 ? {} : clauses.length === 1 ? clauses[0] : { $and: clauses };

        const projection = Object.fromEntries(LIST_FIELDS.map((field) => [field, 1]));

        const [workoutLogs, total] = await Promise.all([
            sortField === 'athleteName'
                ? WorkoutLog.aggregate([
                      { $match: filter },
                      {
                          $addFields: {
                              _athleteObjectId: {
                                  $convert: { input: '$athleteId', to: 'objectId', onError: null, onNull: null },
                              },
                          },
                      },
                      {
                          $lookup: {
                              from: User.collection.name,
                              localField: '_athleteObjectId',
                              foreignField: '_id',
                              as: '_athleteDoc',
                              pipeline: [{ $project: { name: 1 } }],
                          },
                      },
                      {
                          $addFields: {
                              _athleteSortName: {
                                  $toLower: { $ifNull: [{ $arrayElemAt: ['$_athleteDoc.name', 0] }, ''] },
                              },
                          },
                      },
                      { $sort: { _athleteSortName: direction, startTime: -1, _id: -1 } },
                      { $skip: skip },
                      { $limit: limit },
                      { $project: projection },
                  ])
                : WorkoutLog.find(filter)
                      .sort({ [sortField]: direction, _id: -1 })
                      .skip(skip)
                      .limit(limit)
                      .select(LIST_FIELDS.join(' '))
                      .lean(),
            WorkoutLog.countDocuments(filter),
        ]);

        // `athleteId` to zwykły tekst bez `ref`, więc sportowców dociągamy osobnym zapytaniem.
        const athleteIds = Array.from(new Set(workoutLogs.map((log) => log.athleteId)))
            .filter((id): id is string => typeof id === 'string' && /^[a-f\d]{24}$/i.test(id));

        const athletes = athleteIds.length > 0
            ? await User.find({ _id: { $in: athleteIds } })
                  .select('name email avatarUrl')
                  .lean()
            : [];

        const athleteMap = new Map(athletes.map((a) => [a._id.toString(), a]));

        const populatedLogs = workoutLogs.map((log) => ({
            ...log,
            athlete: athleteMap.get(log.athleteId) || null,
        }));

        return NextResponse.json({
            data: populatedLogs,
            total,
            page,
            limit,
        });
    } catch (error) {
        return adminErrorResponse(error, 'GET /api/admin/workout-logs');
    }
}

function parseIds(raw: unknown): string[] {
    if (!Array.isArray(raw) || raw.length === 0 || raw.some((id) => typeof id !== 'string')) {
        throw new AdminApiError(400, 'Podaj listę identyfikatorów logów.');
    }
    if (raw.length > MAX_BULK) {
        throw new AdminApiError(400, `Jednorazowo można zmodyfikować najwyżej ${MAX_BULK} rekordów.`);
    }
    return raw;
}

/** Masowa zmiana statusu zaznaczonych logów treningowych. */
export async function PATCH(request: NextRequest) {
    try {
        const admin = await requireAdmin(request);
        const body = await request.json().catch(() => null);
        const ids = parseIds(body?.ids);
        const status = body?.status;
        if (typeof status !== 'string' || !VALID_STATUSES.has(status)) {
            throw new AdminApiError(400, 'Podaj prawidłowy status treningu.');
        }

        const resolved = resolveResource('workoutLogs');
        let updated = 0;
        const failed: { id: string; error: string }[] = [];

        for (const id of ids) {
            try {
                await updateRecord(resolved, id, { status }, admin);
                updated++;
            } catch (error) {
                if (!(error instanceof AdminApiError)) console.error('Bulk workout log update failed for', id, error);
                failed.push({ id, error: error instanceof AdminApiError ? error.message : 'Błąd serwera.' });
            }
        }

        return NextResponse.json({ updated, failed });
    } catch (error) {
        return adminErrorResponse(error, 'PATCH /api/admin/workout-logs');
    }
}

/** Masowe usuwanie zaznaczonych logów treningowych. */
export async function DELETE(request: NextRequest) {
    try {
        const admin = await requireAdmin(request);
        const body = await request.json().catch(() => null);
        const ids = parseIds(body?.ids);

        const resolved = resolveResource('workoutLogs');
        let deleted = 0;
        const failed: { id: string; error: string }[] = [];

        for (const id of ids) {
            try {
                await deleteRecord(resolved, id, admin);
                deleted++;
            } catch (error) {
                if (!(error instanceof AdminApiError)) console.error('Bulk workout log delete failed for', id, error);
                failed.push({ id, error: error instanceof AdminApiError ? error.message : 'Błąd serwera.' });
            }
        }

        return NextResponse.json({ deleted, failed });
    } catch (error) {
        return adminErrorResponse(error, 'DELETE /api/admin/workout-logs');
    }
}
