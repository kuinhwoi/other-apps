// Keeps the app openable underground: app files from cache, Firestore traffic untouched.
const CACHE = 'ps-v2';
const SHELL = [
  './', 'index.html', 'styles.css', 'manifest.webmanifest',
  'js/app.js', 'js/model.js', 'js/image.js', 'js/geo.js',
  'js/store.js', 'js/store-demo.js', 'js/store-firebase.js', 'js/config.js', 'js/retry.js',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-512-maskable.png',
];
const SDK_HOST = 'https://www.gstatic.com/firebasejs/';
// Must match the version in js/store-firebase.js. Precached so the very first
// underground launch (and the iPhone home-screen app's own cache) works.
const SDK = ['app', 'auth', 'firestore'].map((m) => `${SDK_HOST}11.0.2/firebase-${m}.js`);

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(async (c) => {
    await c.addAll(SHELL);
    // Best effort: a CDN hiccup must not block installing the app shell.
    await Promise.all(SDK.map((u) => c.add(u).catch((err) => console.warn('sdk precache', u, err))));
  }).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // App files and the Firebase SDK: answer from cache at once (weak signal
  // underground must not delay opening), refresh the cache in the background.
  if (url.origin === self.location.origin || req.url.startsWith(SDK_HOST)) {
    e.respondWith(staleWhileRevalidate(e, req, url.origin === self.location.origin));
  }
  // Everything else (Firestore, auth, maps): network only.
});

async function staleWhileRevalidate(e, req, sameOrigin) {
  const c = await caches.open(CACHE);
  const hit = await c.match(req, { ignoreSearch: sameOrigin });
  const net = fetch(req)
    .then((res) => { if (res.ok) c.put(req, res.clone()); return res; })
    .catch(() => null);
  if (hit) { e.waitUntil(net); return hit; }
  const res = await net;
  if (res) return res;
  if (sameOrigin && req.mode === 'navigate') return (await c.match('index.html')) || Response.error();
  return Response.error();
}
