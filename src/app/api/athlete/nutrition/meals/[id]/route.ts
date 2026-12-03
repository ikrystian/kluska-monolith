import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser } from '@/lib/api-auth';
import { connectToDatabase } from '@/lib/mongodb';
import { SavedMeal } from '@/models/SavedMeal';

// DELETE /api/athlete/nutrition/meals/[id] — removes a meal the athlete saved
// from their diary. Entries already logged from it stay in the diary.
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const user = await getRequestUser(request);
        if (!user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { id } = await params;
        if (!/^[a-f\d]{24}$/i.test(id)) {
            return NextResponse.json({ error: 'Meal not found' }, { status: 404 });
        }

        await connectToDatabase();

        const deleted = await SavedMeal.findOneAndDelete({ _id: id, trainerId: user.id, fromDiary: true });
        if (!deleted) {
            return NextResponse.json({ error: 'Meal not found' }, { status: 404 });
        }

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Error deleting saved meal:', error);
        return NextResponse.json({ error: 'Failed to delete meal' }, { status: 500 });
    }
}
