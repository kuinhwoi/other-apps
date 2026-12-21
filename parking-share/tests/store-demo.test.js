import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDemoStore } from '../js/store-demo.js';

function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
}
const CODE = 'x'.repeat(24);
const entry = (ts) => ({ ts, by: '나', dong: '103동', floor: '지하 1층', pillar: 'B-17', memo: '', photo: null, geo: null });

function lastState(store) {
  let s;
  const off = store.subscribe((v) => { s = v; });
  off();
  return s;
}

test('addCar shows a car with no entry yet, in demo mode', async () => {
  const store = createDemoStore(CODE, { storage: memoryStorage(), channel: null });
  await store.addCar('아반떼');
  const s = lastState(store);
  assert.equal(s.mode, 'demo');
  assert.equal(s.cars.length, 1);
  assert.equal(s.cars[0].name, '아반떼');
  assert.equal(s.cars[0].latest, null);
  assert.equal(s.cars[0].pending, false);
});

test('saveParking keeps 5 entries and shows the latest', async () => {
  const storage = memoryStorage();
  const store = createDemoStore(CODE, { storage, channel: null });
  const id = await store.addCar('모닝');
  for (const ts of [3, 1, 6, 2, 5, 4]) await store.saveParking(id, entry(ts));
  const s = lastState(store);
  assert.equal(s.cars[0].latest.ts, 6);
  assert.equal(s.cars[0].latest.carId, id);
  assert.ok(s.cars[0].latest.id);
  assert.equal(store._entries(id).length, 5);
  assert.ok(!store._entries(id).some((e) => e.ts === 1));
});

test('data survives a new store on the same storage', async () => {
  const storage = memoryStorage();
  const a = createDemoStore(CODE, { storage, channel: null });
  const id = await a.addCar('모닝');
  await a.saveParking(id, entry(10));
  const b = createDemoStore(CODE, { storage, channel: null });
  assert.equal(lastState(b).cars[0].latest.ts, 10);
});

test('settings, rename and remove', async () => {
  const store = createDemoStore(CODE, { storage: memoryStorage(), channel: null });
  const id = await store.addCar('A');
  await store.renameCar(id, 'B');
  await store.saveSettings({ dongs: ['103동'] });
  let s = lastState(store);
  assert.equal(s.cars[0].name, 'B');
  assert.deepEqual(s.settings, { dongs: ['103동'], favorites: [] });
  await store.removeCar(id);
  s = lastState(store);
  assert.equal(s.cars.length, 0);
});

test('subscribers are notified on change', async () => {
  const store = createDemoStore(CODE, { storage: memoryStorage(), channel: null });
  const seen = [];
  store.subscribe((s) => seen.push(s.cars.length));
  await store.addCar('A');
  assert.deepEqual(seen, [0, 1]);
});

test('cars carry an icon: default for old cars, saved on add, changeable later', async () => {
  const storage = memoryStorage();
  storage.setItem(`ps:${CODE}`, JSON.stringify({ cars: [{ id: 'old', name: '옛차', createdAt: 1 }], entries: {}, settings: {} }));
  const store = createDemoStore(CODE, { storage, channel: null });
  assert.deepEqual(lastState(store).cars[0].icon, { shape: 'sedan', color: 'white' });
  const id = await store.addCar('쏘렌토', { shape: 'suv', color: 'black' });
  assert.deepEqual(lastState(store).cars[1].icon, { shape: 'suv', color: 'black' });
  await store.setCarIcon(id, { shape: 'suv', color: 'red' });
  assert.deepEqual(lastState(store).cars[1].icon, { shape: 'suv', color: 'red' });
});

test('cars carry an electric flag: off by default, saved on add, changeable later', async () => {
  const store = createDemoStore(CODE, { storage: memoryStorage(), channel: null });
  const gas = await store.addCar('아반떼');
  const ev = await store.addCar('아이오닉', { shape: 'suv', color: 'blue' }, true);
  const byId = (id) => lastState(store).cars.find((c) => c.id === id);
  assert.equal(byId(gas).ev, false);
  assert.equal(byId(ev).ev, true);
  await store.setCarEv(gas, true);
  assert.equal(byId(gas).ev, true);
});

test('clearParking removes every record of one car and nothing else', async () => {
  const store = createDemoStore(CODE, { storage: memoryStorage(), channel: null });
  const a = await store.addCar('A');
  const b = await store.addCar('B');
  await store.saveParking(a, { ts: 1, dong: '101동' });
  await store.saveParking(a, { ts: 2, dong: '102동' });
  await store.saveParking(b, { ts: 3, dong: '103동' });
  await store.clearParking(a);
  const byId = (id) => lastState(store).cars.find((c) => c.id === id);
  assert.equal(byId(a).latest, null);
  assert.equal(store._entries(a).length, 0);
  assert.equal(byId(b).latest.dong, '103동');
});

test('kept stale records live in the shared settings', async () => {
  const storage = memoryStorage();
  const a = createDemoStore(CODE, { storage, channel: null });
  await a.saveSettings({ staleKept: ['car1:123'] });
  const b = createDemoStore(CODE, { storage, channel: null });
  assert.deepEqual(lastState(b).settings.staleKept, ['car1:123']);
});
