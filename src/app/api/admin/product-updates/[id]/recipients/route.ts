import { NextRequest, NextResponse } from 'next/server';
import { adminErrorResponse, requireAdmin } from '@/lib/admin/guard';
import { connectToDatabase } from '@/lib/mongodb';
import { findUpdateOrThrow } from '@/lib/product-updates-admin';
import { countRecipients } from '@/lib/product-updates-server';

type RouteContext = { params: Promise<{ id: string }> };

/** GET /api/admin/product-updates/:id/recipients — ilu osób dostanie nowość każdym kanałem (dla okna publikacji). */
export async function GET(request: NextRequest, { params }: RouteContext) {
  try {
    await requireAdmin(request);
    const { id } = await params;

    await connectToDatabase();
    const doc = await findUpdateOrThrow(id);
    return NextResponse.json({ recipients: await countRecipients(doc.audience) });
  } catch (error) {
    return adminErrorResponse(error, 'GET /api/admin/product-updates/[id]/recipients');
  }
}
