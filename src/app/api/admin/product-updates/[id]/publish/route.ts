import { NextRequest, NextResponse } from 'next/server';
import { adminErrorResponse, AdminApiError, requireAdmin } from '@/lib/admin/guard';
import { connectToDatabase } from '@/lib/mongodb';
import { productUpdateInputSchema, publishInputSchema } from '@/lib/product-updates';
import { auditUpdate, findUpdateOrThrow, toAdminData } from '@/lib/product-updates-admin';
import { runDelivery } from '@/lib/product-updates-delivery';
import { ProductUpdate } from '@/models/ProductUpdate';

type RouteContext = { params: Promise<{ id: string }> };

/**
 * POST /api/admin/product-updates/:id/publish  { publishAt?, notification, email }
 *
 * Publikuje od razu albo planuje na `publishAt` (w przyszłości) i zapisuje,
 * którymi kanałami nowość ma dodatkowo dotrzeć. Rozsyłka idzie w tle.
 */
export async function POST(request: NextRequest, { params }: RouteContext) {
  try {
    const admin = await requireAdmin(request);
    const { id } = await params;

    const parsed = publishInputSchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) throw new AdminApiError(400, 'Nieprawidłowe dane.');
    const { notification, email } = parsed.data;

    let publishAt: Date | null = null;
    if (parsed.data.publishAt) {
      publishAt = new Date(parsed.data.publishAt);
      if (Number.isNaN(publishAt.getTime())) throw new AdminApiError(400, 'Nieprawidłowa data publikacji.');
      if (publishAt.getTime() <= Date.now()) publishAt = null;
    }

    await connectToDatabase();
    const doc = await findUpdateOrThrow(id);
    if (doc.status === 'published') throw new AdminApiError(409, 'Ta nowość jest już opublikowana.');

    // What is saved may predate a stricter rule; nothing invalid goes live.
    const valid = productUpdateInputSchema.safeParse(JSON.parse(JSON.stringify(doc.toObject())));
    if (!valid.success) throw new AdminApiError(400, valid.error.issues[0]?.message ?? 'Nowość jest niekompletna.');

    const now = new Date();
    const anyChannel = notification || email;
    const set = publishAt
      ? { status: 'scheduled', publishAt, publishedAt: null, channels: { notification, email } }
      : {
          status: 'published',
          publishAt: null,
          publishedAt: now,
          channels: { notification, email },
          'delivery.state': anyChannel ? 'pending' : 'none',
        };

    // Atomic: a double click, or two admins, publish (and so send) once.
    const updated = await ProductUpdate.findOneAndUpdate(
      { _id: id, status: { $in: ['draft', 'scheduled'] } },
      { $set: set },
      { returnDocument: 'after' }
    );
    if (!updated) throw new AdminApiError(409, 'Ta nowość jest już opublikowana.');

    const detail = publishAt ? `zaplanował(a) publikację na ${publishAt.toISOString()}` : 'opublikował(a)';
    await auditUpdate(admin, 'update', { id, title: updated.title }, detail, ['status', 'channels']);

    // Not awaited: the answer must not wait for thousands of e-mails.
    if (!publishAt && anyChannel) {
      void runDelivery(id).catch((error) => console.error('Product update delivery failed:', error));
    }

    return NextResponse.json({ update: await toAdminData(updated) });
  } catch (error) {
    return adminErrorResponse(error, 'POST /api/admin/product-updates/[id]/publish');
  }
}
