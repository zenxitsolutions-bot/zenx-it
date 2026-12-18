import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cachedModuleLoader } from './cachedModuleLoader.js';

test('prefetch and navigation share one pending module request and its result', async () => {
  let requests = 0, finish;
  const load = cachedModuleLoader(() => { requests++; return new Promise((resolve) => { finish = resolve; }); });
  const prefetched = load(), navigated = load();
  assert.equal(prefetched, navigated);
  await Promise.resolve();
  assert.equal(requests, 1);
  const module = { default: 'page' };finish(module);
  assert.equal(await navigated, module);
  assert.equal(await load(), module);
  assert.equal(requests, 1);
});

test('a failed speculative download can retry on actual navigation', async () => {
  let requests = 0;
  const load = cachedModuleLoader(() => { if (++requests === 1) throw new Error('offline'); return { default: 'page' }; });
  await assert.rejects(load(), /offline/);
  assert.deepEqual(await load(), { default: 'page' });
  assert.equal(requests, 2);
});
