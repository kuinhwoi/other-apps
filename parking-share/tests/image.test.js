import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitSize, pickQuality } from '../js/image.js';
import { getPosition } from '../js/geo.js';

test('fitSize scales the long side down to 800, never up', () => {
  assert.deepEqual(fitSize(4000, 3000), { w: 800, h: 600 });
  assert.deepEqual(fitSize(3000, 4000), { w: 600, h: 800 });
  assert.deepEqual(fitSize(500, 300), { w: 500, h: 300 });
  assert.deepEqual(fitSize(4032, 3024), { w: 800, h: 600 });
});

test('pickQuality returns first quality under the 120KB limit', () => {
  assert.equal(pickQuality((q) => q * 200_000), 0.6);
  assert.equal(pickQuality(() => 999_999), null);
  assert.equal(pickQuality(() => 1000), 0.8);
});

test('getPosition resolves null when geolocation is unavailable', async () => {
  assert.equal(await getPosition(50, undefined), null);
});

test('getPosition resolves null on denial', async () => {
  const geo = { getCurrentPosition: (_ok, err) => err({ code: 1 }) };
  assert.equal(await getPosition(50, geo), null);
});

test('getPosition resolves null on timeout even if the browser never answers', async () => {
  const geo = { getCurrentPosition: () => {} };
  const t0 = Date.now();
  assert.equal(await getPosition(50, geo), null);
  assert.ok(Date.now() - t0 < 1000);
});

test('getPosition returns lat/lng/acc on success', async () => {
  const geo = { getCurrentPosition: (ok) => ok({ coords: { latitude: 37.5, longitude: 127.1, accuracy: 12.7 } }) };
  assert.deepEqual(await getPosition(50, geo), { lat: 37.5, lng: 127.1, acc: 13 });
});

test('getPosition drops rough fixes (accuracy over 100 m)', async () => {
  const geo = { getCurrentPosition: (ok) => ok({ coords: { latitude: 37.5, longitude: 127.1, accuracy: 1500 } }) };
  assert.equal(await getPosition(50, geo), null);
});

test('getPosition asks for a fresh fix (maximumAge ≤ 10 s)', async () => {
  let opts;
  const geo = { getCurrentPosition: (ok, _e, o) => { opts = o; ok({ coords: { latitude: 1, longitude: 2, accuracy: 5 } }); } };
  await getPosition(50, geo);
  assert.ok(opts.maximumAge <= 10_000);
});
