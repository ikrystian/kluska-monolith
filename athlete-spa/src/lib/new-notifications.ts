export interface ListNotification {
  _id: string;
  title: string;
  message: string;
  link?: string;
  isRead: boolean;
  pushed?: boolean;
  createdAt: string;
}

/** After a longer break only the newest entries go to the tray; the rest wait in the bell. */
const MAX_AT_ONCE = 3;

/**
 * Which entries to show in the tray, and the new "seen until" mark. The very
 * first list on a phone only sets the mark: old entries aren't news.
 */
export function selectNewNotifications(
  list: ListNotification[],
  state: { seenUntil: string | null; pushedIds: ReadonlySet<string>; receivesPush: boolean }
): { fresh: ListNotification[]; seenUntil: string } {
  const { seenUntil, pushedIds, receivesPush } = state;
  // ISO timestamps in UTC, so they compare as text.
  const newest = list.reduce((max, entry) => (entry.createdAt > max ? entry.createdAt : max), seenUntil ?? '');
  if (seenUntil === null) return { fresh: [], seenUntil: newest };

  const fresh = list
    .filter(
      (entry) =>
        !entry.isRead && entry.createdAt > seenUntil && !pushedIds.has(entry._id) && !(entry.pushed && receivesPush)
    )
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .slice(0, MAX_AT_ONCE);
  return { fresh, seenUntil: newest };
}

/** A stable 32-bit id from the entry's ObjectId (its counter), clear of the fixed reminder ids (7xxx). */
export function trayId(objectId: string): number {
  return 1_000_000 + parseInt(objectId.slice(-6), 16);
}
