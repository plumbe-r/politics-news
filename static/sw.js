// Keeps the last page you opened, so it still works without internet.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open("politics-news");
    try {
      const fresh = await fetch(e.request);
      // Saved without the "?v=" part, so each day replaces the last instead of piling up
      if (fresh.ok) await cache.put(e.request.url.split("?")[0], fresh.clone());
      return fresh;
    } catch (error) {
      const old = await cache.match(e.request.url.split("?")[0]);
      if (old) return old;
      throw error;
    }
  })());
});
