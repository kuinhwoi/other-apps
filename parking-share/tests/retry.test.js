import { test } from 'node:test';
import assert from 'node:assert/strict';
import { retry } from '../js/retry.js';

test('retry keeps trying until fn succeeds', async () => {
  let n = 0;
  const v = await retry(async () => { n++; if (n < 3) throw new Error('net'); return 'ok'; }, [1, 1, 1]);
  assert.equal(v, 'ok');
  assert.equal(n, 3);
});

test('retry rethrows after the last delay', async () => {
  let n = 0;
  await assert.rejects(retry(async () => { n++; throw new Error('net'); }, [1, 1]), /net/);
  assert.equal(n, 3);
});
