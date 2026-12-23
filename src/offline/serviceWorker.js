/**
 * Keeps the app on the device, so that it opens without a connection. The build
 * fills in what stands in capital letters (see plugin.ts).
 */
const FILES = __FILES__;
const VERSION = __VERSION__;

/** All apps of one address share their caches, so the name says whose it is. */
const OURS = `poker-trainer ${self.registration.scope} `;
const SHELF = OURS + VERSION;

/** This long the page may take to arrive. After that the kept one opens. */
const PATIENCE_MS = 3000;

const isLasting = (path) => path.startsWith('assets/');
const kept = (what) => caches.match(what, { cacheName: SHELF, ignoreVary: true });

self.addEventListener('install', (event) => {
  // The browser may still hold the page of the last version. Everything else has a new name when it is new.
  const all = FILES.map((file) => new Request(file, { cache: isLasting(file) ? 'default' : 'reload' }));
  event.waitUntil(caches.open(SHELF).then((shelf) => shelf.addAll(all)));
});

/** Only now does no page need the last version any more. */
self.addEventListener('activate', (event) => {
  const old = (name) => name.startsWith(OURS) && name !== SHELF;
  event.waitUntil(caches.keys().then((names) => Promise.all(names.filter(old).map((name) => caches.delete(name)))));
});

self.addEventListener('fetch', (event) => {
  const { method, mode, url } = event.request;
  if (method !== 'GET' || !url.startsWith(self.registration.scope)) return;
  if (mode === 'navigate') event.respondWith(page(event.request));
  else if (isLasting(url.slice(self.registration.scope.length))) event.respondWith(kept(event.request).then((file) => file ?? fetch(event.request)));
  else event.respondWith(fetch(event.request).catch(async () => (await kept(event.request)) ?? Response.error()));
});

/** The newest page if it comes in time, or else the kept one. */
async function page(request) {
  const own = await kept('./');
  const fresh = fetch(request);
  if (!own) return fresh;
  const late = new Promise((resolve) => setTimeout(resolve, PATIENCE_MS, own));
  try {
    const answer = await Promise.race([fresh, late]);
    return answer.ok || answer.type === 'opaqueredirect' ? answer : own;
  } catch {
    return own;
  }
}
