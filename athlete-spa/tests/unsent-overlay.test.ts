import assert from 'node:assert/strict';
import test from 'node:test';
import type { QueuedMutation } from '../src/lib/mutation-queue';
import { overlayDoc, overlayList } from '../src/lib/unsent-overlay';

let counter = 0;
const write = (method: QueuedMutation['method'], docId: string, body?: Record<string, unknown>) =>
  ({ id: String((counter += 1)), method, collection: 'workoutLogs', docId, body, createdAt: 0, userId: 'ania', rev: 1 }) as QueuedMutation;

const server = [
  { id: 'a', athleteId: 'ania', status: 'completed', endTime: '2026-12-20T10:00:00.000Z' },
  { id: 'b', athleteId: 'ania', status: 'in-progress', endTime: undefined },
];

test('nothing unsent: the very same array comes back', () => {
  assert.equal(overlayList(server, [], { athleteId: 'ania' }), server);
  assert.equal(overlayList(server, [write('POST', 'z', { athleteId: 'ktoś' })], { athleteId: 'ania' }), server);
});

test('a workout started and finished without a network is in the history, not among the running ones', () => {
  const unsent = [
    write('POST', 'n', { athleteId: 'ania', status: 'in-progress' }),
    write('PATCH', 'n', { status: 'completed', endTime: '2026-12-26T10:00:00.000Z' }),
  ];
  const history = overlayList<any>(server, unsent, { athleteId: 'ania' }, { sort: { endTime: -1 } })!;
  assert.deepEqual(history.map((log) => log.id), ['n', 'a', 'b']);
  assert.equal(history[0].__offline, true);
  assert.deepEqual(overlayList<any>([server[1]], unsent, { athleteId: 'ania', status: 'in-progress' })!.map((log) => log.id), ['b']);
});

test('a workout started with a network and finished without one leaves the running list', () => {
  const unsent = [write('PATCH', 'b', { status: 'completed' })];
  assert.deepEqual(overlayList([server[1]], unsent, { athleteId: 'ania', status: 'in-progress' }), []);
  assert.equal(overlayDoc<any>(server[1], 'b', unsent).status, 'completed');
});

test('deleted entries disappear at once, everywhere', () => {
  const unsent = [write('DELETE', 'a')];
  assert.deepEqual(overlayList<any>(server, unsent, {})!.map((log) => log.id), ['b']);
  assert.equal(overlayDoc(server[0], 'a', unsent), null);
});

test('a create the server already has is not shown twice', () => {
  const unsent = [write('POST', 'a', { athleteId: 'ania', status: 'completed' })];
  assert.equal(overlayList<any>(server, unsent, { athleteId: 'ania' })!.length, 2);
});

test('without any server data the unsent document can still be opened', () => {
  const unsent = [write('POST', 'n', { workoutName: 'Nogi', status: 'in-progress' }), write('PATCH', 'n', { duration: 30 })];
  const doc = overlayDoc<any>(null, 'n', unsent);
  assert.equal(doc.workoutName, 'Nogi');
  assert.equal(doc.duration, 30);
  assert.equal(doc.id, 'n');
  assert.equal(overlayDoc(null, 'n', [write('PATCH', 'n', { duration: 30 })]), null, 'a change alone is not a document');
  assert.equal(overlayList(null, unsent, { workoutName: 'Plecy' }), null, 'still loading, not an empty list');
});

test('an exercise created without a network is found by its id', () => {
  const unsent = [write('POST', 'n', { name: 'Własne ćwiczenie', _id: 'n' })];
  assert.equal(overlayList<any>([], unsent, { _id: { $in: ['n', 'm'] } })![0].name, 'Własne ćwiczenie');
  assert.deepEqual(overlayList<any>([], unsent, { _id: { $in: ['m'] } }), []);
});

test('conditions only the server can check neither add nor hide anything', () => {
  const unsent = [write('POST', 'n', { athleteId: 'ania', workoutName: 'Nogi' }), write('PATCH', 'a', { note: 'x' })];
  const list = overlayList<any>(server, unsent, { athleteId: 'ania', workoutName: { $regex: 'Nogi' } })!;
  assert.deepEqual(list.map((log) => log.id), ['a', 'b']);
  assert.equal(list[0].note, 'x');
});

test('a plan day done without a network counts as done', () => {
  const done = { athleteId: 'ania', status: 'completed' };
  const unsent = [write('POST', 'n', { ...done, planDay: { planId: 'p', day: 2 } }), write('POST', 'm', done)];
  const list = overlayList<any>([], unsent, { ...done, 'planDay.planId': { $exists: true } })!;
  assert.deepEqual(list.map((log) => log.id), ['n']);
});

test('a date range and a choice of owners', () => {
  const unsent = [write('POST', 'n', { ownerId: 'ania', endTime: '2026-12-26T10:00:00.000Z' })];
  const ids = (query: Record<string, unknown>) => overlayList<any>([], unsent, query)!.map((doc) => doc.id);
  assert.deepEqual(ids({ endTime: { $gte: '2026-12-01T00:00:00.000Z', $lt: '2027-01-01T00:00:00.000Z' } }), ['n']);
  assert.deepEqual(ids({ endTime: { $gte: '2027-01-01T00:00:00.000Z' } }), []);
  assert.deepEqual(ids({ $or: [{ ownerId: 'public' }, { ownerId: 'ania' }] }), ['n']);
  assert.deepEqual(ids({ $or: [{ ownerId: 'public' }, { ownerId: 'bartek' }] }), []);
});

test('an edited document found by one of its many values stays on the list', () => {
  const plans = [{ id: 'p', name: 'Stary', assignedAthleteIds: ['ania', 'bartek'] }];
  const list = overlayList<any>(plans, [write('PATCH', 'p', { name: 'Nowy' })], { assignedAthleteIds: { $in: ['ania'] } })!;
  assert.equal(list[0].name, 'Nowy');
});

test('a field left out of the list does not hide the edited row', () => {
  const rows = [{ id: 'a', athleteId: 'ania' }];
  assert.equal(overlayList<any>(rows, [write('PATCH', 'a', { note: 'x' })], { interval: { $exists: true } })!.length, 1);
});

test('a workout the phone knows but no list holds yet is shown once it is finished', () => {
  const finish = {
    ...write('PATCH', 'n', { status: 'completed', endTime: '2026-12-26T10:00:00.000Z' }),
    base: { athleteId: 'ania', status: 'in-progress', workoutName: 'Nogi' },
  };
  const history = overlayList<any>(server, [finish], { athleteId: 'ania' }, { sort: { endTime: -1 } })!;
  assert.deepEqual(history.map((log) => log.id), ['n', 'a', 'b']);
  assert.equal(history[0].status, 'completed');
  assert.equal(overlayDoc<any>(null, 'n', [finish]).workoutName, 'Nogi');
});

test('the limit still holds', () => {
  const unsent = [write('POST', 'n', { athleteId: 'ania', endTime: '2026-12-26T10:00:00.000Z' })];
  assert.deepEqual(overlayList<any>(server, unsent, { athleteId: 'ania' }, { sort: { endTime: -1 }, limit: 1 })!.map((log) => log.id), ['n']);
});
