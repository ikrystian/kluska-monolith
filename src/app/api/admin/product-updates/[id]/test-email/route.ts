import { NextRequest, NextResponse } from 'next/server';
import { adminErrorResponse, AdminApiError, requireAdmin } from '@/lib/admin/guard';
import { getAppUrl, sendEmail } from '@/lib/email';
import { productUpdateEmail } from '@/lib/email-templates';
import { connectToDatabase } from '@/lib/mongodb';
import { localizeUpdate } from '@/lib/product-updates';
import { findUpdateOrThrow } from '@/lib/product-updates-admin';
import { absoluteImageUrl, emailTarget } from '@/lib/product-updates-delivery';
import { buildUnsubscribeUrl } from '@/lib/product-updates-server';

type RouteContext = { params: Promise<{ id: string }> };

/** POST /api/admin/product-updates/:id/test-email  { language? } — wysyła e-mail z nowością tylko do administratora. */
export async function POST(request: NextRequest, { params }: RouteContext) {
  try {
    const admin = await requireAdmin(request);
    const { id } = await params;
    const body = await request.json().catch(() => null);
    const language = body?.language === 'en' || body?.language === 'de' ? body.language : 'pl';

    if (!process.env.SMTP_HOST) {
      throw new AdminApiError(503, 'Poczta nie jest skonfigurowana na serwerze (brak SMTP_HOST).');
    }

    await connectToDatabase();
    const doc = await findUpdateOrThrow(id);
    const texts = localizeUpdate(doc, language);

    const sent = await sendEmail(
      productUpdateEmail({
        to: admin.email,
        name: admin.name?.trim().split(/\s+/)[0] || '',
        language,
        title: texts.title,
        summary: texts.summary || undefined,
        body: texts.body || undefined,
        ctaLabel: texts.ctaLabel || undefined,
        imageUrl: absoluteImageUrl(doc.imageUrl || undefined),
        url: emailTarget(doc.link || undefined),
        unsubscribeUrl: buildUnsubscribeUrl(getAppUrl(), admin.id, language),
      })
    );
    if (!sent) throw new AdminApiError(502, 'Nie udało się wysłać wiadomości. Sprawdź logi serwera.');

    return NextResponse.json({ ok: true, to: admin.email });
  } catch (error) {
    return adminErrorResponse(error, 'POST /api/admin/product-updates/[id]/test-email');
  }
}
