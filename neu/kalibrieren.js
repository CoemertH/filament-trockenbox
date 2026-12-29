// Geführte Kalibrierung (Beta): Die App leitet an und rechnet, eingetragen wird in Bambu Studio.
// Der Rechner kennt weder Anzeige noch Speicher, damit sich jede Formel einzeln prüfen lässt.
window.Kalibrierrechner = (() => {
  "use strict";
  // Komma und Punkt sind erlaubt. Alles andere ist keine Zahl.
  const num = (s) => { const t = String(s ?? "").trim(); return /^(\d+([.,]\d*)?|[.,]\d+)$/.test(t) ? Number(t.replace(",", ".")) : NaN; };
  const komma = (n) => String(n).replace(".", ",");
  // Stufen des Temperaturturms: nie über die Obergrenze und nie unter die Untergrenze des Herstellers.
  function tower(low, high) {
    const out = [];
    for (let t = Math.floor(high / 5) * 5; t >= Math.ceil(low / 5) * 5; t -= 5) out.push(t);
    return out;
  }
  // Passt der Wert aus dem Generic-Profil zum Karton? Sonst gilt der nächste erlaubte Wert.
  const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
  // K-Wert in Tausendsteln rechnen, damit nichts durch Rundung verrutscht.
  const k3 = (n) => (Math.round(n * 1000) / 1000).toFixed(3);
  const fine = (from, to = from) => [Math.max(0, Math.round(from * 1000) - 5) / 1000, (Math.round(to * 1000) + 5) / 1000];
  const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  const flow = (old, target, avg) => Math.round((old * target / avg) * 1000 + 1e-9) / 1000;
  const TEMPLATES = {
    PLA: { name: "PLA", file: "VolumenstromTest PLA.3mf", start: 12, step: 0.5, count: 29, base: 0.6, flow: 0.98, limit: 28 },
    PETG: { name: "PETG", file: "VolumenstromTestPETG.3mf", start: 16, step: 0.5, count: 17, base: 0.6, flow: 0.985, limit: 26 },
  };
  // Höhe des ersten Fehlers in mm, ohne Höhe heißt: bis oben sauber. ratio: Flussverhältnis, mit dem wirklich gedruckt wurde.
  function volume(height, t, reserve = 10, ratio = t.flow, start = t.start) {
    const total = Math.round((t.base + t.count) * 10), down = (v) => Math.floor(v * 10 + 1e-6) / 10, part = (v) => down(v * (ratio / t.flow) * (100 - reserve) / 100);
    if (height === null) { const top = start + (t.count - 1) * t.step; return { clean: top, value: part(top), open: true }; }
    const h = Math.floor(height * 10 + 1e-6);
    if (!(h >= Math.round(t.base * 10)) || h > total) return { error: "bereich" };
    const level = Math.min(t.count - 1, Math.floor((h - Math.round(t.base * 10)) / 10));
    if (level < 1) return { error: "erste" };
    const fault = start + level * t.step, clean = fault - t.step;
    return { fault, clean, value: part(clean), open: false };
  }
  return { num, komma, tower, clamp, k3, fine, mean, flow, volume, TEMPLATES };
})();

window.Kalibrieren = (T) => {
  "use strict";
  const { D, B, h, head, note, button, field, input, select, segment, group, row, toast, go, ask, write, render, brandOf, cardLevel, enc, de } = T;
  const R = window.Kalibrierrechner, KEY = "filament-kalibrierung:", isMap = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  const STEPS = ["karton", "temp", "k", "fluss", "vol", "fertig"], NAMES = { karton: "Karton", temp: "Temperatur", k: "K-Wert", fluss: "Flussverhältnis", vol: "Volumengeschwindigkeit", fertig: "Übersicht" };
  // Jede Seite des Ablaufs mit dem Schritt, zu dem sie gehört.
  const STEP_OF = { karton: "karton", bekannt: "temp", start: "temp", turm: "temp", turmwert: "temp", tempsave: "temp", kgrob: "k", kfein: "k", ksave: "k", wuerfel: "fluss", messen: "fluss", flusssave: "fluss", volumen: "vol", hoehe: "vol", volsave: "vol", fertig: "fertig" };
  const AFTER = { temp: "kgrob", k: "wuerfel", fluss: "volumen", vol: "fertig" }, FIRST = { karton: "karton", temp: "start", k: "kgrob", fluss: "wuerfel", vol: "volumen" };
  // Nur für den Fall, dass auf dem Karton und im Datenblatt nichts steht.
  const FALLBACK = { PLA: { d: [190, 220], b: [55, 60] }, PETG: { d: [230, 260], b: [70, 80] } }, GENERIC = { PLA: [220, 55], PETG: [255, 70] };
  const SORT_WORDS = /matte?\b|silk|seide|marble|marmor|glitter|glitzer|galaxy|sparkle|metallic|holz|wood/i, TARGET = 0.45, SPOTS = ["unten", "mittig", "oben"];
  const family = (c) => (/^PLA/.test(c.material) ? "PLA" : /^PETG/.test(c.material) ? "PETG" : "");
  const today = () => D.today(), num = R.num, C = R.komma;

  /* ---------- Speichern ---------- */
  const runs = (id) => D.read(KEY + id, {}, isMap);
  const slotOf = (x) => x.printer.id + ":" + x.nozzle.id;
  let chosen = {}; // je Filament die gewählte Düse
  function current(c) {
    const all = D.profiles(c.id), mine = runs(c.id), open = all.find((x) => mine[slotOf(x)] && !mine[slotOf(x)].fertig);
    const at = all.find((x) => slotOf(x) === chosen[c.id]) ?? open ?? all.find((x) => mine[slotOf(x)]) ?? all.find((x) => !x.nozzle.extra) ?? all[0];
    return { all, at, run: at && mine[slotOf(at)] };
  }
  // Schreibt nur in den eigenen Eintrag, auf Wunsch zusammen mit den Druckwerten.
  function put(c, at, change, values) {
    const mine = runs(c.id), old = mine[slotOf(at)] ?? {}, next = { ...old, ...change }, list = [[KEY + c.id, { ...mine, [slotOf(at)]: next }]];
    if (values) { const v = { ...D.profile(c.id, at.printer.id, at.nozzle.id), ...values }; for (const k of Object.keys(v)) if (v[k] === "" && k !== "kalibriert") delete v[k]; list.push([at.key, v]); }
    return write(list);
  }
  const move = () => { render(); window.scrollTo(0, 0); };
  const without = (o, k) => { const { [k]: _, ...rest } = o ?? {}; return rest; };
  // Ein Schritt ist fertig: weiter zum nächsten, oder zurück zur Übersicht, wenn nur dieser eine wiederholt wurde.
  const done = (run, step) => ({ stand: run.nur ? "fertig" : AFTER[step], nur: undefined, skip: without(run.skip, step), pruefen: without(run.pruefen, step) });

  /* ---------- Gleiche Sorte ---------- */
  // Marke, Material und Name ohne Farbe. „Matte“ und „Matt“ sind dasselbe, die Reihenfolge der Wörter zählt nicht.
  function sort(c) {
    const w = (s) => B.kindOf(String(s).replace(/high[\s-]*speed/gi, "HS").replace(/high[\s-]*flow/gi, "HF")).split(" ").filter(Boolean), away = new Set([...w(c.color), ...w(c.material).filter((x) => x !== "+")]);
    return [D.plain(c.vendor), D.plain(c.material), w(c.name).filter((x) => !away.has(x) && x !== "+").join(" ")].join("|");
  }
  // Als bekannt gilt eine Temperatur nur, wenn sie getestet oder das Filament als kalibriert gemerkt wurde.
  function tested(c, at) {
    const run = runs(c.id)[slotOf(at)], v = D.profile(c.id, at.printer.id, at.nozzle.id);
    if (run?.temp?.am) return { card: c, ...run.temp, karton: run.karton };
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
  const decimal = (props) => input({ inputmode: "decimal", maxLength: 8, ...props });
  const form = (submit, ...kids) => h("form", { onsubmit: (e) => { e.preventDefault(); submit(); } }, ...kids);
  const next = (t) => h("button", { class: "button" }, t);
  const range = (s) => { const m = /(\d{2,3})(?:\s*°?\s*C?\s*(?:-|–|—|bis)\s*(\d{2,3}))?/.exec(s ?? ""); return m ? [m[1], m[2] ?? m[1]] : ["", ""]; };
  const span = (a, b) => (a === b ? a : a + "–" + b) + " °C";

  /* ---------- Übersicht im Reiter Pflege ---------- */
  const active = () => D.cards().flatMap((c) => Object.values(runs(c.id)).filter((r) => r.stand && !r.fertig).map((run) => ({ c, run })));
  const where = (run) => (run.stand === "fertig" ? "Übersicht" : NAMES[STEP_OF[run.stand]] + ", Schritt " + (STEPS.indexOf(STEP_OF[run.stand]) + 1));
  const line = (c, more) => row({ card: c, level: cardLevel(c), name: c.name, sub: [brandOf(c), c.color].filter(Boolean).join(" · "), href: "kalibrieren/" + enc(c.id), ...more });
  const hint = () => { const l = active(); return l.length > 0 && group("", l.map(({ c, run }) => row({ name: "Kalibrierung fortsetzen", sub: D.label(c) + " · " + where(run), href: "kalibrieren/" + enc(c.id) }))); };
  function overview(tabs) {
    head("Pflege"); beta();
    const open = active(), busy = new Set(open.map((x) => x.c.id)), cards = D.cards().filter((c) => !c.factory && !busy.has(c.id)), due = cards.filter((c) => c.rolls.length && D.state(c) !== "bereit"), old = cards.filter((c) => Object.values(runs(c.id)).some((r) => r.fertig));
    return [tabs, open.length > 0 && group("Angefangen", open.map(({ c, run }) => line(c, { value: where(run) }))),
      box("Neue Kalibrierung", text("Ist das Filament schon angelegt?"), button("Ja, auswählen", () => go("kalibrieren/auswahl")), button("Nein, neu anlegen", T.create, "soft")),
      due.length > 0 && group("Steht aus", due.map((c) => line(c))),
      old.length > 0 && group("Hier kalibriert", old.map((c) => line(c, { value: de(Object.values(runs(c.id)).map((r) => r.fertig ?? "").sort().at(-1)) }))),
      note("Filamente von Bambu Lab sind ab Werk kalibriert und stehen hier nicht.")];
  }
  function choose() {
    head("Welches Filament?", "kalibrieren", "", "", "Pflege"); beta();
    const list = D.cards().filter((c) => !c.factory);
    return [list.length ? group("", list.map((c) => line(c))) : note("Noch kein eigenes Filament angelegt."), button("Neu anlegen", T.create, "soft")];
  }
  // Zeile auf der Filamentkarte.
  function cardRow(c) {
    const { run } = current(c), open = run && !run.fertig;
    return row({ name: open ? "Kalibrierung fortsetzen" : "Geführt kalibrieren", sub: open ? where(run) : run ? "Zuletzt " + de(run.fertig) : "Schritt für Schritt, noch in der Testphase", value: "Beta", href: "kalibrieren/" + enc(c.id) });
  }

  /* ---------- Ablauf ---------- */
  function page(c) {
    head("Kalibrieren", "kalibrieren", "", "", "Pflege"); beta();
    if (c.factory) return [note("Filament von Bambu Lab ist ab Werk kalibriert. Du musst nichts tun."), button("Zum Filament", () => go("filament/" + enc(c.id)))];
    const { all, at, run } = current(c);
    if (!at) return [note("Richte zuerst deinen Drucker ein."), button("Drucker einrichten", () => go("einstellungen/drucker"))];
    const pick = all.length > 1 && box("", field("Drucker und Düse", select(all.map((x) => [slotOf(x), x.printer.name + " · " + D.nozzleText(x.printer, x.nozzle)]), slotOf(at), (v) => { chosen[c.id] = v; render(); })));
    if (!run?.stand) return begin(c, at, pick);
    const step = STEP_OF[run.stand] ?? "fertig", i = STEPS.indexOf(step), x = { c, at, run, v: at.values, set: (change, values) => { if (put(c, at, change, values)) move(); } };
    const back = BACK[run.stand]?.(run), skip = ["temp", "k", "fluss", "vol"].includes(step) && !/save$/.test(run.stand);
    return [h("div", { class: "steps", role: "img", "aria-label": "Schritt " + (i + 1) + " von 6: " + NAMES[step] }, STEPS.map((_, n) => h("span", { class: n <= i ? "on" : "" }))),
      note(D.label(c)), step === "fertig" && pick, (PAGES[run.stand] ?? PAGES.fertig)(x),
      (back || skip) && h("div", { class: "pair" }, back && button("Schritt zurück", () => x.set({ stand: back }), "plain"), skip && button("Überspringen", () => x.set({ stand: run.nur ? "fertig" : AFTER[step], nur: undefined, skip: { ...run.skip, [step]: today() } }), "plain"))];
  }
  const BACK = { bekannt: () => "karton", start: () => "karton", turm: () => "start", turmwert: () => "turm", tempsave: (r) => (r.temp?.art === "serie" ? "bekannt" : "turmwert"), kgrob: (r) => (r.temp ? "tempsave" : "start"), kfein: () => "kgrob", ksave: () => "kfein",
    wuerfel: (r) => (r.k?.wert ? "ksave" : "kgrob"), messen: () => "wuerfel", flusssave: () => "messen", volumen: (r) => (r.fluss?.neu ? "flusssave" : "wuerfel"), hoehe: () => "volumen", volsave: () => "hoehe" };

  function begin(c, at, pick) {
    const v = at.values, plate = select(Object.values(D.PLATES).map((p) => [p, p]), v.platte || D.PLATES.textured), last = c.rolls.map((r) => D.lastDry(r)).sort().at(-1), was = known(c, at);
    const wrong = SORT_WORDS.exec(c.color)?.[0], ready = !wrong || D.plain(c.name).includes(D.plain(wrong).replace(/e$/, ""));
    return [note(D.label(c)), pick,
      !ready && box("Gehört „" + wrong + "“ zur Sorte?", text("Es steht bei der Farbe. Schreibe es besser in den Namen, zum Beispiel „" + c.name + " " + wrong + "“. Sonst erkennt die App gleiche Sorten nicht."), button("Filament bearbeiten", () => go("filament/" + enc(c.id) + "/bearbeiten"), "soft")),
      box("So läuft es ab", steps("Karton ablesen und Startwerte eintragen", was ? "Temperatur übernehmen, die Sorte ist schon getestet" : "Temperatur testen, die Sorte ist noch neu", "K-Wert", "Flussverhältnis mit dem Würfel", "Volumengeschwindigkeit"), text("Du kannst jederzeit aufhören und später weitermachen, auch am anderen Gerät.")),
      box("Für alle Tests gleich", field("Druckplatte", plate), text("Nimm immer dieselbe Rolle, denselben Werkzeugkopf und dieselbe Platte. Das Filament sollte 1,75 mm dick sein.")),
      group("Trocknung", row({ name: "Zuletzt getrocknet", value: last ? de(last) : "Noch nicht erfasst", href: "filament/" + enc(c.id) })),
      button("Kalibrierung starten", () => { if (put(c, at, { seit: today(), stand: "karton", platte: plate.value })) move(); })];
  }

  const checkRange = (a, b, min, max, what) => {
    if (![a, b].every((n) => n >= min && n <= max)) return what + ": Trage Werte zwischen " + min + " und " + max + " °C ein.";
    return a > b ? what + ": Der erste Wert muss der kleinere sein." : "";
  };
  // Vier Temperaturen, denn die erste Schicht kann abweichen.
  function tempFields(t) {
    const f = { d1: decimal({ value: t.d1 ?? "", required: true }), d: decimal({ value: t.d ?? "", required: true }), b1: decimal({ value: t.b1 ?? "", required: true }), b: decimal({ value: t.b ?? "", required: true }) };
    const show = h("div", { class: "fields" }, h("div", { class: "pair" }, field("Düse, erste Schicht (°C)", f.d1), field("Düse, danach (°C)", f.d)), h("div", { class: "pair" }, field("Bett, erste Schicht (°C)", f.b1), field("Bett, danach (°C)", f.b)));
    const get = () => {
      const n = Object.fromEntries(Object.entries(f).map(([k, i]) => [k, num(i.value)]));
      if (![n.d1, n.d].every((x) => x >= 150 && x <= 350) || ![n.b1, n.b].every((x) => x >= 0 && x <= 130)) { toast("Prüfe die Temperaturen. Bei der Düse gehen 150 bis 350 °C, beim Bett bis 130 °C."); return null; }
      return Object.fromEntries(Object.entries(n).map(([k, x]) => [k, C(x)]));
    };
    return { f, show, get };
  }
  // Außerhalb der Herstellerangabe nur nach Rückfrage.
  async function inside(run, t) {
    const k = run.karton ?? {}, bad = [];
    if (k.dv) for (const [n, v] of [["Düse, erste Schicht", t.d1], ["Düse", t.d]]) if (num(v) < num(k.dv) || num(v) > num(k.db)) bad.push(n + " " + deg(v));
    if (k.bv) for (const [n, v] of [["Bett, erste Schicht", t.b1], ["Bett", t.b]]) if (num(v) < num(k.bv) || num(v) > num(k.bb)) bad.push(n + " " + deg(v));
    return !bad.length || await ask("Außerhalb der Angabe", [bad.join(", ") + ". Auf dem Karton steht: Düse " + span(k.dv, k.db) + (k.bv ? ", Bett " + span(k.bv, k.bb) : "") + "."], [["", "Ändern", ""], ["ja", "Trotzdem nehmen", "plain deep"]], true) === "ja";
  }
  const kelvinText = ({ temp }) => temp && row({ name: "Düse und Bett", value: pair(temp.d1, temp.d, " °C") + " · " + pair(temp.b1, temp.b, " °C") });

  const PAGES = {
    karton({ c, at, run, v, set }) {
      const k = run.karton ?? {}, sister = known(c, at), fam = family(c), dry = window.Hersteller.drying(c.specs.trocknung || sister?.card.specs.trocknung);
      const [dv, db] = k.dv ? [k.dv, k.db] : range(c.specs.druck || sister?.card.specs.druck), [bv, bb] = k.bv ? [k.bv, k.bb] : range(c.specs.druckbett || sister?.card.specs.druckbett);
      const g = GENERIC[fam] ?? ["", ""], f = { dv: decimal({ value: dv }), db: decimal({ value: db }), bv: decimal({ value: bv }), bb: decimal({ value: bb }), t: decimal({ value: dry.temperature }), h: decimal({ value: dry.hours }), gd: decimal({ value: k.gd ?? v.duese ?? g[0], required: true }), gb: decimal({ value: k.gb ?? v.bett ?? g[1], required: true }) };
      let noBed = k.dv ? !k.bv : false;
      const bed = h("div", { class: "pair" }, field("von °C", f.bv), field("bis °C", f.bb)), said = text("Steht nicht drauf. Es gilt der Wert aus deinem Profil.", "note"), sw = button("", () => { noBed = !noBed; paint(); }, "soft"), paint = () => { bed.hidden = noBed; said.hidden = !noBed; sw.textContent = noBed ? "Doch, es steht drauf" : "Bett steht nicht drauf"; };
      paint();
      return form(async () => {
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
        let x = "", y = "";
        if (!noBed) {
          x = num(f.bv.value); y = num(f.bb.value); if (isNaN(x)) x = y; if (isNaN(y)) y = x;
          if (isNaN(x)) return toast("Trage das Druckbett ein oder tippe auf „Bett steht nicht drauf“.");
          bad = checkRange(x, y, 0, 130, "Druckbett"); if (bad) return toast(bad);
        }
        const gd = num(f.gd.value), gb = num(f.gb.value);
        if (!(gd >= 150 && gd <= 350) || !(gb >= 0 && gb <= 130)) return toast("Prüfe die Werte aus deinem Startprofil.");
        const karton = { dv: C(a), db: C(b), bv: x === "" ? "" : C(x), bb: y === "" ? "" : C(y), ersatz: made, gd: C(gd), gb: C(gb), am: today() };
        // Die Angaben vom Karton gehören zum Filament. Geschätztes kommt dort nicht hinein.
        const spec = {}, same = (s, p, q) => { const [m, n] = range(s); return m === p && n === q; }, t = num(f.t.value), hrs = num(f.h.value);
        if (!made && !same(c.specs.druck, karton.dv, karton.db)) spec.druck = span(karton.dv, karton.db);
        if (karton.bv && !same(c.specs.druckbett, karton.bv, karton.bb)) spec.druckbett = span(karton.bv, karton.bb);
        const old = window.Hersteller.drying(c.specs.trocknung);
        if (t >= 30 && t <= 150 && (t !== old.temperature || (hrs > 0 && hrs !== old.hours))) { spec.trocknung = deg(C(t)) + (hrs > 0 ? " · " + C(hrs) + (hrs === 1 ? " Stunde" : " Stunden") : ""); spec.trocknungsdaten = ""; }
        if (Object.keys(spec).length && !write([D.cardWrite(c, spec)])) return;
        set({ karton, stand: run.nur ? "fertig" : known(c, at) ? "bekannt" : "start", nur: undefined });
      },
      text("Schau auf den Karton, die Rolle oder ins Datenblatt.", "note"),
      box("Düse", text("Steht oft als „Printing Temp“ oder „Nozzle Temp“ da."), h("div", { class: "pair" }, field("von °C", f.dv), field("bis °C", f.db))),
      box("Druckbett", text("Steht oft als „Bed Temp“ da."), bed, said, sw),
      box("Trocknen", text("Nur wenn es draufsteht."), h("div", { class: "pair" }, field("Temperatur (°C)", f.t), field("Stunden", f.h))),
      box("Dein Startprofil", text(fam ? "Lege das Filament in Bambu Studio mit „Generic " + fam + "“ an, falls es noch fehlt. Diese Werte stehen im Profil:" : "Lege das Filament in Bambu Studio mit dem passenden Generic-Profil an. Welche Werte stehen dort?"), h("div", { class: "pair" }, field("Düse (°C)", f.gd), field("Druckbett (°C)", f.gb))),
      next("Weiter"));
    },
    bekannt({ c, at, run, set }) {
      const s = (run.gleich && allTested(c, at).find((x) => x.card.id === run.gleich)) || known(c, at); if (!s) return PAGES.start({ c, at, run, set });
      const t = tempFields(s);
      return form(async () => { const n = t.get(); if (n && await inside(run, n)) set({ temp: { ...run.temp, ...n, art: "serie", von: D.label(s.card), am: undefined }, stand: "tempsave" }); },
        box("Temperatur ist schon bekannt", text("Sie stammt von „" + D.label(s.card) + "“. " + (s.d1 ? "Passt das zum Karton?" : "Trage die erste Schicht noch nach, sie steht in Bambu Studio im Profil.")), t.show), next("Übernehmen"), button("Temperatur neu testen", () => set({ stand: "start" }), "soft"));
    },
    start({ c, at, run, set }) {
      const k = run.karton ?? {}, d = R.clamp(num(k.gd), num(k.dv), num(k.db)), b = k.bv ? R.clamp(num(k.gb), num(k.bv), num(k.bb)) : num(k.gb), list = R.tower(num(k.dv), num(k.db)), more = allTested(c, at).filter((x) => x.card.id !== c.id && sort(x.card) !== sort(c));
      const why = (now, g, on) => (!on ? "Nicht auf dem Karton, Wert aus deinem Profil" : now === num(g) ? "Dein Profil passt zum Karton" : deg(g) + (now < num(g) ? " ist zu heiß für dieses Filament" : " ist zu kalt für dieses Filament"));
      return [group("Startwerte für Bambu Studio", row({ name: "Düse", sub: k.ersatz ? "Üblicher Bereich, nicht vom Hersteller" : why(d, k.gd, true), value: deg(C(d)) }), row({ name: "Druckbett", sub: why(b, k.gb, !!k.bv), value: deg(C(b)) })),
        note("Trage beide Werte im Filamentprofil ein und speichere es."),
        button("Ist gespeichert", () => set(list.length > 1 ? { stand: "turm" } : { stand: "tempsave", temp: { d1: C(d), d: C(d), b1: C(b), b: C(b), art: "karton" } })),
        more.length > 0 && box("Kennst du die Sorte schon?", text("Ist es dieselbe Sorte wie ein getestetes Filament, nur anders geschrieben? Dann entfällt der Temperaturtest."), select([["", "Nein, sie ist neu"], ...more.map((x) => [x.card.id, D.label(x.card)])], "", (id) => { if (id) set({ gleich: id, stand: "bekannt" }); }))];
    },
    turm({ run, set }) {
      const list = R.tower(num(run.karton.dv), num(run.karton.db));
      return [box("Temperaturturm drucken", steps("Öffne in Bambu Studio die Kalibrierung und wähle „Temperatur“.", "Starttemperatur " + list[0] + " °C, Endtemperatur " + list.at(-1) + " °C, Schritt 5 °C.", "Drucke den Turm mit deinem Filament und lass ihn abkühlen.")),
        group("Diese Stufen hat der Turm", h("p", { class: "row" }, list.join(" · ") + " °C")), button("Turm ist gedruckt", () => set({ stand: "turmwert" }))];
    },
    turmwert({ run, set }) {
      const list = R.tower(num(run.karton.dv), num(run.karton.db)), k = run.karton, b = k.bv ? R.clamp(num(k.gb), num(k.bv), num(k.bb)) : num(k.gb), old = run.temp ?? {};
      const t = tempFields({ d1: old.d1 ?? "", d: old.d ?? "", b1: old.b1 ?? C(b), b: old.b ?? C(b) }), best = select([["", "Bitte wählen"], ...list.map((x) => [String(x), x + " °C"])], old.d ?? "", (x) => { t.f.d.value = t.f.d1.value = x; });
      return form(async () => { const n = t.get(); if (n && await inside(run, n)) set({ temp: { ...n, art: "test", stufe: best.value }, stand: "tempsave" }); },
        box("Welche Stufe ist die beste?", steps("Wenig Fäden", "Saubere Überhänge und Brücken", "Gleichmäßige Oberfläche", "Hält gut, wenn du den Turm durchbrichst"), text("Sind zwei Stufen gleich gut, nimm die wärmere."), field("Beste Stufe", best)),
        box("Diese Werte speichern", text("Die erste Schicht darf abweichen."), t.show), next("Weiter"));
    },
    tempsave({ run, v, set }) {
      const t = run.temp, plate = run.platte || v.platte || D.PLATES.textured;
      return save("Temperatur", [["Düse, erste Schicht", deg(t.d1)], ["Düse, danach", deg(t.d)], ["Druckbett, erste Schicht", deg(t.b1)], ["Druckbett, danach", deg(t.b)]], "Trage die Werte im Filamentprofil ein und speichere es. So gelten sie schon für den nächsten Test.", () => {
        // Eine andere Temperatur macht spätere Ergebnisse unsicher.
        const sign = [t.d1, t.d, t.b1, t.b].join("|"), redo = run.tempAlt && run.tempAlt !== sign;
        const base = done(run, "temp"), check = redo ? { ...base.pruefen, ...(run.k?.wert ? { k: "ja" } : {}), ...(run.fluss?.neu ? { fluss: "ja" } : {}), ...(run.vol?.wert ? { vol: "ja" } : {}) } : base.pruefen;
        set({ ...base, pruefen: check, tempAlt: sign, temp: { ...t, am: today() } }, { duese: t.d, duese1: t.d1, bett: t.b, bett1: t.b1, platte: plate, [D.plateKey(plate)]: t.b });
      });
    },
    kgrob({ run, set }) {
      const k = run.k ?? {}, from = num(k.von ?? "0"), to = num(k.bis ?? "0.05"), a = decimal({ value: k.a ?? "", placeholder: "z. B. 0.025", required: true }), b = decimal({ value: k.b && k.b !== k.a ? k.b : "", placeholder: "Kann leer bleiben" });
      return form(async () => {
        const x = num(a.value), y = b.value.trim() ? num(b.value) : x;
        if (x > y) return toast("Der zweite K-Wert muss der größere sein.");
        if (!(x >= from && y <= to)) return toast("Der K-Wert muss zwischen " + R.k3(from) + " und " + R.k3(to) + " liegen.");
        const now = { ...k, a: R.k3(x), b: R.k3(y) };
        if (y >= to - 1e-9 && await ask("Beste Linie ganz oben", "Die beste Linie liegt am Ende der Prüfung. Vielleicht ist ein höherer Wert noch besser.", [["ja", "Höher prüfen", ""], ["", "Trotzdem weiter"]])) return set({ k: { ...now, a: undefined, b: undefined, von: R.k3(Math.max(0, to - 0.005)), bis: R.k3(to + 0.05) } });
        set({ k: { ...now, fa: undefined, fb: undefined }, stand: "kfein" });
      },
      box("Grobprüfung", steps("Öffne in Bambu Studio den Reiter „Kalibrierung“ und dort „Flussdynamik“.", "Wähle die manuelle Kalibrierung und das Zickzackmuster (V-Form).", "Trage ein: ab " + R.k3(from) + ", bis " + R.k3(to) + ", Wertschritt 0.005.")),
      box("Beste Linie", text("Sie ist an der V-Spitze gleichmäßig breit, ohne Verdickung oder Lücke. Sind mehrere gleich gut, trage auch die letzte ein."), h("div", { class: "pair" }, field("Bester K-Wert", a), field("bis", b))), next("Weiter zur Feinprüfung"));
    },
    kfein({ run, set }) {
      const k = run.k, [from, to] = k.fa ? [num(k.fa), num(k.fb)] : R.fine(num(k.a), num(k.b)), a = decimal({ value: num(k.wert) >= from && num(k.wert) <= to ? k.wert : "", placeholder: "z. B. " + k.a, required: true });
      return form(async () => {
        const x = num(a.value);
        if (!(x >= from - 1e-9 && x <= to + 1e-9)) return toast("Der K-Wert muss zwischen " + R.k3(from) + " und " + R.k3(to) + " liegen.");
        if (x >= to - 1e-9 && await ask("Beste Linie ganz oben", "Vielleicht ist ein höherer Wert noch besser.", [["ja", "Höher prüfen", ""], ["", "Wert nehmen"]])) { const [p, q] = R.fine(x); return set({ k: { ...k, fa: R.k3(p), fb: R.k3(q), wert: undefined } }); }
        set({ k: { ...k, wert: R.k3(x), am: today() }, stand: "ksave" }, { kWert: R.k3(x) });
      },
      box("Feinprüfung", steps("Drucke dieselbe Prüfung noch einmal.", "Trage ein: ab " + R.k3(from) + ", bis " + R.k3(to) + ", Wertschritt 0.001."), field("Bester K-Wert", a)),
      note("Der K-Wert wird sofort beim Filament gespeichert. Nur ein K-Wert in der Notiz von Bambu Studio ersetzt ihn später."), next("Speichern und weiter"));
    },
    ksave({ run, set }) {
      return [group("K-Wert", row({ name: "Faktor K", value: run.k.wert })), box("In Bambu Studio", steps("Trage den Wert am Ende der Kalibrierung ein und speichere ihn.", "Öffne „Gerät“ und dort das Filament im AMS.", "Wähle den gespeicherten K-Wert aus.")), button("Ist im AMS ausgewählt", () => set(done(run, "k")))];
    },
    wuerfel({ run, set }) {
      const again = run.fluss?.kontrolle, ratio = again ? run.fluss.neu : "1";
      return [box(again ? "Kontrollwürfel drucken" : "Würfel drucken", steps("Öffne den Würfel für den Vasenmodus (02_Wuerfel_Vasenmodus.3mf) als Projekt und ordne ihm dein Filament zu.", h("b", {}, "Stelle das Flussverhältnis auf " + ratio + "."), "Schicht 0,20 mm und Wandbreite 0,45 mm bleiben.", "Schalte im Druckdialog die automatische Flussdynamik aus.", "Drucke ihn und lass ihn abkühlen.")),
        (run.temp || run.k?.wert) && group("Diese Werte müssen im Projekt stehen", kelvinText(run), run.k?.wert && row({ name: "K-Wert im AMS", value: run.k.wert }), row({ name: "Flussverhältnis", value: ratio })),
        note("Die Datei bringt eigene Einstellungen mit. Vergleiche sie vor dem Druck."), button("Steht auf " + ratio + ", Würfel ist gedruckt", () => set({ fluss: { ...run.fluss, alt: ratio }, stand: "messen" }))];
    },
    messen({ c, at, run, set }) {
      const fl = run.fluss ?? {}, m = fl.m ?? {}, f = {}, old = decimal({ value: fl.alt ?? "1", required: true }), avg = h("output", {});
      // Jede Eingabe wird sofort gemerkt, damit beim Messen nichts verloren geht.
      const keep = () => { const { run: now } = current(c); put(c, at, { fluss: { ...now.fluss, alt: old.value, m: Object.fromEntries(Object.entries(f).map(([k, i]) => [k, i.value.trim()]).filter(([, x]) => x)) } }); };
      const values = () => Object.values(f).map((i) => num(i.value)), show = () => { const l = values(); avg.textContent = l.some(isNaN) ? l.filter((x) => !isNaN(x)).length + " von 12 gemessen" : "Mittelwert " + C(R.mean(l).toFixed(3)) + " mm"; };
      for (let s = 1; s <= 4; s++) for (const p of SPOTS) f[s + p] = decimal({ value: m[s + p] ?? "", placeholder: "mm", required: true, oninput: show, onchange: keep, "aria-label": "Seite " + s + " " + p });
      show();
      return form(async () => {
        const l = values(), o = num(old.value);
        if (!l.every((x) => x >= 0.2 && x <= 1)) return toast("Die Wand sollte zwischen 0,2 und 1 mm messen. Prüfe deine Eingaben.");
        if (!(o >= 0.5 && o <= 1.5)) return toast("Prüfe das Flussverhältnis, mit dem du gedruckt hast.");
        const a = R.mean(l), far = Object.keys(f).filter((k) => Math.abs(num(f[k].value) - a) > 0.03 + 1e-9).map((k) => "Seite " + k[0] + " " + k.slice(1) + " (" + f[k].value + ")");
        if (far.length && !await ask("Bitte nachmessen", "Diese Werte weichen mehr als 0,03 mm vom Mittelwert ab: " + far.join(", ") + ".", [["", "Nachmessen", ""], ["ja", "Stimmt so"]])) return;
        const n = R.flow(o, TARGET, a);
        if (Math.abs(n / o - 1) > 0.1 && !await ask("Große Änderung", "Das Flussverhältnis würde sich von " + C(o) + " auf " + C(n) + " ändern. Prüfe Messung und Testdatei.", [["", "Noch einmal prüfen", ""], ["ja", "Wert nehmen"]], true)) return;
        set({ fluss: { ...fl, alt: C(o), m: Object.fromEntries(Object.entries(f).map(([k, i]) => [k, i.value.trim()])), mittel: C(a.toFixed(3)), soll: C(TARGET), neu: C(n), am: today() }, stand: "flusssave" });
      },
      box("Mit der Messschraube messen", text("Miss jede Wand unten, mittig und oben. Lass Ecken und Boden aus."), [1, 2, 3, 4].map((s) => h("div", { class: "field" }, h("span", {}, "Seite " + s), h("div", { class: "measure" }, SPOTS.map((p) => field(p, f[s + p]))))), avg),
      h("details", { class: "palette" }, h("summary", {}, "Doch mit einem anderen Flussverhältnis gedruckt?"), h("div", { class: "card" }, field("Gedruckt mit", old))), next("Berechnen"));
    },
    flusssave({ run, set }) {
      const fl = run.fluss, fits = fl.kontrolle && Math.abs(num(fl.mittel) - TARGET) <= 0.01 + 1e-9, value = fits ? fl.alt : fl.neu, finish = (change) => ({ ...run.fluss, neu: value, ...change });
      return [group("Ergebnis", row({ name: "Gemessene Wand", sub: "Ziel 0,45 mm", value: fl.mittel + " mm" }), row({ name: "Flussverhältnis", sub: fits ? "Passt, bleibt wie es ist" : fl.alt + " × 0,45 ÷ " + fl.mittel, value })),
        note("Trage " + value + " im Filamentprofil ein und speichere es. Dort darf nicht 1 stehen bleiben."),
        button("Ist gespeichert", () => set({ ...done(run, "fluss"), fluss: finish({ kontrolle: undefined }) }, { flussverhaeltnis: value })),
        !fits && button("Gespeichert, erst Kontrollwürfel drucken", () => set({ fluss: finish({ kontrolle: "ja", m: undefined }), stand: "wuerfel" }, { flussverhaeltnis: value }), "soft")];
    },
    volumen({ c, run, v, set }) {
      const vol = run.vol ?? {}, fam = vol.vorlage || family(c), t = R.TEMPLATES[fam], ratio = run.fluss?.neu || v.flussverhaeltnis || (t ? C(t.flow) : "");
      const pick = !family(c) && box("Testvorlage", text("Für " + c.material + " gibt es noch keine eigene Vorlage."), select([["", "Bitte wählen"], ["PLA", "PLA, 12 bis 26 mm³/s"], ["PETG", "PETG, 16 bis 24 mm³/s"]], fam, (x) => set({ vol: { ...vol, vorlage: x } })));
      if (!t) return [pick, note("Du kannst diesen Schritt auch überspringen.")];
      const start = vol.start ? num(vol.start) : t.start;
      return [pick, box("Volumentest drucken", steps("Öffne „" + t.file + "“ als Projekt und ordne dein Filament zu." + (vol.start ? " Ändere den Startwert auf " + C(start) + " mm³/s." : ""), "Stelle das Flussverhältnis auf " + ratio + ".", "Schalte im Druckdialog die automatische Flussdynamik aus.", "Prüfe in der Vorschau „Fluss“: Die Werte müssen nach oben ansteigen.", "Drucke ihn und lass ihn abkühlen.")),
        group("Diese Werte müssen im Projekt stehen", kelvinText(run), run.k?.wert && row({ name: "K-Wert im AMS", value: run.k.wert }), row({ name: "Flussverhältnis", value: ratio }), row({ name: "Obergrenze", sub: "Nur im Testprofil, nie im normalen Profil", value: t.limit + " mm³/s" })),
        button("Test ist gedruckt", () => set({ vol: { ...vol, vorlage: fam, fluss: ratio }, stand: "hoehe" }))];
    },
    hoehe({ run, set }) {
      const vol = run.vol, t = R.TEMPLATES[vol.vorlage], start = vol.start ? num(vol.start) : t.start, high = decimal({ value: vol.hoehe ?? "", placeholder: "z. B. 17,2" }), reserve = select([["10", "10 %"], ["15", "15 %"], ["20", "20 %"]], vol.reserve ?? "10");
      const take = async (height) => {
        const r = R.volume(height, t, Number(reserve.value), num(vol.fluss), start);
        if (r.error === "bereich") return toast("Die Höhe muss zwischen 0,6 und " + C(t.base + t.count) + " mm liegen.");
        if (r.error) {
          const low = Math.max(2, start - 6);
          if (await ask("Noch kein Ergebnis", "Der Fehler liegt schon in der ersten Stufe. Prüfe die Einstellungen und drucke den Test mit einem niedrigeren Startwert, zum Beispiel " + C(low) + " mm³/s.", [["ja", "Mit " + C(low) + " mm³/s neu testen", ""], ["", "Eingabe ändern"]], true)) set({ vol: { ...vol, start: C(low), hoehe: undefined }, stand: "volumen" });
          return;
        }
        set({ vol: { ...vol, hoehe: height === null ? undefined : C(height), reserve: reserve.value, sauber: C(r.clean), wert: C(r.value), offen: r.open ? "ja" : undefined, am: today() }, stand: "volsave" });
      };
      return form(() => { const x = num(high.value); isNaN(x) ? toast("Trage die Höhe ein.") : take(x); },
        box("Wo wird die Wand schlecht?", text("Suche die erste Höhe, ab der sie dauerhaft rau, lückig oder dünner wird. Einzelne Pickel und Glanz zählen nicht."), text("Miss mit dem Messschieber von der Unterseite aus. Bist du unsicher, nimm die niedrigere Höhe."), field("Höhe in mm", high), field("Sicherheitsreserve", reserve)),
        next("Berechnen"), button("Kein Fehler bis oben", () => take(null), "soft"));
    },
    volsave({ run, set }) {
      const vol = run.vol, t = R.TEMPLATES[vol.vorlage], other = num(vol.fluss) !== t.flow;
      return save("Volumengeschwindigkeit", [["Zuletzt sauber", vol.sauber + " mm³/s"], ...(other ? [["Angepasst an Flussverhältnis", vol.fluss]] : []), ["Reserve", vol.reserve + " %"], ["Maximale Volumengeschwindigkeit", vol.wert + " mm³/s"]], (vol.offen ? "Der Wert ist vorläufig, weil bis oben kein Fehler zu sehen war. " : "") + "Trage " + vol.wert + " mm³/s im normalen Filamentprofil ein und speichere es. Die Obergrenze aus dem Testprofil gehört dort nicht hinein.", () => set(done(run, "vol"), { fluss: vol.wert }));
    },
    fertig({ c, at, run, v, set }) {
      const st = (k, value, sub) => row({ name: NAMES[k], sub: run.skip?.[k] ? "" : sub, value: run.skip?.[k] && !value ? "" : value, state: run.pruefen?.[k] ? "Neu prüfen" : run.skip?.[k] && !value ? "Übersprungen" : value ? "" : "Fehlt", tone: "warn", onclick: () => jump(k) });
      const jump = async (k) => { if (await ask(NAMES[k], "Möchtest du diesen Schritt wiederholen? Die anderen Ergebnisse bleiben erhalten.", [["ja", "Wiederholen", ""], ["", "Zurück"]])) set({ stand: k === "temp" && known(c, at)?.card.id !== c.id && known(c, at) ? "bekannt" : FIRST[k], nur: "ja", fertig: undefined, ...(k === "k" ? { k: { ...run.k, a: undefined, b: undefined, von: undefined, bis: undefined, fa: undefined, fb: undefined } } : {}), ...(k === "fluss" ? { fluss: { ...run.fluss, m: undefined, kontrolle: undefined } } : {}) }); };
      const t = run.temp, yes = v.kalibriert === "ja" && run.fertig, on = (x) => (x ? "Am " + de(x) : "");
      return [group("Zum Vergleichen mit Bambu Studio",
        st("temp", t?.am ? pair(t.d1, t.d, " °C") : "", t?.am ? "Bett " + pair(t.b1, t.b, " °C") + (t.art === "serie" ? " · von " + t.von : " · " + on(t.am)) : ""),
        st("k", run.k?.wert, "Im AMS ausgewählt · " + on(run.k?.am)), st("fluss", run.fluss?.neu, "Wand " + run.fluss?.mittel + " mm · " + on(run.fluss?.am)), st("vol", run.vol?.wert && run.vol.wert + " mm³/s", (run.vol?.offen ? "Vorläufig · " : "Fehler bei " + run.vol?.hoehe + " mm · ") + on(run.vol?.am))),
        note("Tippe auf einen Schritt, um ihn zu wiederholen."),
        yes ? note("Als kalibriert gemerkt am " + de(run.fertig) + ".") : button("Als kalibriert merken", async () => {
          const open = ["temp", "k", "fluss", "vol"].filter((k) => run.pruefen?.[k] || run.skip?.[k] || !({ temp: t?.am, k: run.k?.wert, fluss: run.fluss?.neu, vol: run.vol?.wert })[k]).map((k) => NAMES[k]);
          if (open.length && !await ask("Noch nicht alles getestet", "Offen: " + open.join(", ") + ".", [["", "Zurück", ""], ["ja", "Trotzdem merken"]])) return;
          if (put(c, at, { fertig: today() }, { kalibriert: "ja" })) { toast("Als kalibriert gemerkt."); move(); }
        }),
        button("Zum Filament", () => go("filament/" + enc(c.id)), "soft"),
        button("Ganz neu kalibrieren", async () => { if (await ask("Neu kalibrieren?", "Der Ablauf beginnt von vorn. Die Druckwerte bleiben, bis du neue speicherst.", [["ja", "Neu beginnen", ""], ["", "Zurück"]])) { const mine = runs(c.id); if (write([[KEY + c.id, without(mine, slotOf(at))]])) move(); } }, "plain")];
    },
  };
  function save(title, rows, how, ok) { return [group(title, rows.map(([n, x]) => row({ name: n, value: x }))), note(how), button("Ist gespeichert", ok)]; }

  // Beim Übernehmen aus Bambu Studio: Steht dort noch ein anderer Wert als der hier ermittelte?
  function differs(cid, pid, nid, values) {
    const run = runs(cid)[pid + ":" + nid]; if (!run) return [];
    const mine = [["duese", "Düse", run.temp?.am && run.temp.d], ["flussverhaeltnis", "Flussverhältnis", run.fluss?.neu], ["kWert", "K-Wert", run.k?.wert], ["fluss", "Volumenstrom", run.vol?.wert]];
    return mine.filter(([k, , x]) => x && values[k] && num(values[k]) !== num(x)).map(([k, name, x]) => name + ": ermittelt " + x + ", in Bambu Studio " + values[k]);
  }
  return { overview, choose, page, cardRow, hint, differs, KEY, sort };
};
