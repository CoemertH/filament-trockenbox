// Geführte Kalibrierung (Beta): Die App leitet an und rechnet, eingetragen wird in Bambu Studio.
// Der Rechner kennt weder Anzeige noch Speicher, damit sich jede Formel einzeln prüfen lässt.
window.Kalibrierrechner = (() => {
  "use strict";
  // Komma und Punkt sind erlaubt. Alles andere ist keine Zahl.
  const num = (s) => { const t = String(s ?? "").trim(); return /^(\d+([.,]\d*)?|[.,]\d+)$/.test(t) ? Number(t.replace(",", ".")) : NaN; };
  const komma = (n) => String(n).replace(".", ",");
  // Bambu Studio schreibt Zahlen mit Punkt. Alles, was dort eingetragen wird, zeigt die App genauso.
  const punkt = (n) => String(n).replace(",", ".");
  // Stufen des Temperaturturms: nie über die Obergrenze und nie unter die Untergrenze des Herstellers. Bambu Studio erlaubt 180 bis 350.
  function tower(low, high) {
    const out = [];
    for (let t = Math.floor(Math.min(high, 350) / 5) * 5; t >= Math.ceil(Math.max(low, 180) / 5) * 5; t -= 5) out.push(t);
    return out;
  }
  // Startwert: Mitte des Herstellerbereichs, aufgerundet auf volle step, nie außerhalb des Bereichs.
  const middle = (low, high, step) => Math.min(high, Math.max(low, Math.ceil((low + high) / 2 / step - 1e-9) * step));
  // K-Wert in Tausendsteln rechnen, damit nichts durch Rundung verrutscht.
  const k3 = (n) => (Math.round(n * 1000) / 1000).toFixed(3);
  const fine = (from, to = from) => [Math.max(0, Math.round(from * 1000) - 5) / 1000, (Math.round(to * 1000) + 5) / 1000];
  const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  // Erst jede Wand für sich, dann alle vier. So zählt jede Wand gleich viel, egal wie oft sie gemessen wurde.
  const walls = (sides) => mean(sides.map(mean));
  const flow = (old, target, avg) => Math.round((old * target / avg) * 1000 + 1e-9) / 1000;
  // Der eingebaute Test „Max. Flussrate“ steigert den Fluss gleichmäßig: Start + Höhe × Schritt.
  const TEST = { start: 5, end: 25, step: 0.5 };
  const top = (t) => (t.end - t.start + 1) / t.step;
  // height: erster Fehler in mm ab der Unterseite, null heißt bis oben sauber. Das Flussverhältnis steckt schon im Test.
  function volume(height, t, reserve = 10) {
    const part = (v) => Math.floor(v * (100 - reserve) / 10 + 1e-6) / 10;
    if (height === null) return { clean: t.end, value: part(t.end), open: true };
    if (!(height >= 0) || height > top(t) + 0.5) return { error: "bereich" };
    if (height < 2) return { error: "erste" };
    const clean = Math.min(t.end, t.start + height * t.step);
    return { clean: Math.round(clean * 100) / 100, value: part(clean), open: false };
  }
  return { num, komma, punkt, tower, middle, k3, fine, mean, walls, flow, volume, top, TEST };
})();

// Kleine Zeichnungen für die Kalibrierung. Alles selbst gezeichnet, die Zahlen kommen aus dem jeweiligen Filament.
window.Kalibrierbilder = (h) => {
  "use strict";
  const svg = (w, y, label, inner) => { const e = h("div", { class: "bild", role: "img", "aria-label": label }); e.innerHTML = `<svg viewBox="0 0 ${w} ${y}" aria-hidden="true">${inner}</svg>`; return e; };
  const cap = (t) => h("p", { class: "note" }, t);
  const ok = (x, y) => `<g class="ok"><circle cx="${x}" cy="${y}" r="7"/><path d="m${x - 3} ${y} 2.200 2.400 4-4.800"/></g>`, no = (x, y) => `<g class="no"><circle cx="${x}" cy="${y}" r="7"/><path d="m${x - 2.6} ${y - 2.6} 5.200 5.200m0-5.200-5.200 5.200"/></g>`;

  /* Aufdruck auf dem Karton */
  const karton = () => svg(300, 92, "Beispiel für einen Aufkleber: Printing Temp 190 bis 220 Grad, Bed Temp 50 bis 60 Grad",
    `<rect class="blatt" x="20" y="6" width="260" height="80" rx="8"/><text x="34" y="28" class="fett">PLA · 1.75 mm</text><rect class="marke" x="30" y="36" width="240" height="20" rx="5"/><text x="36" y="50">Printing Temp</text><text x="264" y="50" text-anchor="end" class="fett">190–220 °C</text><text x="36" y="74">Bed Temp</text><text x="264" y="74" text-anchor="end" class="fett">50–60 °C</text>`);

  /* Fenster und Menü aus Bambu Studio, nachgezeichnet */
  const fenster = (title, rows, extra) => h("div", { class: "bs", role: "img", "aria-label": "Fenster „" + title + "“ in Bambu Studio: " + rows.map((r) => r[0] + " " + r[1]).join(", ") },
    h("div", { class: "bs-kopf" }, h("i"), h("i"), h("i"), h("b", {}, title)), extra, rows.map(([n, v, off]) => h("div", { class: "bs-zeile" }, h("span", {}, n), h("b", { class: off ? "bs-aus" : "" }, v))));
  const wahl = (list, on) => h("div", { class: "bs-wahl" }, list.map((x) => h("span", { class: x === on ? "an" : "" }, x)));
  const menu = (items, on, sub) => h("div", { class: "bs bs-menu", role: "img", "aria-label": "Menü in Bambu Studio: Kalibrierung, " + on + (sub ? ", " + sub : "") },
    h("div", { class: "bs-leiste" }, h("span", {}, "Ansicht"), h("b", {}, "Kalibrierung"), h("span", {}, "Hilfe")),
    h("div", { class: "bs-liste" }, h("div", {}, items.map((x) => h("span", { class: x === on ? "an" : "" }, x))), sub && h("div", {}, h("span", { class: "an" }, sub))));
  const MENU = ["Temperatur", "Flussrate", "Pressure advance", "Rückzugstest", "Mehr…"];

  /* Filament anlegen in Bambu Studio, Fenster für Fenster */
  const tick = (list) => h("div", { class: "bs-haken" }, list.map((x) => h("span", {}, x)));
  const bild = (label, ...kids) => h("div", { class: "bs", role: "img", "aria-label": label }, ...kids);
  const kopf = (t) => h("div", { class: "bs-kopf" }, h("i"), h("i"), h("i"), h("b", {}, t));
  const anlegen = {
    zahnrad: () => bild("Zeile „Projekt Filamente“ mit dem Zahnrad ganz rechts", h("div", { class: "bs-projekt" }, h("b", {}, "Projekt Filamente"), h("span", { class: "bs-knopf" }, "⚙"))),
    liste: () => bild("Reiter „Benutzerdefinierte Filamente“, darunter „+ New custom filament“", h("div", { class: "bs-reiter" }, h("span", {}, "System-Filamente"), h("b", {}, "Benutzerdefinierte Filamente")), h("div", { class: "bs-neu" }, "+ New custom filament")),
    angaben: (s) => fenster("Basic Info", [["Vendor", s.vendor], ["Type", s.type], ["Series", s.series]]),
    art: () => bild("Creation Method: „Copy current filament type preset“ ist gewählt", kopf("Creation Method"), h("div", { class: "bs-wahl eins" }, h("span", {}, "Create for my connected printer only"), h("span", {}, "Create based on filament type"), h("span", { class: "an" }, "Copy current filament type preset"))),
    duesen: (printer) => bild("Drucker " + printer + ", alle Düsen angehakt", kopf("Select supported printers"), h("div", { class: "bs-spalten" }, tick([printer]), tick(["0.2 nozzle", "0.4 nozzle", "0.6 nozzle", "0.8 nozzle"]))),
    vorlage: (printer, name) => fenster("Set the reference preset", ["0.2", "0.4", "0.6", "0.8"].map((d) => [printer + " " + d, name]))
  };

  /* Temperaturturm: eine Stufe mit vier Stellen, darunter gut und schlecht */
  function turm() {
    const n = (x, y, i) => `<g class="nr"><circle cx="${x}" cy="${y}" r="8"/><text x="${x}" y="${y + 3.6}" text-anchor="middle">${i}</text></g>`;
    const stufe = svg(300, 96, "Eine Stufe des Turms mit vier Stellen: Überhang, Brücke, Kreis und Spitze", `<path class="teil" fill-rule="evenodd" d="M14 14H270q20 6 22 26-2 22-22 40H76L60 56 42 36zM128 24V54H224V24zM250 24a22 22 0 1 0 .1 0z"/><path class="teil" d="m250 30 7 38h-14z"/>${n(40, 56, 1)}${n(176, 24, 2)}${n(281, 24, 3)}${n(250, 84, 4)}`);
    const paar = (i, name, good, bad) => h("div", { class: "paar" }, h("b", {}, i + ". " + name), svg(150, 60, name + ": links gut, rechts schlecht", `<g>${good}</g><g transform="translate(78)">${bad}</g>${ok(12, 50)}${no(90, 50)}`));
    return h("div", { class: "bilder" }, stufe, h("div", { class: "paare" },
      paar(1, "Überhang", '<path class="teil" d="M8 8H66V46H50Q42 22 8 14z"/>', '<path class="teil" d="M8 8H66V46H50Q42 26 34 25l-2 7-4-9-5 8-3-11-6 6-6-11z"/>'),
      paar(2, "Brücke", '<path class="teil" d="M4 8H68V46H56V18H16V38H4z"/>', '<path class="teil" d="M4 8H68V46H56V18Q36 34 16 18V38H4z"/><path class="faden" d="M18 22q18 24 36 0"/>'),
      paar(3, "Kreis", '<path class="teil" fill-rule="evenodd" d="M10 4H62V46H10zM36 10a15 15 0 1 0 .1 0z"/>', '<path class="teil" fill-rule="evenodd" d="M10 4H62V46H10zM22 18q6 6 14 5 9 2 14-5 4 20-14 22-17-2-14-22z"/>'),
      paar(4, "Spitze", '<path class="teil" d="m36 4 9 42H27z"/>', '<path class="teil" d="M31 12q5-7 10 0l5 34H26z"/><path class="faden" d="M39 18q12 8 28 0M42 28q10 9 26 1M43 38q12 7 25 0"/>')));
  }

  /* K-Wert: ganzes Muster, darunter drei vergrößerte Spitzen */
  function muster(from, to, only) {
    const k = (i) => (from + (to - from) * i / 4).toFixed(3), v = (x, w) => [0, 6, 12].map((d) => `<path class="linie" style="stroke-width:${w}" d="M${x + d} 8l20 24-20 24"/>`).join("");
    const all = svg(300, 78, "Muster mit mehreren Gruppen aus V-förmigen Linien, jede Gruppe hat einen eigenen K-Wert", `<rect class="gut" x="121" y="2" width="58" height="74" rx="8"/>` + [0, 1, 2, 3, 4].map((i) => v(10 + i * 59, 2.4) + `<text x="${29 + i * 59}" y="71" text-anchor="middle" class="${i === 2 ? "fett" : ""}">${k(i)}</text>`).join(""));
    const zoom = (name, d, good) => h("div", { class: "paar" + (good ? " paar-gut" : "") }, svg(90, 62, name, d + (good ? ok(14, 50) : no(14, 50))), h("small", {}, name));
    return h("div", { class: "bilder" }, !only && all, !only && cap("Beispiel. Bei dir kann eine andere Gruppe die beste sein. Schau auf die Spitzen:"), h("div", { class: "paare paare-3" },
      zoom("Spitze dick: Wert zu klein", '<path class="linie" style="stroke-width:7" d="M22 6l34 25-34 25"/><circle class="voll" cx="56" cy="31" r="9"/>'), zoom("Überall gleich breit: gut", '<path class="linie" style="stroke-width:7" d="M22 6l34 25-34 25"/>', true),
      zoom("Spitze dünn oder mit Lücke: Wert zu groß", '<path class="linie" style="stroke-width:7" d="M22 6l22 16M44 40 22 56"/><path class="linie" style="stroke-width:2" d="m44 22 8 6M52 34l-8 6"/>')));
  }

  /* Würfel mit Messstellen */
  const wuerfel = () => h("div", { class: "bilder" }, svg(300, 150, "Würfel mit Messstellen: jede Wand unten, mittig und oben, nicht an den Ecken und nicht am Boden",
    `<path class="teil" d="M90 40 150 18 210 40 150 64z" style="opacity:.35"/><path class="teil" d="M90 40 150 64V138L90 112z"/><path class="teil hell" d="M210 40 150 64V138L210 112z"/><path class="kante" d="M90 40 150 64 210 40M150 64V138"/>` + [[120, 62], [120, 88], [120, 112], [180, 62], [180, 88], [180, 112]].map(([x, y]) => `<circle class="punkt" cx="${x}" cy="${y}" r="5"/>`).join("") +
    `<text x="80" y="66" text-anchor="end">oben</text><text x="80" y="92" text-anchor="end">mittig</text><text x="80" y="116" text-anchor="end">unten</text><path class="faden" d="M84 62h28M84 88h28M84 112h28"/>${no(150, 92)}<text x="222" y="92">Ecken nicht</text>${no(150, 141)}<text x="222" y="136">Boden nicht</text>`));

  /* Wand aus dem Volumentest: unten sauber, oben rau und gerissen */
  function wand() {
    let rough = ""; for (let i = 0; i < 9; i++) rough += `<path class="${i % 3 === 2 ? "riss" : "faden"}" d="M${96 + (i % 2) * 14} ${14 + i * 5}q24 ${i % 2 ? 6 : -5} 48 0t${60 + (i % 3) * 12} ${i % 2 ? -2 : 3}"/>`;
    return h("div", { class: "bilder" }, svg(300, 150, "Wand von der Seite: unten glatt, oben rau mit Rissen. Gemessen wird von der Unterseite bis zum ersten Fehler.",
      `<path class="teil" d="M90 10l12 4 14-6 16 5 18-4 14 6 20-6 16 5 20-3V140H90z"/><path class="kante" d="M90 80H220M90 95H220M90 110H220M90 125H220" style="opacity:.25"/>${rough}<path class="riss" d="M128 30q14-6 26 1M176 44q12-5 24 1M106 52q10 5 20 0"/><path class="mass" d="M70 140V64M64 140H84M64 64H226M66 70l4-6 4 6M66 134l4 6 4-6"/><text x="60" y="106" text-anchor="end" class="fett">Höhe</text><text x="230" y="36">rau, Risse</text><text x="230" y="68" class="fett">erster Fehler</text><text x="230" y="112">sauber</text>`));
  }
  /* Zum Antippen: Stufen des Turms, Gruppen des Musters und die vier Wände des Würfels */
  const mark = (all, e) => all.forEach((x) => x.setAttribute("aria-pressed", String(x === e)));
  function stufen(list, now, pick) {
    const all = list.map((d) => { const e = h("button", { type: "button", class: "stufe", "aria-pressed": String(String(d) === now), onclick: () => { mark(all, e); pick(String(d)); } }, h("b", {}, d + " °C"), h("i", { "aria-hidden": "true" })); return e; });
    return h("div", { class: "stufen", role: "group", "aria-label": "Stufen des Turms, oben die wärmste" }, all);
  }
  function gruppen(list, now, pick) {
    const all = list.map((k) => { const e = h("button", { type: "button", class: "gruppe", "aria-pressed": String(k === now), onclick: () => { mark(all, e); pick(k); } }); e.innerHTML = '<svg viewBox="0 0 44 48" aria-hidden="true"><path d="M8 6l20 18L8 42M16 6l20 18-20 18"/></svg>'; e.append(h("b", {}, k)); return e; });
    return h("div", { class: "gruppen", role: "group", "aria-label": "Gruppen auf dem Druck" }, all);
  }
  const ergebnis = (list) => h("ol", { class: "schrittbild" }, list.map(([n, ok]) => h("li", { class: ok ? "da" : "" }, n)));
  const waende = (spots, f) => h("div", { class: "waende" }, h("span"), [1, 2, 3, 4].map((s) => h("b", {}, "Seite " + s)), [...spots].reverse().map((p) => [h("small", {}, p), [1, 2, 3, 4].map((s) => h("label", { class: "wandpunkt" }, f[s + p]))]));
  return { karton, fenster, wahl, menu, MENU, turm, muster, wuerfel, wand, anlegen, stufen, gruppen, waende, ergebnis };
};

window.Kalibrieren = (T) => {
  "use strict";
  const { D, B, h, head, note, button, field, input, select, segment, group, row, toast, go, ask, write, render, brandOf, cardLevel, enc, de, phone, kiste, kisten, newBox, work, mitte, unten, folder } = T;
  const R = window.Kalibrierrechner, Z = window.Kalibrierbilder(h), KEY = "filament-kalibrierung:", isMap = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  const STEPS = ["karton", "temp", "k", "fluss", "vol", "fertig"], NAMES = { karton: "Karton", temp: "Temperatur", k: "K-Wert", fluss: "Flussverhältnis", vol: "Max. Volumengeschwindigkeit", fertig: "Übersicht" };
  // Name und Zeichen auf dem Register.
  const REG = { karton: ["Karton", "karton"], temp: ["Temperatur", "temp"], k: ["K-Wert", "kwert"], fluss: ["Fluss", "fluss"], vol: ["Volumen", "volumen"], fertig: ["Ergebnis", "ok"] };
  // Jede Seite des Ablaufs mit dem Schritt, zu dem sie gehört.
  const STEP_OF = { karton: "karton", studio: "karton", bekannt: "temp", start: "temp", turm: "temp", turmwert: "temp", tempsave: "temp", kgrob: "k", kfein: "k", ksave: "k", wuerfel: "fluss", messen: "fluss", flusssave: "fluss", volumen: "vol", hoehe: "vol", volsave: "vol", fertig: "fertig" };
  const AFTER = { temp: "kgrob", k: "wuerfel", fluss: "volumen", vol: "fertig" }, FIRST = { karton: "karton", temp: "start", k: "kgrob", fluss: "wuerfel", vol: "volumen" };
  // Nur für den Fall, dass auf dem Karton und im Datenblatt nichts steht. bett: üblicher Wert aus dem Generic-Profil in Bambu Studio.
  const FALLBACK = { PLA: { d: [190, 220], bett: 55 }, PETG: { d: [230, 260], bett: 70 }, ABS: { d: [240, 280], bett: 90 }, ASA: { d: [240, 280], bett: 100 } };
  const SORT_WORDS = /matte?\b|silk|seide|marble|marmor|glitter|glitzer|galaxy|sparkle|metallic|holz|wood/i, TARGET = 0.45, SPOTS = ["unten", "mittig", "oben"];
  const family = (c) => /^(PLA|PETG|ABS|ASA)/.exec(c.material)?.[1] ?? "";
  const today = () => D.today(), num = R.num, C = R.komma, P = R.punkt;

  /* ---------- Speichern ---------- */
  const runs = (id) => D.read(KEY + id, {}, isMap);
  const slotOf = (x) => x.printer.id + ":" + x.nozzle.id;
  let chosen = {}; // je Filament die gewählte Düse
  function current(c) {
    const all = D.profiles(c.id), mine = runs(c.id), open = all.find((x) => mine[slotOf(x)] && !mine[slotOf(x)].fertig);
    const at = all.find((x) => slotOf(x) === chosen[c.id]) ?? open ?? all.find((x) => mine[slotOf(x)]) ?? all.find((x) => !x.nozzle.extra) ?? all[0];
    return { all, at, run: at && mine[slotOf(at)] };
  }
  // Schreibt in den eigenen Entwurf. Die Druckwerte des Filaments kommen erst beim Abschließen dazu.
  function put(c, at, change, values) {
    const mine = runs(c.id), old = mine[slotOf(at)] ?? {}, next = { ...old, ...change }, list = [[KEY + c.id, { ...mine, [slotOf(at)]: next }]];
    if (values) { const v = { ...D.profile(c.id, at.printer.id, at.nozzle.id), ...values, ...D.sources(values, "kalibrierung") }; for (const k of Object.keys(v)) if (v[k] === "" && k !== "kalibriert") delete v[k]; list.push([at.key, v]); }
    return write(list);
  }
  const move = () => { render(); window.scrollTo(0, 0); };
  const without = (o, k) => { const { [k]: _, ...rest } = o ?? {}; return rest; };
  // Ein Schritt ist fertig: weiter zum nächsten, oder zurück zur Übersicht, wenn nur dieser eine wiederholt wurde.
  const done = (run, step) => ({ stand: run.nur ? "fertig" : AFTER[step], nur: undefined, skip: without(run.skip, step), pruefen: without(run.pruefen, step) });
  // Der Volumentest aus Version 1.16 rechnete mit anderen Dateien. Wer mittendrin war, beginnt nur diesen Test neu.
  const standOf = (run) => (["hoehe", "volsave"].includes(run.stand) && !run.vol?.test ? "volumen" : PAGES[run.stand] ? run.stand : "fertig");
  // Alle ermittelten Werte so, wie sie beim Filament gespeichert werden.
  function results(run, v) {
    // Übersprungen heißt: Auf der Karte bleibt, was dort steht.
    const s = run.skip ?? {}, t = s.temp ? null : run.temp, plate = run.platte || v.platte || D.PLATES.textured;
    return { ...(t?.am ? { duese: t.d, duese1: t.d1, bett: t.b, bett1: t.b1, platte: plate, [D.plateKey(plate)]: t.b } : {}), ...(run.k?.wert && !s.k ? { kWert: run.k.wert } : {}), ...(run.fluss?.neu && !s.fluss ? { flussverhaeltnis: run.fluss.neu } : {}), ...(run.vol?.wert && !s.vol ? { fluss: run.vol.wert } : {}) };
  }

  /* ---------- Gleiche Sorte ---------- */
  // Marke, Material und Name ohne Farbe. „Matte“ und „Matt“ sind dasselbe, die Reihenfolge der Wörter zählt nicht.
  function sort(c) {
    const w = (s) => B.kindOf(String(s).replace(/high[\s-]*speed/gi, "HS").replace(/high[\s-]*flow/gi, "HF")).split(" ").filter(Boolean), away = new Set([...w(c.color), ...w(c.material).filter((x) => x !== "+")]);
    return [D.plain(c.vendor), D.plain(c.material), w(c.name).filter((x) => !away.has(x) && x !== "+").join(" ")].join("|");
  }
  // Als bekannt gilt eine Temperatur nur aus einer abgeschlossenen Kalibrierung oder wenn das Filament als kalibriert gemerkt ist.
  function tested(c, at) {
    const run = runs(c.id)[slotOf(at)], v = D.profile(c.id, at.printer.id, at.nozzle.id);
    if (run?.fertig && run.temp?.am) return { card: c, ...run.temp, karton: run.karton };
    return v.kalibriert === "ja" && v.duese ? { card: c, d: v.duese, d1: v.duese1 ?? "", b: v.bett ?? "", b1: v.bett1 ?? v.bett ?? "", am: "" } : null;
  }
  const allTested = (c, at) => D.cards().filter((x) => !x.factory && x.material === c.material && D.plain(x.vendor) === D.plain(c.vendor)).map((x) => tested(x, at)).filter(Boolean).sort((a, b) => b.am.localeCompare(a.am));
  const known = (c, at) => allTested(c, at).find((x) => sort(x.card) === sort(c)) ?? null;

  /* ---------- Bausteine ---------- */
  const beta = () => document.getElementById("title").append(" ", h("em", { class: "beta" }, "Beta"));
  const deg = (v) => v + " °C", pair = (a, b, unit) => (a && a !== b ? a + " / " + b : b) + unit;
  const steps = (...list) => h("ol", { class: "todo" }, list.filter(Boolean).map((t) => h("li", {}, t)));
  const box = (title, ...kids) => h("div", { class: "card" }, title && h("h3", {}, title), ...kids);
  const text = (t, cls) => h("p", cls ? { class: cls } : {}, t);
  const important = (...t) => h("p", { class: "wichtig" }, h("b", {}, "Wichtig: "), ...t);
  const decimal = (props) => input({ inputmode: "decimal", maxLength: 8, ...props });
  const more = (title, ...kids) => h("details", { class: "help" }, h("summary", {}, title), ...kids);
  // Jede Eingabe landet sofort im Entwurf. So geht auch beim Schließen mitten im Schritt nichts verloren.
  function form({ c, at, run }, fields, submit, ...kids) {
    const at0 = run.stand, saved = run.eingabe?.[at0] ?? {};
    for (const [k, i] of Object.entries(fields)) if (k in saved) i.value = saved[k];
    // Nur was hier wirklich geändert wurde. Sonst überschreibt ein zweites Fenster die neueren Eingaben.
    let first; const touched = new Set(), all = () => Object.fromEntries(Object.entries(fields).map(([k, i]) => [k, i.value]));
    const keep = () => { const v = all(), now = runs(c.id)[slotOf(at)]; for (const k in v) if (v[k] !== first[k]) touched.add(k); if (now?.stand === at0) put(c, at, { eingabe: { ...now.eingabe, [at0]: { ...first, ...now.eingabe?.[at0], ...Object.fromEntries([...touched].map((k) => [k, v[k]])) } } }); };
    const e = h("form", { novalidate: true, oninput: keep, onchange: keep, onsubmit: (ev) => { ev.preventDefault(); submit(ev.submitter?.value ?? ""); } }, ...kids);
    e.keep = keep; first = all();
    return e;
  }
  const size = (at) => String(at.nozzle.diameter || "0,4").split("|")[0];
  const next = (t, value, cls = "") => h("button", { class: ("button " + cls).trim(), value: value ?? "" }, t);
  const range = (s) => { const m = /(\d{2,3})(?:\s*°?\s*C?\s*(?:-|–|—|bis)\s*(\d{2,3}))?/.exec(s ?? ""); return m ? [m[1], m[2] ?? m[1]] : ["", ""]; };
  const span = (a, b) => (a === b ? a : a + "–" + b) + " °C";
  const SAVED = "In Bambu Studio gespeichert";
  // Wo etwas in Bambu Studio steht, sagt die App überall mit denselben Worten.
  const openProfile = "Öffne in Bambu Studio das Profil deines Filaments.";
  const flowOff = "Stelle im Druckfenster von Bambu Studio die „Kalibrierung Flussdynamik“ auf „Aus“.";
  const discard = "Fragt Bambu Studio nach den ungespeicherten Änderungen vom Test, wähle „Verwerfen“.";

  function trouble() {
    ask("Klappt beim Drucken etwas nicht?", [
      h("div", { class: "fields" }, [["Es haftet unten nicht", "Reinige zuerst die Druckplatte. Hilft das nicht, stelle die Düse für die erste Schicht 5 °C wärmer."], ["Der Rand quillt unten heraus", "Stelle das Druckbett 5 °C kälter."], ["Es zieht viele Fäden", "Trockne zuerst das Filament. Hilft das nicht, stelle die Düse für die anderen Schichten 5 °C kälter."], ["Es bricht zwischen den Schichten", "Stelle die Düse für die anderen Schichten 5 °C wärmer."]].map(([a, b]) => h("div", { class: "card" }, h("h3", {}, a), text(b)))),
      note("Ändere die Werte in Bambu Studio im Profil deines Filaments. Bleib dabei immer im Bereich, der auf dem Karton steht.")], [["", "Schließen", ""]]);
  }
  const troubleRow = () => row({ name: "Klappt beim Drucken etwas nicht?", link: true, onclick: trouble });
  function menuHelp() {
    ask("„Kalibrierung“ fehlt im Menü?", [
      text("Bambu Studio zeigt das Menü erst, wenn der Entwicklermodus eingeschaltet ist. Der Schalter gilt nur für das Programm, am Drucker ändert sich nichts."),
      steps("Öffne in Bambu Studio die Einstellungen.", "Wähle links „Sonstige“.", "Schalte den Entwicklermodus ein. Er kann dort auch „Developer mode“ heißen.", "Schließe die Einstellungen. Fehlt das Menü noch, starte Bambu Studio neu."),
      note("Danach steht „Kalibrierung“ oben in der Menüleiste:"), h("div", { class: "bs bs-menu", role: "img", "aria-label": "Menüleiste mit Kalibrierung" }, h("div", { class: "bs-leiste" }, h("span", {}, "Bearbeiten"), h("span", {}, "Ansicht"), h("b", {}, "Kalibrierung")))], [["", "Verstanden", ""]]);
  }
  const menuLink = () => button("Menü „Kalibrierung“ nicht gefunden? Hier tippen", menuHelp, "plain");

  /* ---------- Filament in Bambu Studio anlegen ---------- */
  // Die drei Felder in Bambu Studio. Dort heißt das Filament danach: Vendor, Type, Series hintereinander.
  // Bei „PLA+“ kommt das Plus in die Serie und „PLA“ als Type, denn die Vorlage heißt „Generic PLA“.
  function studioName(c) {
    const type = c.material.replace(/\+$/, "") || "PLA", plus = /\+/.test(c.material + c.name), bare = (s) => D.plain(s).replace("+", "");
    const rest = c.name.split(/\s+/).filter((w) => w && w !== "+" && bare(w) !== bare(type));
    return { vendor: c.vendor || "Deine Marke", type, series: [plus && "+", c.color, ...rest].filter(Boolean).join(" ") };
  }
  const profileName = (c) => { const s = studioName(c); return [c.vendor, s.type, s.series].filter(Boolean).join(" "); };
  const generic = (c) => "Generic " + studioName(c).type;
  // Schon einmal aus Bambu Studio übernommen: Dann gibt es das Profil dort.
  const inStudio = (c) => !!c.bambuId || Object.values(D.links()).includes(c.id);
  function studioGuide(c) {
    const s = c ? studioName(c) : { vendor: "SUNLU", type: "PETG", series: "Lila Matt HS" }, base = "Generic " + s.type, mine = D.printers().map((p) => p.name)[0] ?? "Bambu Lab P3C";
    const part = (n, title, ...kids) => box(n + ". " + title, ...kids);
    return [
      part(1, "Fenster öffnen", text("Klicke in Bambu Studio bei „Projekt Filamente“ auf das Zahnrad."), Z.anlegen.zahnrad(), text("Wähle „Benutzerdefinierte Filamente“ und dann „+ New custom filament“."), Z.anlegen.liste()),
      part(2, "Namen eintragen", text(c ? "Trage diese drei Angaben ein:" : "Trage Marke, Material und Serie ein. Zur Serie gehören Farbe und Besonderheiten, zum Beispiel:"), Z.anlegen.angaben(s),
        c && !phone && button("„" + s.series + "“ kopieren", async () => { try { await navigator.clipboard.writeText(s.series); toast("Kopiert."); } catch { toast("Kopieren ging nicht. Tippe den Text bitte ab."); } }, "soft"),
        !/^(PLA|PETG|ABS|ASA|TPU|HIPS|PVA|PC|PCTG|PP|PET|TPE|PA)$/.test(s.type) && text("Heißt das Material unter „Type“ etwas anders, nimm den Eintrag, der am besten passt.", "note"),
        text("Fehlt deine Marke in der Liste? Dann tippe dort auf „+ Add vendor brand“.", "note")),
      part(3, "Vorlage kopieren", text("Wähle „Copy current filament type preset“ und dann „Weiter“."), Z.anlegen.art()),
      part(4, "Drucker und alle Düsen anhaken", text("Wähle deinen Drucker und hake alle Düsen an, die angeboten werden. Dann „Confirm“."), Z.anlegen.duesen(mine), important("Nimm alle Düsen, auch wenn du gerade nur eine benutzt. Sonst fehlt dir das Profil, wenn du später wechselst.")),
      part(5, "Startwerte wählen", text("Wähle bei jeder Düse „" + base + "“, dann „Weiter“."), Z.anlegen.vorlage(mine.replace(/^Bambu Lab /, ""), base)),
      part(6, "Bestätigen", text("Prüfe die Übersicht und klicke auf „Confirm“. Fertig."), text("Jede Düse hat jetzt ihr eigenes Profil. Werte, die du später einträgst, gelten nur für die Düse, die gerade gewählt ist."))];
  }
  // Eigene Seite. from „neu“: Man wollte gerade ein Filament anlegen, danach wird es übernommen.
  function studioPage(from, id) {
    const c = id && D.card(id), fresh = from === "neu", list = D.cards().filter((x) => !x.factory);
    head("In Bambu Studio anlegen", c ? "filament/" + enc(c.id) : !D.cards().length ? "bestand" : fresh ? "anlegen" : "kalibrieren", "", "", c ? c.name : "Zurück");
    const fetch = phone ? [note("Das Übernehmen geht nur am Mac oder PC: „Einstellungen“, dann „Aus Bambu Studio übernehmen“."), !c && button("Hier in der App anlegen", () => go("anlegen"), "soft")]
      : [button("Jetzt aus Bambu Studio übernehmen", () => go("einstellungen/import")), note(c ? "Die App übernimmt die Druckwerte zu diesem Filament." : "Die App liest Name und Druckwerte. Du ergänzt nur noch den Lagerort.")];
    return [note(c ? D.label(c) : "Bambu Studio läuft am Mac oder PC. Mit diesen sechs Schritten legst du dort ein eigenes Filament an."),
      !c && !fresh && list.length > 0 && box("", field("Für welches Filament?", select([["", "Noch nicht in der App"], ...list.map((x) => [x.id, D.label(x)])], "", (v) => { if (v) go("kalibrieren/studio/karte/" + enc(v)); }))),
      ...studioGuide(c), ...fetch];
  }
  // Nach dem Anlegen in der App, einmal je Filament.
  const studioTip = (c, close) => box("Leg es auch in Bambu Studio an", h("ul", { class: "gut" }, ["Du druckst mit eigenen Werten für genau dieses Filament.", "Du brauchst es für die Kalibrierung, denn dort speicherst du die Ergebnisse.", "Die App kann die Druckwerte später von dort übernehmen."].map((t) => h("li", {}, t))),
    button("Anleitung zeigen", () => { close(); go("kalibrieren/studio/karte/" + enc(c.id)); }), button("Später", () => { close(); render(); }, "plain"));

  /* ---------- Übersicht im Reiter Kalibrierung ---------- */
  const active = () => D.cards().flatMap((c) => Object.values(runs(c.id)).filter((r) => r.stand && !r.fertig).map((run) => ({ c, run })));
  const where = (run) => { const s = STEP_OF[standOf(run)]; return s === "fertig" ? "Übersicht" : NAMES[s] + ", Schritt " + (STEPS.indexOf(s) + 1); };
  const tile = (c, state, tone) => ({ card: c, lines: [brandOf(c), c.name], state, tone, href: "kalibrieren/" + enc(c.id) });
  // Offene Kalibrierungen für die Mitteilungen.
  const openRuns = () => active().map(({ c, run }) => ({ id: c.id, sub: D.label(c) + " · " + where(run), href: "kalibrieren/" + enc(c.id) }));
  function overview() {
    head("Kalibrierung"); beta();
    const open = active(), busy = new Set(open.map((x) => x.c.id)), cards = D.cards().filter((c) => !c.factory && !busy.has(c.id)), old = cards.filter((c) => Object.values(runs(c.id)).some((r) => r.fertig)), due = cards.filter((c) => c.rolls.length && D.state(c) !== "bereit");
    return [kisten(open.length > 0 && kiste("Angefangen", open.map(({ c, run }) => tile(c, where(run), "warn"))), due.length > 0 && kiste("Steht aus", due.map((c) => tile(c))),
      old.length > 0 && kiste("Fertig", old.map((c) => tile(c, de(Object.values(runs(c.id)).map((r) => r.fertig ?? "").sort().at(-1)), "good"))), newBox("Neue Kalibrierung", () => go("kalibrieren/auswahl")),
      h("section", { class: "list kiste", style: "--n:4" }, h("div", { class: "row place-head" }, h("h2", { class: "box-name" }, "Hilfe")), h("div", { class: "werk" }, work("Filament in Bambu Studio anlegen", () => go("kalibrieren/studio")), work("Klappt beim Drucken etwas nicht?", trouble)))),
      note("Filamente von Bambu Lab sind ab Werk kalibriert und stehen hier nicht.")];
  }
  function choose() {
    head("Neue Kalibrierung"); beta();
    const list = D.cards().filter((c) => !c.factory);
    return [!list.length && note("Noch kein eigenes Filament angelegt."), kisten(list.length > 0 && kiste("Welches Filament?", list.map((c) => tile(c))), newBox("Neues Filament", T.create))];
  }
  // Zeilen auf der Filamentkarte.
  function cardRow(c) {
    const { run } = current(c), open = run && !run.fertig;
    return [run && row({ name: open ? "Angefangen" : "Zuletzt kalibriert", value: open ? where(run) : de(run.fertig), href: "kalibrieren/" + enc(c.id) }), troubleRow()];
  }

  /* ---------- Ablauf ---------- */
  // Teile eines Schritts: Name, Seite und bei zweigeteilten Seiten der Teil.
  const PARTS = { temp: [["Startwerte", "start"], ["Drucken", "turm"], ["Ablesen", "turmwert"], ["Eintragen", "tempsave"]], k: [["Drucken", "kgrob"], ["Ablesen", "kgrob", "lesen"], ["Eintragen", "ksave"]], fluss: [["Drucken", "wuerfel"], ["Messen", "messen"], ["Eintragen", "flusssave"]], vol: [["Drucken", "volumen"], ["Messen", "hoehe"], ["Eintragen", "volsave"]] };
  function partsOf(run, step) {
    if (step === "temp") { if (run.stand === "bekannt" || (run.stand === "tempsave" && run.temp?.art === "serie")) return [["Übernehmen", "bekannt"], ["Eintragen", "tempsave"]]; if (run.karton && R.tower(num(run.karton.dv), num(run.karton.db)).length < 2) return []; }
    if (step === "k" && (run.stand === "kfein" || (run.stand === "ksave" && !run.k?.grob))) return [["Grob", "kgrob", "lesen"], ["Fein drucken", "kfein"], ["Ablesen", "kfein", "lesen"], ["Eintragen", "ksave"]];
    return PARTS[step] ?? [];
  }
  const hasOf = (run) => ({ karton: run.karton, temp: run.temp?.am, k: run.k?.wert, fluss: run.fluss?.neu, vol: run.vol?.wert });
  function page(c, want) {
    const base = "kalibrieren/" + enc(c.id);
    head(c.name, "kalibrieren", [brandOf(c), c.color].filter(Boolean).join(" · "), "", "Kalibrierung"); beta();
    if (c.factory) return [note("Filament von Bambu Lab ist ab Werk kalibriert. Du musst nichts tun."), button("Zum Filament", () => go("filament/" + enc(c.id)))];
    const { all, at, run: raw } = current(c);
    if (!at) return [note("Richte zuerst deinen Drucker ein."), button("Drucker einrichten", () => go("einstellungen/drucker"))];
    const pick = all.length > 1 && box("", field("Drucker und Düse", select(all.map((x) => [slotOf(x), x.printer.name + " · " + D.nozzleText(x.printer, x.nozzle)]), slotOf(at), (v) => { chosen[c.id] = v; render(); })));
    const register = (now, on, run) => folder("kal:" + c.id, on, STEPS.map((s) => [s, s === now ? base : base + "/" + s, ...REG[s], { done: !!run && s !== "fertig" && s !== now && !!hasOf(run)[s] && !run.pruefen?.[s], later: s !== now && !(run && hasOf(run)[s]) }]));
    if (!raw?.stand) { register("karton", "karton", null); return begin(c, at, pick); }
    const stand = standOf(raw), run = { ...raw, stand };
    if (stand !== raw.stand) put(c, at, { stand });
    const step = STEP_OF[stand], look = STEPS.includes(want) && want !== step ? want : ""; register(step, look || step, run);
    const x = { c, at, run, v: at.values, set: (change, values) => { if (runs(c.id)[slotOf(at)]?.stand !== stand) { toast("In einem anderen Fenster ging es schon weiter. Hier ist der neue Stand."); return move(); } if (put(c, at, { eingabe: without(run.eingabe, stand), teil: undefined, ...change }, values)) turn(c); } };
    if (look) return peek(x, look, step, base);
    const skip = ["temp", "k", "fluss", "vol"].includes(step) && !/save$/.test(stand), parts = partsOf(run, step), here = parts.findIndex(([, s, p]) => s === stand && (p ?? "") === (run.teil ?? "")), jump2 = ([, s, p]) => { if (put(c, at, { stand: s, teil: p })) move(); };
    const nodes = [PAGES[stand](x)].flat(Infinity).filter(Boolean), bar = nodes.map((n) => (n.matches?.(".unten") ? n : n.querySelector?.(".unten"))).find(Boolean), end = !raw.fertig && h("p", { class: "ende" }, "Jede Eingabe ist sofort gesichert. Du kannst jederzeit aufhören. ", button("Kalibrierung verwerfen", () => discardRun(c, at), "plain danger-text"));
    if (skip && bar) bar.querySelector(".unten-links").append(button("Überspringen", () => x.set({ stand: run.nur ? "fertig" : AFTER[step], nur: undefined, skip: { ...run.skip, [step]: today() } }), "plain"));
    const place = bar?.parentElement ?? null; if (end) place ? bar.before(end) : bar ? nodes.splice(nodes.indexOf(bar), 0, end) : nodes.push(end);
    return [parts.length > 1 && h("div", { class: "segment teile", role: "group", "aria-label": NAMES[step] }, parts.map((p, i) => h("button", { type: "button", "aria-pressed": String(i === here), disabled: i > here, onclick: () => { if (i < here) jump2(p); } }, p[0]))),
      step === "fertig" && pick, nodes];
  }
  // Nach einer Eingabe geht es auf der offenen Seite der Kalibrierung weiter, nicht auf einem nachgeschlagenen Register.
  const turn = (c) => { const to = "kalibrieren/" + enc(c.id); if (location.hash === "#" + to) return move(); go(to); };
  // Ein anderes Register als der offene Schritt: das Ergebnis ansehen oder den Schritt wiederholen.
  function peek(x, k, step, base) {
    const { run, set } = x, got = hasOf(run)[k], on = button("Weiter bei " + REG[step][0], () => go(base)), t = run.temp, p = run.karton;
    if (k === "fertig") return [mitte([Z.ergebnis(STEPS.slice(0, 5).map((s) => [REG[s][0], !!hasOf(run)[s]]))], h("h3", {}, "Das Ergebnis kommt zum Schluss"), text("Hier stehen am Ende alle Werte auf einen Blick.")), unten(on)];
    if (!got) return [mitte([PICTURE[k]()], h("h3", {}, NAMES[k]), text(run.skip?.[k] ? "Diesen Schritt hast du übersprungen." : "Dieser Schritt kommt noch."), text(WHY[k], "note")), unten(on, run.skip?.[k] && button("Schritt nachholen", () => again(x, k), "soft"))];
    const rows = { karton: () => [row({ name: "Düse", value: span(p.dv, p.db) }), row({ name: "Druckbett", value: p.bv ? span(p.bv, p.bb) : "Üblicher Wert, " + deg(p.gb) })], temp: () => [row({ name: "Düse", value: pair(t.d1, t.d, " °C") }), row({ name: "Druckbett", value: pair(t.b1, t.b, " °C") })], k: () => [row({ name: "K-Wert", value: run.k.wert })], fluss: () => [row({ name: "Gemessene Wand", value: run.fluss.mittel ? run.fluss.mittel + " mm" : "" }), row({ name: "Flussverhältnis", value: P(run.fluss.neu) })], vol: () => [row({ name: "Fehler ab", value: run.vol.hoehe ? run.vol.hoehe + " mm" : "Kein Fehler" }), row({ name: "Max. Volumen", value: P(run.vol.wert) + " mm³/s" })] }[k]();
    return [mitte([PICTURE[k]()], group(NAMES[k], rows), run.pruefen?.[k] && text("Die Temperatur hat sich danach geändert. Prüfe diesen Wert neu.", "warn")), unten(on, button("Schritt wiederholen", () => again(x, k), "soft"))];
  }
  const PICTURE = { karton: () => Z.karton(), temp: () => Z.turm(), k: () => Z.muster(0, 0.05), fluss: () => Z.wuerfel(), vol: () => Z.wand() };
  const WHY = { karton: "Die Angaben vom Karton sind der Anfang für alle Tests.", temp: "Der Temperaturturm zeigt, bei welcher Wärme dein Filament am besten druckt.", k: "Der K-Wert sorgt für saubere Ecken und gleichmäßige Linien.", fluss: "Das Flussverhältnis sorgt dafür, dass die Wände genau so dick werden wie geplant.", vol: "Dieser Wert sagt, wie schnell dein Filament höchstens gedruckt werden kann." };
  // Einen Schritt noch einmal machen. In der laufenden Kalibrierung geht es danach mit dem nächsten Schritt weiter.
  async function again({ c, at, run, set }, k) {
    const end = STEP_OF[run.stand] === "fertig";
    if (!await ask(NAMES[k], end ? "Möchtest du diesen Schritt wiederholen? Die anderen Ergebnisse bleiben erhalten." : "Möchtest du diesen Schritt noch einmal machen? Danach geht es mit den Schritten dahinter weiter. Ihre Werte bleiben, bis du sie änderst.", [["ja", "Wiederholen", ""], ["", "Zurück"]])) return;
    set({ stand: k === "temp" && known(c, at)?.card.id !== c.id && known(c, at) ? "bekannt" : FIRST[k], nur: end ? "ja" : undefined, fertig: undefined, ...(k === "k" ? { k: { ...run.k, a: undefined, b: undefined, von: undefined, bis: undefined, fa: undefined, fb: undefined } } : {}), ...(k === "fluss" ? { fluss: { ...run.fluss, m: undefined, kontrolle: undefined } } : {}), ...(k === "vol" ? { vol: { ...run.vol, plan: undefined } } : {}) });
  }
  async function discardRun(c, at) {
    if (!await ask("Kalibrierung verwerfen?", "Deine Eingaben zu „" + D.label(c) + "“ aus dieser Kalibrierung werden gelöscht. Das Filament und seine Druckwerte bleiben.", [["ja", "Verwerfen", "danger"], ["", "Behalten"]])) return;
    const k = slotOf(at), old = runs(c.id)[k]; if (!old || !write([[KEY + c.id, without(runs(c.id), k)]])) return;
    go("kalibrieren"); toast("Kalibrierung verworfen.", () => { if (!runs(c.id)[k] && write([[KEY + c.id, { ...runs(c.id), [k]: old }]])) render(); });
  }

  function begin(c, at, pick) {
    const v = at.values, plate = select(Object.values(D.PLATES).map((p) => [p, p]), v.platte || D.PLATES.textured), last = c.rolls.map((r) => D.lastDry(r)).sort().at(-1), was = known(c, at);
    const wrong = SORT_WORDS.exec(c.color)?.[0], ready = !wrong || D.plain(c.name).includes(D.plain(wrong).replace(/e$/, ""));
    return [
      !ready && box("Gehört „" + wrong + "“ zur Sorte?", text("Es steht bei der Farbe. Schreibe es besser in den Namen, zum Beispiel „" + c.name + " " + wrong + "“. Sonst erkennt die App gleiche Sorten nicht."), button("Filament bearbeiten", () => go("filament/" + enc(c.id) + "/bearbeiten"), "soft")),
      mitte([Z.ergebnis(STEPS.slice(0, 5).map((s) => [REG[s][0], false])), h("small", {}, "Fünf Schritte, einer nach dem anderen")], pick, box("So läuft es ab", steps("Karton ablesen", was ? "Temperatur übernehmen, die Sorte ist schon getestet" : "Temperatur testen, die Sorte ist noch neu", "K-Wert", "Flussverhältnis mit dem Würfel", "Max. Volumengeschwindigkeit"), text("Gedruckt und eingestellt wird in Bambu Studio. Die Filamentbibliothek sagt dir, was du dort eintragen musst, und rechnet für dich."), text("Du kannst jederzeit aufhören und später weitermachen, auch am anderen Gerät."))),
      box("Für alle Tests gleich", field("Druckplatte", plate), text("Nimm immer dieselbe Rolle, denselben Werkzeugkopf und dieselbe Platte. Das Filament sollte 1,75 mm dick sein.")),
      group("Trocknung", row({ name: "Zuletzt getrocknet", value: last ? de(last) : "Noch nicht erfasst", href: "filament/" + enc(c.id) + "/trocknen" })),
      unten(button("Kalibrierung starten", () => { if (put(c, at, { seit: today(), stand: "karton", platte: plate.value })) turn(c); }))];
  }

  const checkRange = (a, b, min, max, what) => {
    if (![a, b].every((n) => n >= min && n <= max)) return what + ": Trage Werte zwischen " + min + " und " + max + " °C ein.";
    return a > b ? what + ": Der erste Wert muss der kleinere sein." : "";
  };
  // Außerhalb der Herstellerangabe nur nach Rückfrage.
  async function inside(run, t) {
    const k = run.karton ?? {}, bad = [];
    if (k.dv) for (const [n, v] of [["Düse, erste Schicht", t.d1], ["Düse", t.d]]) if (num(v) < num(k.dv) || num(v) > num(k.db)) bad.push(n + " " + deg(v));
    if (k.bv) for (const [n, v] of [["Bett, erste Schicht", t.b1], ["Bett", t.b]]) if (num(v) < num(k.bv) || num(v) > num(k.bb)) bad.push(n + " " + deg(v));
    return !bad.length || await ask("Außerhalb der Angabe", [bad.join(", ") + ". Auf dem Karton steht: Düse " + span(k.dv, k.db) + (k.bv ? ", Bett " + span(k.bv, k.bb) : "") + "."], [["", "Zurück", ""], ["ja", "Trotzdem nehmen", "plain deep"]], true) === "ja";
  }
  // Startwerte: Mitte der Angabe vom Karton. Ohne Bettangabe gilt der übliche Wert für das Material.
  const startD = (k) => C(R.middle(num(k.dv), num(k.db), 10)), startB = (k) => (k.bv ? C(R.middle(num(k.bv), num(k.bb), 5)) : k.gb);
  // Eine andere Temperatur macht spätere Ergebnisse unsicher.
  function takeTemp(run, t) {
    const sign = [t.d1, t.d, t.b1, t.b].join("|"), redo = run.tempAlt && run.tempAlt !== sign, base = done(run, "temp");
    const check = redo ? { ...base.pruefen, ...(run.k?.wert ? { k: "ja" } : {}), ...(run.fluss?.neu ? { fluss: "ja" } : {}), ...(run.vol?.wert ? { vol: "ja" } : {}) } : base.pruefen;
    return { ...base, pruefen: check, tempAlt: sign, temp: { ...t, am: today() } };
  }
  // Was vor einem Testdruck in Bambu Studio stehen muss, getrennt nach dem Ort.
  const before = (run, ratio) => [group("In Bambu Studio prüfen: Filamentprofil", run.temp && row({ name: "Düse", value: pair(run.temp.d1, run.temp.d, " °C") }), run.temp && row({ name: "Druckbett", value: pair(run.temp.b1, run.temp.b, " °C") }), ratio && row({ name: "Flussverhältnis", value: P(ratio) })),
    run.k?.wert && group("In Bambu Studio prüfen: „Gerät“, Filament im AMS", row({ name: "K-Wert", value: run.k.wert }))];

  // Alle Werte, die auf dem gedruckten Muster stehen.
  const series = (from, to, step) => Array.from({ length: Math.min(60, Math.round((to - from) / step) + 1) }, (_, i) => R.k3(from + i * step));
  const PAGES = {
    karton(x) {
      const { c, at, run, v, set } = x, k = run.karton ?? {}, sister = known(c, at), fam = family(c), dry = window.Hersteller.drying(c.specs.trocknung || sister?.card.specs.trocknung), usual = String(FALLBACK[fam]?.bett ?? v.bett ?? "");
      const [dv, db] = k.dv ? [k.dv, k.db] : range(c.specs.druck || sister?.card.specs.druck), [bv, bb] = k.bv ? [k.bv, k.bb] : range(c.specs.druckbett || sister?.card.specs.druckbett);
      const f = { dv: decimal({ value: dv, placeholder: "z. B. 190" }), db: decimal({ value: db, placeholder: "z. B. 220" }), bv: decimal({ value: bv, placeholder: "z. B. 50" }), bb: decimal({ value: bb, placeholder: "z. B. 60" }), t: decimal({ value: dry.temperature }), h: decimal({ value: dry.hours }), ohne: { value: k.dv && !k.bv ? "ja" : "" } };
      const bed = h("div", { class: "pair" }, field("von °C", f.bv), field("bis °C", f.bb)), said = text(usual ? "Steht nicht drauf. Es gilt der übliche Wert: " + usual + " °C." : "Für " + c.material + " kennt die App keinen üblichen Wert. Schau ins Datenblatt oder auf die Seite des Herstellers.", "note"), sw = button("", () => { f.ohne.value = f.ohne.value ? "" : "ja"; paint(); e.keep(); }, "soft"), paint = () => { bed.hidden = !!f.ohne.value; said.hidden = !f.ohne.value; sw.textContent = f.ohne.value ? "Doch, es steht drauf" : "Bett steht nicht drauf"; };
      const e = form(x, f, async () => {
        const noBed = !!f.ohne.value;
        const typo = ["dv", "db", ...(noBed ? [] : ["bv", "bb"]), "t", "h"].find((k) => f[k].value.trim() && isNaN(num(f[k].value)));
        if (typo) { f[typo].focus(); return toast("„" + f[typo].value.trim() + "“ ist keine Zahl. Bitte prüfe das Feld."); }
        let a = num(f.dv.value), b = num(f.db.value), made = "";
        if (isNaN(a) && isNaN(b)) {
          const r = FALLBACK[fam]?.d;
          if (!r) return toast("Trage die Düsentemperatur ein. Sie steht auf dem Karton, der Rolle oder im Datenblatt.");
          if (!await ask("Keine Düsentemperatur gefunden?", "Schau auf den Karton, die Rolle und ins Datenblatt. Steht dort wirklich nichts, geht auch ein üblicher Bereich für " + fam + ".", [["", "Noch einmal nachsehen", ""], ["ja", r.join(" bis ") + " °C nehmen"]])) return;
          [a, b] = r; made = "ja";
        } else if (isNaN(a) || isNaN(b) || a === b) {
          a = b = isNaN(a) ? b : a;
          if (!await ask("Nur eine Temperatur?", "Im Datenblatt steht oft ein Bereich. Damit kann die App den Temperaturturm berechnen.", [["", "Bereich nachtragen", ""], ["ja", "Nur " + deg(C(a)) + " nehmen"]])) return;
        }
        let bad = checkRange(a, b, 150, 350, "Düse"); if (bad) return toast(bad);
        let p = "", q = "";
        if (!noBed) {
          p = num(f.bv.value); q = num(f.bb.value); if (isNaN(p)) p = q; if (isNaN(q)) q = p;
          if (isNaN(p)) return toast("Trage das Druckbett ein oder tippe auf „Bett steht nicht drauf“.");
          bad = checkRange(p, q, 0, 130, "Druckbett"); if (bad) return toast(bad);
        } else if (!usual) return toast("Trage das Druckbett ein. Für " + c.material + " kennt die App keinen üblichen Wert.");
        const karton = { dv: C(a), db: C(b), bv: p === "" ? "" : C(p), bb: q === "" ? "" : C(q), ersatz: made, gb: usual, am: today() };
        // Die Angaben vom Karton gehören zum Filament. Geschätztes kommt dort nicht hinein.
        const spec = {}, same = (s, m, n) => { const [i, j] = range(s); return i === m && j === n; }, t = num(f.t.value), hrs = num(f.h.value);
        if (!made && !same(c.specs.druck, karton.dv, karton.db)) spec.druck = span(karton.dv, karton.db);
        if (karton.bv && !same(c.specs.druckbett, karton.bv, karton.bb)) spec.druckbett = span(karton.bv, karton.bb);
        const old = window.Hersteller.drying(c.specs.trocknung);
        if (t >= 30 && t <= 150 && (t !== old.temperature || (hrs > 0 && hrs !== old.hours))) { spec.trocknung = deg(C(t)) + (hrs > 0 ? " · " + C(hrs) + (hrs === 1 ? " Stunde" : " Stunden") : ""); spec.trocknungsdaten = ""; }
        if (Object.keys(spec).length && !write([D.cardWrite(c, spec)])) return;
        set({ karton, stand: run.nur ? "fertig" : run.studio || !inStudio(c) ? "studio" : known(c, at) ? "bekannt" : "start", nur: undefined });
      },
      mitte([Z.karton()], h("h3", {}, "Was steht auf dem Karton?"), text("Schau auf den Karton, die Rolle oder ins Datenblatt und trage ein, was dort steht. In Bambu Studio musst du hier noch nichts tun.", "note"),
      box("Düse", text("Steht oft als „Printing Temp“ oder „Nozzle Temp“ da."), h("div", { class: "pair" }, field("von °C", f.dv), field("bis °C", f.db))),
      box("Druckbett", text("Steht oft als „Bed Temp“ da."), bed, said, sw),
      box("Trocknen", text("Nur wenn es draufsteht."), h("div", { class: "pair" }, field("Temperatur (°C)", f.t), field("Stunden", f.h)))),
      unten(next("Weiter")));
      paint();
      return e;
    },
    // Ohne eigenes Profil lassen sich die Ergebnisse in Bambu Studio nirgends speichern.
    studio(x) {
      const { c, at, run, set } = x, on = () => set({ studio: today(), stand: known(c, at) ? "bekannt" : "start" });
      if (run.zeigen) return [h("div", { class: "anleitung" }, studioGuide(c)), unten(button("Filament ist angelegt, weiter", on), button("Anleitung schließen", () => set({ zeigen: undefined }), "plain"))];
      return [mitte([Z.fenster("Filament", [["Profil", profileName(c)]])], h("h3", {}, "Steht dein Filament schon in Bambu Studio?"), text("Gemeint ist ein eigenes Profil, zum Beispiel „" + profileName(c) + "“. „" + generic(c) + "“ reicht nicht, denn dort lassen sich deine Ergebnisse nicht speichern.")),
        unten(button("Ja, weiter", on), button("Nein, zeig mir wie", () => set({ zeigen: "ja" }), "soft"))];
    },
    bekannt(x) {
      const { c, at, run, set } = x, s = (run.gleich && allTested(c, at).find((y) => y.card.id === run.gleich)) || known(c, at); if (!s) return PAGES.start(x);
      const b = s.b || startB(run.karton ?? {}), t = { d: s.d, d1: s.d1 || s.d, b, b1: s.b1 || b };
      return [mitte([Z.fenster("Filamentprofil", [["Düse", pair(t.d1, t.d, "")], ["Druckbett", pair(t.b1, t.b, "")]])], h("h3", {}, "Temperatur ist schon bekannt"), text("Sie stammt von „" + D.label(s.card) + "“, derselben Sorte. Der Temperaturturm entfällt."), group("Diese Werte gelten auch hier", row({ name: "Düse", value: pair(t.d1, t.d, " °C") }), row({ name: "Druckbett", value: pair(t.b1, t.b, " °C") }))),
        unten(button("Übernehmen", async () => { if (await inside(run, t)) set({ temp: { ...run.temp, ...t, art: "serie", von: D.label(s.card), am: undefined }, stand: "tempsave" }); }), button("Temperatur neu testen", () => set({ stand: "start" }), "soft"))];
    },
    start(x) {
      const { c, at, run, set } = x, k = run.karton ?? {}, d = startD(k), b = startB(k), list = R.tower(num(k.dv), num(k.db)), others = allTested(c, at).filter((y) => y.card.id !== c.id && sort(y.card) !== sort(c));
      return [mitte([Z.fenster("Filamentprofil", [["Düse", d], ["Druckbett", b]])], h("h3", {}, "Startwerte in Bambu Studio eintragen"), steps("Wähle in Bambu Studio oben deinen Drucker mit der Düse " + size(at) + " mm.", "Wähle dein Filament aus und öffne sein Profil.", "Trage die Werte von unten ein und speichere das Profil."), text("Die Werte gelten nur für diese Düse. Jede Düse hat ihr eigenes Profil.", "note"), button("Noch nicht angelegt? Anleitung zeigen", () => set({ stand: "studio", zeigen: "ja" }), "plain"),
        group("Startwerte", row({ name: "Düse, alle Schichten", sub: k.ersatz ? "Mitte des üblichen Bereichs, nicht vom Hersteller" : k.dv === k.db ? "Vom Karton" : "Mitte vom Karton, " + span(k.dv, k.db), value: deg(d) }), row({ name: "Druckbett, alle Schichten", sub: !k.bv ? "Nicht auf dem Karton, üblicher Wert" : k.bv === k.bb ? "Vom Karton" : "Mitte vom Karton, " + span(k.bv, k.bb), value: deg(b) }))),
        unten(button(SAVED, () => set(list.length > 1 ? { stand: "turm" } : takeTemp(run, { d1: d, d, b1: b, b, art: "karton" })))),
        others.length > 0 && box("Kennst du die Sorte schon?", text("Ist es dieselbe Sorte wie ein getestetes Filament, nur anders geschrieben? Dann entfällt der Temperaturtest."), select([["", "Nein, sie ist neu"], ...others.map((y) => [y.card.id, D.label(y.card)])], "", (id) => { if (id) set({ gleich: id, stand: "bekannt" }); }))];
    },
    turm({ c, run, set }) {
      const list = R.tower(num(run.karton.dv), num(run.karton.db)), fam = family(c), type = { PLA: "PLA", PETG: "PETG", ABS: "ABS/ASA", ASA: "ABS/ASA" }[fam] ?? "Benutzerdefiniert";
      return [mitte([Z.menu(Z.MENU, "Temperatur"), Z.fenster("Temperaturkalibrierung", [["Starttemperatur:", String(list[0])], ["Endtemperatur:", String(list.at(-1))], ["Temperaturschritte:", "5", true]], Z.wahl(["PLA", "PETG", "ABS/ASA", "Benutzerdefiniert"], type))], h("h3", {}, "Temperaturturm drucken"), steps("Wähle in Bambu Studio dein Filament aus.", "Öffne oben im Menü „Kalibrierung“ und dann „Temperatur“.", "Fülle das Fenster so aus wie im Bild und drucke den Turm."), text("Wähle den Filamenttyp zuerst, denn er ändert die Zahlen. Die Schritte stehen fest auf 5."), menuLink()),
        unten(button("Turm ist gedruckt", () => set({ stand: "turmwert" })))];
    },
    turmwert(x) {
      const { run, set } = x, list = R.tower(num(run.karton.dv), num(run.karton.db)), b = startB(run.karton), best = { value: run.temp?.stufe ?? "" }, says = h("strong", { class: "zahl-gross", role: "status" }), show = () => { says.textContent = best.value ? best.value + " °C" : "Noch nichts gewählt"; }, spot = h("div");
      const e = form(x, { best }, () => { const d = best.value; if (!d) return toast("Wähle die beste Stufe aus."); set({ temp: { d1: d, d, b1: b, b, art: "test", stufe: d }, stand: "tempsave" }); },
        mitte([spot], h("h3", {}, "Welche Stufe ist die beste?"), text("Tippe im Bild auf die beste Stufe. Sind zwei gleich gut, nimm die wärmere."), says, text("Brich den Turm danach durch. Die beste Stufe hält gut zusammen.", "note")),
        h("section", {}, h("h2", {}, "Darauf achtest du bei jeder Stufe"), Z.turm()), unten(next("Weiter")));
      spot.replaceWith(Z.stufen(list, best.value, (d) => { best.value = d; e.keep(); show(); })); show(); return e;
    },
    tempsave({ run, set }) {
      const t = run.temp;
      return [mitte([Z.fenster("Filamentprofil", [["Düse, erste Schicht", t.d1], ["Andere Schichten", t.d], ["Bett, erste Schicht", t.b1], ["Andere Schichten", t.b]])], h("h3", {}, "Ergebnis eintragen"), steps(t.art === "test" && "Schließe in Bambu Studio den Turm. " + discard, openProfile, "Trage diese Werte ein und speichere das Profil.")),
        group("", troubleRow()), unten(button(SAVED, () => set(takeTemp(run, t))))];
    },
    kgrob(x) {
      const { run, set } = x, k = run.k ?? {}, from = num(k.von ?? "0"), to = num(k.bis ?? "0.05"), a = decimal({ value: k.a ?? "", placeholder: "z. B. 0.025" }), b = decimal({ value: k.b && k.b !== k.a ? k.b : "", placeholder: "Kann leer bleiben" }), spot = h("div");
      if (run.teil !== "lesen") return [mitte([Z.fenster("Flussdynamik", [["ab", R.k3(from)], ["bis", R.k3(to)], ["Wertschritt", "0.005"]])], h("h3", {}, "Muster drucken"), steps("Öffne in Bambu Studio den Reiter „Kalibrierung“ und dort „Flussdynamik“.", "Wähle die manuelle Kalibrierung und das Zickzackmuster (V-Form).", "Fülle das Fenster so aus wie im Bild und drucke das Muster."), text("Das ist die grobe Prüfung. Danach kannst du noch fein prüfen. Das ist nicht Pflicht, bringt aber bessere Drucke.", "note")), unten(button("Muster ist gedruckt", () => set({ stand: "kgrob", teil: "lesen" })))];
      const e = form(x, { a, b }, async (way) => {
        const p = num(a.value), q = b.value.trim() ? num(b.value) : p;
        if (isNaN(p)) return toast("Trage den besten K-Wert ein.");
        if (p > q) return toast("Der zweite K-Wert muss der größere sein.");
        if (!(p >= from && q <= to)) return toast("Der K-Wert muss zwischen " + R.k3(from) + " und " + R.k3(to) + " liegen.");
        const now = { ...k, a: R.k3(p), b: R.k3(q) };
        if (q >= to - 1e-9 && await ask("Beste Linie ganz oben", "Die beste Linie liegt am Ende der Prüfung. Vielleicht ist ein höherer Wert noch besser.", [["ja", "Höher prüfen", ""], ["", "Trotzdem weiter"]])) return set({ k: { ...now, a: undefined, b: undefined, von: R.k3(Math.max(0, to - 0.005)), bis: R.k3(to + 0.05) } });
        if (way === "grob") return set({ k: { ...now, wert: R.k3((p + q) / 2), grob: "ja", am: today() }, stand: "ksave" });
        set({ k: { ...now, fa: undefined, fb: undefined }, stand: "kfein" });
      },
      mitte([spot], h("h3", {}, "Welche Gruppe ist am besten?"), text("Die Linie soll überall gleich breit sein, auch an der Spitze. Tippe auf die beste Gruppe. Sind mehrere gleich gut, trage bei „bis“ auch die letzte ein."), h("div", { class: "pair" }, field("Bester K-Wert", a), field("bis", b))),
      h("section", {}, h("h2", {}, "Darauf achtest du"), Z.muster(from, to, true)), unten(next("Weiter zur Feinprüfung"), next("Grober Wert reicht mir", "grob", "soft")));
      spot.replaceWith(Z.gruppen(series(from, to, 0.005), a.value, (v) => { a.value = v; e.keep(); })); return e;
    },
    kfein(x) {
      const { run, set } = x, k = run.k, [from, to] = k.fa ? [num(k.fa), num(k.fb)] : R.fine(num(k.a), num(k.b)), a = decimal({ value: num(k.wert) >= from && num(k.wert) <= to ? k.wert : "", placeholder: "z. B. " + k.a }), spot = h("div");
      if (run.teil !== "lesen") return [mitte([Z.fenster("Flussdynamik", [["ab", R.k3(from)], ["bis", R.k3(to)], ["Wertschritt", "0.001"]])], h("h3", {}, "Noch einmal fein drucken"), steps("Öffne in Bambu Studio dieselbe Prüfung noch einmal.", "Fülle das Fenster so aus wie im Bild und drucke das Muster.")), unten(button("Muster ist gedruckt", () => set({ stand: "kfein", teil: "lesen" })))];
      const e = form(x, { a }, async () => {
        const p = num(a.value);
        if (!(p >= from - 1e-9 && p <= to + 1e-9)) return toast("Der K-Wert muss zwischen " + R.k3(from) + " und " + R.k3(to) + " liegen.");
        if (p >= to - 1e-9 && await ask("Beste Linie ganz oben", "Vielleicht ist ein höherer Wert noch besser.", [["ja", "Höher prüfen", ""], ["", "Wert nehmen"]])) { const [m, n] = R.fine(p); return set({ k: { ...k, fa: R.k3(m), fb: R.k3(n), wert: undefined } }); }
        set({ k: { ...k, wert: R.k3(p), grob: undefined, am: today() }, stand: "ksave" });
      },
      mitte([spot], h("h3", {}, "Welche Gruppe ist am besten?"), text("Tippe auf die beste Gruppe. Die Linie soll überall gleich breit sein."), field("Bester K-Wert", a)), h("section", {}, h("h2", {}, "Darauf achtest du"), Z.muster(from, to, true)), unten(next("Weiter")));
      spot.replaceWith(Z.gruppen(series(from, to, 0.001), a.value, (v) => { a.value = v; e.keep(); })); return e;
    },
    ksave({ c, run, set }) {
      const name = profileName(c) + " K" + run.k.wert;
      return [mitte([Z.fenster("Filament im AMS bearbeiten", [["Filament", profileName(c)], ["PA Profil", name], ["Faktor K", run.k.wert]])], h("h3", {}, "K-Wert in Bambu Studio zuordnen"), group("", row({ name: "Dein K-Wert", sub: run.k.grob ? "Aus der Grobprüfung" : "Aus der Feinprüfung", value: run.k.wert })), steps("Trage " + run.k.wert + " am Ende der Kalibrierung ein. Gib ihm einen Namen, zum Beispiel „" + name + "“, und speichere ihn.", "Öffne „Gerät“ und bearbeite dort dein Filament im AMS.", "Wähle bei „PA Profil“ den gespeicherten Namen statt „Standard“ und tippe auf „Bestätigen“.")),
        important("Steht dort weiter „Standard“, benutzt der Drucker deinen Wert nicht."),
        box("Gilt für jeden Druck", text(flowOff + " Sonst misst der Drucker neu und nimmt nicht deinen Wert.")),
        h("div", { class: "card" }, more("Der Name steht nicht in der Liste?", note("Die Liste zeigt nur Werte, die zum selben Filament und zur selben Düse gehören. Prüfe, ob im AMS dein Filamentprofil ausgewählt ist und nicht noch „" + generic(c) + "“."))),
        unten(button("In Bambu Studio zugeordnet", () => set(done(run, "k"))))];
    },
    wuerfel({ run, set }) {
      const again = run.fluss?.kontrolle, ratio = again ? run.fluss.neu : "1";
      return [mitte([Z.wuerfel(), h("a", { class: "button soft", href: "./Kalibrierwuerfel.stl", download: "Kalibrierwürfel.stl" }, "Würfel herunterladen")], h("h3", {}, again ? "Kontrollwürfel drucken" : "Würfel drucken"), steps(h("span", {}, "Lade den Würfel am Mac oder PC herunter und öffne ihn in Bambu Studio. Hast du schon ein eigenes Würfelprojekt, nimm das."), "Wähle dein Filament aus.", h("b", {}, "Stelle im Filamentprofil das Flussverhältnis auf " + P(ratio) + "."), "Stelle beim Druckprofil ein: Schichthöhe 0.2, Breite der Außenwand 0.45 und „Spiralvase“ an. Fragt Bambu Studio, ob es dafür weitere Einstellungen ändern darf, sage Ja.", flowOff, "Drucke den Würfel und lass ihn abkühlen."),
          more("Wo steht das Flussverhältnis?", note("In Bambu Studio im Profil deines Filaments, Reiter „Filament“, unter „Grundlegende Informationen“:"), Z.fenster("Filament", [["Durchm.", "1.75 mm"], ["Flussverhältnis", P(ratio)]]))),
        before(run, ratio), unten(button("Würfel ist gedruckt", () => set({ fluss: { ...run.fluss, alt: ratio }, stand: "messen" })))];
    },
    messen(x) {
      const { run, set } = x, fl = run.fluss ?? {}, m = fl.m ?? {}, f = {}, old = decimal({ value: P(fl.alt ?? "1") }), avg = h("output", {});
      const sides = () => [1, 2, 3, 4].map((s) => SPOTS.map((p) => f[s + p].value.trim()).filter(Boolean).map(num)), show = () => { const l = sides(), n = l.flat().length, open = l.map((v, i) => (v.length ? 0 : i + 1)).filter(Boolean); avg.textContent = open.length || l.flat().some(isNaN) ? n + " von 12 gemessen" + (n && open.length ? ", es fehlt noch Seite " + open.join(", ") : "") : "Mittelwert " + C(R.walls(l).toFixed(3)) + " mm aus " + n + " Messungen"; };
      for (let s = 1; s <= 4; s++) for (const p of SPOTS) f[s + p] = decimal({ value: m[s + p] ?? "", placeholder: "mm", "aria-label": "Seite " + s + " " + p });
      const e = form(x, { ...f, old }, async () => {
        const l = sides(), all = l.flat(), o = num(old.value);
        if (l.some((v) => !v.length)) return toast("Miss jede der vier Wände mindestens einmal.");
        if (!all.every((v) => v >= 0.2 && v <= 1)) return toast("Die Wand sollte zwischen 0,2 und 1 mm messen. Prüfe deine Eingaben.");
        if (!(o >= 0.5 && o <= 1.5)) return toast("Prüfe das Flussverhältnis, mit dem du gedruckt hast.");
        const a = R.walls(l), far = Object.keys(f).filter((k) => f[k].value.trim() && Math.abs(num(f[k].value) - a) > 0.03 + 1e-9).map((k) => "Seite " + k[0] + " " + k.slice(1) + " (" + f[k].value + ")");
        if (far.length && !await ask("Bitte nachmessen", "Diese Werte weichen mehr als 0,03 mm vom Mittelwert ab: " + far.join(", ") + ".", [["", "Nachmessen", ""], ["ja", "Stimmt so"]])) return;
        const n = R.flow(o, TARGET, a);
        if (!(n >= 0.5 && n <= 1.5)) return toast("Das ergäbe " + P(n) + ", das kann nicht stimmen. Prüfe die Messung und die Breite der Außenwand in Bambu Studio.");
        if (Math.abs(n / o - 1) > 0.1 && !await ask("Große Änderung", "Das Flussverhältnis würde sich von " + P(o) + " auf " + P(n) + " ändern. Prüfe die Messung und die Breite der Außenwand in Bambu Studio.", [["", "Noch einmal prüfen", ""], ["ja", "Wert nehmen"]], true)) return;
        set({ fluss: { ...fl, alt: C(o), m: Object.fromEntries(Object.entries(f).map(([k, i]) => [k, i.value.trim()]).filter(([, v]) => v)), mittel: C(a.toFixed(3)), soll: C(TARGET), neu: C(n), am: today() }, stand: "flusssave" });
      },
      h("h3", {}, "Wände messen"), text("Das ist der Würfel, aufgeklappt. Miss mit der Messschraube und trage jeden Wert dort ein, wo du gemessen hast."), h("div", { class: "mitte breit-links" }, h("div", { class: "gross" }, Z.waende(SPOTS, f), avg), h("div", { class: "daneben" }, Z.wuerfel(), text("Jede Wand mindestens einmal, also vier Messungen. Am genauesten wird es mit allen zwölf.", "note"))),
      h("details", { class: "palette" }, h("summary", {}, "Doch mit einem anderen Flussverhältnis gedruckt?"), h("div", { class: "card" }, field("Gedruckt mit", old))), unten(next("Berechnen")));
      e.addEventListener("input", show); show();
      return e;
    },
    flusssave({ run, set }) {
      const fl = run.fluss, fits = fl.kontrolle && Math.abs(num(fl.mittel) - TARGET) <= 0.01 + 1e-9, value = fits ? fl.alt : fl.neu, finish = (change) => ({ ...run.fluss, neu: value, ...change });
      return [mitte([Z.fenster("Filamentprofil", [["Flussverhältnis", P(value)]])], h("h3", {}, "Ergebnis eintragen"), group("", row({ name: "Gemessene Wand", sub: "Ziel 0,45 mm", value: fl.mittel + " mm" }), row({ name: "Flussverhältnis", sub: fits ? "Passt, bleibt wie es ist" : P(fl.alt) + " × 0,45 ÷ " + fl.mittel, value: P(value) })),
        steps(openProfile, num(value) === 1 ? "Beim Flussverhältnis bleibt die 1 stehen. Speichere das Profil." : "Trage beim Flussverhältnis " + P(value) + " ein und speichere das Profil. Dort darf nicht 1 stehen bleiben.")),
        unten(button(SAVED, () => set({ ...done(run, "fluss"), fluss: finish({ kontrolle: undefined }) })),
        !fits && button("Erst Kontrollwürfel drucken", () => set({ fluss: finish({ kontrolle: "ja", m: undefined }), stand: "wuerfel" }), "soft"))];
    },
    volumen({ run, v, set }) {
      const vol = run.vol ?? {}, t = { ...R.TEST, ...vol.plan }, ratio = run.fluss?.neu || v.flussverhaeltnis || "";
      return [mitte([Z.menu(Z.MENU, "Mehr…", "Max. Flussrate"), Z.fenster("Max. Volumengeschwindigkeit Test", [["Start Volumengeschwindigkeit:", String(t.start)], ["End Volumengeschwindigkeit:", String(t.end)], ["Schritt:", String(t.step)]])], h("h3", {}, "Volumentest drucken"), steps("Wähle in Bambu Studio dein Filament aus und speichere dein Projekt, falls du es noch brauchst. Der Test öffnet ein neues.", "Öffne oben im Menü „Kalibrierung“, dann „Mehr…“ und „Max. Flussrate“.", "Fülle das Fenster so aus wie im Bild.", flowOff, "Drucke die Wand und lass sie abkühlen."), menuLink()), important("Übertrage diese drei Zahlen genau so in Bambu Studio. Mit anderen Zahlen stimmt das Ergebnis nicht. Speichere das Filamentprofil dabei nicht, denn Bambu Studio stellt für den Test eigene Werte ein."),
        before(run, ratio), unten(button("Test ist gedruckt", () => set({ vol: { ...vol, test: t }, stand: "hoehe" })))];
    },
    hoehe(x) {
      const { run, set } = x, vol = run.vol, was = vol.test, high = decimal({ placeholder: "z. B. 17,2" }), reserve = select([["10", "10 %"], ["15", "15 %"], ["20", "20 %"]], vol.reserve ?? "10"), s = decimal({ value: String(was.start) }), z = decimal({ value: String(was.end) }), st = decimal({ value: String(was.step) });
      const take = async (height) => {
        const t = { start: num(s.value), end: num(z.value), step: num(st.value) };
        if (!(t.start > 0 && t.step > 0 && t.end >= t.start + t.step && t.end <= 100)) return toast("Prüfe Start, Ende und Schritt.");
        const r = R.volume(height, t, Number(reserve.value));
        if (r.error === "bereich") return toast("Mit diesen Zahlen ist die Wand nur " + C(Math.round(R.top(t) * 10) / 10) + " mm hoch. Prüfe die Höhe und die drei Zahlen.");
        if (r.error) {
          const low = Math.max(1, Math.floor(t.start / 2));
          if (low >= t.start) return toast("Der Fehler liegt schon ganz unten. Prüfe die Höhe und die Einstellungen in Bambu Studio.");
          if (await ask("Noch kein Ergebnis", "Der Fehler liegt schon ganz unten. Prüfe die Einstellungen und drucke den Test mit einem niedrigeren Startwert.", [["ja", "Mit Start " + low + " neu testen", ""], ["", "Eingabe ändern"]], true)) set({ vol: { ...vol, test: undefined, plan: { ...t, start: low } }, stand: "volumen" });
          return;
        }
        const up = { start: Math.max(1, t.end - 5), end: Math.min(100, t.end + 15) }; // mehr als 100 nimmt die App nicht an
        if (r.open && t.end < 100 && await ask("Bis oben sauber", "Dein Filament schafft vielleicht noch mehr als " + P(t.end) + " mm³/s.", [["ja", "Höher testen, " + P(up.start) + " bis " + P(up.end), ""], ["", "Mit " + P(t.end) + " weiterrechnen"]])) return set({ vol: { ...vol, test: undefined, plan: { ...t, ...up } }, stand: "volumen" });
        set({ vol: { ...vol, plan: undefined, test: t, hoehe: height === null ? undefined : C(height), reserve: reserve.value, sauber: C(r.clean), wert: C(r.value), offen: r.open ? "ja" : undefined, am: today() }, stand: "volsave" });
      };
      return form(x, { high, reserve, s, z, st }, () => { const y = num(high.value); isNaN(y) ? toast("Trage die Höhe ein.") : take(y); },
        mitte([Z.wand()], h("h3", {}, "Wo wird die Wand schlecht?"), text("Suche die erste Höhe, ab der die Wand dauerhaft rau wird oder Risse hat. Einzelne Pickel und Glanz zählen nicht."), text("Miss mit dem Messschieber von der Unterseite aus. Bist du unsicher, nimm die niedrigere Höhe."), field("Höhe in mm", high), field("Sicherheitsreserve", reserve)),
        box("Hast du mit diesen Zahlen gedruckt?", h("div", { class: "measure" }, field("Start", s), field("Ende", z), field("Schritt", st)), text("Stand in Bambu Studio etwas anderes, ändere es hier.", "note")),
        unten(next("Berechnen"), button("Kein Fehler bis oben", () => take(null), "soft")));
    },
    volsave({ run, set }) {
      const vol = run.vol, t = vol.test;
      return [mitte([Z.fenster("Filamentprofil", [["Max. Volumengeschwindigkeit", P(vol.wert)]])], h("h3", {}, "Ergebnis eintragen"), group("", row({ name: "Bis hier sauber", sub: vol.hoehe ? P(t.start) + " + " + vol.hoehe + " mm × " + P(t.step) : "Bis oben kein Fehler", value: P(vol.sauber) + " mm³/s" }), row({ name: "Reserve", value: vol.reserve + " %" }), row({ name: "Max. Volumengeschwindigkeit", value: P(vol.wert) + " mm³/s" })),
        vol.offen && note("Der Wert ist vorläufig, weil bis oben kein Fehler zu sehen war."),
        steps("Schließe in Bambu Studio den Test. " + discard, openProfile, "Trage bei der maximalen Volumengeschwindigkeit " + P(vol.wert) + " ein und speichere das Profil.")),
        important("Steht im Profil noch 200, sind die Testwerte noch da. Verwirf sie zuerst und trage dann dein Ergebnis ein."),
        unten(button(SAVED, () => set(done(run, "vol"))))];
    },
    fertig({ c, at, run, v, set }) {
      const st = (k, name, value, sub) => row({ name, sub: run.skip?.[k] ? (value ? "Der Wert auf der Karte bleibt" : "") : sub, value: run.skip?.[k] ? "" : value || "", state: run.skip?.[k] ? "Übersprungen" : run.pruefen?.[k] ? "Neu prüfen" : value ? "" : "Fehlt", tone: "warn", onclick: () => jump(k) });
      const jump = (k) => again({ c, at, run, set }, k);
      const t = run.temp, yes = v.kalibriert === "ja" && run.fertig, on = (x) => (x ? "Am " + de(x) : "");
      return [box(yes ? "Kalibrierung abgeschlossen" : "Bitte gleiche diese Werte noch einmal mit Bambu Studio ab", text(yes ? "Abgeschlossen am " + de(run.fertig) + ". Die Werte stehen auf der Karte des Filaments." : "Öffne Bambu Studio und vergleiche jede Zahl. Erst danach übernimmt die Filamentbibliothek sie auf die Karte des Filaments.")),
        group("Im Filamentprofil", st("temp", "Temperatur der Düse", t?.am ? pair(t.d1, t.d, " °C") : "", t?.am ? "Druckbett " + pair(t.b1, t.b, " °C") + (t.art === "serie" ? " · von " + t.von : "") : ""), st("fluss", "Flussverhältnis", run.fluss?.neu && P(run.fluss.neu), "Wand " + run.fluss?.mittel + " mm · " + on(run.fluss?.am)), st("vol", "Max. Volumengeschwindigkeit", run.vol?.wert && P(run.vol.wert) + " mm³/s", (run.vol?.offen ? "Vorläufig · " : "Fehler bei " + run.vol?.hoehe + " mm · ") + on(run.vol?.am))),
        group("Unter „Gerät“ beim Filament im AMS", st("k", "K-Wert", run.k?.wert, on(run.k?.am))),
        note("Tippe auf einen Wert, um den Schritt zu wiederholen."),
        run.k?.wert && note("Damit dein K-Wert gilt: " + flowOff),
        group("", troubleRow()),
        unten(yes ? button("Zum Filament", () => go("filament/" + enc(c.id))) : button("Kalibrierung abschließen", async () => {
          const open = ["temp", "k", "fluss", "vol"].filter((k) => run.pruefen?.[k] || run.skip?.[k] || !({ temp: t?.am, k: run.k?.wert, fluss: run.fluss?.neu, vol: run.vol?.wert })[k]).map((k) => NAMES[k]);
          if (open.length && !await ask("Noch nicht alles getestet", "Offen: " + open.join(", ") + ".", [["", "Zurück", ""], ["ja", "Trotzdem abschließen"]])) return;
          if (put(c, at, { fertig: today() }, { ...results(run, v), kalibriert: "ja" })) { toast("Kalibrierung abgeschlossen."); move(); }
        }), !yes && button("Zum Filament", () => go("filament/" + enc(c.id)), "soft"), yes && button("Ganz neu kalibrieren", async () => { if (await ask("Neu kalibrieren?", "Der Ablauf beginnt von vorn. Die Druckwerte auf der Karte bleiben, bis du die neue Kalibrierung abschließt.", [["ja", "Neu beginnen", ""], ["", "Zurück"]])) { const mine = runs(c.id); if (write([[KEY + c.id, without(mine, slotOf(at))]])) turn(c); } }, "plain"))];
    },
  };

  // Beim Übernehmen aus Bambu Studio: Steht dort noch ein anderer Wert als der hier ermittelte?
  function differs(cid, pid, nid, values) {
    const run = runs(cid)[pid + ":" + nid]; if (!run) return [];
    const mine = [["duese", "Düse", run.temp?.am && run.temp.d], ["flussverhaeltnis", "Flussverhältnis", run.fluss?.neu], ["kWert", "K-Wert", run.k?.wert], ["fluss", "Max. Volumengeschwindigkeit", run.vol?.wert]];
    return mine.filter(([k, , x]) => x && values[k] && num(values[k]) !== num(x)).map(([k, name, x]) => name + ": ermittelt " + P(x) + ", in Bambu Studio " + P(values[k]));
  }
  return { studioPage, studioTip, overview, choose, page, cardRow, open: openRuns, differs, KEY, sort };
};
