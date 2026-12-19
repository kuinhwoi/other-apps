// Picks the backend: Firebase when js/config.js has a config, else demo (this phone only).
import { firebaseConfig } from './config.js';

export async function createStore(household) {
  if (firebaseConfig) {
    const { createFirebaseStore } = await import('./store-firebase.js');
    return createFirebaseStore(household, firebaseConfig);
  }
  const { createDemoStore } = await import('./store-demo.js');
  return createDemoStore(household);
}
