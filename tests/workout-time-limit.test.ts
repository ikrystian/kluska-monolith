import assert from 'node:assert/strict';
import test from 'node:test';

/** The module opens no connection by itself, it only refuses to load without an address. */
function load() {
  process.env.MONGO_DB_URI ??= 'mongodb://127.0.0.1:1/test';
  return import('../src/lib/workout-time-limit');
}

const at = (time: string) => new Date(`2026-12-26T${time}:00.000Z`);

test('a workout runs out after four hours, later if the athlete chose to go on', async () => {
  const { workoutLimit } = await load();
  assert.deepEqual(workoutLimit({ startTime: at('10:00') }), at('14:00'));
  assert.deepEqual(workoutLimit({ startTime: at('10:00'), autoFinishAt: at('15:10') }), at('15:10'));
  assert.deepEqual(workoutLimit({ startTime: at('10:00'), autoFinishAt: at('11:00') }), at('14:00'));
});

test('an abandoned workout ends with its last saved set, at the limit at the latest', async () => {
  const { abandonedWorkoutEnd } = await load();
  assert.deepEqual(abandonedWorkoutEnd({ startTime: at('10:00'), updatedAt: at('11:05') }), at('11:05'));
  assert.deepEqual(abandonedWorkoutEnd({ startTime: at('10:00'), updatedAt: at('18:00') }), at('14:00'));
  assert.deepEqual(abandonedWorkoutEnd({ startTime: at('10:00'), updatedAt: at('09:00') }), at('10:00'));
});
