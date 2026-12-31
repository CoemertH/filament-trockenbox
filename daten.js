// Daten der Filamentbibliothek: lesen, speichern, rechnen. Kennt keine Anzeige.
// Die Schlüssel und Formate sind dieselben wie in der alten App, neue Angaben kommen nur dazu.
window.Daten = (() => {
  "use strict";
  // In der Testversion liegt alles unter „probe:“. Der echte Bestand wird dann weder gelesen noch geändert.
  const probe = "probe" in document.documentElement.dataset, P = probe ? "probe:" : "";
  const store = () => (probe ? localStorage : window.FilamentStorage ?? localStorage);
  const ROLLS = "filament-trockenbox-rolls", PLACES = "filament-lagerorte", PRINTERS = "filament-drucker", META = "filament-drucker-meta",
    VARIANTS = "filament-duesenvarianten", PROJECTS = "filament-projektliste", BUY = "filament-nachkaufen", LINKS = "filament-bambu", STOCK = "filament-bestand:";
  const broken = new Set();
  // Dieses Fenster gehört zu einem Konto. Hat inzwischen ein anderes übernommen, wird nichts mehr gespeichert, auch keine verspätete Antwort.
  const OWNER = "fb-sync-konto"; let owner = localStorage.getItem(OWNER);
  const konto = (id) => { owner = id; };

  // over: ein nur gedachter Stand im Arbeitsspeicher, zum Vorausrechnen und Prüfen, ohne zu speichern.
  let over = null;
  const keys = () => over ? Object.keys(over) : Object.keys(localStorage).filter((k) => k.startsWith(P + "filament-")).map((k) => k.slice(P.length));
  const text = (k) => (over ? over[k] ?? null : localStorage.getItem(P + k));
  function within(records, f) {
    const seen = [...broken]; over = records; broken.clear();
    try { return f(); } finally { over = null; broken.clear(); seen.forEach((k) => broken.add(k)); }
  }
  // Rechnet mit den Änderungen, als wären sie schon gespeichert.
  function plan(writes, f) {
    const now = Object.fromEntries(keys().map((k) => [k, text(k)]));
    for (const [k, v] of writes) v === null ? delete now[k] : (now[k] = typeof v === "string" ? v : JSON.stringify(v));
    return within(now, f);
  }
  const isList = (v) => Array.isArray(v) && v.every((x) => x && typeof x === "object" && typeof x.id === "string");
  const isMap = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  function read(k, fallback, ok) {
    const s = text(k);
    if (s === null) return fallback;
    try { const v = JSON.parse(s); if (ok(v)) { broken.delete(k); return v; } } catch { /* unten */ }
    broken.add(k); // Unlesbares bleibt unverändert liegen und wird nie überschrieben.
    return fallback;
  }
  // Alles oder nichts: Scheitert ein Eintrag, werden die vorigen zurückgenommen.
  function save(writes) {
    if (!probe && localStorage.getItem(OWNER) !== owner) { location.reload(); return false; }
    if (writes.some(([k]) => broken.has(k))) return false;
    const done = [], s = store();
    try {
      for (const [k, v] of writes) {
        const old = text(k);
        done.push([k, old]);
        v === null ? s.removeItem(P + k) : s.setItem(P + k, typeof v === "string" ? v : JSON.stringify(v));
      }
      return true;
    } catch {
      for (const [k, v] of done.reverse()) try { v === null ? s.removeItem(P + k) : s.setItem(P + k, v); } catch { /* Speicher voll */ }
      return false;
    }
  }

  const str = (v) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
  const plain = (s) => String(s ?? "").toLocaleLowerCase("de").replace(/ß/g, "ss").normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  const today = (d = new Date()) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  const COLORS = { Schwarz: "#131313", Weiß: "#ffffff", Rot: "#d23936", Grün: "#38a55a", Orange: "#f88733", Blau: "#355fe6", "Klein-Blau": "#1729ab", Grau: "#9b9ea0", Beige: "#f7e6de", Marineblau: "#0078bf", Gelb: "#f4d542", Rosa: "#e884ae", Lila: "#8d58c8", Türkis: "#23a99e", Braun: "#87583e", Silber: "#b9c3cc", Gold: "#d6ad4a" };
  // Gängige Materialien, die üblichsten zuerst. Dahinter andere Schreibweisen.
  const MATERIALS = ["PLA", "PLA+", "PETG", "TPU", "ABS", "ASA", "PLA-CF", "PETG-CF", "PCTG", "PC", "PA", "PA-CF", "PET", "PET-CF", "PP", "TPE", "PVA", "HIPS", "Stützmaterial"];
  const MATERIAL_ALIAS = { plaplus: "PLA+", petg: "PETG", nylon: "PA", polyamid: "PA", polycarbonat: "PC", support: "Stützmaterial", nyloncf: "PA-CF", pacf: "PA-CF", pahtcf: "PA-CF" };
  const short = (s) => plain(s).replace(/[^a-z0-9+]/g, "");
  // Gängige Marken in ihrer richtigen Schreibweise. Dahinter Schreibweisen, die nicht nur um ein Zeichen abweichen.
  const VENDORS = { "Bambu Lab": "bambu bambulabs bamboo bamboolab bamboolabs bbl", SUNLU: "", eSUN: "isun esan isan", GEEETECH: "geetech", Anycubic: "", Prusament: "prusa prusaresearch prusapolymers", Polymaker: "",
    ELEGOO: "", Creality: "", JAYO: "", Overture: "", Eryone: "", Kingroon: "", TINMORRY: "", Flashforge: "", QIDI: "qiditech", Hatchbox: "", "Amazon Basics": "amazon", "3DJAKE": "", Extrudr: "extruder", "Das Filament": "", "Material 4 Print": "m4p", Fiberlogy: "",
    Fillamentum: "", AzureFilm: "", colorFabb: "", Spectrum: "spectrumfilaments", Recreus: "" };
  const BRANDS = new Map(Object.entries(VENDORS).flatMap(([name, other]) => [short(name), ...other.split(" ").filter(Boolean)].map((k) => [k, name])));
  // Genau ein Zeichen anders, zu viel oder zu wenig.
  function near(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0; while (i < a.length && a[i] === b[i]) i++;
    return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
  }
  // „Bamboo Lab“, „bambulab“ und „Bambu“ sind dieselbe Marke. Unbekanntes bleibt, wie es eingegeben wurde.
  function vendorName(text) {
    const t = str(text).trim(), k = short(t), bare = k.replace(/filaments?$/, "");
    const hit = BRANDS.get(k) ?? BRANDS.get(bare);
    if (hit || k.length < 5) return hit ?? t;
    const close = [...new Set([...BRANDS].filter(([b]) => b.length >= 5 && near(b, k)).map(([, name]) => name))];
    return close.length === 1 ? close[0] : t;
  }
  // Marke am Anfang eines Namens, zum Beispiel „Bambu PLA Matte“. Liefert [Marke, so geschrieben] oder nichts.
  function brandIn(title) {
    const w = str(title).trim().split(/\s+/);
    for (const n of [3, 2, 1]) { const raw = w.slice(0, n).join(" "), hit = w.length > n && BRANDS.get(short(raw)); if (hit) return [hit, raw]; }
    return ["", ""];
  }
  const colorHex = (name) => COLORS[Object.keys(COLORS).find((c) => plain(c) === plain(String(name).trim()))] ?? "";
  function material(title, given = "") {
    const g = given.trim();
    if (g) return MATERIALS.find((m) => short(m) === short(g)) ?? MATERIAL_ALIAS[short(g)] ?? g.toUpperCase();
    if (/stützmaterial/i.test(title)) return "Stützmaterial";
    if (/\bPLA\+/i.test(title)) return "PLA+";
    const cf = /\b(PLA|PETG|PA|PET)[\s-]?CF\b/i.exec(title); if (cf) return cf[1].toUpperCase() + "-CF";
    return title.match(/\b(PCTG|PETG|PLA|ABS|ASA|TPU|TPE|PVA|HIPS|PP|PET|PC|PA)(?=$|[\W\d])/i)?.[0].toUpperCase() ?? "Sonstige";
  }

  /* ---------- Filamente ---------- */
  const records = () => read(ROLLS, [], (v) => isList(v) && v.every((r) => typeof r.material === "string" && typeof r.farbe === "string"));
  const cardOf = (r) => r.sourceId || "eigene-rolle-" + r.id;
  const SPECS = ["durchmesser", "gewicht", "druck", "druckbett", "geschwindigkeit", "trocknung", "spule", "produktseite", "datenblatt"];
  function drying(rec) {
    try {
      const list = JSON.parse(rec.trocknungsdaten || "[]");
      if (list.length) return list.map((e) => [e.device, e.temperature && e.temperature + " °C", e.hours && e.hours + " Stunden", e.note].filter(Boolean).join(" · ")).join(" / ");
    } catch { /* alte Angabe unlesbar */ }
    return rec.trocknung ?? "";
  }
  // Ausblenden gilt nur für diesen leeren Zustand. Kommt eine neue Rolle dazu, ist das Filament von selbst wieder da.
  const emptyMark = (all) => all.length + "|" + Math.max(0, ...all.map((r) => Number(r.leerSeit) || 0));
  function make(id, rec, fixed) {
    let title = (rec?.material ?? fixed.title).trim(); const color = (rec?.farbe ?? fixed.color).trim();
    const given = (rec ? str(rec.hersteller) : fixed.vendor).trim(), [brand, written] = brandIn(title), vendor = vendorName(given) || brand;
    const front = [vendor, given, brand === vendor ? written : ""].find((x) => x && plain(title).startsWith(plain(x) + " "));
    const name = front ? title.slice(front.length).trim() : title;
    if (front && front !== vendor && plain(front) !== plain(vendor)) title = vendor + " " + name;
    const specs = {};
    for (const k of SPECS) specs[k] = str(rec ? (k === "trocknung" ? drying(rec) : rec[k]) : fixed.specs[k]);
    for (const k of ["produktseite", "datenblatt"]) if (!/^https?:\/\//i.test(specs[k])) specs[k] = ""; // nur echte Webadressen
    const all = stock(id);
    return { id, rec, fixed, title, vendor, name, color, material: material(title, str(rec?.materialart)), hex: /^#[0-9a-f]{6}$/i.test(str(rec?.farbton)) ? rec.farbton : colorHex(color),
      specs, factory: /^bambu/i.test(vendor), rolls: all.filter((r) => !r.archived), all, bambuId: rec?.bambuId ?? "", bambuSorte: str(rec?.bambuSorte), hidden: !all.some((r) => !r.archived) && !!rec?.ausgeblendet && rec.ausgeblendet === emptyMark(all) };
  }
  function cards() {
    const recs = records(), out = [];
    for (const f of window.FilamentKarten) {
      const rec = recs.find((r) => r.sourceId === f.id);
      if (rec || text(STOCK + f.id) !== null) out.push(make(f.id, rec, f));
    }
    for (const r of recs) if (!r.sourceId) out.push(make(cardOf(r), r));
    return out.sort((a, b) => (a.vendor + a.name + a.color).localeCompare(b.vendor + b.name + b.color, "de"));
  }
  const card = (id) => cards().find((c) => c.id === id);
  const label = (c) => [c.vendor, c.name, c.color].filter(Boolean).join(" · ");
  const shortCode = (id) => "e" + id.replace(/^eigene-rolle-/i, "").replaceAll("-", "").slice(0, 11).toLowerCase();
  // Aus einem Etikett oder Link die Karte finden: feste Karte, kurze oder lange eigene Kennung.
  function fromCode(code) {
    const c = String(code).replace(/^filament\//, "");
    return cards().find((x) => x.id === c || (!x.fixed && shortCode(x.id) === c.toLowerCase()))?.id ?? "";
  }
  const twin = (title, color, mat) => [plain(title).split(/\s+/).sort().join(" "), plain(color).split(/\s+/).sort().join(" "), plain(mat)].join("|");
  const sameCard = (title, color, mat, except) => cards().find((c) => c.id !== except && twin(c.title, c.color, c.material) === twin(title, color, mat));
  const fullTitle = (vendor, name) => (vendor && !plain(name).startsWith(plain(vendor)) ? vendor + " " + name : name).trim();

  // Schreibt Angaben eines Filaments. Feste Karten bekommen dafür einen eigenen Eintrag mit „sourceId“.
  function cardPatch(recs, c, change) {
    const i = recs.findIndex((r) => cardOf(r) === c.id);
    if (i >= 0) recs[i] = { ...recs[i], ...change };
    else recs.push({ id: crypto.randomUUID(), sourceId: c.id, material: c.title, farbe: c.color, materialart: c.material, hersteller: c.vendor, farbton: "", ...c.specs, ...change });
    return recs;
  }
  const cardWrite = (c, change) => [ROLLS, cardPatch(records(), c, change)];
  function removeCard(id) {
    const w = [[STOCK + id, null], ["filament-spulengewicht:" + id, null], ["filament-x2d:" + id, null], ["filament-x2d:" + id + ":secondary", null], ["filament-kalibrierung:" + id, null]];
    for (const k of keys()) if (k.startsWith("filament-druckprofil:") && k.endsWith(":" + id)) w.push([k, null]);
    const interval = read("filament-trocknungsintervalle", {}, isMap);
    if (id in interval) { delete interval[id]; w.push(["filament-trocknungsintervalle", interval]); }
    const recs = records();
    if (recs.some((r) => cardOf(r) === id)) w.push([ROLLS, recs.filter((r) => cardOf(r) !== id)]);
    if (buy(id)) w.push(buyWrite(id, false));
    const l = links(), left = Object.fromEntries(Object.entries(l).filter(([, v]) => v !== id));
    if (Object.keys(left).length !== Object.keys(l).length) w.push([LINKS, left]);
    return save(w);
  }

  /* ---------- Rollen ---------- */
  const stock = (id) => read(STOCK + id, [], isList);
  // Restmenge in Prozent. Von Hand gibt es fünf Stufen, aus dem AMS kommt die genaue Zahl. null heißt: noch offen.
  // Frühere Angaben: „voll“ ist 100, „fast“ ist 20. „angebrochen“ sagt zu wenig aus und bleibt offen.
  const STEPS = ["100", "80", "60", "40", "20"], OLD = { voll: 100, fast: 20, angebrochen: null };
  // Gewogen: [Zeitpunkt, Gramm beim Wiegen, Prozent jetzt, Leergewicht]. Eine Liste, damit der Abgleich zwischen Geräten sie nur als Ganzes übernimmt.
  // Solange es sie gibt, gilt sie. „rest“ und „restAm“ merken sich daneben nur noch, was das AMS zuletzt gemeldet hat.
  const weighed = (r) => (Array.isArray(r.waage) && r.waage.length === 4 && r.waage.every((x) => Number.isFinite(x) && x >= 0) && r.waage[2] <= 100 ? { am: r.waage[0], g: r.waage[1], p: r.waage[2], leer: r.waage[3] } : null);
  const percent = (r) => (weighed(r) ? r.waage[2] : typeof r.rest === "number" && r.rest >= 0 && r.rest <= 100 ? r.rest : r.rest in OLD ? OLD[r.rest] : r.packaging === "sealed" ? 100 : null);
  const level = (r) => { const p = percent(r); return p === null ? "" : String(Math.min(100, Math.max(20, Math.round(p / 20) * 20))); };
  const fill = (r) => { const p = percent(r); return p === null ? "" : String(p); }; // für das Rollenbild
  const restText = (r) => { const p = percent(r); return p === null ? "" : Math.round(p) + " %"; };
  const newRoll = (locationId) => ({ id: crypto.randomUUID(), weight: "", packaging: "unknown", locationId, rest: 100 });
  const lastDry = (r) => (Array.isArray(r.drying) ? r.drying : []).reduce((m, d) => (typeof d?.date === "string" && d.date > m ? d.date : m), "");
  // changes: Map von „Karte|Rolle“ auf neue Angaben. undefined entfernt eine Angabe.
  function rollWrites(changes) {
    const byCard = new Map(), moves = (c) => "locationId" in c || "fach" in c || "archived" in c, nr = new Map();
    // Wer umzieht, bekommt eine Platznummer: die gewünschte, sonst die bisherige, sonst die kleinste freie.
    const everyone = allRolls(), moving = [...changes].filter(([, c]) => moves(c)), taken = new Map(), later = [];
    const usedIn = (id) => { if (!taken.has(id)) taken.set(id, new Set(everyone.filter((x) => x.roll.locationId === id && !moving.some(([k]) => k === x.key)).map((x) => x.roll.fach))); return taken.get(id); };
    for (const [key, change] of moving) {
      const [cid, rid] = key.split("|"), old = stock(cid).find((r) => r.id === rid), now = { ...old, ...change };
      if (!old || now.archived || !(slotCount(now.locationId) || holder(now.locationId))) continue;
      const wish = change.fach ?? (now.locationId === old.locationId ? old.fach : undefined), used = usedIn(now.locationId);
      if (wish === HOLD ? holder(now.locationId) && !used.has(wish) : Number.isInteger(wish) && wish >= 1 && wish <= slotCount(now.locationId) && !used.has(wish)) { used.add(wish); nr.set(key, wish); }
      else later.push([key, now.locationId]);
    }
    // Wer in den Drucker geht, behält seinen festen Platz. Den bekommt im selben Zug keine andere Rolle.
    for (const [key, change] of moving) { const [cid, rid] = key.split("|"), now = { ...stock(cid).find((r) => r.id === rid), ...change }; if (now.heim && now.heimfach && !now.archived) usedIn(now.heim).add(Number(now.heimfach)); }
    for (const [key, id] of later) { const [n] = nextSlots(id, 1, usedIn(id), everyone.filter((x) => !moving.some(([k]) => k === x.key))); if (n) nr.set(key, n); }
    for (const [key, change] of changes) {
      const [cid, rid] = key.split("|");
      if (!byCard.has(cid)) byCard.set(cid, stock(cid));
      const list = byCard.get(cid), i = list.findIndex((r) => r.id === rid), was = list[i];
      if (i < 0) continue;
      list[i] = { ...list[i], ...change };
      if (nr.has(key)) list[i].fach = nr.get(key);
      else if (moves(change)) delete list[i].fach;
      for (const k of Object.keys(change)) if (change[k] === undefined) delete list[i][k];
      // Ohne Chip hängt der AMS-Wert am Fach. Nach einem Umzug darf eine gewogene Rolle nicht mehr daran gemessen werden.
      if (weighed(list[i]) && !was.chip && !("restAm" in change) && (list[i].locationId !== was.locationId || list[i].fach !== was.fach)) delete list[i].restAm;
    }
    return [...byCard].map(([cid, list]) => [STOCK + cid, list]);
  }
  const allRolls = () => cards().flatMap((c) => c.rolls.map((r) => ({ card: c, roll: r, key: c.id + "|" + r.id })));

  /* ---------- Nachkaufen ---------- */
  const buy = (id) => !!read(BUY, {}, isMap)[id];
  function buyWrite(id, on) { const m = read(BUY, {}, isMap); on ? (m[id] = today()) : delete m[id]; return [BUY, m]; }

  /* ---------- Lagerorte ---------- */
  // Reihenfolge: das Feld reihe, das die Person selbst festlegt. Ohne es stehen Lagerorte vor Druckern, wie angelegt.
  const rank = (p) => (Number.isFinite(p.reihe) ? p.reihe : p.drucker ? 2e6 : 1e6);
  const places = () => [...read(PLACES, [], (v) => isList(v) && v.every((p) => typeof p.name === "string"))].sort((a, b) => rank(a) - rank(b));
  const placeName = (id) => places().find((p) => p.id === id)?.name ?? "Ohne Lagerplatz";
  /* Ein Drucker besteht aus Einheiten: feste Fächer, AMS oder AMS HT. Die Plätze laufen durch, die erste Einheit beginnt bei 1.
     nr und kennung kommen vom Drucker und dienen nur dem Abgleich. Angezeigt wird der Name, den die Person vergibt.
     Der Spulenhalter (halter) ist ein Platz für sich mit der festen Nummer HOLD. Er zählt nie zu den Fächern. */
  const HOLD = 900, placeOf = (p) => (typeof p === "string" ? places().find((x) => x.id === p) : p), holder = (p) => { const x = placeOf(p); return !!x?.drucker && x.halter === true; };
  // Bisher stand nur eine Zahl da: 7 und 9 sind feste Fächer, sonst sind es AMS mit je 4 Fächern.
  const guess = (n) => (!(n > 0) ? [] : n === 7 || n === 9 ? [{ art: "fest", n, name: "" }] : [...Array.from({ length: Math.floor(n / 4) }, (_, i) => ({ art: "ams", n: 4, name: "AMS " + (i + 1) })), ...(n % 4 ? [n % 4 === 1 && n > 4 ? { art: "ht", n: 1, name: "AMS HT" } : { art: "ams", n: n % 4, name: "AMS " + (Math.floor(n / 4) + 1) }] : [])]);
  function units(p) {
    p = placeOf(p); if (!p?.drucker) return [];
    const n = parseInt(p.platz, 10), l = Array.isArray(p.einheiten) ? p.einheiten.filter((u) => u && Number.isInteger(u.n) && u.n > 0) : guess(n);
    let at = 0; return l.map((u) => { const x = { ...u, von: at + 1 }; at += u.n; return x; });
  }
  // Neue Einheiten eines Druckers. Die Zahl der Plätze ergibt sich daraus.
  const unitsWrite = (id, list, more = {}) => [PLACES, places().map((p) => (p.id === id ? { ...p, ...more, einheiten: list.map(({ von, ...u }) => u), platz: String(list.reduce((n, u) => n + u.n, 0)) } : p))];
  // So heißt ein Platz überall: S01 im Lagerort, „AMS 2 · 1“ oder „Platz 3“ am Drucker.
  function slotName(id, nr) {
    if (Number(nr) === HOLD) return "Spulenhalter";
    const k = slotCode(id, nr); if (k) return k;
    const l = units(id), u = l.length > 1 && l.find((x) => nr >= x.von && nr < x.von + x.n); return u ? u.name + (u.n > 1 ? " · " + (nr - u.von + 1) : "") : "Platz " + nr;
  }
  // Freie Plätze: null heißt, es wurde keine Zahl angegeben. Negativ heißt überfüllt.
  function free(id, rolls = allRolls()) {
    const p = placeOf(id), n = Array.isArray(p?.einheiten) ? slotCount(id) : parseInt(p?.platz, 10);
    if (!Number.isInteger(n)) return null;
    // Reserviert ist der Platz einer Rolle, die gerade im Drucker oder in einem Projekt ist.
    const { size, at, back } = slots(id, rolls);
    return n - rolls.filter((x) => x.roll.locationId === id && at.get(HOLD) !== x).length - [...back.keys()].filter((k) => k <= size && !at.has(k)).length;
  }
  // Nummerierte Plätze: 1 bis zur Zahl, die beim Lagerort steht. Ohne Zahl gibt es keine Nummern.
  // Ein Drucker (Feld drucker) ist nur ein vorübergehender Platz: kein Kürzel, nie auf dem Etikett.
  // Kürzel des Lagerorts mit laufender Nummer, zum Beispiel S01. Ohne Kürzel gibt es nur die Nummer.
  const CODE = /^[A-ZÄÖÜ0-9]{1,4}$/;
  const placeCode = (id) => { const p = places().find((x) => x.id === id), k = p?.drucker ? "" : p?.kuerzel; return typeof k === "string" && CODE.test(k) ? k : ""; };
  const slotCode = (id, nr) => { const k = placeCode(id); return k ? k + (/\d$/.test(k) ? "-" : "") + String(nr).padStart(2, "0") : ""; };
  function suggestCode(name, except) {
    const used = new Set(places().filter((p) => p.id !== except && !p.drucker).map((p) => p.kuerzel)), t = name.toUpperCase().replace(/[^A-ZÄÖÜ]/g, "") || "L";
    const list = [t[0], ...[...t.slice(1)].map((x) => t[0] + x), ...Array.from({ length: 99 }, (_, i) => t[0] + (i + 2))];
    return list.find((x) => !used.has(x)) ?? "";
  }
  const slotCount = (id) => { const p = placeOf(id); if (Array.isArray(p?.einheiten)) return units(p).reduce((m, u) => m + u.n, 0); const n = parseInt(p?.platz, 10); return n > 0 ? n : 0; };
  // Belegung eines Lagerorts. Doppelte oder zu hohe Nummern gelten als „ohne Nummer“.
  function slots(id, rolls = allRolls()) {
    const size = slotCount(id), hold = holder(id), at = new Map(), rest = [], back = new Map();
    for (const x of rolls) {
      if (x.roll.locationId === id) { const n = x.roll.fach; if (Number.isInteger(n) && n >= 1 && (n <= size || (hold && n === HOLD)) && !at.has(n)) at.set(n, x); else rest.push(x); }
      else if (x.roll.heim === id && x.roll.heimfach) back.set(Number(x.roll.heimfach), x);
    }
    return { size, at, rest, back };
  }
  const slotMap = (rolls = allRolls()) => new Map(places().flatMap((p) => [...slots(p.id, rolls).at].map(([n, x]) => [x.key, n])));
  // Reservierte Plätze werden nie von selbst vergeben. Ist sonst nichts frei, bleibt die Rolle ohne Nummer.
  function nextSlots(id, count, used, rolls = allRolls()) {
    const { size, at, back } = slots(id, rolls), out = [];
    used ??= new Set(at.keys());
    for (let n = 1; n <= size && out.length < count; n++) if (!used.has(n) && !back.has(n)) { used.add(n); out.push(n); }
    return out;
  }
  function newRolls(id, count, used) { const nr = nextSlots(id, count, used); return Array.from({ length: count }, (_, i) => ({ ...newRoll(id), ...(nr[i] ? { fach: nr[i] } : {}) })); }
  // Alle Rollen gegen alle Lagerplätze. Plätze am Drucker zählen nicht, denn dort liegt eine Rolle nur vorübergehend.
  function capacity(rolls = allRolls()) {
    const shelves = places().filter((p) => !p.drucker);
    return { rolls: rolls.length, slots: shelves.length && shelves.every((p) => slotCount(p.id)) ? shelves.reduce((n, p) => n + slotCount(p.id), 0) : null };
  }
  const freeText = (n) => (n === null ? "" : n < 0 ? -n + " zu viel" : n === 0 ? "Voll belegt" : n + (n === 1 ? " Platz frei" : " Plätze frei"));

  /* ---------- Drucker und Druckwerte ---------- */
  const X2D = { id: "x2d", name: "Bambu Lab X2D", diameters: ["0,4", "0,4"] };
  const PLATES = { textured: "Texturierte PEI-Platte", smooth: "Glatte PEI-Platte", supertack: "Cool Plate SuperTack", cool: "Cool Plate", eng: "Engineering Plate", effect: "3D Effect Plate" };
  const plateKey = (name) => (name ? "bett:" + (Object.keys(PLATES).find((k) => PLATES[k] === name) ?? name) : "");
  const metaAll = () => read(META, {}, isMap);
  function meta(id) { try { return JSON.parse(metaAll()[id] ?? "{}") ?? {}; } catch { return {}; } }
  const metaWrite = (id, change) => [META, { ...metaAll(), [id]: JSON.stringify({ ...meta(id), ...change }) }];
  const ownPrinters = () => read(PRINTERS, [], (v) => isList(v) && v.every((p) => typeof p.name === "string" && Array.isArray(p.diameters)));
  function printers(all = false) {
    const m = metaAll(), hasOld = keys().some((k) => k.startsWith("filament-x2d:"));
    const list = [...(meta("__setup").legacyX2d || m.x2d || hasOld ? [X2D] : []), ...ownPrinters()].map((p) => ({ ...p, name: str(meta(p.id).name) || p.name, archived: !!meta(p.id).archived }));
    return all ? list : list.filter((p) => !p.archived);
  }
  function rawNozzles(p, all) {
    const m = meta(p.id), extra = read(VARIANTS, [], isList).filter((v) => v.printerId === p.id);
    return [...p.diameters, ...(m.extraPositions ?? [])].flatMap((d, i) => [{ id: String(i), position: i, diameter: d }, ...extra.filter((v) => v.position === i)])
      .map((n) => ({ ...n, hidden: (m.hiddenNozzles ?? []).includes(n.id) })).filter((n) => all || !n.hidden);
  }
  function shared(p) { const s = meta(p.id).separateNozzles; return typeof s === "boolean" ? !s : p.id !== "x2d" && rawNozzles(p).length > 2; }
  const size = (d) => Number(String(d || "0,4").replace(",", "."));
  function nozzles(p, all = false) {
    const list = rawNozzles(p, all);
    if (!shared(p)) return list;
    const have = new Set(list.map((n) => size(n.diameter))), out = new Map();
    for (const n of rawNozzles(p, true)) if (have.has(size(n.diameter)) && !out.has(size(n.diameter))) out.set(size(n.diameter), n);
    return [...out.values()];
  }
  function nozzleText(p, n) {
    const own = meta(p.id).nozzleNames?.[String(n.position)];
    const name = own || (n.extra && shared(p) ? "Düse" : shared(p) ? "Alle Düsen" : p.id === "x2d" || rawNozzles(p, true).length === 2 ? ["Hauptdüse", "Nebendüse"][n.position] ?? "Düse " + (n.position + 1) : rawNozzles(p).length === 1 ? "Düse" : "Düse " + (n.position + 1));
    return name + " · " + (n.diameter || "0,4") + " mm";
  }
  const profileKey = (cid, pid, nid) => (pid === "x2d" && (nid === "0" || nid === "1") ? "filament-x2d:" + cid + (nid === "1" ? ":secondary" : "") : "filament-druckprofil:" + pid + ":" + nid + ":" + cid);
  const profile = (cid, pid, nid) => read(profileKey(cid, pid, nid), {}, isMap);
  const VALUES = ["duese", "bett", "fluss", "flussverhaeltnis", "kWert"];
  // Woher ein Druckwert kommt, steht als „von:Feld“ daneben: Datum der Übernahme aus Bambu Studio, „kalibrierung“ oder „hand“.
  const SOURCED = ["duese1", "duese", "bett1", "bett", "flussverhaeltnis", "kWert", "fluss"];
  const sources = (values, from) => Object.fromEntries(SOURCED.filter((k) => k in values).map((k) => ["von:" + k, values[k] ? from : ""]));
  const hasValues = (v) => VALUES.some((k) => v[k]);
  // Druckwerte gibt es je Düsengröße, wie in Bambu Studio. Die Größe der eingebauten Düse behält ihren alten Schlüssel,
  // jede weitere hängt mit „@“ an der Düse, zum Beispiel „0@0,6“. Welche Größen ein Filament hat, steht im Feld „duesen“.
  // Ohne Auswahl gelten die eingebaute Größe und alle, zu denen es schon Werte gibt.
  const SIZES = ["0,2", "0,4", "0,6", "0,8"];
  const mm = (d) => String(size(d)).replace(".", ",");
  const chosenSizes = (rec) => str(rec?.duesen).split("|").filter((s) => SIZES.includes(s));
  const sized = (n, s) => (s === mm(n.diameter) ? n : { ...n, id: n.id + "@" + s, diameter: s, extra: true });
  // Sind an einem Drucker verschiedene Größen fest eingebaut, bestimmt der Drucker die Größen.
  const mixed = (p) => new Set(nozzles(p).map((n) => mm(n.diameter))).size > 1;
  function profiles(cid) {
    const own = chosenSizes(records().find((r) => cardOf(r) === cid));
    return printers().flatMap((p) => { const fixed = mixed(p); return nozzles(p).flatMap((n) => {
      const base = mm(n.diameter), list = fixed ? [base] : own.length ? own : [base, ...SIZES.filter((s) => s !== base && Object.keys(profile(cid, p.id, n.id + "@" + s)).length)];
      return [...list].sort((a, b) => (b === base) - (a === base)).map((s) => sized(n, s));
    }).map((n) => ({ printer: p, nozzle: n, key: profileKey(cid, p.id, n.id), values: profile(cid, p.id, n.id) })); });
  }
  // Größen eines Filaments für die Auswahl beim Anlegen und Bearbeiten.
  function cardSizes(c) {
    const own = chosenSizes(c?.rec); if (own.length) return own;
    const l = c ? profiles(c.id).map((x) => mm(x.nozzle.diameter)) : printers().flatMap((p) => nozzles(p).map((n) => mm(n.diameter))), out = SIZES.filter((s) => l.includes(s));
    return out.length ? out : ["0,4"];
  }
  // K-Wert immer mit Punkt speichern.
  const kValue = (s) => { const t = String(s).trim(); return /^\d*[.,]\d+$/.test(t) ? t.replace(",", ".").replace(/^\./, "0.") : t; };

  // Jedes Filament hat genau einen Zustand.
  function state(c) {
    if (c.factory) return "bereit"; // Bambu Lab ist ab Werk kalibriert, eigene Werte sind nicht nötig.
    const used = profiles(c.id).filter((x) => hasValues(x.values) || x.values.kalibriert === "ja");
    if (!used.length) return "profil";
    // Es zählt die eingebaute Größe. Mitgekommene Werte für andere Größen machen die Ampel nicht gelb.
    const built = used.filter((x) => !x.nozzle.extra), have = built.length ? built : used;
    const done = have.filter((x) => x.values.kalibriert === "ja").length;
    return done === have.length ? "bereit" : done ? "teil" : "kalibrieren";
  }

  /* ---------- Bambu-Verknüpfung ---------- */
  const links = () => read(LINKS, {}, isMap);

  /* ---------- Projekte ---------- */
  const projects = () => read(PROJECTS, [], (v) => isList(v) && v.every((p) => typeof p.name === "string" && Array.isArray(p.lines) && p.lines.every((l) => isMap(l) && typeof l.cardId === "string")));
  function netto(c) {
    const m = /(\d+(?:[.,]\d+)?)\s*(kg|g)?/i.exec(c.specs.gewicht), n = m ? parseFloat(m[1].replace(",", ".")) * (/kg/i.test(m[2] ?? "") ? 1000 : 1) : 0;
    return n >= 50 ? n : 0;
  }
  const full = (c) => netto(c) || 1000;
  // Ohne Gewichtsangabe ist 1 kg nur angenommen. Eine gewogene Rolle kennt ihre Gramm selbst.
  const guessed = (c) => !netto(c) && c.rolls.some((r) => percent(r) !== null && !weighed(r));
  const gramsLeft = (c, r) => (percent(r) === null ? null : Math.round((full(c) * percent(r)) / 100));
  // Was nach dem Wiegen gilt: der gewogene Wert, abzüglich dessen, was das AMS seitdem weniger meldet.
  // same: Die Rolle lag schon beim letzten Abgleich in diesem Fach (oder hat einen Chip). Sonst beginnt der Vergleich erst jetzt.
  function useUp(c, r, now, gewicht, same) {
    const w = weighed(r), old = same && r.restAm > w.am && typeof r.rest === "number" ? r.rest : null, drop = old === null ? 0 : Math.max(0, old - now);
    // Springt der AMS-Wert genau auf den gewogenen, wurde er dort eingetragen und nichts verbraucht.
    const typed = old !== null && old - w.p > 5 && Math.abs(now - w.p) <= 1;
    const p = typed ? w.p : Math.max(0, w.p - (drop * (gewicht > 0 ? gewicht : full(c))) / full(c));
    return [w.am, w.g, Math.round(p * 100) / 100, w.leer];
  }
  // Spanne in Gramm: gewogen auf 3 Prozent, aus dem AMS auf 5 Prozent genau, von Hand geschätzt auf 10. Das frühere „voll“ hieß mindestens 70.
  function grams(c, r) {
    const p = percent(r); if (p === null) return null;
    const d = weighed(r) ? 3 : r.restAm ? 5 : 10;
    return [!weighed(r) && r.rest === "voll" ? 70 : p - d, p + d].map((x) => (Math.min(100, Math.max(0, x)) * full(c)) / 100);
  }
  // Grob und vorsichtig: „reicht“ nur, wenn schon der untere Wert genügt.
  function enough(c, need) {
    if (!c || !c.rolls.length) return "keine";
    if (!(need > 0)) return "";
    let low = 0, high = 0, open = false;
    for (const r of c.rolls) { const g = grams(c, r); if (g) { low += g[0]; high += g[1]; } else open = true; }
    return low >= need ? "reicht" : open ? "offen" : high < need ? "nicht" : "knapp";
  }

  /* ---------- Sicherung ---------- */
  const all = () => Object.fromEntries(keys().filter((k) => k !== "filament-letzte-sicherung" && k !== "filament-projektentwurf").map((k) => [k, text(k)]));
  const LIMIT = 750000; // dieselbe Grenze wie beim Abgleich
  function checkBackup(b) {
    if (b?.version !== 1 || !isMap(b.records)) throw Error("Das ist keine Sicherung der Filamentbibliothek.");
    const out = {};
    for (const [k, v] of Object.entries(b.records)) {
      if (!k.startsWith("filament-") || typeof v !== "string") throw Error("Die Sicherung enthält unbekannte Einträge. Es wurde nichts geändert.");
      if (!/^filament-(spulengewicht:|letzte-sicherung|bestandsmodus)/.test(k)) {
        let j; try { j = JSON.parse(v); } catch { throw Error("Die Sicherung ist beschädigt. Es wurde nichts geändert."); }
        if ((k.startsWith(STOCK) || [ROLLS, PLACES, PRINTERS, PROJECTS].includes(k)) && !isList(j)) throw Error("Die Sicherung ist beschädigt. Es wurde nichts geändert.");
      }
      out[k] = v;
    }
    // Probe im Arbeitsspeicher: Lässt sich der ganze Bestand daraus aufbauen? Erst dann darf er den jetzigen ersetzen.
    const bad = () => Error("Die Sicherung enthält ungültige Angaben. Es wurde nichts geändert.");
    const twice = (l) => new Set(l.map((x) => x.id)).size !== l.length;
    let fine = false, lost = 0;
    try {
      fine = within(out, () => {
        const all = cards(); projects(); links(); read(BUY, {}, isMap); metaAll(); slotMap();
        if ([records(), places(), ownPrinters(), projects(), ...all.map((c) => c.all)].some(twice)) return false;
        for (const c of all) { label(c); state(c); for (const r of c.all) { level(r); lastDry(r); if (r.locationId != null && typeof r.locationId !== "string") return false; } }
        for (const p of printers(true)) nozzles(p, true).forEach((n) => nozzleText(p, n));
        const known = new Set(all.map((c) => c.id));
        lost = keys().filter((k) => k.startsWith(STOCK) && !known.has(k.slice(STOCK.length))).reduce((n, k) => n + read(k, [], isList).filter((r) => !r.archived).length, 0);
        return broken.size === 0;
      });
    } catch { /* unten */ }
    if (!fine) throw bad();
    if (lost) throw Error((lost === 1 ? "Zu 1 Rolle" : "Zu " + lost + " Rollen") + " in dieser Sicherung fehlt das Filament. Sie wären danach unsichtbar. Es wurde nichts geändert.");
    if (new Blob([JSON.stringify(out)]).size > LIMIT) throw Error("Die Sicherung ist zu groß für den Abgleich zwischen deinen Geräten. Es wurde nichts geändert.");
    return out;
  }
  function restore(records) {
    const now = all();
    broken.clear();
    // Zusammen mit dem Bestand: Scheitert etwas, bleibt auch der bisherige Rückholstand.
    return save([["vorher", JSON.stringify({ version: 1, createdAt: new Date().toISOString(), konto: owner, records: now })], ...Object.keys(now).filter((k) => !(k in records)).map((k) => [k, null]), ...Object.entries(records)]);
  }

  // Der aufgehobene Stand gehört dem Konto, das ihn angelegt hat.
  function before() { try { const v = JSON.parse(text("vorher")); return v && (probe || v.konto === undefined || v.konto === owner) ? v : null; } catch { return null; } }

  return { konto, before, probe, P, plan, save, read, text, keys, plain, today, COLORS, MATERIALS, VENDORS: Object.keys(VENDORS), vendorName, brandIn, colorHex, material, records, cardOf, cards, card, label, shortCode, fromCode, sameCard, fullTitle, cardWrite, cardPatch, removeCard,
    ROLLS, STOCK, PLACES, PRINTERS, PROJECTS, LINKS, stock, STEPS, weighed, useUp, full, guessed, percent, level, fill, restText, gramsLeft, newRoll, newRolls, slots, slotMap, slotCount, HOLD, holder, units, unitsWrite, slotName, CODE, placeCode, slotCode, suggestCode, lastDry, rollWrites, allRolls, buy, buyWrite, places, placeName, free, freeText,
    capacity, emptyMark, SIZES, mm, sized, mixed, cardSizes, chosenSizes, PLATES, plateKey, meta, metaWrite, ownPrinters, printers, rawNozzles, nozzles, nozzleText, profileKey, profile, profiles, sources, hasValues, kValue, state, links, projects, enough, all, checkBackup, restore,
    broken: () => broken.size > 0 };
})();
