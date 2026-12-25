import assert from 'node:assert/strict';
import test from 'node:test';
import { createRateLimiter } from '../src/lib/rate-limit';

test('blocks after the limit and lets go once the window passes', () => {
  const limiter = createRateLimiter({ limit: 2, windowMs: 10_000 });
  assert.equal(limiter.take('a', 0), 0);
  assert.equal(limiter.take('a', 4_000), 0);
  assert.equal(limiter.take('a', 5_000), 5);
  assert.equal(limiter.take('b', 5_000), 0);
  assert.equal(limiter.take('a', 10_001), 0);
});

test('checking does not count, reset clears', () => {
  const limiter = createRateLimiter({ limit: 1, windowMs: 1_000 });
  assert.equal(limiter.retryAfter('a', 0), 0);
  assert.equal(limiter.retryAfter('a', 0), 0);
  limiter.hit('a', 0);
  assert.equal(limiter.retryAfter('a', 0), 1);
  limiter.reset('a');
  assert.equal(limiter.retryAfter('a', 0), 0);
});

test('expired keys are dropped before an active block', () => {
  const limiter = createRateLimiter({ limit: 1, windowMs: 1_000 });
  for (let i = 0; i < 9_000; i++) limiter.hit(`old-${i}`, 0);
  limiter.hit('victim', 500);
  for (let i = 0; i < 5_000; i++) limiter.hit(`new-${i}`, 1_100);
  assert.ok(limiter.retryAfter('victim', 1_100) > 0);
});
