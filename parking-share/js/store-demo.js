// Demo backend: everything lives in this phone's localStorage.
// Used until the user pastes a Firebase config into js/config.js.

import { latestOf } from './model.js';
import { normalizeIcon } from './car-icon.js';

const MAX_ENTRIES = 5;
const uid = () => globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 20);

export function createDemoStore(household, {
  storage = globalThis.localStorage,
  channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('ps') : null,
} = {}) {
  const key = `ps:${household}`;
  const listeners = new Set();

  const load = () => {
    try {
      const d = JSON.parse(storage.getItem(key) || 'null');
      if (d && Array.isArray(d.cars)) return d;
    } catch { /* corrupted → start fresh */ }
    return { cars: [], entries: {}, settings: { dongs: [], favorites: [] } };
  };
  let data = load();

  const state = () => ({
    mode: 'demo',
    settings: { dongs: [], favorites: [], ...data.settings },
    cars: data.cars.map((c) => ({
      id: c.id,
      name: c.name,
      icon: normalizeIcon(c.icon),
      ev: c.ev === true,
      latest: latestOf(data.entries[c.id] || []),
      pending: false,
    })),
  });

  const emit = () => { const s = state(); for (const cb of listeners) cb(s); };

  const commit = () => {
    storage.setItem(key, JSON.stringify(data));
    channel?.postMessage(key);
    emit();
  };

  if (channel) {
    channel.onmessage = (e) => {
      if (e.data === key) { data = load(); emit(); }
    };
  }

  return {
    subscribe(cb) {
      listeners.add(cb);
      cb(state());
      return () => listeners.delete(cb);
    },
    async addCar(name, icon, ev = false) {
      const id = uid();
      data.cars.push({ id, name, icon: normalizeIcon(icon), ev: ev === true, createdAt: Date.now() });
      commit();
      return id;
    },
    async renameCar(carId, name) {
      const car = data.cars.find((c) => c.id === carId);
      if (car) { car.name = name; commit(); }
    },
    async setCarIcon(carId, icon) {
      const car = data.cars.find((c) => c.id === carId);
      if (car) { car.icon = normalizeIcon(icon); commit(); }
    },
    async setCarEv(carId, ev) {
      const car = data.cars.find((c) => c.id === carId);
      if (car) { car.ev = ev === true; commit(); }
    },
    async removeCar(carId) {
      data.cars = data.cars.filter((c) => c.id !== carId);
      delete data.entries[carId];
      commit();
    },
    async saveParking(carId, entry) {
      const list = [...(data.entries[carId] || []), { ...entry, id: uid(), carId }];
      list.sort((a, b) => b.ts - a.ts);
      data.entries[carId] = list.slice(0, MAX_ENTRIES);
      commit();
    },
    async clearParking(carId) {
      delete data.entries[carId];
      commit();
    },
    async saveSettings(patch) {
      data.settings = { ...data.settings, ...patch };
      commit();
    },
    _entries: (carId) => data.entries[carId] || [],
  };
}
