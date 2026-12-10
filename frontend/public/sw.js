// Cache only explicitly public static assets. Never cache legal documents,
// authenticated API responses, HTML, signed URLs or cross-origin requests.
const CACHE = "agd-law-ai-static-v4";
const PUBLIC_ASSETS = ["/agd-courthouse.png", "/manifest.json", "/icons/icon-192.png", "/icons/icon-512.png", "/icon.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) =>
    Promise.allSettled(PUBLIC_ASSETS.map((path) => cache.add(path)))
  ).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) =>
    Promise.all(keys.filter((key) => key.startsWith("agd-law-ai-") && key !== CACHE)
      .map((key) => caches.delete(key)))
  ).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin ||
      request.mode === "navigate" || url.search) return;
  if (!PUBLIC_ASSETS.includes(url.pathname) &&
      !url.pathname.startsWith("/_next/static/")) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request);
    if (cached) return cached;
    const response = await fetch(request);
    const control = response.headers.get("Cache-Control") || "";
    if (response.ok && !response.redirected && !/private|no-store/i.test(control)) {
      await cache.put(request, response.clone());
    }
    return response;
  })());
});
