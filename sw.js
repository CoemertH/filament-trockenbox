// Hält die App offline verfügbar. Online gilt immer die neueste Fassung.
const CACHE = "filament-114", PREFIX = "filament-";
const FILES = ["./", "./index.html", "./app.css?v=114", "./karten.js?v=114", "./daten.js?v=114", "./farben.js?v=114", "./bambu.js?v=114", "./hersteller.js?v=114", "./filament-privacy.js?v=36", "./filament-qrcode.js", "./filament-jsqr.js",
  "./filament-label-core.js?v=114", "./filament-config.js?v=38", "./filament-merge.js?v=114", "./filament-sync.js?v=114", "./manifest.webmanifest", "./kalibrieren.js?v=114", "./hilfe.js?v=114", "./flaeche.js?v=114", "./rahmen.js?v=114", "./app.js?v=114", "./figtree.woff2", "./figtree-ext.woff2", "./etikett.html", "./etikett.js?v=114", "./Kalibrierwuerfel.stl", "./icon-180.png", "./icon-192.png"];
// Hilfeseiten: Fehlt eine, bleibt die App trotzdem offline nutzbar.
const HELP = ["./ams-hilfe.html", "./datenschutz.html", "./drittanbieter.html", "./filament.css?v=37", "./ios.css?v=37", "./LICENSE-qrcode.txt", "./LICENSE-jsQR.txt", "./LICENSE-Figtree.txt"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => Promise.all([c.addAll(FILES.map((f) => new Request(f, { cache: "reload" }))), ...HELP.map((f) => c.add(new Request(f, { cache: "reload" })).catch(() => {}))])).then(() => self.skipWaiting())));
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
