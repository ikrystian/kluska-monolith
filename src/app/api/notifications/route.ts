import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser } from '@/lib/api-auth';
import dbConnect from '@/lib/db';
import { Notification } from '@/models';
import { jsonWithEtag } from '@/lib/http-cache';
import { getUserSummaries } from '@/lib/friends';
import { createNotifications } from '@/lib/notifications';

export async function GET(req: NextRequest) {
    try {
        const user = await getRequestUser(req);
        if (!user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        await dbConnect();

        const { searchParams } = new URL(req.url);
        const limit = parseInt(searchParams.get('limit') || '20');
        const skip = parseInt(searchParams.get('skip') || '0');
        const unreadOnly = searchParams.get('unreadOnly') === 'true';

        const query: any = { userId: user.id };
        if (unreadOnly) {
            query.isRead = false;
        }

        const [notifications, total, unreadCount] = await Promise.all([
            Notification.find(query)
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit),
            Notification.countDocuments(query),
            Notification.countDocuments({ userId: user.id, isRead: false }),
        ]);

        // Notifications about a person carry their picture and name for the row.
        const actors = await getUserSummaries(notifications.flatMap(n => (n.actorId ? [n.actorId] : [])));
        const data = notifications.map(n => {
            const actor = n.actorId ? actors.get(n.actorId) : undefined;
            return {
                ...n.toJSON(),
                ...(actor ? { actor: { id: actor.userId, name: actor.displayName, avatarUrl: actor.avatarUrl } } : {}),
            };
        });

        // Polled by every open app: an unchanged list goes back as an empty 304.
        return jsonWithEtag(req, {
            data,
            meta: {
                total,
                unreadCount,
                limit,
                skip
            }
        });
    } catch (error) {
        console.error('Error fetching notifications:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}

/** Bulk update of the caller's own notifications: `{ isRead: true }` marks every unread one as read. */
export async function PATCH(req: NextRequest) {
    try {
        const user = await getRequestUser(req);
        if (!user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const body = await req.json();
        if (body.isRead !== true) {
            return NextResponse.json({ error: 'Only { isRead: true } is supported' }, { status: 400 });
        }

        await dbConnect();
        const result = await Notification.updateMany(
            { userId: user.id, isRead: false },
            { $set: { isRead: true } }
        );

        return NextResponse.json({ data: { modified: result.modifiedCount } });
    } catch (error) {
        console.error('Error marking notifications as read:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    try {
        const user = await getRequestUser(req);
        // Allow admins to create notifications for anyone, or users for themselves (unlikely but possible)
        // For now, let's say only system actions create notifications, but this endpoint is useful for testing
        // or if we have a client-side trigger (though usually backend triggers notifications).

        // Ideally, notifications are created by other backend services. 
        // If we want to allow an admin to send a notification via UI, we need to check admin role.

        if (!user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        await dbConnect();
        const body = await req.json();

        // Basic validation
        if (!body.userId || !body.title || !body.message) {
            return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
        }

        // Security check: Only admin can send to others, or user to themselves
        if (user.role !== 'admin' && body.userId !== user.id) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        const [notification] = await createNotifications([{
            userId: body.userId,
            type: body.type || 'info',
            title: body.title,
            message: body.message,
            link: body.link,
            metadata: body.metadata,
        }]);

        return NextResponse.json({ data: notification }, { status: 201 });
    } catch (error) {
        console.error('Error creating notification:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}
