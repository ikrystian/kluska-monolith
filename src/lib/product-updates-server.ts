import { createHmac, timingSafeEqual } from 'crypto';
import { connectToDatabase } from '@/lib/mongodb';
import { cached, cacheKeys } from '@/lib/server-cache';
import { ProductUpdate } from '@/models/ProductUpdate';
import { User } from '@/models/User';
import { audienceRoles } from '@/lib/product-updates';
import type { RequestUser } from '@/lib/api-auth';
import type { LiveProductUpdate, UpdateAudience } from '@/lib/product-updates';

/** Short, so an edited or newly published update reaches other server instances soon. */
const UPDATES_TTL_MS = 60_000;
/** The history screen is a short list, not an archive. */
const LIST_LIMIT = 50;

interface PublishedUpdate extends Omit<LiveProductUpdate, 'isNew'> {
  audience: UpdateAudience;
}

async function loadPublished(): Promise<PublishedUpdate[]> {
  await connectToDatabase();
  const docs = await ProductUpdate.find({ status: 'published', publishedAt: { $ne: null } })
    .sort({ publishedAt: -1 })
    .limit(LIST_LIMIT)
    .lean();

  return docs.map((doc) => ({
    id: String(doc._id),
    title: doc.title,
    summary: doc.summary || undefined,
    body: doc.body || undefined,
    imageUrl: doc.imageUrl || undefined,
    ctaLabel: doc.ctaLabel || undefined,
    link: doc.link || undefined,
    requiresAppVersion: doc.requiresAppVersion || undefined,
    translations: doc.translations ? JSON.parse(JSON.stringify(doc.translations)) : undefined,
    audience: doc.audience ?? 'all',
    publishedAt: new Date(doc.publishedAt!).toISOString(),
  }));
}

function addressedTo(audience: UpdateAudience, role: RequestUser['role']): boolean {
  if (audience === 'all') return true;
  return audience === (role === 'trainer' ? 'trainers' : 'athletes') && role !== 'admin';
}

/** Published updates for this user, newest first, each marked new or already seen. */
export async function getUpdatesFor(user: Pick<RequestUser, 'id' | 'role'>): Promise<LiveProductUpdate[]> {
  const [published, account] = await Promise.all([
    cached(cacheKeys.productUpdates, { ttlMs: UPDATES_TTL_MS }, loadPublished),
    User.findById(user.id).select('productUpdatesSeenAt createdAt').lean(),
  ]);

  // Nothing published before the account existed counts as news to its owner.
  const since = Math.max(
    account?.productUpdatesSeenAt ? new Date(account.productUpdatesSeenAt).getTime() : 0,
    account?.createdAt ? new Date(account.createdAt).getTime() : 0
  );

  return published
    .filter((update) => addressedTo(update.audience, user.role))
    .map(({ audience: _audience, ...update }) => ({ ...update, isNew: new Date(update.publishedAt).getTime() > since }));
}

/**
 * Moves the user's „seen” mark forward to `upTo` (the newest update they were
 * shown), never past now and never backwards. Using what was shown, rather
 * than the time of the request, keeps an update published in between unread.
 */
export async function markUpdatesSeen(userId: string, upTo?: Date | null): Promise<void> {
  const now = new Date();
  const target = upTo && upTo.getTime() < now.getTime() ? upTo : now;
  await User.updateOne(
    { _id: userId, $or: [{ productUpdatesSeenAt: { $lt: target } }, { productUpdatesSeenAt: { $exists: false } }] },
    { $set: { productUpdatesSeenAt: target } }
  );
}

export type DeliveryChannel = 'app' | 'notification' | 'email';

/**
 * Who an update reaches through a channel. Guests are per-device accounts with
 * no address and no history, so only the in-app sheet is for them. Accounts
 * with an unconfirmed address are skipped like everywhere else in the app.
 * E-mails are on unless the user switched them off.
 */
export function recipientFilter(
  audience: UpdateAudience,
  channel: DeliveryChannel,
  options: { createdBefore?: Date } = {}
): Record<string, unknown> {
  const filter: Record<string, unknown> = { role: { $in: audienceRoles(audience) } };
  if (channel !== 'app') {
    filter.isGuest = { $ne: true };
    filter.emailVerified = { $ne: false };
  }
  if (channel === 'email') filter.emailProductUpdates = { $ne: false };
  if (options.createdBefore) filter.createdAt = { $lte: options.createdBefore };
  return filter;
}

export async function countRecipients(audience: UpdateAudience): Promise<Record<DeliveryChannel, number>> {
  await connectToDatabase();
  const [app, notification, email] = await Promise.all([
    User.countDocuments(recipientFilter(audience, 'app')),
    User.countDocuments(recipientFilter(audience, 'notification')),
    User.countDocuments(recipientFilter(audience, 'email')),
  ]);
  return { app, notification, email };
}

/* ------------------------------------------------------------ unsubscribe */

function unsubscribeSecret(): string {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error('NEXTAUTH_SECRET is not set.');
  return secret;
}

function signUnsubscribe(userId: string): string {
  return createHmac('sha256', unsubscribeSecret()).update(`product-updates-unsubscribe:${userId}`).digest('base64url');
}

export function verifyUnsubscribe(userId: string, signature: string): boolean {
  const expected = Buffer.from(signUnsubscribe(userId));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** Link from the footer of every announcement e-mail; works without signing in. */
export function buildUnsubscribeUrl(baseUrl: string, userId: string, language: string): string {
  const query = new URLSearchParams({ u: userId, s: signUnsubscribe(userId), l: language });
  return `${baseUrl}/api/product-updates/unsubscribe?${query.toString()}`;
}
