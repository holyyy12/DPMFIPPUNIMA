import assert from 'node:assert/strict';
import test from 'node:test';
import { keepOnlyFoundAssets } from '../../lib/asset-routes.ts';

test('a missing asset is never kept by the browser', () => {
  const src = '/_next/static/(.*)';
  const routes = keepOnlyFoundAssets([
    {
      src,
      headers: { 'cache-control': 'public, max-age=31536000, immutable' },
    },
    { handle: 'filesystem' },
    { src: '/(.*)', dest: '/__server' },
  ]);
  const files = routes.findIndex((route) => route.handle === 'filesystem');
  const found = routes.findIndex((route) => route.handle === 'hit');
  assert.ok(!routes.slice(0, files).some((route) => route.src === src));
  assert.equal(routes[files + 1].status, 404);
  assert.equal(routes[files + 1].headers['cache-control'], 'no-store');
  assert.equal(routes[files + 2].dest, '/__server');
  assert.match(routes[found + 1].headers['cache-control'], /immutable/);
});
