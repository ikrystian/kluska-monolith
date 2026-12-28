import assert from 'node:assert/strict';
import test, { mock } from 'node:test';

/**
 * What the generic /api/db routes let a caller do with other people's data.
 * No database: the lookups a rule needs are stubbed.
 */
const ME = 'a'.repeat(24);
const MY_ATHLETE = 'b'.repeat(24);
const STRANGER = 'c'.repeat(24);
const FORMER_ATHLETE = 'd'.repeat(24);
const PLAN = 'e'.repeat(24);

/** The module opens no connection by itself, it only refuses to load without an address. */
function load() {
  process.env.MONGO_DB_URI ??= 'mongodb://127.0.0.1:1/test';
  return import('../src/lib/db-access');
}

async function contextOf(role: 'athlete' | 'trainer' | 'admin', isGuest = false) {
  const { AccessContext } = await load();
  const ctx = new AccessContext({ id: ME, email: 'ja@example.com', name: 'Ja', role, isGuest });
  ctx.athleteIds = async () => (role === 'trainer' ? [MY_ATHLETE] : []);
  ctx.contactIds = async () => [STRANGER];
  ctx.conversationIds = async () => ['f'.repeat(24)];
  return ctx;
}

const refusedWith = (status: number) => (error: unknown) => (error as { status?: number }).status === status;

/** Answers `Model.findById(...).select(...).lean()` with `doc`. */
const found = (doc: unknown) => ({ select: () => ({ lean: async () => doc }) });

const account = (over: Record<string, unknown> = {}) => ({
  id: STRANGER,
  name: 'Ktoś',
  email: 'ktos@example.com',
  pendingEmail: 'nowy@example.com',
  role: 'athlete',
  avatarUrl: '/upload-data/a.jpg',
  location: 'Kraków',
  weight: 80,
  height: 180,
  gender: 'male',
  dateOfBirth: '1990-01-01',
  favoriteGymIds: ['1'],
  trainerCard: { published: true, headline: 'Siła' },
  ...over,
});

test('a survey is sent by a trainer, to their own athletes and under their own name', async () => {
  const { sanitizeBody } = await load();
  const { User } = await import('../src/models/User');
  mock.method(User, 'findById', () => found({ name: 'Prawdziwe Imię' }));
  const survey = (assignedAthleteIds: string[]) => ({ title: 'T', trainerName: 'Ktoś inny', status: 'active', assignedAthleteIds });

  const guest = await contextOf('athlete', true);
  await assert.rejects(sanitizeBody(guest, 'surveys', survey([STRANGER]), true), refusedWith(403));
  await assert.rejects(sanitizeBody(guest, 'surveys', survey([ME]), true), refusedWith(403));

  const trainer = await contextOf('trainer');
  await assert.rejects(sanitizeBody(trainer, 'surveys', survey([MY_ATHLETE, STRANGER]), true), refusedWith(403));
  const saved = await sanitizeBody(trainer, 'surveys', survey([MY_ATHLETE]), true);
  assert.deepEqual([saved.trainerId, saved.trainerName, saved.assignedAthleteIds], [ME, 'Prawdziwe Imię', [MY_ATHLETE]]);
  mock.restoreAll();
});

test('a plan can be assigned to oneself and to own athletes only', async () => {
  const { sanitizeBody } = await load();
  const { WorkoutPlan } = await import('../src/models/WorkoutPlan');
  mock.method(WorkoutPlan, 'findById', () => found({ assignedAthleteIds: [FORMER_ATHLETE] }));

  const athlete = await contextOf('athlete');
  await assert.rejects(sanitizeBody(athlete, 'workoutPlans', { name: 'P', assignedAthleteIds: [STRANGER] }, true), refusedWith(403));
  const own = await sanitizeBody(athlete, 'workoutPlans', { name: 'P', assignedAthleteIds: [ME] }, true);
  assert.deepEqual(own.assignedAthleteIds, [ME]);

  const trainer = await contextOf('trainer');
  await assert.rejects(
    sanitizeBody(trainer, 'workoutPlans', { 'assignedAthleteIds.0': STRANGER }, false, PLAN),
    refusedWith(403)
  );
  await assert.rejects(
    sanitizeBody(trainer, 'workoutPlans', { assignedAthleteIds: [FORMER_ATHLETE, STRANGER] }, false, PLAN),
    refusedWith(403)
  );
  // Somebody who left the trainer is still on the stored list; the rest of it must stay editable.
  const kept = await sanitizeBody(trainer, 'workoutPlans', { assignedAthleteIds: [FORMER_ATHLETE, MY_ATHLETE] }, false, PLAN);
  assert.deepEqual(kept.assignedAthleteIds, [FORMER_ATHLETE, MY_ATHLETE]);
  mock.restoreAll();
});

test('conversations, messages and trainer sessions are written only by their own APIs', async () => {
  const { sanitizeBody, scopeWrite } = await load();
  const trainer = await contextOf('trainer');
  for (const collection of ['conversations', 'messages', 'trainingSessions']) {
    await assert.rejects(
      sanitizeBody(trainer, collection, { participants: [ME, STRANGER], trainerId: ME, athleteId: STRANGER }, true),
      refusedWith(403),
      collection
    );
    await assert.rejects(scopeWrite(trainer, collection, { _id: PLAN }), refusedWith(403), collection);
  }
});

test('a trainer request is filed by the athlete and decided by the trainer', async () => {
  const { sanitizeBody } = await load();
  const athlete = await contextOf('athlete');
  await assert.rejects(
    sanitizeBody(athlete, 'trainerRequests', { athleteId: STRANGER, trainerId: ME }, true),
    refusedWith(403)
  );
  const filed = await sanitizeBody(
    athlete,
    'trainerRequests',
    { athleteId: ME, athleteName: 'Ktoś inny', trainerId: STRANGER, status: 'accepted' },
    true
  );
  assert.deepEqual([filed.athleteId, filed.athleteName, filed.status], [ME, 'Ja', 'pending']);

  await assert.rejects(sanitizeBody(athlete, 'trainerRequests', { status: 'accepted' }, false, PLAN), refusedWith(403));
  const decided = await sanitizeBody(await contextOf('trainer'), 'trainerRequests', { status: 'accepted' }, false, PLAN);
  assert.equal(decided.status, 'accepted');
});

test('somebody else’s account shows only its public card', async () => {
  const { presentDocument } = await load();
  const seen = presentDocument(await contextOf('athlete'), 'users', account());
  assert.deepEqual(Object.keys(seen).sort(), ['avatarUrl', 'id', 'location', 'name', 'role', 'trainerCard']);

  const trainer = await contextOf('trainer');
  assert.equal(presentDocument(trainer, 'users', account()).email, undefined);
  // "Add athlete" finds a person by exact e-mail and shows who it found.
  assert.equal(presentDocument(trainer, 'users', account(), { email: 'ktos@example.com' }).email, 'ktos@example.com');
});

test('a person who does not show their profile to everyone keeps the city and links to themselves', async () => {
  const { presentDocument, sanitizeBody } = await load();
  const details = { socialLinks: { instagram: 'ktos' }, trainingLevel: 'advanced' };
  for (const profileVisibility of ['friends', 'nobody']) {
    const seen = presentDocument(await contextOf('athlete'), 'users', account({ ...details, profileVisibility }));
    assert.deepEqual(Object.keys(seen).sort(), ['avatarUrl', 'id', 'name', 'role', 'trainerCard'], profileVisibility);
  }
  const open = presentDocument(await contextOf('athlete'), 'users', account({ ...details, profileVisibility: 'everyone' }));
  assert.deepEqual([open.location, open.trainingLevel, open.profileVisibility], ['Kraków', 'advanced', undefined]);

  const me = await contextOf('athlete');
  assert.deepEqual(await sanitizeBody(me, 'users', { profileVisibility: 'nobody' }, false, ME), { profileVisibility: 'nobody' });
  await assert.rejects(sanitizeBody(me, 'users', { profileVisibility: 'all' }, false, ME), refusedWith(400));
});

test('a trainer reads the measurements shared with them and changes none', async () => {
  const { sanitizeBody, scopeRead, scopeWrite } = await load();
  const trainer = await contextOf('trainer');
  assert.deepEqual(await scopeRead(trainer, 'bodyMeasurements'), {
    $or: [{ ownerId: ME }, { ownerId: { $in: [MY_ATHLETE] }, sharedWithTrainer: true }],
  });
  assert.deepEqual(await scopeWrite(trainer, 'bodyMeasurements', { _id: PLAN }), { $and: [{ _id: PLAN }, { ownerId: ME }] });
  await assert.rejects(sanitizeBody(trainer, 'bodyMeasurements', { ownerId: MY_ATHLETE, weight: 80 }, true), refusedWith(403));

  const athlete = await contextOf('athlete');
  assert.deepEqual(await scopeRead(athlete, 'bodyMeasurements'), { ownerId: ME });
  assert.equal((await sanitizeBody(athlete, 'bodyMeasurements', { weight: 80 }, true)).ownerId, ME);
  await assert.rejects(sanitizeBody(athlete, 'bodyMeasurements', { ownerId: STRANGER }, false, PLAN), refusedWith(403));
});

test('own account and own athletes stay fully visible', async () => {
  const { presentDocument } = await load();
  const me = account({ id: ME });
  assert.deepEqual(presentDocument(await contextOf('athlete'), 'users', me), me);

  const mine = presentDocument(await contextOf('trainer'), 'users', account({ id: MY_ATHLETE, trainerId: ME }));
  assert.deepEqual([mine.email, mine.weight, mine.dateOfBirth], ['ktos@example.com', 80, '1990-01-01']);
  assert.equal(mine.pendingEmail, undefined);

  const stranger = account();
  assert.deepEqual(presentDocument(await contextOf('admin'), 'users', stranger), stranger);
});

test('accounts cannot be searched or ordered by anything hidden', async () => {
  const { assertReadableSort, scopeRead } = await load();
  const athlete = await contextOf('athlete');
  const trainer = await contextOf('trainer');
  const guesses = [
    { password: { $regex: '^.2b' } },
    { role: 'trainer', stravaAccessToken: { $gt: 'a' } },
    { $or: [{ _id: STRANGER }, { $and: [{ guestDeviceId: { $exists: true } }] }] },
    { $expr: { $regexMatch: { input: '$password', regex: '^a' } } },
    { $jsonSchema: { properties: { weight: { minimum: 80 } } } },
    { dateOfBirth: { $lt: '2000-01-01' } },
    { trainerId: STRANGER },
    { email: { $regex: '@' } },
  ];
  for (const guess of guesses) {
    await assert.rejects(scopeRead(athlete, 'users', guess), refusedWith(400), JSON.stringify(guess));
    await assert.rejects(scopeRead(trainer, 'users', guess), refusedWith(400), JSON.stringify(guess));
  }
  for (const sort of [{ password: 1 }, { weight: -1 }, 'password', ['password']]) {
    assert.throws(() => assertReadableSort(trainer, 'users', sort), refusedWith(400), JSON.stringify(sort));
  }
  // `$expr` would reach hidden fields of any collection.
  await assert.rejects(scopeRead(athlete, 'workouts', { $expr: { $eq: ['$ownerId', ME] } }), refusedWith(400));
});

test('the filters the screens use keep working', async () => {
  const { assertReadableSort, scopeRead } = await load();
  const trainer = await contextOf('trainer');
  await scopeRead(await contextOf('athlete'), 'users', { role: 'trainer' });
  await scopeRead(trainer, 'users', { role: 'athlete', trainerId: ME });
  await scopeRead(trainer, 'users', { _id: { $in: [MY_ATHLETE] } });
  const byEmail = await scopeRead(trainer, 'users', { email: 'ktos@example.com', role: 'athlete' });
  assert.match(JSON.stringify(byEmail), /"role":"athlete","email":"ktos@example.com"/);
  assertReadableSort(trainer, 'users', { name: 1 });
  assertReadableSort(trainer, 'workoutLogs', { endTime: -1 });
});

test('drafts of articles are visible only to their author', async () => {
  const { AccessContext, scopeRead } = await load();
  const published = { status: { $ne: 'draft' } };
  assert.deepEqual(await scopeRead(new AccessContext(null), 'articles', {}), published);
  assert.deepEqual(await scopeRead(await contextOf('athlete'), 'articles', {}), published);
  assert.deepEqual(await scopeRead(await contextOf('trainer'), 'articles', {}), { $or: [published, { authorId: ME }] });
});

test('drinks: written only by the athlete, read by their trainer, always a sane volume and a real day', async () => {
  const { sanitizeBody, scopeRead, scopeWrite } = await load();
  const athlete = await contextOf('athlete');
  const trainer = await contextOf('trainer');
  const drink = { date: '2026-12-26', at: '2026-12-26T08:00:00.000Z', amountMl: 250, drink: 'water', goalMl: 2500 };

  assert.equal((await sanitizeBody(athlete, 'waterEntries', { ...drink }, true)).ownerId, ME);
  await assert.rejects(sanitizeBody(athlete, 'waterEntries', { ...drink, ownerId: STRANGER }, true), refusedWith(403));
  await assert.rejects(sanitizeBody(trainer, 'waterEntries', { ...drink, ownerId: MY_ATHLETE }, true), refusedWith(403));
  for (const wrong of [{ amountMl: -250 }, { amountMl: 5000 }, { amountMl: '250' }, { amountMl: 0.5 }, { date: '2026-02-31' }, { goalMl: 1 }, { drink: 'beer' }, { at: null }]) {
    await assert.rejects(sanitizeBody(athlete, 'waterEntries', { ...drink, ...wrong }, true), refusedWith(400), JSON.stringify(wrong));
    await assert.rejects(sanitizeBody(athlete, 'waterEntries', wrong, false, PLAN), refusedWith(400), JSON.stringify(wrong));
  }
  assert.deepEqual(await sanitizeBody(athlete, 'waterEntries', { amountMl: 330 }, false, PLAN), { amountMl: 330 });

  assert.deepEqual(await scopeRead(trainer, 'waterEntries'), { ownerId: { $in: [ME, MY_ATHLETE] } });
  assert.deepEqual(await scopeRead(athlete, 'waterEntries'), { ownerId: { $in: [ME] } });
  assert.deepEqual(await scopeWrite(trainer, 'waterEntries', {}), { ownerId: ME });
});

test('hydration settings on the account hold only possible volumes', async () => {
  const { sanitizeBody } = await load();
  const athlete = await contextOf('athlete');
  const good = { hydration: { goalMl: 2500, portionsMl: [250, 500, 750] } };
  assert.deepEqual(await sanitizeBody(athlete, 'users', good, false, ME), good);
  assert.deepEqual(await sanitizeBody(athlete, 'users', { hydration: {} }, false, ME), { hydration: {} });
  for (const hydration of [null, [], { goalMl: 100 }, { goalMl: 'x' }, { portionsMl: [] }, { portionsMl: [1] }, { portionsMl: [250, 250, 250, 250] }]) {
    await assert.rejects(sanitizeBody(athlete, 'users', { hydration }, false, ME), refusedWith(400), JSON.stringify(hydration));
  }
});
