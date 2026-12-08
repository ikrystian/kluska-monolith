
import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { connectToDatabase } from '@/lib/mongodb';
import { User } from '@/models/User';
import { AchievementBadge } from '@/models/AchievementBadge';
import { AchievementTrack } from '@/models/AchievementTrack';

export async function GET(request: NextRequest) {
    try {
        const session = await getServerSession(authOptions);

        if (!session?.user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        await connectToDatabase();

        const currentUser = await User.findById(session.user.id);
        if (!currentUser || currentUser.role !== 'admin') {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        const [badges, tracks] = await Promise.all([
            AchievementBadge.find({}).sort({ category: 1, name: 1 }),
            AchievementTrack.find({ 'tiers.badgeId': { $exists: true } }).select('title tiers').lean(),
        ]);

        // Do którego poziomu ścieżki osiągnięć odznaka jest przypięta — lista pokazuje ścieżkę i poziom.
        const linkedTrack = new Map(
            tracks.flatMap(track =>
                track.tiers.flatMap(tier =>
                    tier.badgeId ? [[tier.badgeId, { trackTitle: track.title, tierName: tier.name }] as const] : []
                )
            )
        );

        return NextResponse.json(
            badges.map(badge => {
                const link = linkedTrack.get(badge._id.toString());
                return {
                    ...badge.toJSON(),
                    linkedTo: link ? `${link.trackTitle} · ${link.tierName}` : null,
                    trackTitle: link?.trackTitle ?? null,
                    tierName: link?.tierName ?? null,
                };
            })
        );
    } catch (error) {
        console.error('Error fetching badges:', error);
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        );
    }
}

export async function POST(request: NextRequest) {
    try {
        const session = await getServerSession(authOptions);

        if (!session?.user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        await connectToDatabase();

        const currentUser = await User.findById(session.user.id);
        if (!currentUser || currentUser.role !== 'admin') {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        const body = await request.json();

        // Basic validation
        if (!body.name || !body.description || !body.category || !body.requirement || body.pointsReward === undefined) {
            return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
        }

        const newBadge = await AchievementBadge.create(body);

        return NextResponse.json(newBadge, { status: 201 });
    } catch (error) {
        console.error('Error creating badge:', error);
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        );
    }
}
