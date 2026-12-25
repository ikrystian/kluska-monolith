import mongoose from 'mongoose';
import { connectToDatabase } from '@/lib/mongodb';
import { getAppUrl, getAthleteAppUrl, sendEmail } from '@/lib/email';
import { productUpdateEmail } from '@/lib/email-templates';
import { localizeUpdate } from '@/lib/product-updates';
import { buildUnsubscribeUrl, recipientFilter } from '@/lib/product-updates-server';
import { createNotifications, pushNotifications } from '@/lib/notifications';
import { Notification } from '@/models/Notification';
import { ProductUpdate, type IProductUpdate } from '@/models/ProductUpdate';
import { User } from '@/models/User';

/**
 * Delivery of a published update to its recipients' notification lists and inboxes.
 *
 * Publishing only marks the update `pending`; this module does the fan-out in
 * the background, one user at a time. Progress is saved after every user (the
 * `cursor`), so a restart resumes instead of starting over, and a lease
 * (`heartbeatAt`) lets one process take over from another that died. Several
 * server instances may run the job: an update is claimed atomically.
 *
 * A scheduled update is also made live here, once its time has come.
 */

const TICK_MS = 60_000;
const BATCH_SIZE = 25;
/** A worker silent for this long is presumed dead. */
const STALE_LEASE_MS = 5 * 60_000;
/** Longest preview of the body in a notification, when there is no summary. */
const NOTIFICATION_PREVIEW = 140;

export const WHATS_NEW_PATH = '/athlete/whats-new';

/** Makes every scheduled update whose time has come live. Returns how many. */
export async function publishDueUpdates(now: Date = new Date()): Promise<number> {
  await connectToDatabase();
  const due = await ProductUpdate.find({ status: 'scheduled', publishAt: { $lte: now } })
    .select('channels')
    .lean();

  let published = 0;
  for (const update of due) {
    const anyChannel = Boolean(update.channels?.notification || update.channels?.email);
    // Guarded by the status, so two instances do not both publish it.
    const result = await ProductUpdate.updateOne(
      { _id: update._id, status: 'scheduled' },
      { $set: { status: 'published', publishedAt: now, 'delivery.state': anyChannel ? 'pending' : 'none' } }
    );
    published += result.modifiedCount;
  }
  return published;
}

function truncate(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length <= max ? flat : `${flat.slice(0, max - 1).trimEnd()}…`;
}

/** Absolute address of a stored image, for e-mail clients that cannot resolve relative paths. */
export function absoluteImageUrl(imageUrl?: string): string | undefined {
  if (!imageUrl) return undefined;
  return imageUrl.startsWith('/') ? `${getAppUrl()}${imageUrl}` : imageUrl;
}

/** Where the e-mail button leads: the update's own link, else the „Nowości” screen. */
export function emailTarget(link?: string): string {
  if (link?.startsWith('https://')) return link;
  return `${getAthleteAppUrl()}${link?.startsWith('/athlete/') ? link : WHATS_NEW_PATH}`;
}

/** Progress is written through the driver: Mongoose hooks would drop the cached list on every user. */
function saveProgress(id: mongoose.Types.ObjectId, update: Record<string, unknown>) {
  return ProductUpdate.collection.updateOne({ _id: id }, update);
}

/**
 * Takes an update that is waiting (or whose worker went silent) and delivers
 * it. Returns false when there was nothing to claim, i.e. someone else has it.
 */
export async function runDelivery(updateId: string): Promise<boolean> {
  await connectToDatabase();
  const now = new Date();

  const claimed = await ProductUpdate.findOneAndUpdate(
    {
      _id: updateId,
      status: 'published',
      $or: [
        { 'delivery.state': 'pending' },
        { 'delivery.state': 'running', 'delivery.heartbeatAt': { $lt: new Date(now.getTime() - STALE_LEASE_MS) } },
      ],
    },
    { $set: { 'delivery.state': 'running', 'delivery.heartbeatAt': now } },
    { returnDocument: 'after' }
  ).lean<IProductUpdate>();
  if (!claimed) return false;

  const id = claimed._id as unknown as mongoose.Types.ObjectId;
  const idString = String(id);
  const { notification, email } = claimed.channels ?? { notification: false, email: false };
  const publishedAt = claimed.publishedAt ? new Date(claimed.publishedAt) : now;
  const emailAvailable = Boolean(process.env.SMTP_HOST);

  try {
    if (!claimed.delivery?.startedAt) {
      // The notification list is the wider of the two, so it sets the head count.
      const recipients = await User.countDocuments(
        recipientFilter(claimed.audience, notification ? 'notification' : 'email', { createdBefore: publishedAt })
      );
      await saveProgress(id, { $set: { 'delivery.startedAt': now, 'delivery.recipients': recipients } });
    }

    let cursor = claimed.delivery?.cursor;
    for (;;) {
      const filter: Record<string, unknown> = {
        ...recipientFilter(claimed.audience, notification ? 'notification' : 'email', { createdBefore: publishedAt }),
        ...(cursor ? { _id: { $gt: cursor } } : {}),
      };
      const users = await User.find(filter)
        .sort({ _id: 1 })
        .limit(BATCH_SIZE)
        .select('name email language emailProductUpdates')
        .lean();
      if (users.length === 0) break;

      const ids = users.map((user) => String(user._id));
      // Makes a resumed batch safe: nobody gets a second notification.
      const alreadyNotified = notification
        ? new Set(
            (await Notification.find({ userId: { $in: ids }, 'metadata.updateId': idString }).select('userId').lean()).map(
              (row) => row.userId
            )
          )
        : new Set<string>();

      for (const user of users) {
        const userId = String(user._id);
        const language = user.language ?? 'pl';
        const texts = localizeUpdate(claimed, language);
        const counters = { 'delivery.notifications': 0, 'delivery.emails': 0, 'delivery.emailsFailed': 0 };

        if (notification && !alreadyNotified.has(userId)) {
          try {
            const saved = await createNotifications(
              [
                {
                  userId,
                  title: texts.title,
                  message: texts.summary || truncate(texts.body, NOTIFICATION_PREVIEW) || texts.title,
                  link: WHATS_NEW_PATH,
                  metadata: { kind: 'product-update', updateId: idString },
                },
              ],
              { push: false }
            );
            counters['delivery.notifications'] = 1;
            // Awaited here, unlike elsewhere: one user at a time, not the whole audience at once.
            await pushNotifications(saved);
          } catch (error) {
            console.error(`Product update ${idString}: notification for ${userId} failed:`, error);
          }
        }

        if (email && user.emailProductUpdates !== false && user.email) {
          const sent = emailAvailable
            ? await sendEmail(
                productUpdateEmail({
                  to: user.email,
                  name: user.name?.trim().split(/\s+/)[0] || '',
                  language,
                  title: texts.title,
                  summary: texts.summary || undefined,
                  body: texts.body || undefined,
                  ctaLabel: texts.ctaLabel || undefined,
                  imageUrl: absoluteImageUrl(claimed.imageUrl),
                  url: emailTarget(claimed.link),
                  unsubscribeUrl: buildUnsubscribeUrl(getAppUrl(), userId, language),
                })
              )
            : false;
          counters[sent ? 'delivery.emails' : 'delivery.emailsFailed'] = 1;
        }

        cursor = userId;
        await saveProgress(id, {
          $set: { 'delivery.cursor': userId, 'delivery.heartbeatAt': new Date() },
          $inc: counters,
        });
      }
    }

    await ProductUpdate.updateOne(
      { _id: id },
      { $set: { 'delivery.state': 'done', 'delivery.finishedAt': new Date() }, $unset: { 'delivery.cursor': 1, 'delivery.heartbeatAt': 1 } }
    );
  } catch (error) {
    console.error(`Product update ${idString}: delivery interrupted:`, error);
    // Hand it back at once: the next tick resumes from the cursor.
    await saveProgress(id, { $set: { 'delivery.state': 'pending' } }).catch(() => undefined);
  }
  return true;
}

/** Delivers every update that is waiting or was left by a dead worker. */
export async function runPendingDeliveries(now: Date = new Date()): Promise<void> {
  await connectToDatabase();
  const waiting = await ProductUpdate.find({
    status: 'published',
    $or: [
      { 'delivery.state': 'pending' },
      { 'delivery.state': 'running', 'delivery.heartbeatAt': { $lt: new Date(now.getTime() - STALE_LEASE_MS) } },
    ],
  })
    .select('_id')
    .lean();
  for (const update of waiting) await runDelivery(String(update._id));
}

function schedulerEnabled(): boolean {
  // Off outside production by default: a local server usually points at the
  // shared database and must not publish or send in its name.
  const flag = process.env.PRODUCT_UPDATES_SCHEDULER;
  if (flag === '1' || flag === 'true') return true;
  if (flag === '0' || flag === 'false') return false;
  return process.env.NODE_ENV === 'production';
}

const globalState = globalThis as typeof globalThis & { __productUpdatesTimer?: ReturnType<typeof setInterval> };

/** Starts the once-a-minute publisher and sender in this server process. Safe to call repeatedly. */
export function startProductUpdatesScheduler(): void {
  if (globalState.__productUpdatesTimer || !schedulerEnabled()) return;

  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await publishDueUpdates();
      await runPendingDeliveries();
    } catch (error) {
      console.error('Product updates job failed:', error);
    } finally {
      running = false;
    }
  };

  globalState.__productUpdatesTimer = setInterval(tick, TICK_MS);
  // Never keep the process alive just for this timer.
  globalState.__productUpdatesTimer.unref?.();
}
