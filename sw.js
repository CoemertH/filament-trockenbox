// Hält die App offline verfügbar. Online gilt immer die neueste Fassung.
const CACHE = "filament-102", PREFIX = "filament-";
const FILES = ["./", "./index.html", "./app.css?v=102", "./karten.js?v=102", "./daten.js?v=102", "./farben.js?v=102", "./bambu.js?v=102", "./hersteller.js?v=102", "./filament-privacy.js?v=36", "./filament-qrcode.js", "./filament-jsqr.js",
  "./filament-label-core.js?v=102", "./filament-config.js?v=38", "./filament-merge.js?v=102", "./filament-sync.js?v=102", "./manifest.webmanifest", "./kalibrieren.js?v=102", "./app.js?v=102", "./etikett.html", "./etikett.js?v=102", "./Kalibrierwuerfel.stl", "./icon-180.png", "./icon-192.png"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys()
  .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  // „reload“ ist die Suche nach einer neuen Fassung. Sie darf nie aus dem Speicher beantwortet werden.
  if (e.request.method !== "GET" || url.origin !== location.origin || e.request.cache === "reload" || url.pathname.includes("/hilfe/")) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok && !url.searchParams.has("e")) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy))); }
    return r;
  }).catch(async () => { const c = await caches.open(CACHE); return (await c.match(e.request)) || (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === "navigate" ? c.match("./index.html") : Response.error()); }));
});
