import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { AdminApiError, adminErrorResponse, requireAdmin } from '@/lib/admin/guard';
import { connectToDatabase } from '@/lib/mongodb';
import { HealthConnection } from '@/models/HealthConnection';
import { HealthConsentEvent } from '@/models/HealthConsentEvent';
import { HealthProfile } from '@/models/HealthProfile';

const MAX_EVENTS = 100;

/**
 * GET /api/admin/users/:id/health — which health sources the user has linked
 * and what they consented to. Never any health values: the privacy policy
 * (section 7) names everyone who may see those, and administrators are not
 * among them. Fields are picked one by one so a new one cannot slip out.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin(request);
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) throw new AdminApiError(400, 'Nieprawidłowy identyfikator użytkownika.');
    await connectToDatabase();

    const [connections, profile, events] = await Promise.all([
      HealthConnection.find({ userId: id })
        .select('provider status grantedScopes devices.model devices.enabledAt devices.lastUploadAt lastSuccessAt lastErrorCode createdAt')
        .lean(),
      HealthProfile.findOne({ userId: id }).select('consent sharing timeZone').lean(),
      HealthConsentEvent.find({ userId: id })
        .select('type provider consentVersion reason at')
        .sort({ at: -1 })
        .limit(MAX_EVENTS)
        .lean(),
    ]);

    return NextResponse.json({
      connections: connections.map((connection) => ({
        provider: connection.provider,
        status: connection.status,
        scopes: connection.grantedScopes ?? [],
        devices: (connection.devices ?? []).map(({ model, enabledAt, lastUploadAt }) => ({ model, enabledAt, lastUploadAt })),
        connectedAt: connection.createdAt,
        lastSuccessAt: connection.lastSuccessAt,
        lastErrorCode: connection.lastErrorCode,
      })),
      consent: profile?.consent?.acceptedAt
        ? { version: profile.consent.version, acceptedAt: profile.consent.acceptedAt }
        : null,
      sharing: profile?.sharing?.enabled
        ? { trainerId: profile.sharing.trainerId, grantedAt: profile.sharing.grantedAt }
        : null,
      timeZone: profile?.timeZone ?? null,
      events: events.map(({ type, provider, consentVersion, reason, at }) => ({ type, provider, consentVersion, reason, at })),
    });
  } catch (error) {
    return adminErrorResponse(error, 'GET /api/admin/users/[id]/health');
  }
}
