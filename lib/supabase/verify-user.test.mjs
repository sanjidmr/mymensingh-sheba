import assert from 'node:assert/strict';
import test from 'node:test';
import { verifySupabaseUser } from './verify-user.ts';

test('preserves a signed-in user after a transient auth network failure', async () => {
  const originalConsoleError = console.error;
  console.error = () => {};
  try {
    const result = await verifySupabaseUser({
      auth: {
        getUser: async () => {
          await new Promise((resolve) => setTimeout(resolve, 10));
          throw new TypeError('fetch failed');
        },
      },
    }, 'test');
    assert.deepEqual(result, { kind: 'unavailable' });
  } finally {
    console.error = originalConsoleError;
  }
});

test('classifies a confirmed invalid session separately from a network failure', async () => {
  const result = await verifySupabaseUser({
    auth: {
      getUser: async () => ({
        data: { user: null },
        error: { status: 401, message: 'Invalid token' },
      }),
    },
  }, 'test');
  assert.deepEqual(result, { kind: 'invalid' });
});
