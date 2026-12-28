import { NextResponse } from 'next/server';
import { getRequestUser } from '@/lib/api-auth';
import { connectToDatabase } from '@/lib/mongodb';
import { hiddenProfileIds } from '@/lib/profile-visibility';
import { User } from '@/models/User';

export async function GET(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const viewer = await getRequestUser(request);
        if (!viewer) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { id } = await params;
        const gymId = id;

        if (!gymId) {
            return NextResponse.json({ error: 'Gym ID is required' }, { status: 400 });
        }

        await connectToDatabase();

        // Find users who have the gymId in their favoriteGymIds array
        // Select only name and avatarUrl to minimize data transfer and privacy exposure
        const users = await User.find({
            favoriteGymIds: gymId,
            _id: { $nin: await hiddenProfileIds(viewer) },
        }).select('name avatarUrl').lean();

        return NextResponse.json(users.map(({ _id, name, avatarUrl }) => ({ _id, id: _id, name, avatarUrl })));
    } catch (error) {
        console.error('Error fetching gym favorites:', error);
        return NextResponse.json(
            { error: 'Failed to fetch gym favorites' },
            { status: 500 }
        );
    }
}
