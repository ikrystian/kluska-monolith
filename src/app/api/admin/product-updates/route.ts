import { NextRequest, NextResponse } from 'next/server';
import { adminErrorResponse, AdminApiError, requireAdmin } from '@/lib/admin/guard';
import { connectToDatabase } from '@/lib/mongodb';
import { productUpdateInputSchema } from '@/lib/product-updates';
import { auditUpdate, toAdminData } from '@/lib/product-updates-admin';
import { ProductUpdate } from '@/models/ProductUpdate';

/** GET /api/admin/product-updates — wszystkie nowości: szkice, zaplanowane i opublikowane. */
export async function GET(request: NextRequest) {
  try {
    await requireAdmin(request);
    await connectToDatabase();
    const docs = await ProductUpdate.find().sort({ createdAt: -1 });
    return NextResponse.json({ updates: await Promise.all(docs.map(toAdminData)) });
  } catch (error) {
    return adminErrorResponse(error, 'GET /api/admin/product-updates');
  }
}

/** POST /api/admin/product-updates — zapisuje nową nowość jako szkic. */
export async function POST(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new AdminApiError(400, 'Nieprawidłowe dane.');

    const parsed = productUpdateInputSchema.safeParse(body);
    if (!parsed.success) throw new AdminApiError(400, parsed.error.issues[0]?.message ?? 'Nieprawidłowe dane.');

    await connectToDatabase();
    const doc = await ProductUpdate.create({ ...parsed.data, status: 'draft' });
    await auditUpdate(admin, 'create', { id: String(doc._id), title: doc.title }, 'utworzył(a)');
    return NextResponse.json({ update: await toAdminData(doc) }, { status: 201 });
  } catch (error) {
    return adminErrorResponse(error, 'POST /api/admin/product-updates');
  }
}
