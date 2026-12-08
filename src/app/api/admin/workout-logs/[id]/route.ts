import { NextRequest, NextResponse } from 'next/server';
import { adminErrorResponse, requireAdmin } from '@/lib/admin/guard';
import { deleteRecord, getRecord, recordLabel, resolveResource, serializeRecord, updateRecord } from '@/lib/admin/records';

type Context = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: Context) {
    try {
        await requireAdmin(request);
        const { id } = await params;
        const resolved = resolveResource('workoutLogs');
        const doc = await getRecord(resolved, id);
        return NextResponse.json({
            data: { ...serializeRecord(resolved, doc), _label: recordLabel(resolved, doc) },
        });
    } catch (error) {
        return adminErrorResponse(error, 'GET /api/admin/workout-logs/[id]');
    }
}

export async function PATCH(request: NextRequest, { params }: Context) {
    try {
        const admin = await requireAdmin(request);
        const { id } = await params;
        const resolved = resolveResource('workoutLogs');
        const saved = await updateRecord(resolved, id, await request.json().catch(() => null), admin);
        return NextResponse.json({
            data: { ...serializeRecord(resolved, saved), _label: recordLabel(resolved, saved) },
        });
    } catch (error) {
        return adminErrorResponse(error, 'PATCH /api/admin/workout-logs/[id]');
    }
}

export async function DELETE(request: NextRequest, { params }: Context) {
    try {
        const admin = await requireAdmin(request);
        const { id } = await params;
        await deleteRecord(resolveResource('workoutLogs'), id, admin);
        return NextResponse.json({ success: true });
    } catch (error) {
        return adminErrorResponse(error, 'DELETE /api/admin/workout-logs/[id]');
    }
}
