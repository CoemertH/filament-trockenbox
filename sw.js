// Hält die App offline verfügbar. Online gilt immer die neueste Fassung.
const CACHE = "filament-59";
const FILES = ["./", "./index.html", "./filament.css?v=37", "./ios.css?v=59", "./filament-config.js?v=38", "./filament-privacy.js?v=36",
  "./filament-merge.js?v=37", "./filament-sync.js?v=37", "./filament-runtime.js?v=59", "./filament-studio.js?v=57", "./filament-label-core.js?v=52", "./filament-label.js?v=52", "./etikett.html", "./etikett.js?v=52", "./filament-shell.js?v=43",
  "./filament-qrcode.js", "./filament-jsqr.js", "./manifest.webmanifest", "./icon-180.png", "./icon-192.png"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys()
  .then((keys) => Promise.all(keys.filter((k) => k.startsWith("filament-") && k !== CACHE).map((k) => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy))); }
    return r;
  }).catch(async () => (await caches.match(e.request)) || (await caches.match(e.request, { ignoreSearch: true })) ||
    (e.request.mode === "navigate" ? caches.match("./index.html") : Response.error())));
});
