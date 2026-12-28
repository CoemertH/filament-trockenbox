// Übernimmt kalibrierte Druckwerte aus Bambu Studio und entfernt Filamente.
(function () {
  "use strict";
  const app = window.FilamentIntern, page = document.getElementById("studio-import");
  if (!app || !page) return;
  const $ = (id) => document.getElementById(id);
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
  const read = (k, fallback) => { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } };

  /* ---------- Profile lesen ---------- */
  const PLATES = {
    textured: "textured_plate_temp", smooth: "hot_plate_temp", supertack: "supertack_plate_temp",
    cool: "cool_plate_temp", eng: "eng_plate_temp", effect: "effect_plate_temp"
  };
  const LABELS = { duese: ["Düse", " °C"], platte: ["Platte", ""], bett: ["Bett", " °C"], fluss: ["Volumenstrom", " mm³/s"], flussverhaeltnis: ["Fluss", ""], kWert: ["K-Wert", ""] };
  const plain = (s) => String(s).toLocaleLowerCase("de").replace(/ß/g, "ss").normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  const words = (s) => plain(s).replace(/\+/g, " + ").split(/[^a-z0-9+]+/).filter(Boolean);
  const list = (v) => (v === undefined ? [] : [].concat(v));
  const number = (v) => (Number.isFinite(parseFloat(v)) && parseFloat(v) > 0 ? String(parseFloat(v)).replace(".", ",") : "");
  const COLORS = { black: "schwarz", white: "weiss", red: "rot", green: "grun", blue: "blau", orange: "orange", grey: "grau", gray: "grau", yellow: "gelb", brown: "braun", purple: "lila", violett: "lila", pink: "rosa", silver: "silber", gold: "gold", navy: "marineblau", marine: "marineblau", turquoise: "turkis" };
  const COLOR_WORDS = new Set([...Object.values(COLORS), "klein", "hell", "dunkel", "anthrazit", "elfenbein", "transparent"]);
  const colorsOf = (s) => new Set(words(s).map((w) => COLORS[w] || w).filter((w) => COLOR_WORDS.has(w)));
  const equal = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));

  const GERMAN = { weiss: "Weiß", grun: "Grün", turkis: "Türkis" };
  function parse(text, time) {
    let j;
    try { j = JSON.parse(text); } catch { return null; }
    const name = j && typeof j.name === "string" ? j.name : "", m = /^(.*?)\s*@\s*(.*?)\s+(\d+(?:\.\d+)?)\s*nozzle/i.exec(name);
    if (!m || !list(j.nozzle_temperature).length) return null;
    return { base: m[1].trim(), printer: m[2].trim(), diameter: Number(m[3]), type: String(list(j.filament_type)[0] || ""), vendor: String(list(j.filament_vendor)[0] || ""), fid: /^P[0-9a-f]{7}$/i.test(j.filament_id) ? j.filament_id : "", data: j, time };
  }
  const printerName = (s) => words(s).filter((w) => !["bambu", "lab", "bbl"].includes(w)).join("");

  // K-Wert aus der Notiz des Profils, zum Beispiel „K=0,021“ oder „K-Wert: 0.021“.
  function noteK(j) {
    const text = list(j.filament_notes).join("\n").replace(/\\[nr]/g, "\n");
    const m = /(?:^|[\s,;(])K(?:[-\s]?(?:Wert|Faktor|Factor|Value))?\s*[=:]?\s*(\d*[.,]\d+)(?![\d.,]*\d)/im.exec(text), k = m ? app.kValue(m[1]) : "";
    return Number(k) > 0 && Number(k) <= 2 ? k : "";
  }
  function valuesOf(profile, position, plate, old) {
    const j = profile.data, variants = list(j.filament_extruder_variant);
    let i = variants.indexOf(position ? "Bowden Standard" : "Direct Drive Standard");
    if (i < 0) i = Math.max(0, variants.indexOf("Direct Drive Standard"));
    const at = (k) => number(list(j[k])[i] ?? list(j[k])[0]);
    const out = {}, beds = {};
    // 0 heißt in Bambu Studio: Diese Platte ist für das Filament nicht vorgesehen.
    for (const [k, field] of Object.entries(PLATES)) {
      const raw = list(j[field])[i] ?? list(j[field])[0];
      if (raw !== undefined) beds["bett:" + k] = parseFloat(raw) === 0 ? "0" : number(raw);
    }
    // Eine auf der Karte gewählte Platte bleibt.
    const name = old.platte || app.plates[plate], bed = beds[app.plateKey(name)];
    out.duese = at("nozzle_temperature");
    if (bed && bed !== "0") { out.platte = name; out.bett = bed; }
    out.fluss = at("filament_max_volumetric_speed");
    out.flussverhaeltnis = at("filament_flow_ratio");
    // Ohne eingeschaltete Funktion steht hier nur ein Platzhalter.
    if (String(list(j.enable_pressure_advance)[0]) === "1") out.kWert = app.kValue(at("pressure_advance"));
    out.kWert = noteK(j) || out.kWert;
    Object.assign(out, beds);
    for (const k of Object.keys(out)) if (!out[k]) delete out[k];
    return out;
  }

  /* ---------- Zuordnen ---------- */
  function cards() {
    return [...document.querySelectorAll("#cards>article[id]")]
      .filter((c) => c.hasAttribute("data-local") || c.dataset.recordedStock === "true")
      .map((c) => ({ id: c.id, title: c.querySelector("h2").textContent, color: c.dataset.color || "", material: c.dataset.material || "" }))
      .map((c) => ({ ...c, label: c.title + " · " + c.color }))
      .sort((a, b) => a.label.localeCompare(b.label, "de"));
  }
  function guess(profile, all) {
    const w = words(profile.base), plus = w.includes("+"), matt = w.some((x) => /^matte?$/.test(x)), colors = colorsOf(profile.base);
    const material = plain(profile.type) + (plus ? "+" : "");
    const vendors = ["sunlu", "bambu"], vendor = vendors.find((v) => plain(profile.vendor + " " + profile.base).includes(v));
    const hits = all.filter((c) => {
      const t = words(c.title), other = vendors.find((v) => t.includes(v));
      return plain(c.material) === material && colors.size && equal(colorsOf(c.color), colors) &&
        t.some((x) => /^matte?$/.test(x)) === matt && !(vendor && other && vendor !== other);
    });
    return hits.length === 1 ? hits[0].id : hits.length ? "" : NEW;
  }
  // Aus „SUNLU PETG Rot Matte HF“ wird Name „SUNLU PETG Matt HF“ und Farbe „Rot“.
  function suggest(p) {
    const name = [], color = [];
    for (const w of p.base.replace(/\s+\+/g, "+").split(/\s+/)) {
      const k = COLORS[plain(w)] || plain(w);
      if (COLOR_WORDS.has(k)) color.push(GERMAN[k] || k[0].toUpperCase() + k.slice(1)); else name.push(/^matte$/i.test(w) ? "Matt" : w);
    }
    return { name: name.join(" ").replace(/^Bambu (?!Lab)/i, "Bambu Lab "), color: color.join(" "), rolls: "1" };
  }
  const typeOf = (p) => app.material(p.base, p.type + (words(p.base).includes("+") && !p.type.includes("+") ? "+" : ""));
  // Gleiches Filament, auch wenn die Wörter anders sortiert sind.
  const twin = (title, color, material) => [words(title).map((w) => (w === "matte" ? "matt" : w)).sort().join(" "), [...words(color)].sort().join(" "), plain(material)].join("|");
  const first = (base) => profiles.find((p) => p.base === base);
  // Wohin gehen die Werte? Eine vorhandene Karte, eine neue Karte oder nirgendwohin.
  function goal(base) {
    if (choice[base] !== NEW) return choice[base];
    const d = draft[base];
    if (!d.name.trim() || !d.color.trim()) return "";
    const key = twin(d.name, d.color, typeOf(first(base)));
    return cards().find((c) => twin(c.title, c.color, c.material) === key)?.id || NEW + ":" + key;
  }

  let profiles = [], choice = {}, printerChoice = {}, plate = "textured", draft = {};
  const NEW = "neu";
  function defaults() {
    const all = cards(), saved = read("studio-zuordnung", {}), printers = app.printers(true);
    choice = {}; printerChoice = {}; draft = {};
    // Die feste Bambu-Kennung zählt zuerst, dann die gemerkte Zuordnung. Der Name ist nur die letzte Hilfe.
    const byId = new Map(app.rolls().filter((r) => r.bambuId).map((r) => [r.bambuId, app.cardOf(r)])), there = (id) => all.some((c) => c.id === id);
    for (const p of profiles) {
      if (!(p.base in choice)) {
        const known = [byId.get(p.fid), saved["id:" + p.fid], saved[p.base]];
        choice[p.base] = known.find((id) => id && there(id)) ?? (known.includes("") ? "" : guess(p, all));
        draft[p.base] = suggest(p);
      }
      if (!(p.printer in printerChoice)) {
        const hit = printers.filter((x) => printerName(x.name) === printerName(p.printer)).sort((a, b) => a.archived - b.archived)[0];
        printerChoice[p.printer] = !hit ? NEW : hit.archived ? "" : hit.id;
      }
    }
  }
  function targets() {
    const out = new Map(), printers = app.printers();
    for (const p of [...profiles].sort((a, b) => a.time - b.time)) {
      const card = goal(p.base), pid = printerChoice[p.printer];
      if (!card || !pid) continue;
      const printer = pid === NEW ? { id: NEW + p.printer, name: p.printer, fresh: true } : printers.find((x) => x.id === pid);
      if (!printer) continue;
      const nozzles = printer.fresh ? [{ id: "0", position: 0, diameter: "0,4" }] : app.nozzles(printer);
      for (const n of nozzles) {
        if (Number(String(n.diameter || "0,4").replace(",", ".")) !== p.diameter) continue;
        const old = printer.fresh || card.startsWith(NEW + ":") ? {} : app.profile(card, printer.id, n.id), next = valuesOf(p, n.position, plate, old);
        const changes = Object.keys(LABELS).filter((k) => next[k] && next[k] !== (old[k] ?? ""));
        if (Object.keys(next).some((k) => k.startsWith("bett:") && next[k] !== old[k])) changes.push("betten");
        out.set([card, printer.id, n.id].join("|"), { base: p.base, card, printer, nozzle: n, old, next, changes });
      }
    }
    return [...out.values()];
  }

  /* ---------- Anzeige ---------- */
  const status = $("studio-status"), result = $("studio-result");
  function select(label, options, value, onchange) {
    const l = el("label", label), s = el("select");
    for (const [v, t] of options) s.add(new Option(t, v));
    s.value = value; s.onchange = () => { onchange(s.value); render(); };
    l.append(s); return l;
  }
  function render() {
    result.replaceChildren();
    if (!profiles.length) return;
    const all = cards(), found = targets(), head = el("div", "", "work-panel fields");
    head.append(select("Druckplatte, falls auf der Karte noch keine gewählt ist", Object.entries(app.plates), plate, (v) => { plate = v; localStorage.setItem("studio-platte", v); }));
    for (const name of Object.keys(printerChoice).sort())
      head.append(select("Drucker „" + name + "“", [["", "Nicht übernehmen"], ...app.printers().map((p) => [p.id, p.name]), [NEW, "Neu anlegen"]], printerChoice[name], (v) => { printerChoice[name] = v; }));
    result.append(head);
    const rank = (b) => (choice[b] === NEW ? 0 : choice[b] ? 1 : 2);
    const groups = Object.keys(choice).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, "de"));
    for (const base of groups) {
      const box = el("article", "", "studio-row");
      box.append(el("strong", base), select("Filamentkarte", [["", "Nicht übernehmen"], [NEW, "Neues Filament anlegen"], ...all.map((c) => [c.id, c.label])], choice[base], (v) => { choice[base] = v; }));
      const to = goal(base), rows = found.filter((t) => t.base === base);
      if (choice[base] === NEW) {
        const fields = el("div", "", "fields"), d = draft[base];
        for (const [k, label, type] of [["name", "Filamentname", "text"], ["color", "Farbe", "text"], ["rolls", "Rollen im Bestand", "number"]]) {
          const l = el("label", label), i = el("input"); i.type = type; i.value = d[k]; i.dataset.field = k;
          if (type === "number") { i.min = 0; i.max = 20; i.step = 1; } else i.maxLength = k === "name" ? 100 : 60;
          i.onchange = () => { d[k] = i.value; render(); }; l.append(i); fields.append(l);
        }
        const same = Object.keys(choice).filter((b) => b !== base && goal(b) === to), card = all.find((c) => c.id === to);
        box.append(el("p", !to ? "Trage Name und Farbe ein." : card ? "Gibt es schon als „" + card.label + "“. Die Werte kommen auf diese Karte." : same.length ? "Wird mit „" + same.join("“, „") + "“ zu einem neuen Filament zusammengefasst." : "Neu: wird in der Bibliothek angelegt.", "studio-new"), fields);
      }
      for (const t of rows) {
        const p = el("p", "", "studio-values");
        p.append(el("b", t.printer.name + " · " + (t.printer.fresh ? "0,4 mm" : app.nozzleLabel(t.printer, t.nozzle))));
        const text = t.changes.map((k) => k === "betten" ? "Betttemperaturen aller Platten" : LABELS[k][0] + " " + (t.old[k] ? t.old[k] + " → " : "") + t.next[k] + LABELS[k][1]).join(" · ");
        p.append(el("span", text || "Schon aktuell"));
        box.append(p);
      }
      if (to && !rows.length) box.append(el("p", found.some((t) => t.card === to) ? "Für dieses Filament gibt es ein neueres Profil. Dessen Werte gelten." : "Für die gewählten Drucker und Düsen gibt es hier kein Profil.", "action-note"));
      result.append(box);
    }
    const open = found.filter((t) => t.changes.length), fresh = new Set(groups.map(goal).filter((g) => g.startsWith(NEW + ":"))), cardsHit = new Set([...open.map((t) => t.card), ...fresh]).size;
    const go = el("button", cardsHit ? cardsHit + (cardsHit === 1 ? " Filament" : " Filamente") + " übernehmen" + (fresh.size ? ", davon " + fresh.size + " neu" : "") : "Alles ist schon aktuell", "action-primary");
    go.type = "button"; go.id = "studio-save"; go.disabled = !cardsHit; go.onclick = () => save(open, cardsHit);
    result.append(go);
  }
  function save(open, count) {
    const writes = [], ids = {}, own = app.printers(true).filter((p) => p.id !== "x2d").map(({ id, name, diameters }) => ({ id, name, diameters }));
    for (const t of open) if (t.printer.fresh && !ids[t.printer.id]) {
      ids[t.printer.id] = crypto.randomUUID();
      own.push({ id: ids[t.printer.id], name: t.printer.name, diameters: ["0,4"] });
    }
    if (Object.keys(ids).length) writes.push(["filament-drucker", JSON.stringify(own)]);
    // Neue Karten anlegen und bei eigenen Karten die Bambu-Kennung merken.
    const made = {}, rolls = app.rolls(), before = JSON.stringify(rolls), links = {};
    for (const base of Object.keys(choice)) {
      const p = first(base), to = goal(base);
      if (to.startsWith(NEW + ":") && !made[to]) {
        const d = draft[base], id = crypto.randomUUID(), shade = String(list(p.data.default_filament_colour)[0] || "");
        made[to] = "eigene-rolle-" + id;
        rolls.push({ id, material: d.name.trim(), farbe: d.color.trim(), materialart: typeOf(p), hersteller: p.vendor, farbton: /^#[0-9a-f]{6}$/i.test(shade) ? shade : "", ...(p.fid && { bambuId: p.fid }) });
        const count = Math.min(20, Math.max(0, Math.floor(Number(d.rolls)) || 0));
        if (count) writes.push(["filament-bestand:" + made[to], JSON.stringify(Array.from({ length: count }, () => ({ id: crypto.randomUUID(), weight: "", packaging: "unknown" })))]);
      }
      const card = made[to] || to, own = card && rolls.find((r) => app.cardOf(r) === card);
      if (own && p.fid && !own.bambuId) own.bambuId = p.fid;
      links[base] = card; if (p.fid) links["id:" + p.fid] = card;
    }
    if (JSON.stringify(rolls) !== before) writes.push([app.rollsKey, JSON.stringify(rolls)]);
    for (const t of open) writes.push([app.key(made[t.card] || t.card, ids[t.printer.id] || t.printer.id, t.nozzle.id), JSON.stringify({ ...t.old, ...t.next })]);
    if (!app.save(writes)) { status.textContent = "Die Werte konnten nicht gespeichert werden. Es wurde nichts geändert."; return; }
    localStorage.setItem("studio-zuordnung", JSON.stringify({ ...read("studio-zuordnung", {}), ...links }));
    sessionStorage.setItem("studio-fertig", "Fertig. " + count + (count === 1 ? " Filament ist" : " Filamente sind") + " übernommen" + (Object.keys(made).length ? ", davon " + Object.keys(made).length + " neu angelegt" : "") + ". Die Werte kommen über den Abgleich auch auf deine anderen Geräte.");
    location.reload();
  }

  async function load(files) {
    const json = [...files].filter((f) => /\.json$/i.test(f.name) && (!f.webkitRelativePath || /(^|\/)filament\//.test(f.webkitRelativePath)));
    status.textContent = "Profile werden gelesen …";
    const seen = await Promise.all(json.map(async (f) => parse(await f.text(), f.lastModified)));
    profiles = seen.filter(Boolean);
    status.textContent = profiles.length
      ? profiles.length + " Profile gefunden. Prüfe die Zuordnung. Gespeichert wird erst, wenn du unten bestätigst."
      : "Hier liegen keine eigenen Filamentprofile. Wähle den Ordner „user“ von Bambu Studio.";
    defaults(); render();
  }
  if (PLATES[localStorage.getItem("studio-platte")]) plate = localStorage.getItem("studio-platte");
  $("studio-folder").onchange = $("studio-files").onchange = (e) => { load(e.target.files); };
  $("studio-pick").onclick = () => { $("studio-folder").value = ""; $("studio-folder").click(); };
  $("studio-pick-files").onclick = () => { $("studio-files").value = ""; $("studio-files").click(); };
  $("studio-copy").onclick = async () => {
    try { await navigator.clipboard.writeText($("studio-path").textContent); status.textContent = "Pfad kopiert."; }
    catch { status.textContent = "Kopieren ging nicht. Markiere den Pfad und kopiere ihn von Hand."; }
  };
  const phone = /iPhone|iPad|Android/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));
  $("studio-mac").hidden = phone; $("studio-phone").hidden = !phone;
  const done = sessionStorage.getItem("studio-fertig");
  if (done) { status.textContent = done; sessionStorage.removeItem("studio-fertig"); }

  /* ---------- Filament entfernen ---------- */
  const remove = $("filament-remove");
  remove.onclick = () => {
    const id = app.editing(), card = id && document.getElementById(id);
    if (!card) return;
    const note = $("filament-remove-status"), label = card.querySelector("h2").textContent + " · " + card.dataset.color;
    if (app.inProject(id)) { note.textContent = "Dieses Filament ist in einem offenen Projekt eingeplant. Schließe zuerst das Projekt ab."; return; }
    if (!confirm(label + " entfernen?\n\nRollen, Druckwerte und Trocknungen dieses Filaments werden auf allen deinen Geräten gelöscht. Das lässt sich nur mit einer Datensicherung rückgängig machen.")) return;
    if (!app.removeCard(id)) { note.textContent = "Das Filament konnte nicht entfernt werden."; return; }
    location.hash = "filament-bestand"; location.reload();
  };

  function view() {
    page.hidden = location.hash !== "#studio-import";
    $("filament-remove-box").hidden = !app.editing();
    if (!app.editing()) $("filament-remove-status").textContent = "";
  }
  document.addEventListener("filament-view", view);
  view();
})();
