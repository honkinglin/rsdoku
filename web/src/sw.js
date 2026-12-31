// The service worker, which lets the game open without a network. The build
// fills in VERSION and FILES, see vite.config.js.
const PREFIX = "rsdoku-";
const CACHE = PREFIX + VERSION;

self.addEventListener("install", (event) => {
  // Take over at once. Otherwise an older page could still open offline and
  // fail to read a game that was saved by a newer one.
  self.skipWaiting();
  const requests = FILES.map((file) => new Request(file, { cache: "reload" }));
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(requests)));
});

self.addEventListener("activate", (event) => {
  // Other projects can share this origin, so only remove caches of this one.
  const isOld = (key) => key.startsWith(PREFIX) && key !== CACHE;
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter(isOld).map((key) => caches.delete(key)))),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  // What is saved in the cloud is none of its business.
  if (request.method !== "GET" || new URL(request.url).origin !== location.origin) return;
  if (request.mode === "navigate") event.respondWith(page(request));
  else event.respondWith(cached(request).then((response) => response ?? fetch(request)));
});

// Some servers say that files vary by origin, but these are the same for all.
const cached = (request, options = { ignoreVary: true }) =>
  caches.open(CACHE).then((cache) => cache.match(request, options));

/** The newest page, or the stored one if the network is missing or slow. */
async function page(request) {
  const stored = await cached(request, { ignoreVary: true, ignoreSearch: true });
  if (!stored) return fetch(request);
  try {
    const response = await fetch(request, { signal: AbortSignal.timeout(3000) });
    return response.ok ? response : stored;
  } catch {
    return stored;
  }
}
