import assert from 'node:assert/strict';
import test from 'node:test';
import { selectNewNotifications, trayId, type ListNotification } from '../src/lib/new-notifications';

const entry = (n: number, rest: Partial<ListNotification> = {}): ListNotification => ({
  _id: `65a000000000000000000${String(n).padStart(3, '0')}`,
  title: `t${n}`,
  message: 'm',
  isRead: false,
  createdAt: `2026-12-25T10:00:0${n}.000Z`,
  ...rest,
});
const at = (n: number) => entry(n).createdAt;
const select = (list: ListNotification[], rest: Partial<Parameters<typeof selectNewNotifications>[1]> = {}) => {
  const result = selectNewNotifications(list, { seenUntil: at(1), pushedIds: new Set(), receivesPush: true, ...rest });
  return { titles: result.fresh.map((e) => e.title), seenUntil: result.seenUntil };
};

test('the first list only sets the mark, and an empty one still lets the next entry through', () => {
  assert.deepEqual(select([entry(2)], { seenUntil: null }), { titles: [], seenUntil: at(2) });
  const { seenUntil } = select([], { seenUntil: null });
  assert.deepEqual(select([entry(2)], { seenUntil }).titles, ['t2']);
});

test('shows only unread entries newer than the mark, once', () => {
  const list = [entry(3, { isRead: true }), entry(2), entry(1)];
  assert.deepEqual(select(list), { titles: ['t2'], seenUntil: at(3) });
  assert.deepEqual(select(list, { seenUntil: at(3) }).titles, []);
});

test('skips what already came as a push, unless this phone gets none', () => {
  assert.deepEqual(select([entry(2, { pushed: true })]).titles, []);
  assert.deepEqual(select([entry(2)], { pushedIds: new Set([entry(2)._id]) }).titles, []);
  assert.deepEqual(select([entry(2, { pushed: true })], { receivesPush: false }).titles, ['t2']);
});

test('shows at most the three newest', () => {
  assert.deepEqual(select([2, 3, 4, 5, 6].map((n) => entry(n))).titles, ['t6', 't5', 't4']);
});

test('tray ids fit a Java int and stay clear of the reminder ids', () => {
  const id = trayId('65a0000000000000ffffffff');
  assert.ok(id > 10_000 && id <= 2_147_483_647);
});
