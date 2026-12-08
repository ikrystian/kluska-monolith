import { AuditLog } from '@/models/AuditLog';
import { ProductUpdate, type IProductUpdate } from '@/models/ProductUpdate';
import { User } from '@/models/User';
import { AdminApiError } from '@/lib/admin/guard';
import { recipientFilter } from '@/lib/product-updates-server';
import type { RequestUser } from '@/lib/api-auth';
import type { ProductUpdateData } from '@/lib/product-updates';

export const UPDATE_RESOURCE = 'productUpdates';

/** Writes the admin-panel trail entry; it must never block the change itself. */
export async function auditUpdate(
  admin: RequestUser,
  action: 'create' | 'update' | 'delete',
  update: { id: string; title: string },
  detail: string,
  changedFields: string[] = []
) {
  try {
    await AuditLog.create({
      adminId: admin.id,
      adminName: admin.name || admin.email,
      action,
      resource: UPDATE_RESOURCE,
      recordId: update.id,
      recordLabel: update.title,
      changedFields,
      summary: `${admin.name || admin.email} ${detail}: Nowość „${update.title}”`,
    });
  } catch (error) {
    console.error('Failed to write audit log:', error);
  }
}

export async function findUpdateOrThrow(id: string): Promise<IProductUpdate> {
  const doc = /^[a-f\d]{24}$/i.test(id) ? await ProductUpdate.findById(id) : null;
  if (!doc) throw new AdminApiError(404, 'Nie znaleziono nowości.');
  return doc;
}

/** The update for the admin list, with how many of its recipients opened „Co nowego”. */
export async function toAdminData(doc: IProductUpdate): Promise<ProductUpdateData> {
  const data = doc.toJSON() as unknown as ProductUpdateData;
  if (doc.status === 'published' && doc.publishedAt) {
    const base = recipientFilter(doc.audience, 'notification', { createdBefore: doc.publishedAt });
    const [seenCount, audienceSize] = await Promise.all([
      User.countDocuments({ ...base, productUpdatesSeenAt: { $gte: doc.publishedAt } }),
      User.countDocuments(base),
    ]);
    data.seenCount = seenCount;
    data.audienceSize = audienceSize;
  }
  return data;
}

/** Optional fields an emptied form leaves out; they have to be removed, not kept. */
export const CLEARABLE_FIELDS = ['summary', 'body', 'imageUrl', 'ctaLabel', 'link', 'requiresAppVersion'] as const;
