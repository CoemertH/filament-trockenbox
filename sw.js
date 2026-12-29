// Hält die App offline verfügbar. Online gilt immer die neueste Fassung.
const CACHE = "filament-95", PREFIX = "filament-";
const FILES = ["./", "./index.html", "./app.css?v=95", "./karten.js?v=95", "./daten.js?v=95", "./farben.js?v=95", "./bambu.js?v=95", "./hersteller.js?v=95", "./filament-privacy.js?v=36", "./filament-qrcode.js", "./filament-jsqr.js",
  "./filament-label-core.js?v=95", "./filament-config.js?v=38", "./filament-merge.js?v=95", "./filament-sync.js?v=95", "./manifest.webmanifest", "./app.js?v=95", "./etikett.html", "./etikett.js?v=95", "./icon-180.png", "./icon-192.png"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys()
  .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  // „reload“ ist die Suche nach einer neuen Fassung. Sie darf nie aus dem Speicher beantwortet werden.
  if (e.request.method !== "GET" || url.origin !== location.origin || e.request.cache === "reload") return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok && !url.searchParams.has("e")) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy))); }
    return r;
  }).catch(async () => { const c = await caches.open(CACHE); return (await c.match(e.request)) || (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === "navigate" ? c.match("./index.html") : Response.error()); }));
});
