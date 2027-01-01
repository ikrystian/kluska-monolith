import assert from 'node:assert/strict';
import test from 'node:test';
import { refuseAiCall, refuseFeedback, refuseUpload } from '../src/lib/usage-limits';

const MB = 1024 * 1024;

/** How many calls go through before the first refusal (at most `max`). */
function countAllowed(max: number, call: (index: number) => Response | null): number {
  for (let index = 0; index < max; index += 1) if (call(index)) return index;
  return max;
}

test('an account gets 60 AI answers an hour, a guest half of that', async () => {
  assert.equal(countAllowed(100, () => refuseAiCall({ id: 'a', role: 'athlete' }, '1.1.1.1')), 60);
  assert.equal(countAllowed(100, () => refuseAiCall({ id: 'g', role: 'athlete', isGuest: true }, '2.2.2.2')), 30);

  const refused = refuseAiCall({ id: 'a', role: 'athlete' }, '1.1.1.1')!;
  assert.equal(refused.status, 429);
  assert.equal((await refused.json()).code, 'RATE_LIMITED');
  assert.ok(Number(refused.headers.get('Retry-After')) > 0);
});

test('fresh guest accounts from one address do not reset the allowance', () => {
  const allowed = countAllowed(1000, index => refuseAiCall({ id: `guest-${index}`, role: 'athlete', isGuest: true }, '3.3.3.3'));
  assert.equal(allowed, 150);
  // Somebody with an account behind the same address is not affected.
  assert.equal(refuseAiCall({ id: 'b', role: 'athlete' }, '3.3.3.3'), null);
});

test('large files use up the upload allowance faster', () => {
  assert.equal(countAllowed(1000, () => refuseUpload({ id: 'photos', role: 'athlete' }, undefined, [2 * MB])), 150);
  // 100 MB is ten units, so 15 such videos an hour.
  assert.equal(countAllowed(1000, () => refuseUpload({ id: 'videos', role: 'athlete' }, undefined, [100 * MB])), 15);
});

test('admins are not limited', () => {
  assert.equal(countAllowed(500, () => refuseAiCall({ id: 'admin', role: 'admin' }, '4.4.4.4')), 500);
});

test('an account gets 10 reports an hour, a guest half of that', () => {
  assert.equal(countAllowed(20, () => refuseFeedback({ id: 'f', role: 'athlete' }, '8.1.1.1')), 10);
  assert.equal(countAllowed(20, () => refuseFeedback({ id: 'fg', role: 'athlete', isGuest: true }, '8.2.2.2')), 5);
});
