import { NextRequest, NextResponse } from 'next/server';
import { adminErrorResponse, AdminApiError, requireAdmin } from '@/lib/admin/guard';
import { connectToDatabase } from '@/lib/mongodb';
import { productUpdateInputSchema } from '@/lib/product-updates';
import { CLEARABLE_FIELDS, auditUpdate, findUpdateOrThrow, toAdminData } from '@/lib/product-updates-admin';
import { Notification } from '@/models/Notification';
import { ProductUpdate } from '@/models/ProductUpdate';

type RouteContext = { params: Promise<{ id: string }> };

/**
 * PATCH /api/admin/product-updates/:id
 *
 * Zmienia treść (podane pola nakładają się na zapisane i są walidowane jako
 * całość). `{ status: 'draft' }` odwołuje zaplanowaną publikację. Opublikowaną
 * nowość można poprawiać, ale odbiorcy zostają ci, do których już trafiła.
 */
export async function PATCH(request: NextRequest, { params }: RouteContext) {
  try {
    const admin = await requireAdmin(request);
    const { id } = await params;

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new AdminApiError(400, 'Nieprawidłowe dane.');

    await connectToDatabase();
    const doc = await findUpdateOrThrow(id);

    if (body.status === 'draft') {
      if (doc.status !== 'scheduled') throw new AdminApiError(409, 'Tylko zaplanowaną publikację można odwołać.');
      doc.status = 'draft';
      doc.publishAt = null;
      await doc.save();
      await auditUpdate(admin, 'update', { id, title: doc.title }, 'odwołał(a) zaplanowaną publikację', ['status']);
      return NextResponse.json({ update: await toAdminData(doc) });
    }

    const stored = doc.toObject();
    const parsed = productUpdateInputSchema.safeParse({ ...stored, ...body });
    if (!parsed.success) throw new AdminApiError(400, parsed.error.issues[0]?.message ?? 'Nieprawidłowe dane.');

    const next: Record<string, unknown> = { ...parsed.data };
    // Whom the update was delivered to is a fact by now.
    if (doc.status === 'published') next.audience = doc.audience;

    const changedFields = Object.keys(next).filter(
      (key) => JSON.stringify(next[key] ?? null) !== JSON.stringify((stored as Record<string, unknown>)[key] ?? null)
    );

    doc.set(next);
    for (const field of CLEARABLE_FIELDS) {
      if (parsed.data[field] === undefined) doc.set(field, undefined);
    }
    if (Object.keys(parsed.data.translations ?? {}).length === 0) doc.set('translations', undefined);
    await doc.save();

    await auditUpdate(admin, 'update', { id, title: doc.title }, 'zmienił(a)', changedFields);
    return NextResponse.json({ update: await toAdminData(doc) });
  } catch (error) {
    return adminErrorResponse(error, 'PATCH /api/admin/product-updates/[id]');
  }
}

/** DELETE /api/admin/product-updates/:id — usuwa nowość razem z wpisami, które zostawiła w dzwonku. */
export async function DELETE(request: NextRequest, { params }: RouteContext) {
  try {
    const admin = await requireAdmin(request);
    const { id } = await params;

    await connectToDatabase();
    const doc = await findUpdateOrThrow(id);
    if (doc.delivery?.state === 'running') {
      throw new AdminApiError(409, 'Nowość jest właśnie rozsyłana. Poczekaj, aż wysyłka się skończy.');
    }

    await ProductUpdate.deleteOne({ _id: id });
    await Notification.deleteMany({ 'metadata.updateId': id });
    await auditUpdate(admin, 'delete', { id, title: doc.title }, 'usunął/usunęła');
    return NextResponse.json({ ok: true });
  } catch (error) {
    return adminErrorResponse(error, 'DELETE /api/admin/product-updates/[id]');
  }
}
