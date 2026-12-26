import assert from 'node:assert/strict';
import test from 'node:test';
import { MutationQueue, migrateEntries, type QueuedMutation, type SendOutcome } from '../src/lib/mutation-queue';
import { isObjectId, newObjectId } from '../src/lib/object-id';

type Body = Record<string, unknown>;

/** The phone (storage, clock, session) and a server that behaves like /api/db. */
function setup(options: { stored?: unknown[]; user?: string | null } = {}) {
  const world = {
    user: options.user === undefined ? 'ania' : options.user,
    storage: options.stored ? JSON.stringify(options.stored) : (null as string | null),
    docs: new Map<string, Body & { owner: string }>(),
    log: [] as string[],
    /** Decides the answer instead of the server; `lost` = done, but the answer never arrives. */
    fault: null as null | ((entry: QueuedMutation) => SendOutcome | 'lost' | undefined),
    timers: [] as { run: () => void; delay: number }[],
    sent: [] as QueuedMutation[],
  };

  const server = (entry: QueuedMutation): SendOutcome => {
    if (entry.method === 'POST') {
      const existing = world.docs.get(entry.docId);
      if (!existing) world.docs.set(entry.docId, { ...entry.body, owner: entry.userId });
      return { state: 'sent', data: world.docs.get(entry.docId) };
    }
    const doc = world.docs.get(entry.docId);
    if (entry.method === 'DELETE') {
      world.docs.delete(entry.docId);
      return { state: 'sent' };
    }
    if (!doc) return { state: 'refused', status: 404 };
    Object.assign(doc, entry.body);
    return { state: 'sent', data: { ...doc } };
  };

  const start = () =>
    new MutationQueue({
      userId: () => world.user,
      read: () => world.storage,
      write: (raw) => {
        world.storage = raw;
      },
      send: async (entry) => {
        await Promise.resolve();
        world.log.push(`${entry.method} ${entry.collection}`);
        const fault = world.fault?.(entry);
        if (fault === 'lost') {
          server(entry);
          return { state: 'offline' };
        }
        return fault ?? server(entry);
      },
      schedule: (run, delay) => {
        const timer = { run, delay };
        world.timers.push(timer);
        return () => {
          world.timers = world.timers.filter((other) => other !== timer);
        };
      },
      onSent: (entry) => world.sent.push(entry),
    });

  return { world, start, queue: start() };
}

const offline = (): SendOutcome => ({ state: 'offline' });
const create = (queue: MutationQueue, collection: string, body: Body, tried = false) => {
  const docId = newObjectId();
  queue.add({ method: 'POST', collection, docId, body: { ...body, _id: docId }, tried });
  return docId;
};

test('a workout logged without a network arrives whole after the app is opened again', async () => {
  const { world, queue, start } = setup();
  world.fault = offline;
  const id = create(queue, 'workoutLogs', { status: 'in-progress', exercises: [] });
  await queue.flush();
  queue.add({ method: 'PATCH', collection: 'workoutLogs', docId: id, body: { exercises: ['przysiad'] } });
  queue.add({ method: 'PATCH', collection: 'workoutLogs', docId: id, body: { exercises: ['przysiad', 'martwy ciąg'] } });
  queue.add({ method: 'PATCH', collection: 'workoutLogs', docId: id, body: { status: 'completed', duration: 40 } });
  assert.equal(queue.waiting().length, 2, 'the create and one folded change');

  // The app is closed and opened with a network: nothing changes in the network status.
  world.fault = null;
  world.log = [];
  const reopened = start();
  await reopened.flush();
  assert.deepEqual(world.log, ['POST workoutLogs', 'PATCH workoutLogs']);
  assert.deepEqual(world.docs.get(id), { _id: id, owner: 'ania', status: 'completed', duration: 40, exercises: ['przysiad', 'martwy ciąg'] });
  assert.equal(reopened.waiting().length, 0);
});

for (const [name, outcome] of [
  ['503 — server restart', { state: 'busy' }],
  ['429 — too many requests', { state: 'busy', retryAfterMs: 42_000 }],
  ['500 — a passing failure', { state: 'failed', status: 500 }],
] as [string, SendOutcome][]) {
  test(`${name}: the workout is kept and sent on the retry`, async () => {
    const { world, queue } = setup();
    world.fault = () => outcome;
    const id = create(queue, 'workoutLogs', { status: 'completed' });
    await queue.flush();
    assert.equal(queue.waiting().length, 1);
    assert.equal(world.timers.length, 1, 'a retry is planned');
    assert.equal(world.timers[0].delay, outcome.state === 'busy' && outcome.retryAfterMs ? 42_000 : 5_000);

    world.fault = null;
    world.timers[0].run();
    await queue.flush();
    assert.ok(world.docs.has(id));
    assert.equal(queue.waiting().length, 0);
  });
}

test('every write the server takes is reported, also one left by an earlier run', async () => {
  const { world, queue, start } = setup();
  world.fault = offline;
  const id = create(queue, 'workoutLogs', { status: 'in-progress' });
  queue.add({ method: 'PATCH', collection: 'workoutLogs', docId: id, body: { status: 'completed' } });
  await queue.flush();
  assert.equal(world.sent.length, 0);

  world.fault = null;
  await start().flush();
  assert.equal(world.sent.at(-1)?.docId, id);
  assert.equal(world.sent.at(-1)?.body?.status, 'completed');
});

test('a write that has just failed is repeated on its own', async () => {
  const { world, queue } = setup();
  create(queue, 'bodyMeasurements', { weight: 80 }, true);
  assert.equal(world.timers.length, 1);
  world.timers[0].run();
  await queue.flush();
  assert.equal(world.docs.size, 1);
});

test('a change to something being deleted is dropped with it', async () => {
  const { world, queue } = setup();
  world.docs.set('aaaaaaaaaaaaaaaaaaaaaaaa', { status: 'in-progress', owner: 'ania' });
  queue.add({ method: 'DELETE', collection: 'workoutLogs', docId: 'aaaaaaaaaaaaaaaaaaaaaaaa' });
  queue.add({ method: 'PATCH', collection: 'workoutLogs', docId: 'aaaaaaaaaaaaaaaaaaaaaaaa', body: { exercises: [] } });
  assert.equal(queue.waiting().length, 1);
  await queue.flush();
  assert.equal(world.docs.size, 0);
  assert.equal(queue.refused().length, 0);
});

test('a session that expired: the last change still belongs to its account and waits', async () => {
  const { world, queue } = setup();
  const user = world.user!;
  world.user = null;
  queue.add({ method: 'PATCH', collection: 'workoutLogs', docId: 'aaaaaaaaaaaaaaaaaaaaaaaa', body: { exercises: [] }, userId: user });
  assert.deepEqual(await queue.settled('workoutLogs', 'aaaaaaaaaaaaaaaaaaaaaaaa', 1000), { state: 'waiting' });
  world.user = user;
  assert.equal(queue.waiting().length, 1);
});

test('401: the workout waits for the sign-in, and only for the same account', async () => {
  const { world, queue } = setup();
  world.fault = () => {
    world.user = null;
    return { state: 'signed-out' };
  };
  const id = create(queue, 'workoutLogs', { status: 'completed' });
  await queue.flush();
  assert.equal(world.timers.length, 0, 'no retries without a session');

  world.fault = null;
  world.user = 'bartek';
  queue.refresh();
  await queue.flush();
  assert.equal(queue.waiting().length, 0, 'somebody else does not see it');
  assert.equal(world.docs.size, 0, 'nor sends it');

  world.user = 'ania';
  await queue.flush();
  assert.equal(world.docs.get(id)?.owner, 'ania');
});

test('a lost answer does not make a second entry, and later changes are not lost', async () => {
  const { world, queue } = setup();
  world.fault = () => 'lost';
  const id = create(queue, 'runningSessions', { distance: 5 });
  await queue.flush();
  assert.equal(world.docs.size, 1, 'the server has it, the phone does not know');

  // Must not be folded into the create: the server ignores the body of a repeated one.
  queue.add({ method: 'PATCH', collection: 'runningSessions', docId: id, body: { notes: 'mokro' } });
  world.fault = null;
  await queue.flush();
  assert.equal(world.docs.size, 1);
  assert.equal(world.docs.get(id)?.notes, 'mokro');
});

test('a refused write is shown, kept, and does not hold up the others', async () => {
  const { world, queue } = setup();
  world.fault = (entry) => (entry.collection === 'habitlogs' ? { state: 'refused', status: 400, message: 'Nieprawidłowe dane.' } : undefined);
  const bad = create(queue, 'habitlogs', { date: 'x' });
  queue.add({ method: 'PATCH', collection: 'habitlogs', docId: bad, body: { completed: true }, tried: true });
  const good = create(queue, 'bodyMeasurements', { weight: 80 });
  await queue.flush();
  assert.ok(world.docs.has(good));
  assert.deepEqual(world.sent.map((entry) => entry.collection), ['bodyMeasurements'], 'only what was accepted is reported as sent');
  assert.equal(queue.refused()[0].refused?.message, 'Nieprawidłowe dane.');
  assert.equal(queue.waiting().length, 0);

  world.fault = null;
  await queue.retryRefused();
  assert.ok(world.docs.has(bad));
  assert.equal(queue.refused().length, 0);
});

test('refused writes can be given up, together with what depended on them', async () => {
  const { world, queue } = setup();
  world.fault = () => 'lost' as const;
  const id = create(queue, 'workouts', { name: 'A' });
  await queue.flush();
  queue.add({ method: 'PATCH', collection: 'workouts', docId: id, body: { name: 'B' } });
  world.fault = () => ({ state: 'refused', status: 403 });
  await queue.flush();
  assert.equal(queue.refused().length, 1);
  assert.equal(queue.waiting().length, 0, 'the change to a refused create waits for the decision');
  queue.discardRefused();
  assert.equal(world.storage, '[]');
});

test('a write the server always fails on ends up with the athlete instead of being repeated forever', async () => {
  const { world, queue } = setup();
  world.fault = (entry) => (entry.collection === 'goals' ? { state: 'failed', status: 500 } : undefined);
  create(queue, 'goals', { title: 'x' });
  create(queue, 'habitlogs', { completed: true });
  for (let round = 0; round < 8; round += 1) await queue.flush();
  assert.equal(world.log.filter((line) => line === 'POST habitlogs').length, 1, 'others go through at once');
  assert.equal(world.log.filter((line) => line === 'POST goals').length, 8);
  assert.equal(queue.refused().length, 1);
});

test('deleting something that never left the phone sends nothing', async () => {
  const { world, queue } = setup();
  const id = create(queue, 'workoutLogs', {});
  queue.add({ method: 'PATCH', collection: 'workoutLogs', docId: id, body: { status: 'completed' } });
  queue.add({ method: 'DELETE', collection: 'workoutLogs', docId: id });
  await queue.flush();
  assert.deepEqual(world.log, []);
});

test('deleting something the server may already have reaches the server', async () => {
  const { world, queue } = setup();
  world.fault = () => 'lost';
  const id = create(queue, 'workoutLogs', {});
  await queue.flush();
  queue.add({ method: 'DELETE', collection: 'workoutLogs', docId: id });
  world.fault = null;
  await queue.flush();
  assert.equal(world.docs.size, 0);
  assert.equal(queue.waiting().length, 0);
});

test('a change made while the previous one is on its way is sent too', async () => {
  const { world, queue } = setup();
  const id = create(queue, 'workoutLogs', { sets: 0 });
  await queue.flush();
  queue.add({ method: 'PATCH', collection: 'workoutLogs', docId: id, body: { sets: 1 } });
  world.fault = (entry) => {
    if (entry.body?.sets === 1) queue.add({ method: 'PATCH', collection: 'workoutLogs', docId: id, body: { sets: 2 } });
    return undefined;
  };
  await queue.flush();
  assert.equal(world.docs.get(id)?.sets, 2);
  assert.equal(queue.waiting().length, 0);
});

test('waiting for the answer: sent, waiting, refused', async () => {
  const { world, queue } = setup();
  const id = create(queue, 'workoutLogs', { status: 'completed' });
  const sent = await queue.settled('workoutLogs', id, 10_000);
  assert.equal(sent.state, 'sent');
  assert.equal((sent as { data: Body }).data.status, 'completed');

  world.fault = offline;
  queue.add({ method: 'PATCH', collection: 'workoutLogs', docId: id, body: { notes: 'a' } });
  assert.deepEqual(await queue.settled('workoutLogs', id, 10_000), { state: 'waiting' });

  world.fault = () => ({ state: 'refused', status: 404 });
  assert.deepEqual(await queue.settled('workoutLogs', id, 10_000), { state: 'refused', status: 404 });
});

test('the timeout answers when the server takes too long', async () => {
  const { world, queue } = setup();
  let release = () => {};
  const slow = new Promise<void>((resolve) => (release = resolve));
  const original = world;
  const id = create(queue, 'workoutLogs', {});
  const patched = new MutationQueue({
    userId: () => original.user,
    read: () => original.storage,
    write: (raw) => (original.storage = raw),
    send: async () => {
      await slow;
      return { state: 'sent' };
    },
    schedule: (run, delay) => {
      const timer = { run, delay };
      original.timers.push(timer);
      return () => (original.timers = original.timers.filter((other) => other !== timer));
    },
  });
  const result = patched.settled('workoutLogs', id, 9_000);
  original.timers.find((timer) => timer.delay === 9_000)!.run();
  assert.deepEqual(await result, { state: 'waiting' });
  release();
  await patched.flush();
  assert.equal(patched.waiting().length, 0);
});

test('two tabs do not overwrite each other', async () => {
  const { queue, start } = setup();
  const other = start();
  create(queue, 'habitlogs', { a: 1 });
  create(other, 'habitlogs', { a: 2 });
  // What the browser's `storage` event does in the first tab.
  queue.refresh();
  assert.equal(queue.waiting().length, 2);
  assert.equal(other.waiting().length, 2);
});

test('full storage: the write survives in memory and still gets sent', async () => {
  const { world } = setup();
  const queue = new MutationQueue({
    userId: () => world.user,
    read: () => null,
    write: () => {
      throw new Error('QuotaExceededError');
    },
    send: async (entry) => {
      world.log.push(entry.method);
      return { state: 'sent' };
    },
    schedule: () => () => {},
  });
  create(queue, 'runningSessions', { distance: 10 });
  assert.equal(queue.waiting().length, 1);
  await queue.flush();
  assert.deepEqual(world.log, ['POST']);
  assert.equal(queue.waiting().length, 0);
});

test('the React snapshot keeps its identity until something changes', () => {
  const { world, queue } = setup();
  const empty = queue.snapshot('workoutLogs');
  create(queue, 'habitlogs', {});
  assert.equal(queue.snapshot('workoutLogs'), empty);
  create(queue, 'workoutLogs', {});
  const one = queue.snapshot('workoutLogs');
  assert.equal(one.length, 1);
  assert.equal(queue.snapshot('workoutLogs'), one);
  world.user = 'bartek';
  assert.equal(queue.snapshot('workoutLogs').length, 0);
});

test('entries left by an older version of the app are sent as one document', async () => {
  const temp = 'offline-6f0c2a52-1111-4222-8333-444455556666';
  const old = [
    { id: '1', method: 'POST', collection: 'workoutLogs', docId: temp, body: { status: 'in-progress' }, createdAt: Date.now() },
    { id: '2', method: 'PATCH', collection: 'workoutLogs', docId: temp, body: { status: 'completed' }, createdAt: Date.now() },
    { id: '3', method: 'POST', collection: 'notes', docId: 'offline-2', body: { workoutLogId: temp }, createdAt: Date.now() },
  ];
  const { world, queue } = setup({ stored: old });
  queue.adoptOldEntries();
  await queue.flush();
  const [id, workout] = [...world.docs].find(([, doc]) => doc.status)!;
  assert.ok(isObjectId(id));
  assert.equal(workout.status, 'completed');
  assert.equal(workout.owner, 'ania');
  assert.equal([...world.docs.values()].find((doc) => doc.workoutLogId)?.workoutLogId, id, 'references follow the new id');
  assert.equal(queue.waiting().length, 0);
});

test('writes of an account that never came back are forgotten after 60 days', () => {
  const day = 24 * 60 * 60_000;
  const entry = (userId: string, age: number) =>
    ({ id: userId + age, method: 'POST', collection: 'x', docId: newObjectId(), createdAt: 100 * day - age, userId, rev: 1 }) as QueuedMutation;
  const kept = migrateEntries([entry('ania', 90 * day), entry('bartek', 90 * day), entry('bartek', day)], 'ania', 100 * day);
  assert.deepEqual(kept?.map((item) => item.id), [`ania${90 * day}`, `bartek${day}`]);
  assert.equal(migrateEntries([entry('ania', day)], 'ania', 100 * day), null);
});
