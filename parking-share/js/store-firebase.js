// Firebase backend: Firestore (with offline cache) + anonymous auth.
// Data: households/{code}/cars/{carId}, .../cars/{carId}/entries/{entryId},
//       households/{code}/meta/settings

import { retry } from './retry.js';
import { normalizeIcon } from './car-icon.js';

const SDK = 'https://www.gstatic.com/firebasejs/11.0.2';
const MAX_ENTRIES = 5;

export async function createFirebaseStore(household, config) {
  const [{ initializeApp }, authMod, fs] = await Promise.all([
    import(`${SDK}/firebase-app.js`),
    import(`${SDK}/firebase-auth.js`),
    import(`${SDK}/firebase-firestore.js`),
  ]);
  const {
    initializeFirestore, getFirestore, persistentLocalCache, persistentMultipleTabManager,
    doc, collection, query, orderBy, limit, onSnapshot, setDoc, deleteDoc, getDocs,
  } = fs;

  const app = initializeApp(config);
  const auth = authMod.getAuth(app);
  let db;
  try {
    db = initializeFirestore(app, {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    });
  } catch {
    db = getFirestore(app);
  }

  // Sign in (anonymously). A weak signal on the very first run must not leave the
  // app dead: keep retrying, and only start listening once a user exists
  // (a listener that hits permission-denied never recovers).
  await auth.authStateReady();
  let signingIn = false;
  const signIn = async () => {
    if (auth.currentUser || signingIn) return;
    signingIn = true;
    try {
      await retry(() => authMod.signInAnonymously(auth));
    } catch (e) {
      console.warn('auth', e);
      error = 'auth';
      loading = false;
      emit();
    } finally {
      signingIn = false;
    }
  };
  addEventListener('online', signIn);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') signIn(); });

  const root = doc(db, 'households', household);
  const carsCol = collection(root, 'cars');
  const entriesCol = (carId) => collection(root, 'cars', carId, 'entries');
  const settingsDoc = doc(root, 'meta', 'settings');

  const listeners = new Set();
  let cars = [];                 // [{id, name, createdAt}]
  const latest = new Map();      // carId → Entry|null
  const pending = new Map();     // carId → boolean
  const entryUnsubs = new Map(); // carId → unsubscribe
  let settings = { dongs: [], favorites: [] };
  let loading = true;
  let error = null;

  const state = () => ({
    mode: 'firebase',
    loading,
    error,
    settings,
    cars: cars.map((c) => ({
      id: c.id,
      name: c.name,
      icon: normalizeIcon(c.icon),
      ev: c.ev === true,
      latest: latest.get(c.id) ?? null,
      pending: pending.get(c.id) ?? false,
    })),
  });
  const emit = () => { const s = state(); for (const cb of listeners) cb(s); };
  const fail = (e) => { console.warn(e); error = e.code || String(e); loading = false; emit(); };

  const watchEntries = (carId) => {
    const q = query(entriesCol(carId), orderBy('ts', 'desc'), limit(1));
    return onSnapshot(q, { includeMetadataChanges: true }, (snap) => {
      const d = snap.docs[0];
      latest.set(carId, d ? { ...d.data(), id: d.id, carId } : null);
      pending.set(carId, snap.metadata.hasPendingWrites);
      emit();
    }, fail);
  };

  const listenCars = () => onSnapshot(query(carsCol, orderBy('createdAt')), (snap) => {
    cars = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const ids = new Set(cars.map((c) => c.id));
    for (const id of ids) if (!entryUnsubs.has(id)) entryUnsubs.set(id, watchEntries(id));
    for (const [id, off] of entryUnsubs) {
      if (!ids.has(id)) { off(); entryUnsubs.delete(id); latest.delete(id); pending.delete(id); }
    }
    loading = false;
    error = null;
    emit();
  }, fail);

  const listenSettings = () => onSnapshot(settingsDoc, (snap) => {
    settings = { dongs: [], favorites: [], ...(snap.data() || {}) };
    emit();
  }, fail);

  let listening = false;
  authMod.onAuthStateChanged(auth, (user) => {
    if (!user || listening) return;
    listening = true;
    error = null;
    listenCars();
    listenSettings();
  });
  signIn();

  // Writes are not awaited: offline they resolve only after sync,
  // but the local cache (and the UI) updates immediately.
  const bg = (p) => p.catch((e) => console.warn('write', e));

  async function prune(carId) {
    const snap = await getDocs(query(entriesCol(carId), orderBy('ts', 'desc')));
    await Promise.all(snap.docs.slice(MAX_ENTRIES).map((d) => deleteDoc(d.ref)));
  }

  return {
    subscribe(cb) {
      listeners.add(cb);
      cb(state());
      return () => listeners.delete(cb);
    },
    async addCar(name, icon, ev = false) {
      const ref = doc(carsCol);
      bg(setDoc(ref, { name, icon: normalizeIcon(icon), ev: ev === true, createdAt: Date.now() }));
      return ref.id;
    },
    async renameCar(carId, name) {
      bg(setDoc(doc(carsCol, carId), { name }, { merge: true }));
    },
    async setCarIcon(carId, icon) {
      bg(setDoc(doc(carsCol, carId), { icon: normalizeIcon(icon) }, { merge: true }));
    },
    async setCarEv(carId, ev) {
      bg(setDoc(doc(carsCol, carId), { ev: ev === true }, { merge: true }));
    },
    async removeCar(carId) {
      bg((async () => {
        const snap = await getDocs(entriesCol(carId));
        await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
      })());
      bg(deleteDoc(doc(carsCol, carId)));
    },
    async saveParking(carId, entry) {
      const ref = doc(entriesCol(carId));
      bg(setDoc(ref, entry).then(() => prune(carId)));
    },
    async clearParking(carId) {
      bg(getDocs(entriesCol(carId)).then((snap) => Promise.all(snap.docs.map((d) => deleteDoc(d.ref)))));
    },
    async saveSettings(patch) {
      settings = { ...settings, ...patch };
      emit();
      bg(setDoc(settingsDoc, patch, { merge: true }));
    },
  };
}
