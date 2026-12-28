import assert from 'node:assert/strict';
import test from 'node:test';
import { mergeActiveWorkouts } from '../src/lib/active-workout-merge';
import type { WorkoutLog } from '../src/lib/types';

const log = (id: string, extra: Record<string, unknown> = {}) => ({ id, athleteId: 'ania', status: 'in-progress', exercises: [], ...extra }) as unknown as WorkoutLog;
const quiet = { hasUnsent: () => false, isClosed: () => false };

test('the copy on the phone comes first and replaces the older one from the server', () => {
  const local = { log: log('a', { note: 'phone' }), syncedAt: '2026-12-26T10:00:05.000Z' };
  const listed = [log('b'), log('a', { note: 'server', updatedAt: '2026-12-26T10:00:05.000Z' })];
  const merged = mergeActiveWorkouts(listed, local, quiet) as any[];
  assert.deepEqual(merged.map((item) => [item.id, item.note]), [['a', 'phone'], ['b', undefined]]);
});

test('a workout started without a network is running although no list has it', () => {
  assert.deepEqual(mergeActiveWorkouts([], { log: log('a') }, quiet).map((item) => item.id), ['a']);
});

test('continued on another device: the later version from the server wins', () => {
  const local = { log: log('a', { note: 'phone' }), syncedAt: '2026-12-26T10:00:05.000Z' };
  const listed = [log('a', { note: 'server', updatedAt: '2026-12-26T10:09:00.000Z' })];
  assert.equal((mergeActiveWorkouts(listed, local, quiet)[0] as any).note, 'server');
  // …unless this phone still has something to send.
  assert.equal((mergeActiveWorkouts(listed, local, { ...quiet, hasUnsent: () => true })[0] as any).note, 'phone');
});

test('a workout finished here does not come back with an older list', () => {
  const isClosed = (id: string) => id === 'a';
  assert.deepEqual(mergeActiveWorkouts([log('a'), log('b')], { log: log('a') }, { ...quiet, isClosed }).map((item) => item.id), ['b']);
});
