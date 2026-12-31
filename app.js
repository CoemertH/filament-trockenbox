// Anzeige der Filamentbibliothek. Jede Seite hat eine Aufgabe, die Adresse nach # bestimmt die Seite.
(() => {
  "use strict";
  const D = window.Daten, view = document.getElementById("view"), title = document.getElementById("title"), back = document.getElementById("back"), plus = document.getElementById("plus"), helpLink = document.getElementById("help"), gear = document.getElementById("gear"), sync = document.getElementById("ams-sync"); sync.remove(); sync.hidden = false; sync.append(Object.assign(document.createElement("span"), { textContent: "Aktualisieren" }), document.createElement("i"));
  const phone = /iPhone|iPad|Android/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));

  /* ---------- Bausteine ---------- */
  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props ?? {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else if (k === "class") e.className = v;
      else if (k in e && !["list", "form", "type"].includes(k)) e[k] = v;
      else e.setAttribute(k, v === true ? "" : v);
    }
    e.append(...kids.flat(3).filter((x) => x !== null && x !== undefined && x !== false && x !== ""));
    return e;
  }
  // Wechselt sofort die Seite, damit eine Meldung danach nicht vom Seitenwechsel geschlossen wird.
  const go = (hash, replace) => { if (location.hash === "#" + hash) return render(); history[replace ? "replaceState" : "pushState"](null, "", "#" + hash); window.dispatchEvent(new Event("hashchange")); };
  const enc = encodeURIComponent, de = (d) => d.split("-").reverse().join(".");
  // Das Rollenbild füllt sich wie in Bambu Studio: im Uhrzeigersinn ab oben, genau nach Prozent. „leer“ zeigt das Karomuster.
  const spool = (hex, fill) => h("span", { class: "spool" + (hex ? "" : " spool-open") + (fill === "leer" ? " spool-leer" : ""), style: [hex && "--c:" + hex, fill !== "" && !isNaN(fill) && "--p:" + Math.round(fill), fill !== "" && fill < 100 && "--e:var(--flange)"].filter(Boolean).join(";"), "aria-hidden": "true" });
  const cardLevel = (c) => { if (!c.rolls.length) return "leer"; const l = c.rolls.map((r) => D.percent(r)).filter((p) => p !== null); return l.length ? String(Math.max(...l)) : ""; };
  // Die Marke steht immer dabei. Fehlt sie, wird nicht geraten.
  const brandOf = (c) => c.vendor || "Marke fehlt";
  const spot = (r, key, map = D.slotMap()) => D.placeName(r.locationId) + (map.has(key) ? " · " + slotName(r.locationId, map.get(key)) : "");
  const cardSpot = (c, map) => { if (!c.rolls.length) return ""; const one = c.rolls.every((r) => r.locationId === c.rolls[0].locationId), nr = c.rolls.map((r) => map.get(c.id + "|" + r.id)); return one && nr.every(Boolean) ? D.placeCode(c.rolls[0].locationId) ? nr.sort((a, b) => a - b).map((n) => D.slotCode(c.rolls[0].locationId, n)).join(", ") : D.placeName(c.rolls[0].locationId).replace(/^Bambu Lab /, "") + " " + nr.sort((a, b) => a - b).map((n) => D.slotName(c.rolls[0].locationId, n).replace(/^Platz /, "")).join(", ") : rollCount(c.rolls.length); };
  const group = (head, ...rows) => h("section", {}, head && h("h2", {}, head), h("div", { class: "list" }, ...rows));
  // Eine Zeile sieht überall gleich aus: Farbe, Name, Zusatz, rechts Wert und Zustand.
  // Rollensymbol eines Filaments. Direkt rechts daneben steht immer die Kalibrierungsampel (Leons Wunsch, überall gleich).
  const reel = (c, level) => h("span", { class: "reel" }, spool(c.hex, level), calDot(c));
  function row({ card, hex, level, name, sub, value, state, tone, href, onclick, link, danger }) {
    const inner = [card ? reel(card, level) : hex !== undefined && spool(hex, level), h("span", { class: "row-main" }, h("strong", {}, name), sub && h("small", {}, sub)),
      (value || state) && h("span", { class: "row-side" }, value && h("span", {}, value), state && h("em", { class: tone ?? "" }, state))];
    const cls = "row" + (link ? " row-link" : "") + (danger ? " row-danger" : "") + (href ? " row-go" : "");
    return href ? h("a", { class: cls, href: "#" + href }, inner) : onclick ? h("button", { class: cls, type: "button", onclick }, inner) : h("div", { class: cls }, inner);
  }
  const button = (text, onclick, cls = "") => h("button", { type: "button", class: ("button " + cls).trim(), onclick }, text);
  // Gibt es zwei Wege, ist der empfohlene überall diese grüne Karte.
  const best = (name, sub, href) => h("a", { class: "weg", href: "#" + href }, h("span", { class: "row-main" }, h("em", {}, "Empfohlen"), h("strong", {}, name), h("small", {}, sub)));
  const field = (label, input, hint) => h("label", { class: "field" }, h("span", {}, label), input, hint && h("small", {}, hint));
  const input = (props) => h("input", { type: "text", autocomplete: "off", ...props });
  function select(options, value, onchange) {
    const s = h("select", { onchange: () => onchange?.(s.value) }, options.map(([v, t]) => h("option", { value: v }, t)));
    s.value = value; if (s.selectedIndex < 0) s.selectedIndex = 0;
    return s;
  }
  function segment(options, value, onpick, label) {
    const box = h("div", { class: "segment", role: "group", "aria-label": label });
    const paint = (v) => { for (const b of box.children) b.setAttribute("aria-pressed", String(b.dataset.value === v)); };
    for (const [v, t] of options) box.append(h("button", { type: "button", "data-value": v, onclick: () => { paint(v); onpick(v); } }, t));
    paint(value);
    return box;
  }
  // Wie segment, aber mehrere dürfen gewählt sein. Mindestens eine bleibt.
  function multi(options, picked, onpick, label) {
    const set = new Set(picked), box = h("div", { class: "segment multi", role: "group", "aria-label": label });
    for (const v of options) { const b = h("button", { type: "button", "data-value": v, "aria-pressed": String(set.has(v)), onclick: () => { if (set.has(v) && set.size === 1) return toast("Mindestens eine Größe bleibt gewählt."); set.has(v) ? set.delete(v) : set.add(v); b.setAttribute("aria-pressed", String(set.has(v))); onpick(options.filter((x) => set.has(x))); } }, v); box.append(b); }
    return box;
  }
  // Kleines Zeichen aus festen Linien, nie aus Eingaben.
  const icon = (d) => { const e = h("span", { class: "icon", "aria-hidden": "true" }); e.innerHTML = '<svg viewBox="0 0 24 24"><path d="' + d + '"/></svg>'; return e; };
  const note = (...t) => h("p", { class: "note" }, ...t);
  let regs = null; const extra = document.getElementById("kopf-zusatz");
  // Ein Ordner: seine Reiter und welcher davon offen ist. id sagt, zu welchem Gegenstand sie gehören.
  const folder = (id, on, list) => { regs = { id, on, list: list.filter(Boolean) }; };
  const tileIcon = (sign) => { const e = h("span", { class: "kachel", "aria-hidden": "true" }); e.innerHTML = '<svg viewBox="0 0 24 24">' + SIGN[sign] + "</svg>"; return e; };
  /* Das weiße Blatt: links das große Bild, rechts Text und Werte, unten rechts immer der wichtigste Knopf. */
  const mitte = (pic, ...kids) => h("div", { class: "mitte" }, h("div", { class: "gross" }, pic), h("div", { class: "daneben" }, ...kids));
  const unten = (main, ...rest) => h("div", { class: "unten" }, h("div", { class: "unten-links" }, ...rest), main);

  /* Kästen mit Rollen, überall gleich. items: fertige Felder oder { card, ... } für tileOf. */
  function tileOf({ card, level, name, lines = [], state, tone, href, onclick, key }) {
    const kids = [reel(card, level ?? cardLevel(card)), h("strong", {}, name ?? card.color), lines.filter(Boolean).map((x) => h("small", {}, x)), state && h("em", { class: tone ?? "" }, state)], props = { class: "slot", title: D.label(card), "aria-label": [D.label(card), ...lines, state].filter((x) => typeof x === "string" && x).join(", "), ...(key ? { "data-key": key, draggable: "false" } : {}) };
    return href ? h("a", { ...props, href: "#" + href }, kids) : h("button", { ...props, type: "button", onclick }, kids);
  }
  function kiste(name, items, { href, side, empty, min = 2 } = {}) {
    const n = Math.max(min, Math.min(items.length, 12));
    return h("section", { class: "list kiste", style: "--n:" + n }, h("div", { class: "row place-head" }, href ? h("a", { class: "box-name", href: "#" + href }, name) : h("h2", { class: "box-name" }, name), side && h("small", { class: "neben" }, side)),
      items.length ? h("div", { class: "felder" }, items.map((x) => (x instanceof Node ? x : tileOf(x)))) : h("p", { class: "leer" }, empty ?? "Leer"));
  }
  const kisten = (...list) => h("div", { class: "kisten" }, ...list);
  const newBox = (text, onclick) => h("button", { type: "button", class: "neu-kasten", onclick }, "+ " + text);
  const work = (text, onclick, cls = "") => h("button", { type: "button", class: cls, onclick }, text);

  let toastTimer;
  function toast(text, undo) {
    const t = document.getElementById("toast");
    t.replaceChildren(h("span", {}, text), undo ? h("button", { type: "button", onclick: () => { t.hidden = true; undo(); } }, "Rückgängig") : "");
    t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, undo ? 9000 : 4000);
  }
  // Meldung mit Auswahl. Liefert den gewählten Wert oder "" beim Schließen.
  function ask(head, text, options, danger) {
    return new Promise((done) => {
      const d = h("dialog", { class: "sheet", "aria-label": head });
      const close = (v) => { d.close(); d.remove(); done(v); };
      d.append(h("h2", { class: danger ? "deep" : "" }, head), ...[].concat(text).map((t) => (typeof t === "string" ? h("p", {}, t) : t)),
        ...options.map(([v, t, cls]) => button(t, () => close(v), cls ?? "soft")));
      d.addEventListener("cancel", (e) => { e.preventDefault(); close(""); });
      d.addEventListener("click", (e) => { if (e.target === d) close(""); });
      document.body.append(d); d.showModal(); d.scrollTop = 0; // Lange Fenster beginnen oben, nicht beim Knopf.
    });
  }
  const failed = () => toast(D.broken() ? "Gespeicherte Daten sind beschädigt. Spiele eine Sicherung ein. Es wurde nichts geändert." : "Speichern ging nicht. Es wurde nichts geändert.");
  const write = (list) => D.save(list) || (failed(), false);

  /* ---------- Platz in den Lagerorten ---------- */
  // add: Map Lagerort → Anzahl neuer Rollen. Liefert "ok", "zurück", "umlagern:<Ort>" oder "nach:<Ort>".
  async function room(add, oneTarget) {
    const rolls = D.allRolls();
    for (const [id, n] of add) {
      const left = D.free(id, rolls);
      if (!id || left === null || n <= 0 || left - n >= 0) continue;
      const others = shelfPlaces().filter((p) => p.id !== id).map((p) => ({ ...p, left: D.free(p.id, rolls) })).filter((p) => p.left !== null && p.left >= n).sort((a, b) => b.left - a.left);
      const best = others[0], name = D.placeName(id);
      const answer = await ask("Kein Platz mehr", [(left <= 0 ? "In „" + name + "“ ist kein Platz frei." : "In „" + name + "“ " + (left === 1 ? "ist nur noch 1 Platz" : "sind nur noch " + left + " Plätze") + " frei, du brauchst " + n + ".") +
        (best ? " In „" + best.name + "“: " + D.freeText(best.left) + "." : "")],
      [...(best && oneTarget ? [["nach:" + best.id, "In „" + best.name + "“ legen", ""]] : []), ["zurück", "Anderen Lagerort wählen"], ["umlagern:" + id, "Erst Rollen umlagern"], ["ok", "Trotzdem speichern", "plain deep"]], true);
      if (answer !== "ok") return answer || "zurück";
    }
    return "ok";
  }
  // Nach jeder Änderung an einem überfüllten Ort kommt die Meldung wieder, bis der Platz reicht.
  async function remind(ids) {
    for (const id of new Set(ids)) {
      const left = id ? D.free(id) : null;
      if (left === null || left >= 0) continue;
      const a = await ask("„" + D.placeName(id) + "“ ist überfüllt", (left === -1 ? "Eine Rolle ist" : -left + " Rollen sind") + " zu viel. Lagere bitte um, bis der Platz reicht.", [["um", "Rollen umlagern", ""], ["", "Später"]], true);
      if (a === "um") return go("umlagern/" + enc(id));
    }
  }
  // Lagerorte im eigentlichen Sinn. Ein Drucker nimmt Rollen nur vorübergehend auf.
  const shelfPlaces = () => D.places().filter((p) => !p.drucker);
  const placeOptions = (none = "Ohne Lagerplatz", printers = true) => { const r = D.allRolls(); return [["", none], ...[...shelfPlaces(), ...(printers ? D.places().filter((p) => p.drucker) : [])].map((p) => { const f = D.free(p.id, r); return [p.id, (p.drucker ? "Drucker: " : "") + p.name + (f === null || (p.drucker && !D.slotCount(p.id)) ? "" : " (" + D.freeText(f) + ")")]; })]; };
  const NEWPLACE = "neu:ort";
  const defaultPlace = () => { const p = shelfPlaces(); if (p.length < 2) return p[0]?.id ?? ""; const r = D.allRolls(); return p.map((x) => [x.id, D.free(x.id, r) ?? -1]).sort((a, b) => b[1] - a[1])[0][0]; };

  /* ---------- Bestand ---------- */
  const rollCount = (n) => n + (n === 1 ? " Rolle" : " Rollen");
  function badge(c) {
    if (!c.rolls.length) return D.buy(c.id) ? ["Nachkaufen", "warn"] : !c.all.length ? ["Rolle fehlt", "warn"] : ["", ""];
    const s = D.state(c);
    if (s === "profil") return ["Profil fehlt", "warn"];
    if (s === "teil") return ["Teilweise kalibriert", "warn"];
    if (s === "kalibrieren") return ["Kalibrierung offen", "warn"];
    if (c.rolls.every((r) => D.level(r) === "20")) return ["Fast leer", "warn"];
    return ["Druckbereit", "good"];
  }
  // Rollen ohne Restmenge fallen überall auf, bis sie angegeben ist.
  const openAmounts = () => D.allRolls().filter((x) => !D.level(x.roll)), OPEN = "Menge offen", openTag = () => h("span", { class: "amount" }, OPEN);
  function pageAmounts() {
    head("Mengen eintragen");
    const all = D.allRolls(), open = all.filter((x) => !D.level(x.roll)), done = all.filter((x) => D.level(x.roll)), map = D.slotMap();
    if (!all.length) return note("Noch keine Rolle im Bestand.");
    const tile = (x, missing) => ({ card: x.card, level: D.fill(x.roll), lines: [brandOf(x.card), x.card.name], state: missing ? spot(x.roll, x.key, map) || "Ohne Lagerplatz" : D.restText(x.roll), onclick: () => changeAmount(x.card, x.roll) });
    return [note(open.length ? "Tippe auf eine Rolle und gib an, wie viel noch drauf ist. Geschätzt reicht." : "Bei allen Rollen ist die Restmenge angegeben."),
      kisten(open.length > 0 && kiste("Menge fehlt", open.map((x) => tile(x, true))), done.length > 0 && kiste("Eingetragen", done.map((x) => tile(x))))];
  }
  // Belegung oben im Bestand: grün, solange alles passt, sonst rot.
  function capacityLine() {
    const { rolls, slots } = D.capacity(); if (!rolls && !slots) return null;
    if (slots === null) return h("p", { class: "capacity" }, rollCount(rolls));
    const over = rolls > slots;
    return h("p", { class: "capacity " + (over ? "over" : "fits") }, h("b", {}, rolls + " von " + slots), " Lagerplätzen", over && " · " + (rolls - slots) + " zu viel");
  }
  // Filamente ohne Rolle: noch nie eine gehabt, leer geworden oder von Leon ausgeblendet.
  const gone = (c) => ({ card: c, lines: [brandOf(c), c.name], state: badge(c)[0], tone: badge(c)[1], href: "filament/" + enc(c.id), ...(c.all.length ? { key: "leer:" + c.id } : {}) });
  function withoutRolls(list) {
    const never = list.filter((c) => !c.hidden && !c.all.length), empty = list.filter((c) => !c.hidden && c.all.length); if (!never.length && !empty.length) return null;
    return kisten(never.length > 0 && kiste("Noch keine Rolle", [...never.map(gone), h("button", { type: "button", class: "slot slot-neu", onclick: () => firstRolls(never) }, h("span", { class: "spool", "aria-hidden": "true" }), h("strong", {}, never.length === 1 ? "Rolle dafür anlegen" : "Für alle eine Rolle anlegen"))]), empty.length > 0 && kiste("Leer", empty.map(gone)));
  }
  const hiddenCards = () => D.cards().filter((c) => !c.rolls.length && c.hidden);
  function pageHidden() {
    head("Ausgeblendete"); const list = hiddenCards();
    return list.length ? [note("Öffne ein Filament, um es wieder anzuzeigen."), kisten(kiste("Ausgeblendet", list.map(gone)))] : note("Kein Filament ist ausgeblendet.");
  }
  // Je eine Rolle mit offener Menge und ohne Lagerort. Beides gibt die Person danach selbst an.
  function firstRolls(list) {
    const before = list.map((c) => [D.STOCK + c.id, D.stock(c.id)]);
    if (write(list.map((c) => [D.STOCK + c.id, [...D.stock(c.id), openRoll("")]]))) { render(); toast(rollCount(list.length) + " angelegt. Gib noch Menge und Lagerort an.", () => { if (write(before)) render(); }); }
  }
  const openRoll = (place) => { const { rest, ...x } = D.newRoll(place); return x; };
  const cardRow = (c, map) => { const [state, tone] = badge(c); return row({ card: c, level: cardLevel(c), name: c.name, sub: [[brandOf(c), c.color].filter(Boolean).join(" · "), c.rolls.some((x) => !D.level(x)) && openTag()], value: cardSpot(c, map), state, tone, href: "filament/" + enc(c.id) }); };
  let foot = null, stockView = "bestand", filter = "", only = "", maker = "";
  /* Mitteilungen: Was noch offen ist. tab sagt, an welchem Reiter die rote Zahl steht. Am iPhone stehen sie auf dessen Seite. */
  function notices() {
    if (document.documentElement.dataset.gate !== undefined || !D.cards().length) return [];
    const all = shelfPlaces(), open = all.filter((p) => p.platz === undefined), bare = all.filter((p) => !D.placeCode(p.id)), names = (l) => l.map((p) => p.name).join(", "), n = openAmounts().length, place = "einstellungen/lagerorte", printers = D.places().filter(canSync);
    return [...K.open().map((x) => ({ id: "kal:" + x.id, tab: 2, name: "Kalibrierung fortsetzen", sub: x.sub, href: x.href })),
      !all.length ? { id: "ort", tab: 4, name: "Lagerort einrichten", sub: "Dann weißt du immer, wo eine Rolle liegt", href: place } : open.length ? { id: "platz", tab: 4, name: "Wie viele Rollen passen hinein?", sub: names(open), href: place } : bare.length && { id: "kuerzel", tab: 4, name: "Kürzel vergeben", sub: names(bare) + ": steht dann auf den Etiketten", href: place },
      n > 0 && { id: "menge", tab: 4, name: "Restmenge fehlt bei " + rollCount(n), sub: "Jetzt angeben", href: "mengen" },
      // Solange das Hilfsprogramm fehlt, erinnert die App daran (Leons Wunsch).
      !phone && printers.length > 0 && !printers.some((p) => D.meta(p.drucker).amsId) && { id: "hilfsprogramm", tab: 4, name: "Hilfsprogramm einrichten", sub: "Dann siehst du von allein, welche Rolle wo liegt und wie viel noch drauf ist", href: amsSetup }].filter(Boolean);
  }
  function news(tab) { const l = FRAME.side() ? [] : notices().filter((n) => n.tab === tab); if (!l.length) return null; const g = group("", l.map((n) => row(n))); g.classList.add("mitteilung"); return g; }
  function pageStock() {
    head("Bestand");
    const all = D.cards(), map = D.slotMap();
    if (!all.length) return pageWelcome();
    const results = h("div"), chips = h("div", { class: "chips", role: "group", "aria-label": "Filter" });
    const counts = new Map();
    for (const c of all) { const [s] = badge(c); if (s) counts.set(s, (counts.get(s) ?? 0) + 1); }
    if (filter && !counts.has(filter)) filter = "";
    function draw() {
      const hits = all.filter((c) => (!filter || badge(c)[0] === filter) && (!only || c.material === only) && (!maker || (c.vendor || "-") === maker));
      const have = hits.filter((c) => c.rolls.length), none = hits.filter((c) => !c.rolls.length);
      results.replaceChildren(...[have.length > 0 && kisten([...new Set(have.map((c) => c.material))].sort((a, b) => a.localeCompare(b, "de")).map((m) => kiste(m, have.filter((c) => c.material === m).map((c) => { const [state, tone] = badge(c); return { card: c, lines: [brandOf(c), c.name, cardSpot(c, map), c.rolls.some((x) => !D.level(x)) && openTag()], state, tone, href: "filament/" + enc(c.id) }; })))), withoutRolls(none), !hits.length && note("Nichts gefunden.")].filter(Boolean));
      for (const b of chips.children) b.setAttribute("aria-pressed", String(b.dataset.value === filter));
    }
    if (counts.size > 1) chips.append(...["", ...counts.keys()].map((s) => h("button", { type: "button", "data-value": s, onclick: () => { filter = s; draw(); } }, s || "Alle")));
    const kinds = [...new Set(all.map((c) => c.material))].sort((a, b) => a.localeCompare(b, "de"));
    if (!kinds.includes(only)) only = "";
    const kind = select([["", "Alle Materialien"], ...kinds.map((m) => [m, m])], only, (v) => { only = v; draw(); });
    kind.setAttribute("aria-label", "Nach Material filtern"); kind.className = "search";
    const vendors = [...new Set(all.map((c) => c.vendor || "-"))].sort((a, b) => (a === "-") - (b === "-") || a.localeCompare(b, "de", { sensitivity: "base" }));
    if (!vendors.includes(maker)) maker = "";
    const by = select([["", "Alle Hersteller"], ...vendors.map((v) => [v, v === "-" ? "Ohne Hersteller" : v])], maker, (v) => { maker = v; draw(); });
    by.setAttribute("aria-label", "Nach Hersteller filtern"); by.className = "search";
    draw(); foot = () => [h("div", { class: "under" }, capacityLine())];
    return [(kinds.length > 1 || vendors.length > 1) && h("div", { class: "find" }, vendors.length > 1 && by, kinds.length > 1 && kind), chips.children.length ? chips : null, results];
  }
  /* ---------- Einrichtung: erst Lagerort, dann Drucker, dann Filament ---------- */
  let morePlaces = false, noPrinter = false;
  const room2 = (p) => (p.platz ? p.platz + (p.platz === "1" ? " Platz" : " Plätze") : "Keine Grenze");
  function pageWelcome() {
    const places = shelfPlaces(), printers = D.printers(), helped = !!localStorage.getItem(HELP_READ) || Number(localStorage.getItem(HELPER_SEEN)) > 0 || places.length > 0;
    const step = !helped ? 1 : !areaName() || !places.length || morePlaces ? 2 : !printers.length && !noPrinter ? 3 : 4;
    head(["", "Lass die App für dich arbeiten", "Wo lagerst du?", "Womit druckst du?", "Dein erstes Filament"][step]);
    const bar = h("div", { class: "steps", role: "img", "aria-label": "Schritt " + step + " von 4" }, [1, 2, 3, 4].map((n) => h("span", { class: n <= step ? "on" : "" }))), line = h("p", { class: "note" }, "Schritt " + step + " von 4");
    if (step === 1) {
      const read = () => { try { localStorage.setItem(HELP_READ, "1"); } catch { morePlaces = true; } };
      if (phone) return [bar, line, h("p", { class: "lead" }, HELPER_WHY), note("Das Hilfsprogramm läuft auf einem Mac oder PC. Öffne die App später dort und wähle in den Einstellungen „AMS einrichten“. Das Ergebnis siehst du danach auch hier."), button("Weiter", () => { read(); render(); })];
      return [bar, line, h("p", { class: "lead" }, HELPER_WHY), helperAsks(), note(HELPER_SAFE),
        button("Jetzt einrichten", () => { read(); setup = null; go(amsSetup); }), button("Später einrichten", () => { read(); render(); toast("Du findest es später in den Einstellungen unter „AMS“."); }, "plain")];
    }
    if (step === 2 && !areaName()) {
      const name = input({ required: true, maxLength: 40, placeholder: "z. B. Zuhause, Werkstatt oder Lager" });
      return [bar, line, h("form", { class: "card", onsubmit: (e) => { e.preventDefault(); const t = name.value.trim(); if (!t) return name.focus(); if (write([D.metaWrite("__setup", { flaeche: t })])) render(); } }, field("Wie heißt der Ort, an dem alles steht?", name, "Steht später über deinen Druckern und Lagerorten"), h("button", { class: "button" }, "Weiter"))];
    }
    if (step === 2) return [bar, line, note("Zum Beispiel ein Schrank. Mit der Zahl der Plätze bekommt jeder Platz eine Nummer, und du siehst, wann er voll ist."), placeForm(null, () => { morePlaces = false; render(); }), morePlaces && button("Weiter ohne weiteren Lagerort", () => { morePlaces = false; render(); }, "plain")];
    const done = group("Schon eingerichtet", places.map((p) => row({ name: p.name, sub: "Lagerort · " + D.placeCode(p.id), value: room2(p) })), printers.map((p) => row({ name: p.name, sub: "Drucker · " + nozzleSum(p), value: D.slotCount(printerPlace(p.id)?.id) ? room2(printerPlace(p.id)) : "" })),
      step === 3 && row({ name: "Weiteren Lagerort anlegen", link: true, onclick: () => { morePlaces = true; render(); } }));
    if (step === 3) return [bar, line, printerForm(render), button("Später einrichten", () => { noPrinter = true; render(); }, "plain"), done];
    return [bar, line, note("Alles bereit. Lege jetzt dein erstes Filament an."), best("In Bambu Studio anlegen", "Du tippst alles nur einmal. Die App übernimmt Name und Druckwerte." + (phone ? " Geht am Mac oder PC." : ""), "kalibrieren/studio/neu"),
      h("h2", {}, "Oder von Hand anlegen"), button("Hier in der App anlegen", () => go("anlegen"), "soft"),
      !phone && group("", row({ name: "Schon in Bambu Studio angelegt?", sub: "Direkt übernehmen", href: "einstellungen/import" })), done];
  }
  /* Was das Hilfsprogramm bringt und welche Fragen kommen. Steht beim ersten Einrichten und vor „AMS einrichten“ (Leons Wunsch). */
  const HELP_READ = D.P + "hilfsprogramm-gelesen";
  const HELPER_WHY = "Für den vollen Umfang brauchst du das Hilfsprogramm. Es zeigt dir von allein, welche Rolle in welchem Fach liegt und wie viel noch drauf ist. Ohne das Hilfsprogramm trägst du alles von Hand ein.";
  const helperAsks = () => group("Diese Fragen kommen gleich", row({ name: "Browser: Zugriff auf Geräte im lokalen Netzwerk?", sub: "Klicke auf „Zulassen“. Sonst findet die App das Hilfsprogramm nicht" }),
    PC ? row({ name: "Windows: Der Computer wurde geschützt", sub: "Windows kennt das Programm nicht. Klicke auf „Weitere Informationen“, dann auf „Trotzdem ausführen“" }) : [row({ name: "Mac: Programm wurde nicht geöffnet", sub: "Apple hat es nicht geprüft. Klicke auf „Fertig“. Dann in den Systemeinstellungen unter „Datenschutz & Sicherheit“ auf „Dennoch öffnen“" }), row({ name: "Mac: Geräte im lokalen Netzwerk finden?", sub: "Klicke auf „Erlauben“. Sonst findet das Hilfsprogramm den Drucker nicht" })]);
  const HELPER_SAFE = "Es liest nur. Es fragt deinen Drucker nach Daten und kann nichts starten, stoppen oder verstellen. Nimm Chrome oder Edge, denn Safari lässt die Verbindung nicht zu.";
  // Passt die neue Zahl der Plätze zu den Rollen, die schon hier liegen?
  async function sizeFits(p, size) {
    const used = p ? D.allRolls().flatMap((x) => { const at = fixedSpot(x, D.slotMap()); return at?.id === p.id ? [at.nr] : []; }).sort((a, b) => a - b) : [], out = used.filter((x) => x > size);
    if (size && out.length) { toast((out.length === 1 ? "Platz " + slotName(p.id, out[0]) + " ist" : "Die Plätze " + out.map((x) => slotName(p.id, x)).join(", ") + " sind") + " noch belegt oder reserviert. Lege die Rollen zuerst auf andere Plätze."); return false; }
    return !(!size && used.length && !await ask("Ohne Anzahl keine Platznummern", "Die " + rollCount(used.length) + " hier " + (used.length === 1 ? "verliert ihre" : "verlieren ihre") + " Platznummer, und auf neuen Etiketten steht kein Platz mehr. Trägst du die Anzahl wieder ein, sind die Nummern zurück.", [["ja", "Trotzdem speichern", "plain deep"], ["", "Abbrechen"]]));
  }
  // Formular für einen Lagerort. Ohne p wird ein neuer angelegt.
  function placeForm(p, done, extra) {
    const name = input({ value: p?.name ?? "", required: true, maxLength: 60, placeholder: "z. B. Schrank" }), n = h("input", { type: "number", min: 1, max: 999, step: 1, inputmode: "numeric", value: p?.platz ?? "", placeholder: "z. B. 12" });
    let own = !!D.placeCode(p?.id);
    const sign = input({ value: D.placeCode(p?.id) || (p ? D.suggestCode(p.name, p.id) : ""), required: true, maxLength: 4, autocapitalize: "characters", spellcheck: false, class: "sign", placeholder: "z. B. S", oninput: () => { own = !!sign.value; sign.value = sign.value.toUpperCase(); hint(); } });
    const example = h("small"), hint = () => { const k = sign.value.trim(); example.textContent = k ? "Auf dem Etikett: " + k + (/\d$/.test(k) ? "-" : "") + "01" : "Steht auf dem Etikett"; };
    name.addEventListener("input", () => { if (!own) { sign.value = name.value.trim() ? D.suggestCode(name.value, p?.id) : ""; hint(); } }); hint();
    return h("form", { class: p ? "" : "card", onsubmit: async (e) => {
      e.preventDefault();
      const list = D.places(), t = name.value.trim(); if (!t) return name.focus();
      if (list.some((x) => x.id !== p?.id && D.plain(x.name) === D.plain(t))) return toast("Diesen Lagerort gibt es schon.");
      const k = sign.value.trim().toUpperCase();
      if (!D.CODE.test(k)) { toast("Das Kürzel darf nur Buchstaben und Zahlen haben."); return sign.focus(); }
      const twin = list.find((x) => x.id !== p?.id && !x.drucker && x.kuerzel === k); if (twin) { toast("Das Kürzel " + k + " hat schon „" + twin.name + "“."); return sign.focus(); }
      if (!await sizeFits(p, Math.floor(Number(n.value)) || 0)) return n.focus();
      const next = { ...(list.find((x) => x.id === p?.id) ?? p ?? { id: crypto.randomUUID() }), name: t, kuerzel: k, platz: n.value };
      if (write([[D.PLACES, p ? list.map((x) => (x.id === p.id ? next : x)) : [...list, next]]])) { toast("„" + t + "“ gespeichert."); done(next.id); }
    } }, h("div", { class: p ? "card" : "contents" }, field("Name", name), h("div", { class: "pair" }, h("label", { class: "field" }, h("span", {}, "Kürzel"), sign, example), field("Platz für Rollen", counter(n)))), p ? unten(h("button", { class: "button" }, "Speichern"), extra) : h("div", { class: "actions" }, h("button", { class: "button" }, "Lagerort anlegen")));
  }
  // Neuer Lagerort mitten in einem anderen Formular. Liefert seine Kennung oder "".
  function askPlace() {
    return new Promise((ok) => {
      const d = h("dialog", { class: "sheet", "aria-label": "Neuer Lagerort" }), close = (id) => { d.close(); d.remove(); ok(id); };
      d.append(h("h2", {}, "Neuer Lagerort"), placeForm(null, close), button("Abbrechen", () => close(""), "soft"));
      d.addEventListener("cancel", (e) => { e.preventDefault(); close(""); });
      document.body.append(d); d.showModal();
    });
  }
  const nozzleSum = (p) => { const n = D.rawNozzles(p); return D.nozzles(p).length === 1 && n.length > 1 ? n.length + " Düsen · " + (n[0].diameter || "0,4") + " mm" : D.nozzles(p).map((x) => (x.diameter || "0,4") + " mm").join(" + "); };
  const SIZES = D.SIZES.map((x) => [x, x + " mm"]);
  // Die Plätze am Drucker sind ein Lagerort, der zum Drucker gehört.
  const printerPlace = (id) => D.places().find((p) => p.drucker === id);
  /* Drucker von Bambu Lab, die neuesten zuerst. Die Zahl steht nur dabei, wenn die Fächer fest eingebaut sind. */
  const MODELS = [["P3C", 7], ["H3C", 9], ["X2D"], ["P2S"], ["A2L"], ["H2D"], ["H2D Pro"], ["H2S"], ["H2C"], ["X1 Carbon"], ["X1E"], ["X1"], ["P1S"], ["P1P"], ["A1"], ["A1 mini"]], TWO = ["X2D", "H2D", "H2D Pro"];
  const fixedSlots = (m) => MODELS.find(([n]) => n === m)?.[1] ?? 0, modelOptions = [...MODELS.map(([n]) => [n, "Bambu Lab " + n]), ["-", "Anderer Drucker"]];
  const guessModel = (name) => { const t = " " + D.plain(name).split(/[^a-z0-9]+/).join(" ") + " "; return [...MODELS].sort((a, b) => b[0].length - a[0].length).find(([n]) => t.includes(" " + D.plain(n) + " "))?.[0] ?? ""; };
  // Legt den Platz zum Drucker an oder ändert ihn. more: einheiten, halter.
  function printerPlaceWrite(id, name, more = {}) {
    const list = D.places(), i = list.findIndex((p) => p.drucker === id), same = list.findIndex((p) => !p.drucker && D.plain(p.name) === D.plain(name)), at = i >= 0 ? i : same;
    const next = { ...(at >= 0 ? { ...list[at], kuerzel: undefined } : { id: crypto.randomUUID() }), name, drucker: id, ...more };
    if (more.einheiten) next.platz = String(more.einheiten.reduce((n, u) => n + u.n, 0));
    if (at >= 0) list[at] = next; else list.push(next);
    return [D.PLACES, list];
  }
  const fixedUnits = (m) => (fixedSlots(m) ? [{ art: "fest", n: fixedSlots(m), name: "" }] : []);
  const yesNo = (value, onpick, label) => segment([["ja", "Ja"], ["nein", "Nein"]], value, onpick, label);
  const HOLD_ASK = "Möchtest du den externen Spulenhalter nutzen?";
  function printerForm(done) {
    const model = select([["", "Bitte wählen"], ...modelOptions], "", (m) => { if (!named) name.value = m && m !== "-" ? "Bambu Lab " + m : ""; two.checked = TWO.includes(m); side.hidden = !two.checked || count > 1; });
    let named = false, hold = "", count = 1;
    const name = input({ required: true, maxLength: 80, placeholder: "z. B. Drucker im Büro", oninput: () => { named = !!name.value; } }), dia = select(SIZES, "0,4"), dia2 = select(SIZES, "0,4"), side = field("Größe der Nebendüse", dia2); side.hidden = true;
    const two = h("input", { type: "checkbox", onchange: () => { side.hidden = !two.checked; } });
    const twoRow = h("label", { class: "row-pick" }, two, h("span", { class: "row-main" }, h("strong", {}, "Nebendüse einrichten"), h("small", {}, "Nur wenn eine zweite Düse andere Werte braucht, zum Beispiel beim X2D.")));
    return h("form", { class: "card", onsubmit: (e) => {
      e.preventDefault(); const m = model.value, t = name.value.trim(), id = crypto.randomUUID(), extra = two.checked && count === 1; if (!m) return toast("Wähle zuerst deinen Drucker aus."); if (!t) return name.focus();
      if (D.printers(true).some((p) => D.plain(p.name) === D.plain(t))) return toast("Einen Drucker mit diesem Namen gibt es schon. Gib ihm einen anderen Namen.");
      if (!hold) return toast(HOLD_ASK + " Wähle Ja oder Nein.");
      const list = [[D.PRINTERS, [...D.ownPrinters(), { id, name: t, diameters: extra ? [dia.value, dia2.value] : Array(count).fill(dia.value) }]], D.metaWrite(id, { modell: m, ams: m === "-" ? "nein" : "offen", ...(count > 1 ? { separateNozzles: false } : {}) }), printerPlaceWrite(id, t, { einheiten: fixedUnits(m), halter: hold === "ja" })];
      if (write(list)) { toast("Drucker angelegt."); done(); }
    } }, field("Welchen Drucker hast du?", model), field("Name in der App", name),
      h("details", { class: "palette" }, h("summary", {}, "Düsen anpassen"), h("div", { class: "fields" }, h("div", { class: "pair" }, field("Düse", dia), h("div", { class: "field" }, h("span", {}, "Anzahl gleicher Düsen"), stepper(1, 1, 12, (n) => { count = n; twoRow.hidden = n > 1; side.hidden = n > 1 || !two.checked; }))), twoRow, side)),
      h("div", { class: "field" }, h("span", {}, HOLD_ASK), yesNo("", (v) => { hold = v; }, HOLD_ASK)),
      note("Ein AMS musst du nicht eintragen. Es erscheint beim ersten Abgleich von selbst. Ohne Hilfsprogramm fügst du es über die drei Punkte am Drucker hinzu."), h("button", { class: "button" }, "Drucker anlegen"));
  }
  /* Einmal nach dem Update und nach der Einrichtung: Was die App über Drucker und Fläche noch nicht weiß, fragt sie in einem Fenster. */
  const areaName = () => D.meta("__setup").flaeche || "";
  const unclear = () => (document.documentElement.dataset.gate !== undefined || !D.cards().length ? [] : D.printers().filter((p) => !D.meta(p.id).modell || printerPlace(p.id)?.halter === undefined));
  let asking = null;
  function askMust() {
    const list = unclear(), named = !!areaName(); if (asking) { if (!list.length && named) { asking.close(); asking.remove(); asking = null; } return; }
    if ((!list.length && (named || !D.cards().length)) || document.documentElement.dataset.gate !== undefined || document.querySelector("dialog[open]") || !scanner.hidden || !/^#?(bestand(\/(lagerort|filament))?)?$/.test(location.hash) || !D.printers().length) return;
    const area = input({ required: true, maxLength: 40, value: areaName(), placeholder: "z. B. Zuhause, Werkstatt oder Lager" }), pick = new Map(list.map((p) => [p.id, { m: D.meta(p.id).modell || guessModel(p.name), h: "" }]));
    const d = asking = h("dialog", { class: "sheet", "aria-label": "Kurz einrichten" });
    d.append(h("form", { onsubmit: (e) => {
      e.preventDefault(); const t = area.value.trim(); if (!t) return area.focus();
      for (const p of list) { const q = pick.get(p.id); if (!q.m) return toast("Wähle bei „" + p.name + "“ den Drucker aus."); if (!q.h) return toast("Wähle bei „" + p.name + "“ Ja oder Nein zum Spulenhalter."); }
      for (const p of list) if (!settleModel(p, pick.get(p.id).m, pick.get(p.id).h === "ja")) return;
      if (!write([D.metaWrite("__setup", { flaeche: t })])) return;
      d.close(); d.remove(); asking = null; render(); setTimeout(showNews, 400);
    } }, h("h2", {}, "Kurz einrichten"), note("Das fragt die App nur einmal. Du kannst alles später ändern."),
      list.map((p) => { const q = pick.get(p.id); return h("div", { class: "card", "data-drucker": p.id }, h("h3", {}, p.name), field("Welcher Drucker ist das?", select([...(q.m ? [] : [["", "Bitte wählen"]]), ...modelOptions], q.m, (v) => { q.m = v; })), h("div", { class: "field" }, h("span", {}, HOLD_ASK), yesNo("", (v) => { q.h = v; }, HOLD_ASK + " " + p.name))); }),
      h("div", { class: "card" }, field("Wie heißt der Ort, an dem alles steht?", area, "Steht über deinen Druckern und Lagerorten")), h("button", { class: "button" }, "Fertig")));
    d.addEventListener("cancel", (e) => e.preventDefault()); document.body.append(d); d.showModal(); d.scrollTop = 0;
  }
  // Übernimmt Modell und Spulenhalter. Vorhandene Rollen behalten ihr Fach. Eine einzelne Rolle hinter dem AMS war bisher der Spulenhalter.
  function settleModel(p, m, hold) {
    const at = printerPlace(p.id), fixed = fixedSlots(m), n = at ? D.slotCount(at.id) : 0, rolls = at ? D.slots(at.id).at : new Map(); let list = at && Array.isArray(at.einheiten) ? D.units(at) : [], moved = null;
    if (fixed && !list.length) list = [...fixedUnits(m), ...(n > fixed ? [{ art: "ht", n: n - fixed, name: "Weitere Plätze" }] : [])];
    else if (!list.length && n) { list = D.units(at); if (hold && n > 4 && n % 4 === 1 && list.length > 1) { moved = rolls.get(n); list.pop(); } }
    const place = printerPlaceWrite(p.id, at?.name ?? p.name, { einheiten: list.map(({ von, ...u }) => u), halter: hold });
    if (!write([place, D.metaWrite(p.id, { modell: m, ...(m === "-" && !D.meta(p.id).amsId ? { ams: "nein" } : D.meta(p.id).ams ? {} : { ams: "offen" }) })])) return false;
    return !moved || write(D.rollWrites(new Map([[moved.key, { locationId: at.id, fach: D.HOLD }]])));
  }
  // Am iPhone verteilen sich die Fächer eines Druckers gleichmäßig: Die letzte Reihe steht in der Mitte.
  function shelfLook(n, printer) {
    if (!printer) return { class: "shelf" };
    const rest = (c) => (c - (n % c || c)), cols = n < 4 ? n : rest(4) <= rest(3) ? 4 : 3;
    return { class: "shelf shelf-even" + (n > 8 ? " shelf-many" : ""), style: "--cols:" + cols + ";--all:" + n + ";--shift:" + (rest(cols) + 1), "data-last": (n % cols) || cols };
  }
  // Der Knopf zum Abgleichen steht bei jedem Drucker mit AMS (Leons Wunsch), nur am Mac und PC. Er behält seinen Zustand, wenn die Seite neu gezeichnet wird.
  const syncButtons = new Map(), canSync = (p) => !phone && !!p?.drucker && D.meta(p.drucker).ams !== "nein";
  function syncButton(id) {
    let b = syncButtons.get(id);
    if (!b) { b = sync.cloneNode(true); b.removeAttribute("id"); b.className = "ams-sync"; b.dataset.sync = id; b.onclick = () => syncAms(id); syncButtons.set(id, b); }
    return b;
  }
  const syncPlace = () => { const l = D.places().filter(canSync); return (l.find((p) => D.meta(p.drucker).amsId) ?? l.find((p) => D.meta(p.drucker).ams === "ja") ?? l[0])?.id; };
  /* ---------- Plätze ---------- */
  const HOLD_SVG = '<svg viewBox="0 0 62 50"><g class="stange"><rect x="2" y="6" width="5" height="38" rx="2"/><rect x="5" y="22" width="52" height="6" rx="3"/><rect x="55" y="17" width="4" height="11" rx="2"/></g><rect class="wickel" x="21" y="9" width="24" height="32"/><g class="flansch"><rect x="17" y="3" width="5" height="44" rx="2.5"/><rect x="44" y="3" width="5" height="44" rx="2.5"/></g></svg>';
  // Spule auf ihrem Halter, von der Seite gesehen. Ohne Rolle bleibt nur der leere Halter.
  const holdPic = (x) => { const e = h("span", { class: "halter" + (x ? "" : " halter-leer"), "aria-hidden": "true", style: x ? "--c:" + (x.card.hex || "var(--flange)") : "" }); e.innerHTML = HOLD_SVG; return e; };
  // Fächer, in denen der Drucker nur ein allgemeines Filament meldet. Sie warten auf eine Antwort.
  const openAsks = (p) => new Map(p?.drucker ? Object.entries(D.meta(p.drucker).amsOffen ?? {}).map(([n, x]) => [Number(n), x]).filter(([n]) => n <= D.slotCount(p.id)) : []);
  const askMark = (id, n) => { const run = (e) => { e.preventDefault(); e.stopPropagation(); settle(id, n); }; return h("span", { class: "frage", role: "button", tabIndex: 0, title: "Welche Rolle liegt hier?", "aria-label": "Welche Rolle liegt hier?", onclick: run, onkeydown: (e) => (e.key === "Enter" || e.key === " ") && run(e) }, "?"); };
  // Die Nummer gehört zum Platz: S01 im Lagerort, 1 bis 4 je AMS.
  const slotNo = (id, n) => { if (!n || n === D.HOLD) return ""; const u = D.units(id).find((x) => n >= x.von && n < x.von + x.n); return D.slotCode(id, n) || String(u ? n - u.von + 1 : n); };
  const slotTile = (id, n, x, q) => h("a", { class: "slot" + (n === D.HOLD ? " slot-halter" : ""), "data-key": x.key, ...(n ? { "data-nr": n } : {}), draggable: "false", href: "#" + rollHref(x.card, x.roll), title: D.label(x.card), "aria-label": (n ? slotName(id, n) + ": " : "") + D.label(x.card) + ", " + calText(x.card) + ", " + (D.level(x.roll) ? D.restText(x.roll) : OPEN) }, h("b", {}, slotNo(id, n)), n === D.HOLD ? holdPic(x) : reel(x.card, D.fill(x.roll)), h("strong", {}, x.card.color), h("small", { class: "marke" }, brandOf(x.card)), h("small", { class: "sorte" }, x.card.name), !D.level(x.roll) && openTag(), q && askMark(id, n));
  const slotEmpty = (id, n, back, q) => h("div", { class: "slot slot-empty" + (back ? " slot-away" : "") + (n === D.HOLD ? " slot-halter" : ""), ...(n ? { "data-nr": n } : {}), ...(back ? { "data-menu": back.key } : { onclick: (e) => { if (n && !e.target.closest(".frage") && !e.currentTarget.closest(".marking")) insertRoll(id, n); }, title: n ? "Rolle einlegen" : "" }) }, h("b", {}, slotNo(id, n)), n === D.HOLD ? holdPic() : back ? reel(back.card, D.fill(back.roll)) : q ? spool(q.farbe, amsKnown(q) ? String(q.rest) : "") : spool(""), back && h("small", {}, back.card.color), h("small", {}, back ? (back.roll.projekt ? "im Projekt" : "im Drucker") : q ? q.material || "Unbekannt" : "frei"), q && askMark(id, n));
  // Alles, was zu einem Kasten gehört: seine Einheiten mit ihren Plätzen und der Spulenhalter.
  function boxOf(p, rolls) {
    const grid = D.slots(p.id, rolls), asks = openAsks(p), item = (n, x = grid.at.get(n)) => ({ label: slotNo(p.id, n), x, low: !!x && D.level(x.roll) === "20", ask: asks.has(n), node: () => (x ? slotTile(p.id, n, x, asks.get(n)) : slotEmpty(p.id, n, grid.back.get(n), asks.get(n))), spool: () => spool(x.card.hex, D.fill(x.roll)) });
    const own = D.units(p), span = (a, n) => Array.from({ length: n }, (_, i) => item(a + i)), units = p.drucker ? own.map((u, i) => ({ name: u.name || "Fächer", nr: u.nr ?? i, items: span(u.von, u.n), menu: (el) => unitMenu(p.id, i, el) })).sort((a, b) => a.nr - b.nr) : grid.size ? [{ items: span(1, grid.size) }] : [];
    // Rollen ohne Nummer stehen am Ende.
    if (grid.rest.length) { const l = grid.rest.map((x) => item(0, x)); p.drucker || !units.length ? units.push({ name: units.length ? "Ohne Fach" : "", items: l, menu() {} }) : units.at(-1).items.push(...l); }
    const hold = D.holder(p) ? item(D.HOLD) : null; if (!units.length && !hold) units.push({ name: "", items: [{ ...item(0), node: () => h("div", { class: "slot slot-empty", onclick: () => p.drucker && addUnit(p.id) }, h("small", {}, p.drucker ? "Noch kein AMS" : "Leer")) }], menu() {} });
    return { id: p.id, units, hold, grouped: own.length > 1 || (own.length === 1 && own[0].art !== "fest"), rest: grid.rest };
  }
  // Schlichte Darstellung untereinander, für iPhone, schmale Fenster und das kleine Fenster eines Druckers.
  const plainShelf = (b, printer) => [b.units.map((u) => [b.grouped && u.name && h("button", { type: "button", class: "einheit-name einheit-zeile", "aria-haspopup": "menu", onclick: (e) => u.menu(e.currentTarget) }, u.name), h("div", shelfLook(u.items.length, printer), u.items.map((t) => t.node()))]), b.hold && h("div", { class: "shelf halter-zeile" }, b.hold.node())];
  // Rollen ohne Platz: immer ganz unten, immer offen, nur wenn es welche gibt (Leons Wunsch).
  function looseBox(rolls) {
    const known = new Set(D.places().map((p) => p.id)), here = rolls.filter((x) => !known.has(x.roll.locationId)); if (!here.length) return null;
    return h("div", { class: "list place lose", "data-place": "" }, h("div", { class: "row place-head" }, h("strong", { class: "box-name" }, "Ohne Lagerplatz"), placeDots(""), wide() && h("small", { class: "neben" }, "Zum Einlagern auf einen Platz ziehen")), wide() ? h("div", { class: "shelf" }, here.map((x) => slotTile("", 0, x))) : h("div", { class: "innen" }, AREA.lines("lose", here.map((x) => slotTile("", 0, x)), 4)), h("div", { class: "move-bar", hidden: true }));
  }
  /* ---------- Bestand als Fläche (Mac und PC) oder als Liste (iPhone) ---------- */
  const wide = () => !phone && innerWidth >= 500;
  const AREA = window.Flaeche({ h, key: D.P + "flaeche", narrow: () => render() }); let boxNow = new Map(), wasWide = wide();
  // Klick auf die Mitteilungszeile: Worum es geht. Ein Klick darauf führt hin.
  const FRAME = window.Rahmen({ h, key: D.P, pick: (list, el) => { const b = el.getBoundingClientRect(); openMenu(list.length === 1 ? "1 Mitteilung" : list.length + " Mitteilungen", list.map((n) => [n.name + (n.id.startsWith("kal:") ? ": " + n.sub : ""), () => go(n.href)]), b.right + 6, b.top - 6, el); } });
  addEventListener("resize", () => { if (wide() === wasWide) return; wasWide = wide(); if (view.querySelector(".lager")) render(); });
  function shelves(gone = []) {
    const rolls = D.allRolls(), flat = wide(); boxNow = new Map(); wasWide = flat;
    const boxes = D.places().map((p) => {
      const b = boxOf(p, rolls), left = D.free(p.id, rolls), away = rolls.filter((x) => x.roll.heim === p.id && x.roll.heimfach && x.roll.locationId !== p.id).length, over = left < 0, shut = !flat && !!p.zu;
      const info = [over ? "Überfüllt, " + D.freeText(left) : p.drucker && !D.slotCount(p.id) ? "" : D.freeText(left), away > 0 && away + " reserviert"].filter(Boolean).join(" · "), more = [placeDots(p.id), over && h("small", { class: "box-warn" }, D.freeText(left)), canSync(p) && syncButton(p.id)];
      boxNow.set(p.id, Object.assign(b, { over, shut, head: flat ? [h("button", { type: "button", class: "box-name", title: p.name + (info ? ", " + info : "") + ". Klicken zum Umbenennen, ziehen zum Verschieben", onclick: () => renamePlace(p.id) }, p.name), more]
        : [h("button", { type: "button", class: "fold", "aria-expanded": String(!shut), onclick: () => fold(p.id) }, h("strong", {}, p.name)), more] })); return b;
    });
    if (!flat && document.documentElement.dataset.gate === undefined) AREA.greet();
    // Leere Filamente bleiben mit ihrer Farbe sichtbar und lassen sich am Mac wieder auf einen Platz ziehen.
    const loose = looseBox(rolls), root = h("div", { class: "lager" }, flat ? AREA.surface(boxes) : AREA.pocket(boxes), loose, withoutRolls(gone));
    if (loose && !flat) AREA.tapping(loose);
    dragging(root);
    return root;
  }
  // Auf- oder zugeklappt steht beim Lagerort selbst und gilt damit auf allen Geräten (Leons Wunsch).
  function fold(id) {
    if (!write([[D.PLACES, D.places().map((p) => (p.id === id ? { ...p, zu: p.zu ? undefined : 1 } : p))]])) return;
    render(); [...view.querySelectorAll("[data-place]")].find((e) => e.dataset.place === id)?.querySelector(".fold")?.focus({ preventScroll: true });
  }
  /* ---------- Direkt ändern: Namen, AMS, Spulenhalter ---------- */
  // Macht aus einem Namen ein Eingabefeld, an Ort und Stelle. Ohne Element kommt ein kleines Fenster.
  async function rename(el, value, save) {
    if (!el) { const i = input({ value, maxLength: 60 }); if (await ask("Umbenennen", [field("Name", i)], [["ja", "Speichern", ""], ["", "Abbrechen"]]) && i.value.trim() && i.value.trim() !== value && save(i.value.trim())) render(); return; }
    let over = false; const i = input({ value, maxLength: 60, class: "name-neu", "aria-label": "Neuer Name" }), end = (ok) => { if (over) return; over = true; const t = i.value.trim(); if (ok && t && t !== value) save(t); render(); };
    i.addEventListener("blur", () => end(true)); i.addEventListener("keydown", (e) => { if (e.key === "Enter") end(true); else if (e.key === "Escape") { e.stopPropagation(); end(false); } });
    el.replaceWith(i); i.focus(); i.select();
  }
  const nameArea = (el) => rename(phone ? null : el, areaName() || "Zuhause", (t) => write([D.metaWrite("__setup", { flaeche: t })]));
  function renamePlace(id, sheet) {
    const p = D.places().find((x) => x.id === id), el = sheet ? null : [...view.querySelectorAll(".flaeche .place")].find((e) => e.dataset.place === id)?.querySelector(".box-name"); if (!p) return;
    rename(el, p.name, (t) => {
      if (D.places().some((x) => x.id !== id && D.plain(x.name) === D.plain(t)) || (p.drucker && D.printers(true).some((x) => x.id !== p.drucker && D.plain(x.name) === D.plain(t)))) { toast("Den Namen „" + t + "“ gibt es schon."); return false; }
      return write([[D.PLACES, D.places().map((x) => (x.id === id ? { ...x, name: t } : x))], ...(p.drucker ? [D.metaWrite(p.drucker, { name: t })] : [])]);
    });
  }
  // Jeder Drucker hat einen Platz in der App. Fehlt er noch, entsteht er hier.
  function needPlace(p) { if (!printerPlace(p.id)) write([printerPlaceWrite(p.id, p.name, { einheiten: fixedUnits(D.meta(p.id).modell), halter: false })]); return printerPlace(p.id)?.id; }
  const unitName = (list, art) => { const base = art === "ht" ? "AMS HT" : "AMS", used = new Set(list.map((u) => D.plain(u.name))); for (let i = 1; ; i++) { const n = art === "ht" && i === 1 ? base : base + " " + i; if (!used.has(D.plain(n))) return n; } };
  async function addUnit(id) {
    if (!id) return; const a = await ask("AMS hinzufügen", ["Mit dem Hilfsprogramm brauchst du das nicht, dann erscheint jedes AMS beim Abgleichen von selbst."], [["ams", "AMS mit 4 Fächern", ""], ["ht", "AMS HT mit 1 Fach", ""], ["", "Abbrechen"]]); if (!a) return;
    const old = D.units(id), u = { art: a, n: a === "ht" ? 1 : 4, name: unitName(old, a) }, before = D.text(D.PLACES);
    if (write([D.unitsWrite(id, [...old, u])])) { render(); toast(u.name + " hinzugefügt.", () => { if (write([[D.PLACES, before]])) render(); }); }
  }
  // Am Drucker heißen die AMS A, B, C und so weiter. Die App zeigt das nur hier.
  const atPrinter = (u) => (u.art === "fest" || !Number.isInteger(u.nr) ? "" : u.nr >= 128 ? "HT " + String.fromCharCode(65 + u.nr - 128) : u.nr < 26 ? String.fromCharCode(65 + u.nr) : "");
  function unitMenu(id, i, el) {
    const u = D.units(id)[i], r = el.getBoundingClientRect(), k = u && atPrinter(u); if (!u) return;
    openMenu(k ? "Am Drucker: " + k : u.name || "Fächer", [["Umbenennen", () => rename(el.classList.contains("einheit-name") && !phone ? el : null, u.name, (t) => write([D.unitsWrite(id, D.units(id).map((x, n) => (n === i ? { ...x, name: t } : x)))]))], u.art !== "fest" && ["Entfernen …", () => dropUnit(id, i), "deep"]], r.left, r.bottom + 4, el);
  }
  // Wohin mit Rollen, deren Fach es gleich nicht mehr gibt? Liefert die Umzüge oder null.
  async function clearOut(here, title) {
    if (!here.length) return new Map();
    const goal = goals(here), all = goal.size === here.length;
    const a = await ask(title, [here.length === 1 ? "Darin liegt noch eine Rolle. Wohin damit?" : "Darin liegen noch " + here.length + " Rollen. Wohin damit?", h("div", { class: "list" }, here.map((x) => row({ card: x.card, level: D.fill(x.roll), name: x.card.color, sub: [brandOf(x.card), x.card.name].join(" · "), value: goal.has(x.key) ? (goal.get(x.key).nr ? slotName(goal.get(x.key).id, goal.get(x.key).nr) : D.placeName(goal.get(x.key).id)) : "" })))], [all && ["ein", "Auf diese Plätze legen", ""], ["ohne", "Zu „Ohne Lagerplatz“"], ["", "Abbrechen", "plain"]].filter(Boolean));
    return a ? new Map(here.map((x) => { const g = a === "ein" && goal.get(x.key); return [x.key, relocate(x, g ? g.id : "", (g && g.nr) || undefined)]; })) : null;
  }
  const undoTo = (writes) => { const old = [...new Map(writes)].map(([k]) => [k, D.text(k)]); return () => { if (write(old)) render(); }; };
  // Die Plätze hinter der entfernten Einheit rücken auf, ihre Rollen auch.
  async function dropUnit(id, i, sure) {
    const list = D.units(id), u = list[i], last = u.von + u.n - 1, rolls = D.allRolls().filter((x) => x.roll.locationId === id && x.roll.fach >= u.von && x.roll.fach !== D.HOLD), here = rolls.filter((x) => x.roll.fach <= last);
    if (!here.length && !sure && !await ask("„" + u.name + "“ entfernen?", "Darin liegt keine Rolle.", [["ja", "Entfernen", "danger"], ["", "Behalten"]])) return false;
    const moves = await clearOut(here, "„" + u.name + "“ entfernen?"); if (!moves) return false;
    for (const x of rolls) if (x.roll.fach > last) moves.set(x.key, { locationId: id, fach: x.roll.fach - u.n });
    const pid = D.places().find((p) => p.id === id).drucker, m = D.meta(pid), shift = (o) => (o ? Object.fromEntries(Object.entries(o).filter(([n]) => n < u.von || n > last).map(([n, v]) => [n > last ? n - u.n : n, v])) : undefined);
    const writes = [...D.rollWrites(moves), D.unitsWrite(id, list.filter((_, n) => n !== i)), D.metaWrite(pid, { amsOffen: shift(m.amsOffen), amsOhne: shift(m.amsOhne) })], undo = undoTo([...writes, ...[...moves.keys()].map((k) => [D.STOCK + k.split("|")[0], 0])]);
    if (!commit(writes)) return false;
    render(); toast("„" + u.name + "“ entfernt.", undo); return true;
  }
  async function toggleHold(id) {
    const p = D.places().find((x) => x.id === id); if (!p) return;
    const on = !p.halter, x = !on && D.slots(id).at.get(D.HOLD), moves = x ? await clearOut([x], "Spulenhalter ausblenden?") : new Map(); if (!moves) return;
    const writes = [...D.rollWrites(moves), [D.PLACES, D.places().map((q) => (q.id === id ? { ...q, halter: on } : q))]], undo = undoTo(writes);
    if (commit(writes)) { render(); toast(on ? "Spulenhalter ist da." : "Spulenhalter ausgeblendet.", undo); }
  }
  /* ---------- Kleine Ansicht: Drucker als Kacheln, Lagerorte darunter ---------- */
  // Gilt nur für dieses Gerät.
  const ZOOM = D.P + "ansicht", small = () => localStorage.getItem(ZOOM) === "klein";
  function zoomer() {
    const b = (on, name, d) => h("button", { type: "button", "aria-label": name, title: name, disabled: small() === on, onclick: () => { try { on ? localStorage.setItem(ZOOM, "klein") : localStorage.removeItem(ZOOM); } catch { /* bleibt wie bisher */ } render(); document.querySelector(".zoom button:enabled")?.focus({ preventScroll: true }); } }, icon("M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM15.500 15.500l5 5" + d));
    return h("div", { class: "zoom", role: "group", "aria-label": "Größe der Ansicht" }, b(true, "Kleine Ansicht", "M7.800 10.500h5.400"), b(false, "Große Ansicht", "M7.800 10.500h5.400M10.500 7.800v5.400"));
  }
  // Was beim Drucker gerade wichtig ist, in einer Zeile.
  function printerNews(p, grid, here) {
    const low = here.filter((x) => D.level(x.roll) === "20").length, asks = openAsks(p).size, free = grid ? grid.size - [...grid.at.keys()].filter((n) => n !== D.HOLD).length : 0;
    if (canSync(p) && amsChange.has(p.id)) return ["AMS geändert", true];
    if (asks) return [asks === 1 ? "1 Rolle unklar" : asks + " Rollen unklar", true];
    if (low) return [low === 1 ? "1 Rolle fast leer" : low + " Rollen fast leer", true];
    if (!wide()) return ["", false]; // Am iPhone steht nur da, was wichtig ist (Leons Wunsch).
    return [free ? (free === 1 ? "1 Platz frei" : free + " Plätze frei") : grid ? "Alles in Ordnung" : rollCount(here.length), false];
  }
  function tiles() {
    const rolls = D.allRolls(), all = D.places(), ids = new Set(all.map((p) => p.id)), at = (id) => rolls.filter((x) => (ids.has(x.roll.locationId) ? x.roll.locationId : "") === id);
    const tile = (id, name, sub, warn, mid) => h("button", { type: "button", class: "tile", "data-place": id, onclick: () => go(placeHref(id)) }, h("strong", {}, name), mid, sub && h("small", { class: warn ? "warn" : "" }, sub));
    const printers = all.filter((p) => p.drucker).map((p) => { const grid = D.slotCount(p.id) || D.holder(p) ? D.slots(p.id, rolls) : null, here = at(p.id);
      return tile(p.id, p.name, ...printerNews(p, grid, here), h("span", { class: "spools" }, grid ? Array.from({ length: grid.size }, (_, i) => { const x = grid.at.get(i + 1); return x ? spool(x.card.hex, D.fill(x.roll)) : spool(""); }).concat(grid.at.has(D.HOLD) ? [holdPic(grid.at.get(D.HOLD))] : []) : here.map((x) => spool(x.card.hex, D.fill(x.roll))))); });
    const shelfs = shelfPlaces().map((p) => { const left = D.free(p.id, rolls); return tile(p.id, p.name, left < 0 ? "Überfüllt, " + D.freeText(left) : !wide() ? "" : left === null ? rollCount(at(p.id).length) : D.freeText(left), left < 0); });
    return h("div", { class: "small-view" }, printers.length > 0 && [wide() && h("h2", {}, "Drucker"), h("div", { class: "tiles" }, printers)], shelfs.length > 0 && [wide() && h("h2", {}, "Lagerorte"), h("div", { class: "tiles" }, shelfs)], looseBox(rolls));
  }
  // Ein Drucker oder Lagerort als eigener Ordner: Fächer, Umlagern, Etiketten, Bearbeiten.
  const placeHref = (id, sub) => "bestand/ort/" + enc(id) + (sub ? "/" + sub : "");
  function pagePlace(id, sub = "") {
    const p = D.places().find((x) => x.id === id), rolls = D.allRolls(), here = rolls.filter((x) => x.roll.locationId === id), printer = !!p.drucker, left = D.free(id, rolls);
    head(p.name, "bestand", printer ? "Drucker" : D.placeCode(id) ? "Lagerort · " + D.placeCode(id) : "Lagerort", "", areaName() || "Bestand");
    folder("ort:" + id, sub || "faecher", [["faecher", placeHref(id), "Fächer", printer ? "drucker" : "regal"], ["umlagern", placeHref(id, "umlagern"), "Umlagern", "tausch"], !printer && ["etiketten", placeHref(id, "etiketten"), "Etiketten", "etikett"], ["bearbeiten", placeHref(id, "bearbeiten"), "Bearbeiten", "stift"]]);
    if (sub === "umlagern") return moveParts(id);
    if (sub === "etiketten") return placeLabels(id);
    if (sub === "bearbeiten") return printer ? pagePrinters(p.drucker, true) : placeEdit(p);
    const can = canSync(p), grid = D.slotCount(id) || D.holder(p) ? D.slots(id, rolls) : null, [say, warn] = printerNews(p, grid, here), put = button("Rolle einlegen", () => insertRoll(id), can ? "soft" : "");
    return [h("p", { class: "lage" + (left < 0 || (printer && warn) ? " warn" : "") }, left < 0 ? "Überfüllt, " + D.freeText(left) : printer ? say || D.freeText(left) || rollCount(here.length) : D.freeText(left) || rollCount(here.length)), h("div", { class: "faecher-gross", "data-place": id }, plainShelf(boxOf(p, rolls), printer)),
      unten(can ? button("AMS abgleichen", () => syncAms(id)) : put, can && put, printer && button("Projekt laden", () => loadProject(id), "soft"), printer && here.length > 0 && button("Alle einlagern", () => storeAll(id), "soft"))];
  }

  /* ---------- Menü mit drei Punkten an Drucker und Lagerort, am Mac auch per Rechtsklick ---------- */
  // Ohne Lagerplatz liegt auch eine Rolle, deren Lagerort es nicht mehr gibt.
  const lyingIn = (id) => { const known = new Set(D.places().map((p) => p.id)); return (x) => (known.has(x.roll.locationId) ? x.roll.locationId : "") === id; };
  function placeMenu(id, x, y, origin, before) {
    const p = D.places().find((q) => q.id === id), here = D.allRolls().filter(lyingIn(id)).length, name = p?.name ?? "Ohne Lagerplatz", run = (f) => () => { before?.(); f(); };
    openMenu(name, [
      p && ["Öffnen", run(() => go(placeHref(id)))],
      canSync(p) && ["AMS abgleichen", run(() => syncAms(id))],
      p?.drucker && here > 0 && ["Alle einlagern …", run(() => storeAll(id))],
      here > 0 && ["Rollen verschieben …", run(() => startMove(id))],
      p && ["Rolle einlegen …", run(() => insertRoll(id))],
      p?.drucker && ["Projekt laden …", run(() => loadProject(id))],
      p && !p.drucker && here > 0 && ["Etiketten drucken …", run(() => go(placeHref(id, "etiketten")))],
      p?.drucker && ["AMS hinzufügen …", run(() => addUnit(id))],
      p?.drucker && [p.halter ? "Spulenhalter ausblenden" : "Spulenhalter anzeigen", run(() => toggleHold(id))],
      p && !before && boxNow.get(id)?.el.isConnected && ["Alle Fächer zeigen", () => boxNow.get(id).all()],
      p && ["Umbenennen …", run(() => renamePlace(id))],
      p && [p.drucker ? "Drucker bearbeiten …" : "Lagerort bearbeiten …", run(() => go(placeHref(id, "bearbeiten")))]], x, y, origin);
  }
  function placeDots(id, before) {
    const b = h("button", { type: "button", class: "dots", "aria-haspopup": "menu", "aria-label": "Mehr zu " + (id ? D.placeName(id) : "Ohne Lagerplatz"), title: "Mehr", onclick: () => { const r = b.getBoundingClientRect(); placeMenu(id, r.right - 232, r.bottom + 4, b, before); } }, icon("M5.500 12h.01M12 12h.01M18.500 12h.01"));
    return b;
  }
  // Freie Plätze am Drucker, der Reihe nach.
  const freeSlots = (id) => [...Array.from({ length: D.slotCount(id) || 0 }, (_, i) => i + 1), D.HOLD].filter((n) => isFree(id, n));
  // Wohin mit den Rollen? Auf den festen Platz, sonst auf den nächsten freien. Wer keinen bekommt, fehlt im Ergebnis.
  function goals(here) {
    const used = new Set(), goal = new Map(), key = (g) => g.id + "|" + g.nr;
    for (const x of here) { const k = keptSlot(x); if (k && !used.has(key(k))) { goal.set(x.key, { ...k, kept: true }); used.add(key(k)); } }
    const spare = numbered().flatMap((p) => freeSlots(p.id).map((nr) => ({ id: p.id, nr }))).filter((g) => !used.has(key(g))), open = shelfPlaces().find((p) => !D.slotCount(p.id));
    for (const x of here) if (!goal.has(x.key)) { const g = spare.shift() ?? (open && { id: open.id, nr: 0 }); if (g) goal.set(x.key, g); }
    return goal;
  }
  // Alle Rollen aus dem Drucker zurück: auf den festen Platz, sonst auf den nächsten freien. Erst die Liste, dann ein Klick.
  async function storeAll(id) {
    const rolls = D.allRolls(), map = D.slotMap(rolls), here = rolls.filter((x) => x.roll.locationId === id).sort((a, b) => (map.get(a.key) ?? 99) - (map.get(b.key) ?? 99)), goal = goals(here);
    if (!shelfPlaces().length) return toast("Lege zuerst einen Lagerort an.");
    const go1 = here.filter((x) => goal.has(x.key)), stay = here.length - go1.length;
    if (!go1.length) return toast("Im Lagerort ist kein Platz frei.");
    const line = (x) => { const g = goal.get(x.key); return row({ card: x.card, level: D.fill(x.roll), name: x.card.color, sub: [brandOf(x.card), x.card.name].join(" · "), value: g ? (g.nr ? slotName(g.id, g.nr) : D.placeName(g.id)) : "", state: !g ? "Kein Platz frei" : g.kept || !g.nr ? "" : "Neuer Platz", tone: "warn" }); };
    if (!await ask(go1.length === 1 ? "Rolle einlagern?" : "Alle einlagern?", ["Lege die Rollen aus „" + D.placeName(id) + "“ auf diese Plätze:", h("div", { class: "list" }, here.map(line)), stay > 0 && (stay === 1 ? "Eine Rolle bleibt" : stay + " Rollen bleiben") + " im Drucker, weil kein Platz frei ist."].filter(Boolean), [["ja", go1.length === 1 ? "1 Rolle einlagern" : go1.length + " Rollen einlagern", ""], ["", "Abbrechen"]])) return;
    const moved = commit(D.rollWrites(new Map(go1.map((x) => [x.key, relocate(x, goal.get(x.key).id, goal.get(x.key).nr || undefined)])))); if (!moved) return;
    const say = () => toast(rollCount(go1.length) + " eingelagert.", undoMoves(rolls, go1.map((x) => x.key)));
    say(); render(); await offerLabels(moved.filter((x) => goal.has(x.key)), say);
  }
  // In der großen Ansicht direkt im Regal antippen, sonst über die Liste.
  function startMove(id) {
    const box = [...view.querySelectorAll("[data-place].place")].find((e) => e.dataset.place === id && !e.classList.contains("place-shut"));
    if (!box || box.closest(".flaeche") || (box.closest(".tasche") && boxNow.get(id)?.w < 3)) return go("umlagern/" + enc(id || "ohne"));
    marker(box, id); box.scrollIntoView({ block: "nearest" });
  }
  // Rolle in den Drucker: Etikett scannen oder aus der Liste wählen.
  function insertRoll(id, want) {
    const free = freeSlots(id), map = D.slotMap(); if (!free.length) return toast(isPrinter(id) && !D.slotCount(id) && !D.holder(id) ? "Der Drucker hat noch kein AMS und keinen Spulenhalter. Beides findest du über die drei Punkte." : "Hier ist kein Platz frei. Lagere zuerst eine Rolle um.");
    let nr = free.includes(want) ? want : free[0]; const all = stored().filter((x) => x.roll.locationId !== id || isPrinter(id)), list = h("div", { class: "list" }), d = h("dialog", { class: "sheet", "aria-label": "Rolle einlegen" }), close = () => { d.close(); d.remove(); };
    const q = h("input", { type: "search", class: "search", placeholder: "Farbe, Marke oder Platz suchen", "aria-label": "Rolle suchen", oninput: () => draw() });
    const draw = () => { const w = D.plain(q.value).split(/\s+/).filter(Boolean), hit = all.filter((x) => w.every((t) => D.plain([D.label(x.card), x.card.material, spot(x.roll, x.key, map)].join(" ")).includes(t)));
      list.replaceChildren(...(hit.length ? hit.map((x) => row({ card: x.card, level: D.fill(x.roll), name: x.card.color, sub: [brandOf(x.card), x.card.name].join(" · "), value: spot(x.roll, x.key, map) || "Ohne Lagerplatz", onclick: () => { close(); drop(x.key, id, nr, true); } })) : [h("p", { class: "row" }, "Keine Rolle gefunden.")])); };
    draw();
    d.append(h("h2", {}, "Rolle einlegen"), h("div", { class: "card" }, field("Platz in „" + D.placeName(id) + "“", select(free.map((n) => [String(n), slotName(id, n)]), String(nr), (v) => { nr = Number(v); }))), ...(phone || camera ? [button("Etikett scannen", () => { close(); openScanner({ id, nr }); })] : []), q, list, button("Abbrechen", close, "soft"));
    d.addEventListener("cancel", () => d.remove());
    document.body.append(d); d.showModal(); d.scrollTop = 0;
  }
  // Rollen, die gerade in keinem Drucker liegen.
  const stored = () => { const map = D.slotMap(); return D.allRolls().filter((x) => !isPrinter(x.roll.locationId)).sort((a, b) => D.placeName(a.roll.locationId).localeCompare(D.placeName(b.roll.locationId), "de") || (map.get(a.key) ?? 999) - (map.get(b.key) ?? 999)); };
  async function scannedInto(cardId, at) {
    const c = D.card(cardId), list = stored().filter((x) => x.card.id === cardId), map = D.slotMap();
    if (!list.length) return toast(c?.rolls.length ? "Diese Rolle liegt schon in einem Drucker." : "Von diesem Filament ist keine Rolle da.");
    const key = list.length === 1 ? list[0].key : await ask("Welche Rolle ist es?", "Von „" + D.label(c) + "“ gibt es mehrere Rollen.", [...list.map((x) => [x.key, [spot(x.roll, x.key, map) || "Ohne Lagerplatz", D.restText(x.roll)].filter(Boolean).join(" · ")]), ["", "Abbrechen", "plain"]]);
    if (key) drop(key, at.id, at.nr, true);
  }
  // Projekt laden: Die App zeigt, welche Rollen zu holen sind, und legt sie auf die freien Plätze.
  function loadProject(id) {
    const projects = D.projects().filter((p) => !p.closed && p.lines.some((l) => D.card(l.cardId))); if (!projects.length) return toast("Es gibt noch kein offenes Projekt mit Farben.");
    const rolls = D.allRolls(), map = D.slotMap(rolls), free = freeSlots(id), list = h("div", { class: "list" }), hint = h("p", { class: "note warn", role: "status" }); let get = [], p = projects[0];
    const ok = sheet("Projekt laden", [h("div", { class: "card" }, field("Projekt", select(projects.map((x) => [x.id, x.name]), p.id, (v) => { p = projects.find((x) => x.id === v); draw(); }))), list, hint], () => {
      if (!get.length) return;
      const now = freeSlots(id); if (now.length < get.length) { toast("Im Drucker ist inzwischen weniger Platz frei."); return false; }
      if (!write(D.rollWrites(new Map(get.map((x, i) => [x.key, { ...relocate(x, id, now[i]), projekt: p.id }]))))) return false;
      toast(rollCount(get.length) + (get.length === 1 ? " liegt" : " liegen") + " jetzt in „" + D.placeName(id) + "“.", undoMoves(rolls, get.map((x) => x.key))); render();
    });
    function draw() {
      const pool = rolls.filter((x) => !x.roll.projekt || x.roll.projekt === p.id || !D.projects().some((q) => q.id === x.roll.projekt)), order = (x) => (x.roll.locationId === id ? 0 : isPrinter(x.roll.locationId) ? 2 : 1), picked = takeFor(p, pool, order);
      get = pool.filter((x) => picked.has(x.key) && x.roll.locationId !== id);
      list.replaceChildren(...p.lines.flatMap((l) => { const c = D.card(l.cardId); if (!c) return []; const mine = pool.filter((x) => picked.has(x.key) && x.card.id === c.id);
        return mine.length ? mine.map((x) => row({ card: c, level: D.fill(x.roll), name: c.color, sub: [brandOf(c), c.name].join(" · "), value: x.roll.locationId === id ? "" : spot(x.roll, x.key, map) || "Ohne Lagerplatz", state: x.roll.locationId === id ? "Schon im Drucker" : "Holen", tone: x.roll.locationId === id ? "good" : "warn" })) : [row({ card: c, level: "leer", name: c.color, sub: [brandOf(c), c.name].join(" · "), state: "Keine Rolle da", tone: "warn" })]; }));
      const much = get.length > free.length; hint.hidden = !much; hint.textContent = !much ? "" : "Du brauchst " + get.length + (get.length === 1 ? " Platz" : " Plätze") + ", frei " + (free.length === 1 ? "ist 1" : "sind " + free.length) + ". Lagere zuerst Rollen ein.";
      ok.disabled = much || !get.length; ok.textContent = get.length ? rollCount(get.length) + " einlegen" : "Alles liegt schon bereit";
    }
    draw();
  }
  // Etiketten eines Lagerorts: Liste nach Platz, ein Klick öffnet das fertige Etikett.
  function placeLabels(id) {
    const map = D.slotMap(), due = new Set(labelsDue().map((x) => x.key)), all = D.allRolls().map((x) => ({ ...x, at: fixedSpot(x, map) })).filter((x) => x.at?.id === id).sort((a, b) => a.at.nr - b.at.nr);
    if (!all.length || !D.placeCode(id)) return [note(D.placeCode(id) ? "Hier hat noch keine Rolle einen festen Platz." : "Damit der Platz auf das Etikett kommt, braucht „" + D.placeName(id) + "“ ein Kürzel und eine Anzahl an Plätzen."), !D.placeCode(id) && unten(button("Lagerort bearbeiten", () => go(placeHref(id, "bearbeiten"))))];
    return [note("Welches Etikett möchtest du drucken?"), h("div", { class: "list" }, all.map((x) => row({ card: x.card, level: D.fill(x.roll), name: x.card.color, sub: [brandOf(x.card), x.card.name].join(" · "), value: D.slotCode(id, x.at.nr), state: due.has(x.key) ? "Neu nötig" : "", tone: "warn", href: "etikett/" + enc(x.card.id) + "/" + enc(D.slotCode(id, x.at.nr)) })))];
  }
  // Rollen im Regal antippen, Ziel wählen, alle auf einmal verschieben. Am Mac geht auch Ziehen mit der Maus (Leons Wunsch).
  function marker(box, id) {
    if (box.classList.contains("marking")) return render();
    const bar = box.querySelector(".move-bar"), dots = box.querySelector(".dots"), here = D.allRolls().filter((x) => (box.dataset.place ? x.roll.locationId === id : !D.places().some((p) => p.id === x.roll.locationId)));
    const picked = new Set(), printers = D.places().filter((p) => p.drucker), back = here.map((x) => home(x.roll)?.id).find(Boolean);
    const target = select(placeOptions("Ziel wählen").filter(([v]) => v !== id || !v), isPrinter(id) ? back ?? "" : printers.length === 1 ? printers[0].id : ""), go2 = button("", async () => {
      if (await moveRolls([...picked].map((k) => here.find((x) => x.key === k)), id, target.value)) render();
    });
    const paint = () => { go2.disabled = !picked.size || !target.value; go2.textContent = picked.size ? rollCount(picked.size) + " verschieben" : "Rollen antippen"; };
    target.onchange = paint; paint();
    box.classList.add("marking"); dots.replaceWith(h("button", { type: "button", class: "move-start", onclick: () => render() }, "Abbrechen")); bar.hidden = false;
    bar.replaceChildren(field("Verschieben nach", target), go2);
    const all = box.querySelectorAll("[data-key]");
    for (const el of all) { el.setAttribute("role", "checkbox"); el.setAttribute("aria-checked", "false"); }
    box.addEventListener("click", (e) => {
      const el = e.target.closest("[data-key]"); if (!el) return;
      e.preventDefault(); const k = el.dataset.key, on = !picked.has(k);
      on ? picked.add(k) : picked.delete(k); el.classList.toggle("picked", on); el.setAttribute("aria-checked", String(on)); paint();
    });
  }
  // Verschiebt mehrere Rollen. Ergebnis: true, wenn gespeichert wurde.
  async function moveRolls(old, id, to) {
    // Rollen mit reserviertem Platz gehen auf Wunsch dorthin zurück statt an den gewählten Ort.
    const kept = isPrinter(to) ? [] : old.filter((x) => { const at = keptSlot(x); return at && at.id !== to; });
    let back = false;
    if (kept.length) {
      const a = await ask("Reservierter Platz", (kept.length === 1 ? "Eine Rolle hat" : kept.length + " Rollen haben") + " noch einen reservierten Platz: " + kept.map((x) => slotName(x.roll.heim, Number(x.roll.heimfach))).join(", ") + ".", [["heim", "Dorthin zurücklegen", ""], ["neu", "Umlagern nach „" + D.placeName(to) + "“"], ["", "Abbrechen", "plain"]]);
      if (!a) return false;
      back = a === "heim";
    }
    const goal = (x) => (back && kept.includes(x) ? x.roll.heim : to), answer = await room(new Map([[to, newcomers(old.filter((x) => goal(x) === to), to)]]));
    if (answer.startsWith("umlagern:")) { go("umlagern/" + enc(answer.slice(9))); return false; }
    if (answer !== "ok") return false;
    const moved = commit(D.rollWrites(new Map(old.map((x) => [x.key, relocate(x, goal(x))]))));
    if (!moved) return false;
    const after = (text, ids) => { const say = () => toast(text + (draft && moved.some((x) => x.code && !x.fits) ? " Neue Etiketten: unter „Scan & Druck“." : ""), undoMoves(old, old.map((x) => x.key))); say(); if (draft) { remind(ids); return true; } setTimeout(async () => { if (!await offerLabels(moved, say)) remind(ids); }); return true; }; // erst nach dem Seitenwechsel, der schließt offene Fenster
    if (back) return after(rollCount(old.length) + " verschoben, " + kept.length + " auf den reservierten Platz.", [id, to, ...kept.map((x) => x.roll.heim)]);
    const nr = D.slotMap(), got = old.map((x) => nr.get(x.key)).filter(Boolean).map((n) => slotName(to, n).replace(/^Platz /, ""));
    return after(rollCount(old.length) + " in „" + D.placeName(to) + "“ gelegt" + (got.length ? ", Platz " + got.join(", ") : "") + ".", [id, to]);
  }
  /* Im Drucker behält eine Rolle ihren Platz im Lagerort (heim, heimfach). So stimmt das Etikett auf der Dose immer. */
  const isPrinter = (id) => !!D.places().find((p) => p.id === id)?.drucker;
  const home = (r) => (r.heimfach && D.places().some((p) => p.id === r.heim) ? { id: r.heim, nr: Number(r.heimfach) } : null);
  const goesHome = (r, to) => { const at = home(r); return at?.id === to && !D.slots(to).at.has(at.nr); };
  const newcomers = (list, to) => list.filter((x) => x.roll.locationId !== to && !goesHome(x.roll, to)).length;
  function relocate(x, to, nr) {
    const r = x.roll, now = D.slotMap().get(x.key), at = home(r) ?? (now && !isPrinter(r.locationId) ? { id: r.locationId, nr: now } : null);
    if (isPrinter(to)) return { locationId: to, ...(nr ? { fach: nr } : {}), heim: at?.id, heimfach: at?.nr };
    return { locationId: to, ...(nr || at?.id === to ? { fach: nr || at.nr } : {}), heim: undefined, heimfach: undefined, projekt: undefined };
  }
  // Ein reservierter Platz wird nur nach Rückfrage vergeben. Ergebnis: Rolle, die ihn verliert, null oder false.
  async function claim(id, nr, key) {
    const { at, back } = D.slots(id), x = back.get(nr);
    if (!x || x.key === key || at.has(nr)) return null;
    const where = x.roll.projekt ? "in einem Projekt" : "im Drucker";
    return await ask(slotName(id, nr) + " ist reserviert", "Der Platz gehört zu „" + D.label(x.card) + "“, die Rolle ist gerade " + where + ".", [["", "Anderen Platz wählen"], ["ja", "Trotzdem hier hinlegen", "plain deep"]]) ? x : false;
  }
  // Leere Rolle: Sie merkt sich ihren Platz im Lagerort, damit man sie zurückholen kann.
  function emptied(x) {
    const r = x.roll, now = D.slotMap().get(x.key), at = home(r) ?? (isPrinter(r.locationId) ? null : { id: r.locationId, nr: now });
    return { archived: true, locationId: at?.id ?? "", altfach: at?.nr, leerSeit: Date.now(), altesEtikett: undefined, heim: undefined, heimfach: undefined, projekt: undefined };
  }
  /* Etikett: Zieht eine Rolle auf einen anderen festen Platz um, merkt sie sich in altesEtikett, was noch auf der Dose steht.
     Der Drucker zählt nicht, dort bleibt der feste Platz und damit das Etikett gültig. */
  const fixedSpot = (x, map) => home(x.roll) ?? (map.get(x.key) && !isPrinter(x.roll.locationId) ? { id: x.roll.locationId, nr: map.get(x.key) } : null);
  const labelCode = (x, map = D.slotMap()) => { const at = fixedSpot(x, map); return at ? D.slotCode(at.id, at.nr) : ""; };
  const spotKey = (at) => (at ? at.id + "|" + at.nr : "");
  const labelCodes = () => { const map = D.slotMap(); return new Map(D.allRolls().map((x) => [x.key, { code: labelCode(x, map), spot: spotKey(fixedSpot(x, map)) }])); };
  const labelsDue = () => { const map = D.slotMap(); return D.allRolls().map((x) => ({ ...x, code: labelCode(x, map) })).filter((x) => x.code && x.roll.altesEtikett !== undefined && x.roll.altesEtikett !== x.code); };
  // Speichert Umzüge und den Vermerk „neues Etikett nötig“ in einem Zug. Liefert die umgezogenen Rollen oder null.
  function commit(writes, before = labelCodes()) {
    const { moved, marks } = D.plan(writes, () => markLabels(before));
    return write([...new Map([...writes, ...marks])]) ? moved : null;
  }
  // before: feste Plätze vor dem Umzug. Liefert alle umgezogenen Rollen. fits: Auf der Dose steht der neue Platz schon.
  function markLabels(before) {
    const map = D.slotMap(), todo = new Map(), moved = [];
    for (const x of D.allRolls()) {
      const at = fixedSpot(x, map), code = labelCode(x, map), old = before.get(x.key);
      if (!old || old.spot === spotKey(at)) continue;
      const printed = x.roll.altesEtikett ?? old.code, fits = !!code && printed === code;
      if (old.code !== code) todo.set(x.key, { altesEtikett: fits ? undefined : printed });
      if (at && (code || old.spot)) moved.push({ ...x, code, printed, fits, place: at.id });
    }
    return { moved, marks: D.rollWrites(todo) };
  }
  const labelHref = (x) => "etikett/" + enc(x.card.id) + "/" + enc(x.code);
  // Führt nach dem Umlagern zum neuen Etikett. Ergebnis: true, wenn die Etikettseite offen ist.
  async function offerLabels(moved, later) {
    const all = moved, name = (x) => "„" + D.label(x.card) + "“";
    moved = all.filter((x) => x.code && !x.fits);
    if (!moved.length) {
      const back = all.find((x) => x.fits), bare = all.find((x) => !x.code);
      if (!back && !bare) return false;
      const a = back ? await ask("Etikett passt wieder", name(back) + " liegt jetzt auf " + back.code + ". Für diesen Platz gibt es schon ein Etikett, seitdem wurde kein neues gedruckt.", [["neu", "Etikett " + back.code + " trotzdem drucken", ""], ["", "Fertig"]])
        : await ask("Umgelagert", name(bare) + " liegt jetzt auf " + spot({ locationId: bare.place }, bare.key) + ". Damit der Platz auf das Etikett kommt, braucht „" + D.placeName(bare.place) + "“ ein Kürzel, zum Beispiel S.", [["kurz", "Kürzel vergeben", ""], ["", "Später"]]);
      if (a) { go(back ? labelHref(back) : "einstellungen/lagerorte"); return true; }
      later?.(); return false;
    }
    const line = (x) => "„" + D.label(x.card) + "“: " + (x.printed ? "bisher " + x.printed + ", jetzt " + x.code : "jetzt " + x.code) + ".";
    const a = await ask(moved.length === 1 ? "Neues Etikett nötig" : "Neue Etiketten nötig", moved.map(line), [["ja", moved.length === 1 ? "Etikett " + moved[0].code + " drucken" : moved.length + " Etiketten drucken", ""], ["", "Später"]]);
    if (a) { go(labelHref(moved[0])); return true; }
    later?.(); return false;
  }
  const lastEmpty = (c) => c.all.filter((r) => r.archived).sort((a, b) => (b.leerSeit ?? 0) - (a.leerSeit ?? 0))[0];
  const slotName = (id, nr) => D.slotName(id, nr);
  const isFree = (id, nr, key) => { const { size, at, back } = D.slots(id); return nr >= 1 && (nr <= size || (nr === D.HOLD && D.holder(id))) && !at.has(nr) && (!back.has(nr) || back.get(nr).key === key); };
  const nextFree = (id, key) => Array.from({ length: D.slotCount(id) || 0 }, (_, i) => i + 1).find((n) => isFree(id, n, key)) ?? 0;
  // Lagerort und Platz wählen. s.to und s.nr sind null, solange nichts gewählt ist. nr 0 heißt: nächster freier Platz.
  function placePicker(s, { x, printers = false, swap, must, paint }) {
    const box = h("div", { class: "fields" });
    const draw = () => {
      const place = select([...(s.to === null ? [["?", "Bitte wählen"]] : []), ...placeOptions(undefined, printers), [NEWPLACE, "Neuer Lagerort …"]], s.to ?? "?", async (v) => {
        if (v === "?") return;
        if (v === NEWPLACE) { v = await askPlace(); if (!v) return draw(); }
        s.to = v; s.nr = must ? null : 0; draw();
      });
      const { size, at, back } = D.slots(s.to ?? ""), own = x && home(x.roll), auto = own?.id === s.to ? own.nr : nextFree(s.to ?? "", x?.key), list = [];
      for (const n of [...Array.from({ length: size }, (_, i) => i + 1), ...(D.holder(s.to) ? [D.HOLD] : [])]) {
        const other = at.get(n), code = slotName(s.to, n);
        if (other && other.key === x?.key) list.push([String(n), code + " (jetzt)"]);
        else if (other) swap && list.push([String(n), code + " (tauschen mit " + other.card.name + " " + other.card.color + ")"]);
        else if (back.has(n) && back.get(n).key !== x?.key) swap && list.push([String(n), code + " (reserviert)"]);
        else list.push([String(n), code + " (frei)"]);
      }
      if (s.nr && !list.some(([n]) => n === String(s.nr))) s.nr = must ? null : 0;
      if (s.nr === null && size && !auto) s.nr = 0;
      s.auto = size ? auto : 0; s.ready = s.to !== null && (s.nr !== null || !size || s.count > 1);
      const number = (size > 0 || D.holder(s.to)) && !(s.count > 1) && select([...(s.nr === null ? [["", "Bitte wählen"]] : []), ["0", auto ? (own?.id === s.to ? "Reserviert: " : "Nächster freier: ") + slotName(s.to, auto) : "Kein Platz frei"], ...list], String(s.nr ?? ""), (v) => { s.nr = v === "" ? null : Number(v); draw(); });
      box.replaceChildren(field("Lagerort", place), ...(number ? [field("Platz", number)] : [])); paint?.();
    };
    s.draw = draw; draw();
    return box;
  }
  // Fenster von unten mit Feldern. save liefert false, wenn es offen bleiben soll.
  function sheet(title, parts, save) {
    const d = h("dialog", { class: "sheet", "aria-label": title }), close = () => { d.close(); d.remove(); }, ok = h("button", { class: "button" }, "Speichern");
    d.append(h("form", { onsubmit: async (e) => { e.preventDefault(); if (await save(close) !== false && d.open) close(); } }, h("h2", {}, title), ...[parts].flat().filter(Boolean), ok, button("Abbrechen", close, "soft")));
    d.addEventListener("cancel", () => d.remove());
    document.body.append(d); d.showModal();
    return ok;
  }
  function changePlace(c, r) {
    const key = c.id + "|" + r.id, s = { to: r.locationId ?? "", nr: D.slotMap().get(key) ?? 0 };
    sheet("Lagerort ändern", h("div", { class: "card" }, placePicker(s, { x: { key, roll: r }, printers: true, swap: true })), (close) => {
      // „Nächster freier: S01“ heißt genau S01, auch wenn die Rolle schon in diesem Lagerort liegt.
      const nr = s.nr || s.auto, now = D.slotMap().get(key), at = spot(r, key);
      close();
      if (s.to !== (r.locationId ?? "") || (nr && nr !== now)) return drop(key, s.to, nr, true);
      toast(s.to && D.slotCount(s.to) && !now ? "In „" + D.placeName(s.to) + "“ ist kein Platz frei. Die Rolle bleibt ohne Nummer." : "Nichts geändert: " + at + ".");
    });
  }
  const LEFT = D.STEPS.map((v) => [v, v + " %"]);
  // Eine Angabe von Hand ersetzt den Wert aus dem AMS, bis wieder abgeglichen wird.
  const amount = (v) => ({ rest: v ? Number(v) : undefined, restAm: undefined, waage: undefined });
  // Prozent auf der Rolle. Am Mac zeigt ein Klick die Gramm.
  function amountRow(c, r) {
    const w = D.weighed(r), used = w && w.g - D.gramsLeft(c, r);
    if (D.percent(r) === null || (phone && !r.restAm && !w)) return h("div", { id: "amount-row", hidden: true });
    let g = !!w; const text = () => (g ? (w && used <= 0 ? "" : "etwa ") + D.gramsLeft(c, r) + " g" : D.restText(r));
    const e = row({ name: w ? "Gewogen" : r.restAm ? "Aus dem AMS" : "Auf der Rolle", sub: w ? "Am " + new Date(w.am).toLocaleDateString("de-DE", { dateStyle: "medium" }) + (used > 0 ? ", seitdem " + used + " g verbraucht" : "") : r.restAm ? "Stand " + new Date(r.restAm).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" }) : "", value: text(), onclick: phone ? undefined : () => { g = !g; e.querySelector(".row-side span").textContent = text(); } });
    if (!phone) e.title = "Klicken für Gramm oder Prozent";
    return h("div", { class: "list space", id: "amount-row" }, e);
  }
  /* Wiegen: Waage ablesen, Leergewicht abziehen, speichern. */
  const TARE = [["180", "SUNLU V2 · 180 g"], ["220", "SUNLU V2 mit Bambu-Refill · 220 g"], ["245", "Bambu-Rolle · 245 g"], ["", "Andere Rolle"]];
  // Leergewicht: wie zuletzt bei dieser Rolle, sonst nach Marke, sonst wie zuletzt bei einer Rolle derselben Marke.
  function tareOf(c, r) {
    const own = D.weighed(r)?.leer; if (own) return own;
    if (c.factory) return 245; if (c.vendor === "SUNLU") return 180;
    return (c.vendor && D.cards().filter((x) => x.vendor === c.vendor).flatMap((x) => x.all.map(D.weighed)).filter(Boolean).sort((a, b) => b.am - a.am)[0]?.leer) || 0;
  }
  function weigh(c, r) {
    const full = D.full(c), first = tareOf(c, r), num = (e) => (e.value.trim() === "" ? NaN : e.valueAsNumber), gram = (props) => h("input", { type: "number", min: 0, step: "any", inputmode: "decimal", ...props });
    const scale = gram({ placeholder: "z. B. 580" }), tare = gram({ value: first || "" }), out = h("p", { role: "status", id: "weigh-out" });
    const known = TARE.some(([v]) => v && Number(v) === first), pick = select(TARE, known ? String(first) : "", () => { own.hidden = !!pick.value; if (pick.value) tare.value = pick.value; else { tare.value = ""; tare.focus(); } check(); });
    const own = field("Leergewicht in Gramm", tare, c.vendor ? "Merkt sich die App für " + c.vendor : "Gewicht der Rolle ohne Filament"); own.hidden = !!pick.value;
    const left = () => { const n = num(scale) - num(tare); return num(tare) > 0 && n >= 0 && n <= full * 1.05 ? Math.min(full, Math.round(n)) : null; };
    const check = () => {
      const n = num(scale) - num(tare), g = left(); ok.disabled = g === null; out.className = !isNaN(n) && num(tare) > 0 && g === null ? "warn" : "";
      out.replaceChildren(isNaN(n) || !(num(tare) > 0) ? "" : g !== null ? h("strong", {}, g + " g Filament übrig") : n < 0 ? "Das ist weniger als die leere Rolle. Stimmt die Auswahl?" : "Das wären " + Math.round(n) + " g Filament, auf die Rolle passen " + full + " g. Stimmt die Auswahl?");
    };
    scale.addEventListener("input", check); tare.addEventListener("input", check);
    const ok = sheet("Wiegen", [note(D.label(c)), h("div", { class: "card" }, field("Was zeigt die Waage an? (g)", scale), out, field("Leere Rolle", pick), own)], () => {
      const g = left(); if (g === null) return false;
      if (!write(D.rollWrites(new Map([[c.id + "|" + r.id, { waage: [Date.now(), g, Math.round((g / full) * 10000) / 100, num(tare)] }]])))) return false;
      toast(g + " g gespeichert."); render();
    });
    check(); scale.focus();
  }
  // Holt die zuletzt geleerte Rolle zurück. Gibt es keine, entsteht eine neue.
  async function restore(c, to, nr, rest) {
    const r = lastEmpty(c), lost = nr ? await claim(to, nr) : null;
    if (lost === false) return false;
    if (!nr) { const a = await room(new Map([[to, 1]])); if (a.startsWith("umlagern:")) { go("umlagern/" + enc(a.slice(9))); return true; } if (a !== "ok") return false; nr = nextFree(to) || undefined; }
    const bought = D.buy(c.id), fresh = r ? null : { ...D.newRolls(to, 1)[0], rest: Number(rest), ...(nr ? { fach: nr } : {}) }, key = c.id + "|" + (r ?? fresh).id, todo = new Map();
    if (r) todo.set(key, { archived: undefined, altfach: undefined, leerSeit: undefined, ...amount(rest), locationId: to, fach: nr });
    if (lost) todo.set(lost.key, { heimfach: undefined });
    const moved = commit([...D.rollWrites(todo), ...(fresh ? [[D.STOCK + c.id, [...D.stock(c.id), fresh]]] : []), D.buyWrite(c.id, false)], new Map([[key, r?.altfach ? { code: D.slotCode(r.locationId, r.altfach), spot: r.locationId + "|" + r.altfach } : { code: "", spot: "" }]]));
    if (!moved) return false;
    const undo = r && !lost && (() => { if (write([...D.rollWrites(new Map([[key, Object.fromEntries(["archived", "altfach", "leerSeit", "rest", "restAm", "waage", "locationId", "fach", "altesEtikett"].map((k) => [k, r[k]]))]])), D.buyWrite(c.id, bought)])) render(); });
    const text = c.name + " " + c.color + " ist zurück: " + spot({ locationId: to }, key) + ".", say = () => toast(text, undo || undefined);
    say(); render(); offerLabels(moved, say).then((open) => open || remind([to]));
    return true;
  }
  function bringBack(c) {
    const r = lastEmpty(c), old = shelfPlaces().some((p) => p.id === r.locationId) && r.altfach ? { to: r.locationId, nr: r.altfach } : null, free = old && isFree(old.to, old.nr);
    const s = { to: shelfPlaces().length === 1 ? shelfPlaces()[0].id : shelfPlaces().length ? null : "", nr: null }; let rest = "", way = free ? "" : "neu", ok;
    const paint = () => { if (ok) ok.disabled = !rest || !way || (way === "neu" && !s.ready); };
    const fresh = h("div", { class: "card", hidden: way !== "neu" }, placePicker(s, { must: true, paint }));
    ok = sheet("Rolle zurückholen", [h("h3", {}, "Wie viel ist noch drauf?"), segment(LEFT, "", (v) => { rest = v; paint(); }, "Restmenge"),
      h("h3", {}, "Wohin damit?"), free ? segment([["alt", "Alter Platz " + slotName(old.to, old.nr)], ["neu", "Anderer Platz"]], "", (v) => { way = v; fresh.hidden = v !== "neu"; paint(); }, "Alter oder anderer Platz") : old && note("Der alte Platz " + slotName(old.to, old.nr) + " ist nicht mehr frei."), fresh],
    () => restore(c, way === "alt" ? old.to : s.to, way === "alt" ? old.nr : s.nr, rest));
    paint();
  }
  // Am Mac: ein leeres Filament auf einen Platz ziehen.
  async function dropEmpty(c, to, nr) {
    if (nr && D.slots(to).at.has(nr)) return toast(slotName(to, nr) + " ist belegt. Ziehe die Rolle auf einen freien Platz.");
    const rest = await ask("Wie viel ist auf der Rolle?", "„" + D.label(c) + "“ kommt zurück in den Bestand" + (nr ? ", Platz " + slotName(to, nr).replace(/^Platz /, "") : "") + ".", [...LEFT, ["", "Abbrechen", "plain"]]);
    if (rest) restore(c, to, nr, rest);
  }
  const KEEP = ["locationId", "fach", "heim", "heimfach", "projekt", "altesEtikett"];
  const undoMoves = (rolls, keys) => () => { if (write(D.rollWrites(new Map(rolls.filter((r) => keys.includes(r.key)).map((r) => [r.key, Object.fromEntries(KEEP.map((k) => [k, r.roll[k]]))]))))) render(); };
  // Fester Platz einer Rolle, die gerade im Drucker oder im Projekt ist. Leer, wenn dort schon etwas anderes liegt.
  const keptSlot = (x) => { const at = home(x.roll), there = at && D.slots(at.id).at.get(at.nr); return at && !there ? at : null; };
  // Legt eine Rolle auf einen Platz. Ist er belegt, tauschen die beiden Rollen.
  // sure: Die Person hat den neuen Platz schon ausdrücklich gewählt, dann entfällt die Frage „Umlagern?“.
  async function drop(key, id, nr, sure) {
    const rolls = D.allRolls(), x = rolls.find((r) => r.key === key), from = x?.roll.locationId ?? "", was = D.slotMap(rolls).get(key);
    if (!x || (from === id && (!nr || nr === was))) return;
    const own = keptSlot(x);
    if (own && !isPrinter(id) && !(id === own.id && (!nr || nr === own.nr))) {
      const code = slotName(own.id, own.nr), goal = nr ? slotName(id, nr) : "„" + D.placeName(id) + "“", there = nr ? D.slots(id, rolls).at.get(nr) : null;
      const a = await ask(code + " ist für diese Rolle reserviert", "Der feste Platz von „" + D.label(x.card) + "“ ist " + code + " in „" + D.placeName(own.id) + "“. " + (there ? "Auf " + goal + " liegt „" + D.label(there.card) + "“. Tauschst du die beiden, tauschen sie auch die festen Plätze und beide Etiketten stimmen nicht mehr." : "Legst du sie woanders hin, wird " + code + " frei und das Etikett stimmt nicht mehr."), [["heim", "Zurück auf " + code, ""], ["neu", (nr ? "Neuer fester Platz: " : "Umlagern nach ") + goal], ["", "Abbrechen", "plain"]]);
      if (!a) return;
      if (a === "heim") { id = own.id; nr = own.nr; }
      sure = true;
    }
    const other = nr ? D.slots(id, rolls).at.get(nr) : null, lost = nr ? await claim(id, nr, key) : null;
    if (lost === false) return;
    if (!nr && newcomers([x], id)) { const a = await room(new Map([[id, 1]])); if (a.startsWith("umlagern:")) return go("umlagern/" + enc(a.slice(9))); if (a !== "ok") return; }
    if (!sure && was && !isPrinter(from) && !isPrinter(id)) {
      const goal = nr ? slotName(id, nr) : "„" + D.placeName(id) + "“", label = D.placeCode(from) || D.placeCode(id);
      if (!await ask("Umlagern?", ["„" + D.label(x.card) + "“ zieht von " + slotName(from, was) + (id ? " nach " + goal : " in „Ohne Lagerplatz“") + " um.", other && "Dort liegt „" + D.label(other.card) + "“. Die beiden tauschen die Plätze.", label && id && !(nr && x.roll.altesEtikett === D.slotCode(id, nr)) && (other ? "Danach brauchen beide ein neues Etikett." : "Danach braucht die Rolle ein neues Etikett.")].filter(Boolean), [["ja", "Umlagern", ""], ["", "Abbrechen"]])) return;
    }
    const todo = new Map([[key, relocate(x, id, nr)]]);
    if (lost) todo.set(lost.key, { heimfach: undefined });
    let sent = "";
    if (other && isPrinter(id) && !isPrinter(from)) {
      // Im Drucker abgelöst: Die andere Rolle geht auf ihren eigenen Platz, sonst auf den nächsten freien.
      const at = home(other.roll), to = at?.id ?? from;
      if (!at && newcomers([other], to)) { const a = await room(new Map([[to, 1]])); if (a.startsWith("umlagern:")) return go("umlagern/" + enc(a.slice(9))); if (a !== "ok") return; }
      todo.set(other.key, relocate(other, to)); sent = to;
    } else if (other) {
      todo.set(other.key, relocate(other, from, was));
      // Aus dem Drucker auf einen belegten Platz: Die Rollen tauschen auch ihre festen Plätze.
      if (isPrinter(from) && !isPrinter(id)) { const at = home(x.roll); Object.assign(todo.get(other.key), { heim: at?.id, heimfach: at?.nr }); }
    }
    let moved = commit(D.rollWrites(todo));
    if (!moved) return;
    const undo = undoMoves(rolls, [...todo.keys()]);
    moved = moved.sort((a, b) => (b.key === key) - (a.key === key)); const text = sent ? x.card.color + ": " + spot({ locationId: id }, key) + ". " + other.card.color + ": " + spot({ locationId: sent }, other.key) : other ? x.card.color + " und " + other.card.color + " getauscht." : x.card.name + " " + x.card.color + ": " + spot({ locationId: id }, key), say = () => toast(text, undo);
    say(); render();
    if (!await offerLabels(moved, say)) remind([from, id, sent].filter(Boolean));
  }
  // Ziehen gibt es nur mit der Maus. Am iPhone verschiebt man über die drei Punkte am Lagerort (Leons Wunsch).
  function dragging(root) {
    let held = null, skipClick = false;
    const goal = (el) => { const slot = el?.closest?.("[data-nr]"), place = el?.closest?.("[data-place]"); return place && root.contains(place) ? { el: slot ?? place, id: place.dataset.place, nr: slot ? Number(slot.dataset.nr) : 0 } : null; };
    const mark = (el) => { root.querySelector(".over")?.classList.remove("over"); el?.classList.add("over"); };
    const end = () => { if (!held) return; held.ghost?.remove(); held.el.classList.remove("moving"); held.fan?.classList.remove("weg"); mark(null); cancelAnimationFrame(held.frame); held = null; removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", end); removeEventListener("keydown", esc); };
    const esc = (e) => { if (e.key === "Escape") end(); };
    function edge() {
      if (!held?.ghost) return;
      const y = held.y, step = y < 90 ? -8 : y > innerHeight - 70 ? 8 : 0;
      if (step) { scrollBy(0, step); mark(goal(document.elementFromPoint(held.x, y))?.el); }
      held.frame = requestAnimationFrame(edge);
    }
    function lift() {
      held.ghost = h("div", { class: "ghost", "aria-hidden": "true" }, (held.el.querySelector(".spool") ?? spool(D.card(held.el.dataset.key.split("|")[0])?.hex ?? "", "100")).cloneNode(true));
      document.body.append(held.ghost); held.el.classList.add("moving"); held.fan = held.el.closest(".faecher"); held.fan?.classList.add("weg"); place(); edge();
    }
    function place() { held.ghost.style.transform = "translate(" + held.x + "px," + held.y + "px)"; mark(goal(document.elementFromPoint(held.x, held.y))?.el); }
    function move(e) {
      if (!held || e.pointerId !== held.id) return;
      held.x = e.clientX; held.y = e.clientY;
      if (held.ghost) return place();
      if (Math.hypot(e.clientX - held.x0, e.clientY - held.y0) >= 6) lift();
    }
    function up(e) {
      if (!held || e.pointerId !== held.id) return;
      const key = held.el.dataset.key, was = !!held.ghost, to = was && goal(document.elementFromPoint(e.clientX, e.clientY));
      end();
      if (was) { skipClick = true; setTimeout(() => { skipClick = false; }, 60); }
      if (to) key.startsWith("leer:") ? to.id && dropEmpty(D.card(key.slice(5)), to.id, to.nr) : drop(key, to.id, to.nr);
    }
    root.addEventListener("pointerdown", (e) => {
      const el = e.target.closest("[data-key]");
      if (!el || held || e.button !== 0 || e.pointerType !== "mouse" || el.closest(".marking")) return;
      held = { el, id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY };
      addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", end); addEventListener("keydown", esc);
    });
    root.addEventListener("dragstart", (e) => e.preventDefault());
    root.addEventListener("click", (e) => { if (skipClick) { e.preventDefault(); e.stopPropagation(); } }, true);
  }
  function pagePlaces() {
    head(areaName() || "Bestand");
    const none = D.cards().filter((c) => !c.rolls.length), some = D.places().length > 0; foot = () => [h("div", { class: "under" }, capacityLine(), some && zoomer())];
    return some && small() ? tiles() : shelves(none);
  }
  function pageMove(id) {
    if (id === "ohne") id = "";
    if (id && D.places().some((p) => p.id === id)) return pagePlace(id, "umlagern");
    head("Ohne Lagerplatz", "bestand", "", "", areaName() || "Bestand"); return moveParts("");
  }
  function moveParts(id) {
    const map = D.slotMap(), here = D.allRolls().filter(lyingIn(id)).sort((a, b) => (map.get(a.key) ?? 999) - (map.get(b.key) ?? 999)), picked = new Set();
    if (!here.length) return note("Hier liegt gerade keine Rolle.");
    const target = select(placeOptions("Ziel wählen").filter(([v]) => v !== id || !v), ""), go2 = button("Umlagern", run);
    const paint = () => { go2.disabled = !picked.size || !target.value; go2.textContent = picked.size ? rollCount(picked.size) + " umlagern" : "Rollen auswählen"; };
    target.onchange = paint; paint();
    async function run() {
      if (!await moveRolls(here.filter((x) => picked.has(x.key)), id, target.value)) return;
      // Wer beim Anlegen Platz schaffen musste, macht danach mit seinem Entwurf weiter.
      go(draft ? "anlegen" + (draftFor ? "/" + enc(draftFor) : "") : "bestand");
    }
    return [note("Tippe auf die Rollen und wähle dann das Ziel."), h("div", { class: "felder" }, here.map((x) => pickTile(x, picked, paint, map.has(x.key) ? slotName(id, map.get(x.key)) : ""))), h("div", { class: "card schmal" }, field("Ziel", target)), unten(go2, isPrinter(id) && button("Alle einlagern", () => storeAll(id), "soft"))];
  }
  // Eine Rolle zum Ankreuzen, als Feld mit Bild.
  const pickTile = (x, picked, paint, where) => h("label", { class: "slot wahl", title: D.label(x.card) }, h("input", { type: "checkbox", "aria-label": D.label(x.card), checked: picked.has(x.key), onchange: (e) => { e.target.checked ? picked.add(x.key) : picked.delete(x.key); paint(); } }), reel(x.card, D.fill(x.roll)), h("strong", {}, x.card.color), h("small", {}, brandOf(x.card)), h("small", {}, x.card.name), where && h("em", {}, where));

  /* ---------- Filament ---------- */
  const rollHref = (c, r) => "filament/" + enc(c.id) + "/rolle/" + enc(r.id);
    // Eine Rolle: alles auf einer Seite. Mehrere Rollen: erst die Liste, dann die gewählte Rolle.
  // Reiter: Rolle, Trocknen, Druckwerte, Etikett, Angaben. Die gewählte Rolle bleibt beim Umblättern dieselbe.
  const rollNow = new Map(); let origin = null; // origin: von wo das Filament geöffnet wurde
  const rollOf = (c, id) => { const r = c.rolls.find((x) => x.id === (id ?? rollNow.get(c.id))) ?? c.rolls[0] ?? null; r && rollNow.set(c.id, r.id); return r; };
  function cardFolder(c, on, r = rollOf(c)) {
    const [to, name] = origin ?? [stockView, "Bestand"], base = "filament/" + enc(c.id), key = r && c.id + "|" + r.id;
    head(c.name, to, [brandOf(c), c.color].filter(Boolean).join(" · "), "", name);
    folder("filament:" + c.id, on, [["rolle", r && c.rolls.length > 1 ? rollHref(c, r) : base, c.rolls.length > 1 ? "Rollen" : "Rolle", "spule"], r && ["trocknen", base + "/trocknen", "Trocknen", "pflege"], ["druckwerte", base + "/druckwerte", "Druckwerte", "temp"], ["etikett", "etikett/" + enc(c.id) + (r ? "/" + enc(labelCode({ card: c, roll: r, key }) || "ohne") : ""), "Etikett", "etikett"], ["angaben", base + "/angaben", "Angaben", "stift"]]);
  }
  // Bei mehreren Rollen steht oben, um welche es geht.
  const rollChoice = (c, r, to) => c.rolls.length > 1 && h("div", { class: "felder rollenwahl", role: "group", "aria-label": "Welche Rolle?" }, c.rolls.map((x) => { const e = tileOf({ card: c, level: D.fill(x), name: spot(x, c.id + "|" + x.id), lines: [D.restText(x) || OPEN], ...to(x) }); if (x === r) e.setAttribute("aria-current", "true"); return e; }));
  const bigRoll = (c, level) => { const e = h("span", { class: "spule-gross" }, spool(c.hex, level)); return e; };
  function pageCard(c, r = rollOf(c)) {
    cardFolder(c, "rolle", r);
    const [state, tone] = badge(c), says = h("p", { class: "lage " + (tone === "good" ? "" : tone) }, state || "Leer"), more = () => go("anlegen/" + enc(c.id));
    if (!r) return [mitte([bigRoll(c, "leer")], says, note(c.all.length ? "Dieses Filament ist leer. Druckwerte und Angaben bleiben gespeichert." : "Für dieses Filament ist noch keine Rolle angelegt. Druckwerte und Angaben sind gespeichert."),
      group("", row({ name: D.buy(c.id) ? "Nicht mehr nachkaufen" : "Zum Nachkaufen markieren", link: true, onclick: () => { if (write([D.buyWrite(c.id, !D.buy(c.id))])) render(); } }),
        row({ name: c.hidden ? "Im Bestand wieder zeigen" : "Im Bestand ausblenden", link: true, onclick: () => { if (write([D.cardWrite(c, { ausgeblendet: c.hidden ? "" : D.emptyMark(c.all) })])) { toast(c.hidden ? "Wird im Bestand wieder gezeigt." : "Ausgeblendet. Druckwerte und Angaben bleiben gespeichert."); render(); } } }))),
      unten(lastEmpty(c) ? button("Leere Rolle zurückholen", () => bringBack(c)) : button("Neue Rolle anlegen", more), lastEmpty(c) && button("Neue Rolle anlegen", more, "soft"))];
    return [studioHint === c.id && K.studioTip(c, () => { studioHint = ""; }), rollChoice(c, r, (x) => ({ href: rollHref(c, x) })),
      mitte([bigRoll(c, D.fill(r)), amountPart(c, r)], says, placePart(c, r)),
      unten(button("Wiegen", () => weigh(c, r)), button("Weitere Rolle anlegen", more, "soft"), lastEmpty(c) && button("Leere Rolle zurückholen", () => bringBack(c), "soft"))];
  }
  function pageDried(c, id) {
    const r = rollOf(c, id); cardFolder(c, "trocknen", r); if (!r) return note("Für dieses Filament ist keine Rolle da.");
    const key = c.id + "|" + r.id, rec = window.Hersteller.drying(c.specs.trocknung), last = D.lastDry(r), n = last && Math.max(0, Math.round((Date.parse(D.today()) - Date.parse(last)) / 864e5)), tip = [rec.temperature && rec.temperature + " °C", rec.hours && rec.hours + " Std."].filter(Boolean).join(" · ");
    const all = [...driedList(key)].filter((e) => e?.date).sort((a, b) => b.date.localeCompare(a.date)), due = last && n >= DRY_AGAIN;
    return [rollChoice(c, r, (x) => ({ onclick: () => { rollNow.set(c.id, x.id); render(); } })),
      mitte([dryPic(n), h("strong", { class: "zahl-gross" + (due ? " warn" : "") }, !last ? "Noch nie" : n === 0 ? "Heute" : n === 1 ? "Gestern" : "Vor " + n + " Tagen"), h("small", {}, !last ? "Noch keine Trocknung erfasst" : due ? "Bald wieder trocknen" : "Zuletzt getrocknet")],
        tip ? group("Empfehlung", row({ name: tip, sub: "Aus den Herstellerangaben" })) : group("Empfehlung", row({ name: "Fehlt noch", sub: "Trage ein, was der Hersteller rät", href: "filament/" + enc(c.id) + "/hersteller" })),
        all.length > 0 && group("Bisher", all.map((e) => row({ name: de(e.date), sub: e.device ?? "", value: [e.temperature && String(e.temperature).replace(".", ",") + " °C", e.hours && String(e.hours).replace(".", ",") + " Std."].filter(Boolean).join(" · ") })))),
      unten(button("Trocknung erfassen", () => dry(c, r, rec)), last && button("Trocknung löschen", () => undry(key), "plain danger-text"))];
  }
  // Uhr der letzten Trocknung: voll heißt frisch getrocknet, nach 30 Tagen ist sie leer.
  function dryPic(n) { const e = h("span", { class: "uhr", role: "img", "aria-label": n === "" || n === undefined ? "Noch nie getrocknet" : "Vor " + n + " Tagen getrocknet", style: "--p:" + (n === "" || n === undefined ? 0 : Math.max(0, 100 - (n / DRY_AGAIN) * 100)) }); e.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 3.5S6 10 6 14.2a6 6 0 0 0 12 0C18 10 12 3.5 12 3.5z"/></svg>'; return e; }
  function pageFacts(c) {
    cardFolder(c, "angaben");
    const s = c.specs, base = "filament/" + enc(c.id), miss = !s.druck || !s.druckbett || !s.trocknung;
    return [mitte([bigRoll(c, 100), h("strong", { class: "zahl-gross" }, c.color), h("small", {}, D.label(c))],
      group("Filament", row({ name: "Marke", value: brandOf(c) }), row({ name: "Material", value: c.material }), row({ name: "Düsengrößen", value: D.cardSizes(c).join(", ") + " mm" })),
      group("Herstellerangaben", [["druck", "Düse"], ["druckbett", "Druckbett"], ["trocknung", "Trocknung"]].map(([k, l]) => row({ name: l, value: s[k] || "Fehlt" })), row({ name: miss ? "Herstellerangaben ergänzen" : "Herstellerangaben ändern", link: true, onclick: () => go(base + "/hersteller") }))),
      unten(button("Bearbeiten", () => go(base + "/bearbeiten")))];
  }
  // Bambu Lab gilt immer als kalibriert. Bei allen anderen setzt die Person den Haken selbst, je Düse mit Werten.
  // Ampel: grün heißt kalibriert, gelb heißt noch nicht oder nicht auf allen benutzten Düsen.
  const calText = (c) => (D.state(c) === "bereit" ? "Kalibriert" : "Nicht kalibriert");
  function calDot(c) { const text = calText(c); return h("i", { class: "cal-dot" + (text === "Kalibriert" ? " on" : ""), role: "img", "aria-label": text, title: text }); }
  const calRow = () => row({ name: "Kalibrierung", value: "Kalibriert" });
  function calSwitch(c, x) {
    return segment([["", "Steht aus"], ["ja", "Kalibriert"]], x.values.kalibriert === "ja" ? "ja" : "", (k) => {
      if (write([[x.key, { ...D.profile(c.id, x.printer.id, x.nozzle.id), kalibriert: k }]])) toast(k ? "Als kalibriert gemerkt." : "Kalibrierung steht aus.");
      render();
    }, "Kalibrierung");
  }
  const VALUE_ROWS = [["duese1", "Düse, erste Schicht", "°C"], ["duese", "Düse", "°C"], ["platte", "Druckplatte", ""], ["bett1", "Druckbett, erste Schicht", "°C"], ["bett", "Druckbett", "°C"], ["flussverhaeltnis", "Flussverhältnis", ""], ["kWert", "K-Wert", ""], ["fluss", "Max. Volumengeschwindigkeit", "mm³/s"]];
  // Bambu Studio schreibt diese Zahlen mit Punkt, deshalb zeigt die App sie auch so. Gespeichert wird wie bisher mit Komma.
  const DOT = ["flussverhaeltnis", "fluss"], shown = (k, v) => (k === "kWert" ? D.kValue(v) : DOT.includes(k) && /^\d*,\d+$/.test(String(v).trim()) ? String(v).trim().replace(",", ".") : v);
  let chosen = "";
  function pageValues(c, edit) {
    cardFolder(c, "druckwerte"); if (edit) head("Druckwerte ändern", "filament/" + enc(c.id) + "/druckwerte", [brandOf(c), c.name, c.color].join(" · "), "", "Abbrechen");
    const all = D.profiles(c.id);
    if (!all.length) return [note("Richte zuerst deinen Drucker ein."), button("Drucker einrichten", () => go("einstellungen/drucker"))];
    const now = all.find((x) => x.key.replace(c.id, "") === chosen) ?? all.find((x) => D.hasValues(x.values)) ?? all[0], v = now.values;
    const pick = all.length > 1 && !edit && h("div", { class: "card" }, field("Drucker und Düse", select(all.map((x) => [x.key.replace(c.id, ""), x.printer.name + " · " + D.nozzleText(x.printer, x.nozzle)]), now.key.replace(c.id, ""), (k) => { chosen = k; render(); })));
    chosen = now.key.replace(c.id, "");
    const set = (change) => { const next = { ...D.profile(c.id, now.printer.id, now.nozzle.id), ...change }; for (const k of Object.keys(next)) if (next[k] === "" && k !== "kalibriert") delete next[k]; return write([[now.key, next]]); };
    const has = D.hasValues(v);
    if (edit) {
      const f = {}, plate = select([["", "Nicht angegeben"], ...Object.values(D.PLATES).map((p) => [p, p])], v.platte ?? "", (p) => { const b = v[D.plateKey(p)]; f.bett.value = b && b !== "0" ? b : ""; f.bett1.value = ""; }); // Die erste Schicht galt für die vorige Platte.
      const first = (k, x = v) => String(shown(k, x[k] ?? "")).trim();
      for (const [k, , unit] of VALUE_ROWS) f[k] = k === "platte" ? plate : input({ value: shown(k, v[k] ?? ""), inputmode: "decimal", maxLength: 40, placeholder: unit });
      f.notiz = h("textarea", { rows: 3, maxLength: 1000 }, v.notiz ?? "");
      return h("form", { onsubmit: async (e) => {
        e.preventDefault();
        // Nur geänderte Felder schreiben. Hat ein anderes Fenster dasselbe Feld inzwischen geändert, entscheidet die Person.
        const out = Object.fromEntries(Object.entries(f).map(([k, i]) => [k, i.value.trim()]).filter(([k, x]) => x !== first(k))), cur = D.profile(c.id, now.printer.id, now.nozzle.id);
        if ("kWert" in out) out.kWert = D.kValue(out.kWert);
        const clash = Object.keys(out).filter((k) => first(k, cur) !== first(k) && first(k, cur) !== shown(k, out[k])), names = { ...Object.fromEntries(VALUE_ROWS), notiz: "Notizen" };
        if (clash.length && !await ask("Inzwischen geändert", [...clash.map((k) => names[k] + ": gespeichert ist „" + (first(k, cur) || "leer") + "“, du hast „" + (out[k] || "leer") + "“ eingetragen.")], [["ja", "Meine Werte nehmen", ""], ["", "Zurück"]])) return;
        for (const k of DOT) if (k in out && /^\d*\.\d+$/.test(out[k])) out[k] = out[k].replace(".", ",");
        const plateNow = out.platte ?? cur.platte, bedNow = out.bett ?? cur.bett;
        const same = "platte" in out && out.bett && out.bett === cur[D.plateKey(plateNow)] && /^\d/.test(cur["von:bett"] ?? ""); // Mit der Platte kam nur ihr Wert aus Bambu Studio mit.
        Object.assign(out, D.sources(out, "hand"), same ? { "von:bett": cur["von:bett"] } : {});
        if (("platte" in out || "bett" in out) && plateNow && bedNow) out[D.plateKey(plateNow)] = bedNow;
        if (set(out)) { toast("Druckwerte gespeichert."); go("filament/" + enc(c.id) + "/druckwerte", true); }
      } },
        note(now.printer.name + " · " + D.nozzleText(now.printer, now.nozzle)), h("div", { class: "werteform" }, VALUE_ROWS.map(([k, l, u]) => field(l + (u ? " (" + u + ")" : ""), f[k]))), h("div", { class: "card" }, field("Notizen", f.notiz)), unten(h("button", { class: "button" }, "Speichern")));
    }
    const bed = v[D.plateKey(v.platte)], extra = (k) => (k === "duese1" && v.duese1 === v.duese) || (k === "bett1" && v.bett1 === v.bett); // Gleiche erste Schicht nicht doppelt zeigen.
    // Die Herkunft steht einmal oben. Beim einzelnen Wert steht sie nur, wenn sie davon abweicht.
    const rows = VALUE_ROWS.filter(([k]) => v[k] && !extra(k)), studio = rows.map(([k]) => v["von:" + k] ?? "").filter((x) => /^\d/.test(x)).sort().at(-1) ?? "", studioAt = (d) => "Aus Bambu Studio, " + d.split("-").reverse().join(".");
    const from = (k) => { const x = v["von:" + k]; return k === "platte" || x === studio ? "" : x === "kalibrierung" ? "Aus deiner Kalibrierung" : x === "hand" ? "Selbst eingetragen" : x ? studioAt(x) : studio ? "Schon vorher gespeichert" : ""; };
    const SIGNS = { duese1: "temp", duese: "temp", platte: "platte", bett1: "platte", bett: "platte", flussverhaeltnis: "fluss", kWert: "kwert", fluss: "volumen" }, change = () => go("filament/" + enc(c.id) + "/druckwerte/aendern"), toStudio = () => go("einstellungen/import"), run = !c.factory && button(K.open().some((x) => x.id === c.id) ? "Kalibrierung fortsetzen" : "Geführt kalibrieren", () => go("kalibrieren/" + enc(c.id)), has ? "" : "soft");
    return [pick, studio && note(studioAt(studio)), has ? h("div", { class: "werte" }, rows.map(([k, l, u]) => h("div", { class: "wert" }, tileIcon(SIGNS[k]), h("small", {}, l), h("strong", {}, shown(k, v[k]) + (u ? " " + u : "")), from(k) && h("em", {}, from(k)))), bed === "0" && h("div", { class: "wert" }, h("small", {}, "Diese Platte ist im Profil nicht vorgesehen"), h("strong", { class: "warn" }, "Prüfen"))) : note(c.factory ? "Standardwert. Bambu Lab ist ab Werk kalibriert, du musst nichts eintragen. Die Zahlen je Düsengröße holst du am Mac aus Bambu Studio." : "Hier fehlen noch Werte."), !has && !c.factory && best("Aus Bambu Studio übernehmen", phone ? "Die App liest alle Werte auf einmal. Geht am Mac oder PC." : "Die App liest alle Werte auf einmal.", phone ? "kalibrieren/studio/karte/" + enc(c.id) : "einstellungen/import"), !has && group("", row({ name: "Werte von Hand eintragen", href: "filament/" + enc(c.id) + "/druckwerte/aendern" })),
      v.notiz && group("Notizen", h("p", { class: "row pre" }, v.notiz)),
      c.factory ? group("", calRow()) : [h("section", {}, h("h2", {}, "Kalibrierung"), calSwitch(c, now)), group("", K.cardRow(c))],
      (has || run) && unten(run || button("Werte ändern", change), has && run && button("Werte ändern", change, "soft"), has && !phone && button("Aus Bambu Studio übernehmen", toStudio, "soft"))];
  }
  function pageMaker(c) {
    cardFolder(c, "angaben"); head("Herstellerangaben", "filament/" + enc(c.id) + "/angaben", [brandOf(c), c.name, c.color].join(" · "), "", "Abbrechen");
    const LABEL = { druck: "Düse", druckbett: "Druckbett", trocknung: "Trocknung", produktseite: "Link zur Seite (freiwillig)" }, f = {}, marks = {};
    for (const k of Object.keys(LABEL)) f[k] = input({ value: c.specs[k], maxLength: 300, type: k === "produktseite" ? "url" : "text", placeholder: { druck: "z. B. 230–250 °C", druckbett: "z. B. 70–80 °C", trocknung: "z. B. 65 °C · 6 Stunden", produktseite: "https://" }[k], oninput: () => { if (marks[k]) marks[k].textContent = ""; } });
    const words = [c.vendor, c.name, c.color, "Drucktemperatur Trocknung"].filter(Boolean).join(" "), found = h("p", { class: "note", role: "status" });
    const paste = h("textarea", { rows: 6, placeholder: "Text von der Herstellerseite hier einfügen", "aria-label": "Kopierter Text", oninput: () => {
      const hit = window.Hersteller.find(paste.value); let n = 0;
      for (const k of ["druck", "druckbett", "trocknung"]) { marks[k].textContent = ""; if (hit[k]) { n++; f[k].value = hit[k]; marks[k].textContent = "Aus dem Text erkannt, bitte prüfen" + (c.specs[k] && c.specs[k] !== hit[k] ? ". Vorher: " + c.specs[k] : ""); } }
      found.textContent = !paste.value.trim() ? "" : n ? n + (n === 1 ? " Angabe" : " Angaben") + " erkannt. Bitte prüfe sie, bevor du speicherst." : "In diesem Text habe ich keine Werte erkannt. Du kannst sie von Hand eintragen.";
    } });
    const line = (k) => { marks[k] = h("small", { class: "good" }); const l = field(LABEL[k], f[k]); l.append(marks[k]); return l; };
    return h("form", { onsubmit: (e) => {
      e.preventDefault();
      const out = Object.fromEntries(Object.entries(f).map(([k, i]) => [k, i.value.trim()]).filter(([k, x]) => x !== c.specs[k]));
      if (out.produktseite && !/^https?:\/\//i.test(out.produktseite)) { toast("Der Link muss mit https:// beginnen."); return; }
      if ("trocknung" in out) out.trocknungsdaten = "";
      if (write([D.cardWrite(c, out)])) { toast("Herstellerangaben gespeichert."); go("filament/" + enc(c.id) + "/angaben"); }
    } },
    h("div", { class: "maker" }, h("div", { class: "card" }, h("h3", {}, "1. Seite im Internet suchen"), h("p", {}, "Google öffnet sich in einem neuen Tab. Diese Seite bleibt offen."),
      h("a", { class: "button", target: "_blank", rel: "noopener noreferrer", href: "https://www.google.com/search?q=" + enc(words) }, "Im Internet suchen"), c.specs.produktseite && h("a", { class: "button soft", target: "_blank", rel: "noopener noreferrer", href: c.specs.produktseite }, "Gespeicherte Seite öffnen")),
    h("div", { class: "card" }, h("h3", {}, "2. Kopierten Text einfügen"), paste, found),
    h("div", { class: "card maker-check" }, h("h3", {}, "3. Prüfen und speichern"), Object.keys(LABEL).map(line), note("Das sind Empfehlungen. Deine Druckwerte aus Bambu Studio ändern sich dadurch nicht."))), unten(h("button", { class: "button" }, "Speichern")));
  }
  const colorList = () => h("datalist", { id: "colors" }, Object.keys(D.COLORS).map((m) => h("option", { value: m })));
  // Felder für Hersteller, Name, Material und Farbe. Werden beim Anlegen und Bearbeiten gleich benutzt.
  function basics(d) {
    const tone = h("input", { type: "color", "aria-label": "Farbton", value: d.farbton || D.colorHex(d.color) || "#9b9ea0", oninput: () => { d.farbton = tone.value; } });
    const bind = (k, props, after) => input({ value: d[k], ...props, oninput: (e) => { d[k] = e.target.value; after?.(); } });
    // Marken: erst die aus dem Bestand, dann die übrigen gängigen. Eine andere Marke lässt sich eintippen.
    const NONE = "ohne", MORE = "andere", mine = [...new Set([...D.cards().map((c) => c.vendor), d.vendor])].filter(Boolean).sort((a, b) => a.localeCompare(b, "de", { sensitivity: "base" })), rest = D.VENDORS.filter((v) => !mine.includes(v)).sort((a, b) => a.localeCompare(b, "de", { sensitivity: "base" }));
    const brand = field("Welche Marke?", input({ maxLength: 80, placeholder: "z. B. Winkle", oninput: (e) => { d.vendor = e.target.value; } })); brand.hidden = true;
    const maker = select([["", "Bitte auswählen"]], "", (v) => {
      const box = brand.querySelector("input"); brand.hidden = v !== MORE; box.required = v === MORE; box.value = "";
      d.vendor = v === MORE || v === NONE ? "" : v; d.noVendor = v === NONE;
    });
    const options = (l) => l.map((v) => h("option", { value: v }, v));
    maker.append(...(mine.length ? [h("optgroup", { label: "In deinem Bestand" }, options(mine)), h("optgroup", { label: "Weitere Marken" }, options(rest))] : options(rest)), h("option", { value: MORE }, "Andere Marke …"), h("option", { value: NONE }, "Ohne Angabe"));
    maker.setAttribute("aria-label", "Hersteller"); maker.required = true; maker.value = d.vendor || (d.fixed || d.noVendor ? NONE : "");
    // Gängige Materialien zur Auswahl, dazu alles, was schon im Bestand ist.
    const known = [...new Set([...D.MATERIALS, ...D.cards().map((c) => c.material).filter((m) => m !== "Sonstige"), ...(d.material && d.material !== "Sonstige" ? [d.material] : [])])], OTHER = "anderes";
    const free = field("Welches Material?", bind("material", { maxLength: 40, placeholder: "z. B. PCTG" })); free.hidden = true;
    let own = "", chosen = !!d.fixed;
    const mat = select([["", "Bitte auswählen"], ...known.map((m) => [m, m]), [OTHER, "Anderes …"]], d.material, (v) => {
      chosen = true; free.hidden = v !== OTHER; d.material = v === OTHER ? "" : v; free.querySelector("input").value = ""; free.querySelector("input").required = v === OTHER;
      if (v && v !== OTHER && (!d.name || d.name === own)) { own = d.name = v; name.value = v; }
    });
    mat.setAttribute("aria-label", "Material"); mat.required = true;
    // Dieselben Farben wie in Bambu Studio. Bei Bambu Lab die der Sorte, sonst die Grundfarben. Eine eigene Farbe bleibt möglich.
    const isBambu = () => /^bambu/i.test(d.vendor), swatches = h("div", { class: "swatches" });
    const palette = h("details", { class: "palette", ontoggle: () => {
      if (!palette.open) return;
      const own = isBambu() ? B.shades(d.name) : [];
      swatches.replaceChildren(...(own.length ? own : B.shades("PLA Basic")).map(([n, hex]) => h("button", { type: "button", onclick: () => { d.color = n; d.farbton = tone.value = hex; palette.parentElement.querySelector("input[list=colors]").value = n; palette.open = false; } }, h("i", { style: "--c:" + hex, "aria-hidden": "true" }), n)));
    } }, h("summary", {}, "Aus den Bambu-Farben wählen"), swatches);
    const name = bind("name", { required: true, maxLength: 100, placeholder: "z. B. PETG HF" }, () => { const m = D.material(d.name); if (!chosen && known.includes(m)) { d.material = m; mat.value = m; } });
    return h("div", { class: "card" }, colorList(),
      field("Hersteller", maker), brand,
      field("Material", mat), free, field("Name", name),
      h("div", { class: "color-line" }, field("Farbe", bind("color", { list: "colors", required: true, maxLength: 60, placeholder: "z. B. Gelb" }, () => { const s = isBambu() && B.shadeOf(d.name, d.color), x = s || D.colorHex(d.color); if (x) { tone.value = x; d.farbton = s || ""; } })), tone), palette,
      h("div", { class: "field" }, h("span", {}, "Düsengrößen in mm"), multi(D.SIZES, d.sizes ?? D.cardSizes(d.card), (l) => { d.sizes = l; }, "Düsengrößen"), h("small", {}, "Mehrere sind möglich. Jede Größe hat eigene Druckwerte, wie in Bambu Studio.")));
  }
  function stepper(value, min, max, onchange) {
    const out = h("output", {}, String(value)), set = (n) => { value = Math.min(max, Math.max(min, value + n)); out.textContent = value; less.disabled = value <= min; more.disabled = value >= max; onchange(value); };
    const less = h("button", { type: "button", "aria-label": "Weniger", onclick: () => set(-1) }, "−"), more = h("button", { type: "button", "aria-label": "Mehr", onclick: () => set(1) }, "+");
    set(0);
    return h("div", { class: "stepper" }, out, less, more);
  }
  // Zahl eintippen oder mit großen Tasten einstellen. Gedrückt halten zählt weiter.
  function counter(inp) {
    const set = (d) => { inp.value = Math.min(Number(inp.max), Math.max(Number(inp.min), (Math.round(Number(inp.value)) || 0) + d)); inp.dispatchEvent(new Event("input")); };
    const key = (d, text, name) => {
      let timer = 0, held = false; const stop = () => clearTimeout(timer);
      const go = () => { if (!b.isConnected) return; held = true; set(d); timer = setTimeout(go, 90); };
      const b = h("button", { type: "button", "aria-label": name, onclick: () => { if (!held) set(d); held = false; }, onpointerdown: () => { held = false; stop(); timer = setTimeout(go, 450); }, onpointerup: stop, onpointerleave: stop, onpointercancel: stop, oncontextmenu: (e) => e.preventDefault() }, text);
      return b;
    };
    return h("div", { class: "stepper counter" }, inp, key(-1, "−", "Weniger"), key(1, "+", "Mehr"));
  }
  const blank = () => ({ vendor: "", name: "", material: "", color: "", farbton: "", count: 1, place: defaultPlace(), nr: 0 });
  let draft = null, draftFor = "", studioHint = ""; // studioHint: gerade in der App angelegt, noch ohne Profil in Bambu Studio
  // Aus der Kalibrierung heraus anlegen: Danach geht es dort weiter.
  const createForCal = () => { go("anlegen"); draft.cal = true; render(); };
  function pageCreate(cid) {
    const c = cid && D.card(cid);
    if (!draft || draftFor !== (cid ?? "")) { draft = blank(); draftFor = cid ?? ""; if (c) { draft.nr = null; if (shelfPlaces().length > 1) draft.place = null; } }
    if (draft.place && !shelfPlaces().some((p) => p.id === draft.place)) draft.place = c ? null : defaultPlace();
    head(c ? "Neue Rolle" : "Neues Filament", c ? "filament/" + enc(cid) : draft.cal ? "kalibrieren" : "bestand", "", "", "Abbrechen");
    if (!shelfPlaces().length && !draft.anywhere) return [note("Lege zuerst fest, wo die Rolle liegen soll. Danach geht es mit dem Filament weiter."), placeForm(null, (id) => { draft.place = id; render(); }), button("Ohne Lagerplatz weitermachen", () => { draft.anywhere = true; render(); }, "plain")];
    // Bei einer weiteren Rolle wird der Platz bewusst gewählt, nichts ist voreingestellt.
    const ok = h("button", { class: "button" }, "Speichern"), s = { to: draft.place, nr: draft.nr, count: draft.count };
    const pick = placePicker(s, { must: !!c, paint: () => { draft.place = s.to; draft.nr = s.nr; ok.disabled = !s.ready; } });
    async function run(e) {
      e.preventDefault();
      const d = draft, vendor = D.vendorName(d.vendor), title = c ? "" : D.fullTitle(vendor, d.name.trim()), color = d.color.trim();
      let card = c;
      if (!c) {
        const twin = D.sameCard(title, color, D.material(title, d.material));
        if (twin) {
          const a = await ask("Das gibt es schon", "„" + D.label(twin) + "“ ist schon angelegt. Soll die Rolle dort dazukommen?", [["dazu", "Rolle dort hinzufügen", ""], ["", "Zurück"]]);
          if (!a) return;
          card = twin;
        }
      }
      const answer = await room(new Map([[d.place, d.count]]), true);
      if (answer.startsWith("nach:")) { d.place = answer.slice(5); d.nr = 0; }
      else if (answer.startsWith("umlagern:")) return go("umlagern/" + enc(answer.slice(9)));
      else if (answer !== "ok") return;
      const list = [], rolls = D.newRolls(d.place, d.count);
      if (d.count === 1 && d.nr && isFree(d.place, d.nr)) rolls[0].fach = d.nr;
      let id = card?.id;
      if (!card) {
        const rec = { id: crypto.randomUUID(), material: title, farbe: color, materialart: D.material(title, d.material), hersteller: vendor, farbton: d.farbton, ...(d.sizes ? { duesen: d.sizes.join("|") } : {}) };
        id = D.cardOf(rec); list.push([D.ROLLS, [...D.records(), rec]]);
      }
      list.push([D.STOCK + id, [...D.stock(id), ...rolls]]);
      if (D.buy(id)) list.push(D.buyWrite(id, false));
      if (!write(list)) return;
      const cal = draft.cal; draft = null;
      if (!card && !cal && !D.card(id)?.factory) studioHint = id;
      toast((card ? rollCount(d.count) + " angelegt" : "Rolle angelegt") + (d.place ? ". Lege " + (d.count === 1 ? "sie" : "die Rollen") + " in „" + D.placeName(d.place) + "“" + (rolls.some((r) => r.fach) ? " auf " + rolls.map((r) => r.fach).filter(Boolean).map((n, i) => (D.slotCode(d.place, n) || (i ? "" : "Platz ") + n)).join(", ") : "") + "." : "."));
      go((cal ? "kalibrieren/" : "filament/") + enc(id)); remind([d.place]);
    }
    return h("form", { onsubmit: run }, !c && best("In Bambu Studio anlegen", "Du tippst alles nur einmal. Die App übernimmt Name und Druckwerte." + (phone ? " Geht am Mac oder PC." : ""), "kalibrieren/studio/neu"), !c && h("h2", {}, "Oder von Hand anlegen"), c ? h("div", { class: "list" }, row({ card: c, name: c.name, sub: [brandOf(c), c.color].filter(Boolean).join(" · ") })) : basics(draft),
      h("div", { class: "card" }, h("div", { class: "field" }, h("span", {}, "Rollen"), stepper(draft.count, 1, 20, (n) => { draft.count = n; s.count = n; s.draw(); })), pick), unten(ok));
  }
  function pageEdit(c) {
    cardFolder(c, "angaben"); head("Filament bearbeiten", "filament/" + enc(c.id) + "/angaben", [brandOf(c), c.name, c.color].join(" · "), "", "Abbrechen");
    const d = { vendor: c.vendor, name: c.name, material: c.material, color: c.color, farbton: c.rec?.farbton ?? "", fixed: true, card: c };
    return [h("form", { onsubmit: (e) => {
      e.preventDefault();
      const vendor = D.vendorName(d.vendor), title = D.fullTitle(vendor, d.name.trim()), color = d.color.trim(), mat = D.material(title, d.material);
      if (D.sameCard(title, color, mat, c.id)) return toast("Dieses Filament gibt es schon.");
      const was = { material: c.title, farbe: c.color, materialart: c.material, hersteller: c.vendor, farbton: c.rec?.farbton ?? "", duesen: c.rec?.duesen ?? "" }, now = { material: title, farbe: color, materialart: mat, hersteller: vendor, farbton: d.farbton, duesen: d.sizes ? d.sizes.join("|") : c.rec?.duesen ?? "" };
      if (c.bambuSorte && title !== c.title) { was.bambuSorte = c.bambuSorte; now.bambuSorte = ""; } // Andere Sorte: beim nächsten Übernehmen neu zuordnen.
      if (write([D.cardWrite(c, Object.fromEntries(Object.entries(now).filter(([k, x]) => x !== was[k])))])) { toast("Gespeichert."); go("filament/" + enc(c.id) + "/angaben"); }
    } }, basics(d), note("Dein gedrucktes Etikett funktioniert weiter, auch mit neuem Namen."), unten(h("button", { class: "button" }, "Speichern"), button("Filament entfernen", remove, "plain danger-text")))];
    async function remove() {
      if (D.projects().some((p) => !p.closed && p.lines.some((l) => l.cardId === c.id))) return toast("Dieses Filament steckt in einem offenen Projekt.");
      const a = await ask(D.label(c) + " entfernen?", "Rollen, Druckwerte und Trocknungen werden auf allen deinen Geräten gelöscht. Ist nur die Rolle leer, brauchst du das nicht: Stelle sie auf „Leer“.", [["ja", "Endgültig entfernen", "danger"], ["", "Behalten"]], true);
      if (a && (D.removeCard(c.id) || failed())) { toast("Filament entfernt."); go("bestand"); }
    }
  }

  /* ---------- Rolle ---------- */
  // Restmenge, Lagerort und Trocknung einer Rolle, für die Filamentkarte.
  // Rolle leer melden. stay: Aus dem Rechtsklick-Menü bleibt man in der Übersicht.
  async function emptyRoll(c, r, stay) {
    const key = c.id + "|" + r.id;
    const last = c.rolls.length === 1 && !D.buy(c.id);
    const a = await ask("Ist die Rolle leer?", "Ihr Platz wird frei. " + (last ? "Es ist die letzte Rolle „" + D.label(c) + "“. " : "") + "Du kannst sie später zurückholen.", [...(last ? [["kauf", "Leer und nachkaufen", ""], ["ja", "Leer, nicht nachkaufen"]] : [["ja", "Ja, leer", ""]]), ["", "Abbrechen"]]);
    if (!a) return stay || render();
    if (!write([...D.rollWrites(new Map([[key, emptied({ roll: r, key })]])), ...(a === "kauf" ? [D.buyWrite(c.id, true)] : [])])) return;
    const undo = () => { if (write([...D.rollWrites(new Map([[key, { archived: undefined, altfach: undefined, leerSeit: undefined, ...Object.fromEntries(KEEP.map((k) => [k, r[k]])) }]])), ...(a === "kauf" ? [D.buyWrite(c.id, false)] : [])])) render(); };
    stay ? render() : go("filament/" + enc(c.id)); toast("Rolle ist leer, der Platz ist frei.", undo); remind([r.locationId]);
  }
  function amountPart(c, r) {
    const key = c.id + "|" + r.id, change = (x) => write(D.rollWrites(new Map([[key, x]])));
    return [segment([...LEFT, ["leer", "Leer"]], D.level(r), (v) => { if (v === "leer") return emptyRoll(c, r); if (change(amount(v))) { Object.assign(r, amount(v)); document.getElementById("amount-row").replaceWith(amountRow(c, r)); document.querySelector("#view .spule-gross")?.replaceChildren(spool(c.hex, v)); toast("Restmenge gespeichert."); remind([r.locationId]); document.getElementById("open-amount")?.remove(); } }, "Restmenge"), !D.level(r) && h("p", { class: "note amount", id: "open-amount" }, "Die Menge ist noch offen. Bitte auswählen."), amountRow(c, r)];
  }
  function placePart(c, r) {
    const key = c.id + "|" + r.id, project = r.projekt && D.projects().find((p) => p.id === r.projekt), last = D.lastDry(r);
    const due = labelsDue().find((x) => x.key === key), nr = D.slotMap().get(key), at = home(r), code = at && slotName(at.id, at.nr), away = at && !(at.id === r.locationId && at.nr === nr), known = D.places().some((p) => p.id === r.locationId);
    return [group("Lagerort", row({ name: (isPrinter(r.locationId) ? "Im Drucker: " : "") + D.placeName(r.locationId), value: nr ? slotName(r.locationId, nr) : "", href: known ? placeHref(r.locationId) : undefined }),
        away && row({ name: "Fester Platz", sub: "Bleibt für diese Rolle reserviert", value: code }),
        away && !r.projekt && row({ name: "Zurück auf " + code + " legen", link: true, onclick: () => drop(key, at.id, at.nr, true) }),
        project && row({ name: "Projekt", value: project.name, href: "projekt/" + project.id }),
        due && row({ name: "Neues Etikett nötig", sub: due.roll.altesEtikett ? "Auf der Dose steht noch " + due.roll.altesEtikett : "", state: due.code + " drucken", tone: "warn", href: labelHref(due) }),
        row({ name: "Lagerort ändern", link: true, onclick: () => changePlace(c, r) }),
        canCorrect(r) && row({ name: "Falsche Rolle? Ändern", sub: "Falls die App das Fach falsch zugeordnet hat", link: true, onclick: () => correct(c, r) })),
      group("Diese Rolle", row({ name: "Zuletzt getrocknet", value: last ? de(last) : "Noch nicht", href: "filament/" + enc(c.id) + "/trocknen" }), row({ name: "Diese Rolle löschen", danger: true, onclick: () => deleteRoll(c, r) }))];
  }
  const stockRoll = (key) => D.stock(key.split("|")[0]).find((x) => x.id === key.split("|")[1]);
  const driedList = (key) => { const l = stockRoll(key)?.drying; return Array.isArray(l) ? l : []; };
  // Löscht einen falsch erfassten Eintrag. Bei mehreren wählt die Person zuerst aus.
  async function undry(key) {
    const say = (e) => [e.date && de(e.date), e.temperature && String(e.temperature).replace(".", ",") + " °C", e.hours && String(e.hours).replace(".", ",") + " Std."].filter(Boolean).join(" · ");
    const list = driedList(key).map((e) => ({ e, id: JSON.stringify(e) })).filter((x) => x.e?.date).sort((a, b) => b.e.date.localeCompare(a.e.date)); if (!list.length) return;
    const id = list.length === 1 ? list[0].id : await ask("Welche Trocknung löschen?", list.length > 8 ? "Hier stehen die acht neuesten." : "", [...list.slice(0, 8).map((x) => [x.id, say(x.e), "soft"]), ["", "Abbrechen"]]);
    if (!id || !await ask("Trocknung löschen?", say(JSON.parse(id)) + " wird gelöscht.", [["ja", "Löschen", "danger"], ["", "Behalten"]])) return;
    const now = driedList(key), at = now.findIndex((e) => JSON.stringify(e) === id); if (at < 0) return render();
    if (!write(D.rollWrites(new Map([[key, { drying: now.filter((_, i) => i !== at) }]])))) return;
    render(); toast("Trocknung gelöscht.", () => { const l = driedList(key); if (stockRoll(key) && write(D.rollWrites(new Map([[key, { drying: [...l.slice(0, at), JSON.parse(id), ...l.slice(at)] }]])))) render(); });
  }
  // Für versehentlich angelegte Rollen. Aufgebrauchte stellt man auf „Leer“, dann bleiben sie zum Zurückholen.
  async function deleteRoll(c, r) {
    const now = D.stock(c.id).find((x) => x.id === r.id); if (!now) return render();
    if (now.projekt && D.projects().some((p) => p.id === now.projekt)) return toast("Lege die Rolle zuerst vom Projekt zurück.");
    if (!await ask("Diese Rolle löschen?", ["„" + D.label(c) + "“, " + spot(now, c.id + "|" + r.id) + ".", "Das ist für versehentlich angelegte Rollen. Ist sie aufgebraucht, stelle sie lieber auf „Leer“. Filament und Druckwerte bleiben gespeichert."], [["ja", "Rolle löschen", "danger"], ["", "Behalten"]])) return;
    const old = D.stock(c.id).find((x) => x.id === r.id); if (!old || !write([[D.STOCK + c.id, D.stock(c.id).filter((x) => x.id !== r.id)]])) return render();
    go("filament/" + enc(c.id)); render(); toast("Rolle gelöscht.", () => {
      if (!D.card(c.id) || D.stock(c.id).some((x) => x.id === old.id) || !write([[D.STOCK + c.id, [...D.stock(c.id), { ...old, fach: undefined }]]])) return;
      // Der alte Platz, wenn er noch frei ist. Sonst der nächste freie.
      write(D.rollWrites(new Map([[c.id + "|" + old.id, { locationId: old.locationId, fach: old.fach }]]))); render();
    });
  }
  function dry(c, r, rec) {
    const last = (Array.isArray(r.drying) ? r.drying : []).at(-1) ?? D.allRolls().flatMap((x) => x.roll.drying ?? []).at(-1);
    const f = { date: h("input", { type: "date", value: D.today(), max: D.today(), required: true }), temperature: h("input", { type: "number", min: 1, max: 200, step: "any", required: true, inputmode: "decimal", value: rec.temperature }),
      hours: h("input", { type: "number", min: 0.1, max: 168, step: "any", required: true, inputmode: "decimal", value: rec.hours }), device: input({ value: last?.device ?? "Trockner", maxLength: 80, required: true }) };
    const d = h("dialog", { class: "sheet", "aria-label": "Trocknung erfassen" }), close = () => { d.close(); d.remove(); };
    d.append(h("form", { onsubmit: (e) => {
      e.preventDefault();
      const entry = { date: f.date.value, device: f.device.value.trim(), temperature: f.temperature.valueAsNumber, hours: f.hours.valueAsNumber };
      if (!entry.device) return f.device.focus();
      const now = D.allRolls().find((x) => x.key === c.id + "|" + r.id)?.roll ?? r; // Ein anderes Fenster kann inzwischen etwas erfasst haben.
      if (write(D.rollWrites(new Map([[c.id + "|" + r.id, { drying: [...(Array.isArray(now.drying) ? now.drying : []), entry], dryingDue: undefined }]])))) { close(); toast("Trocknung gespeichert."); render(); }
    } }, h("h2", {}, "Trocknung erfassen"), h("div", { class: "card" }, field("Datum", f.date), h("div", { class: "pair" }, field("Temperatur (°C)", f.temperature), field("Stunden", f.hours)), field("Gerät", f.device)), h("button", { class: "button" }, "Speichern"), button("Abbrechen", close, "soft")));
    d.addEventListener("cancel", () => d.remove());
    document.body.append(d); d.showModal();
  }
  const DRY_AGAIN = 30; // Ab so vielen Tagen steht eine Rolle bei „Bald trocknen“.
  function pageDry() {
    head("Trocknen");
    const days = (d) => Math.max(0, Math.round((Date.parse(D.today()) - Date.parse(d)) / 864e5)), all = D.allRolls().map((x) => ({ ...x, last: D.lastDry(x.roll) })).sort((a, b) => a.last.localeCompare(b.last)), old = (x) => days(x.last) >= DRY_AGAIN;
    if (!all.length) return note("Noch keine Rolle im Bestand.");
    const box = (name, l) => l.length > 0 && kiste(name, l.map((x) => { const n = x.last && days(x.last); return { card: x.card, level: D.fill(x.roll), lines: [brandOf(x.card), x.card.name], state: !x.last ? "" : n === 0 ? "Heute" : n === 1 ? "1 Tag" : n + " Tage", tone: x.last && old(x) ? "warn" : "", onclick: () => dry(x.card, x.roll, window.Hersteller.drying(x.card.specs.trocknung)) }; }));
    return [note("Tippe auf eine Rolle, um eine Trocknung zu erfassen."), kisten(box("Bald trocknen", all.filter((x) => x.last && old(x))), box("Kürzlich getrocknet", all.filter((x) => x.last && !old(x))), box("Noch nie", all.filter((x) => !x.last)))];
  }

  /* ---------- Projekte ---------- */
  const ENOUGH = { reicht: ["Reicht", "good"], knapp: ["Wird knapp", "warn"], nicht: ["Reicht nicht", "deep"], wohl: ["Reicht vermutlich", "warn"], keine: ["Keine Rolle", "deep"], offen: ["Menge offen", "warn"], "": ["Ohne Angabe", ""] };
  const saveProject = (p) => { const all = D.projects(), i = all.findIndex((x) => x.id === p.id); i < 0 ? all.push(p) : (all[i] = p); return [D.PROJECTS, all]; };
  const out = (p) => D.allRolls().filter((x) => x.roll.projekt === p.id);
  // Reicht das Material? Rollen, die gerade für ein anderes Projekt draußen sind, zählen hier nicht mit.
  function lineState(p, l, c) {
    const mine = c.rolls.filter((q) => !q.projekt || q.projekt === p.id || !D.projects().some((x) => x.id === q.projekt)), away = p.closed ? [] : c.rolls.filter((q) => !mine.includes(q));
    const enough = D.enough({ ...c, rolls: mine }, Number(l.gramm)), kilo = !p.closed && l.gramm > 0 && D.guessed({ ...c, rolls: mine });
    const [state, tone] = p.closed ? ["", ""] : !mine.length && away.length ? ["Nicht verfügbar", "deep"] : ENOUGH[enough === "reicht" && kilo ? "wohl" : enough];
    return { away, kilo, state, tone };
  }
  function projectBox(p) {
    const cards = D.cards(), n = out(p).length;
    return kiste(p.name, p.lines.map((l) => { const c = cards.find((x) => x.id === l.cardId); if (!c) return h("a", { class: "slot", href: "#projekt/" + p.id }, h("span", { class: "spool", "aria-hidden": "true" }), h("strong", {}, l.label), h("em", { class: "deep" }, "Nicht mehr da")); const { state, tone } = lineState(p, l, c); return { card: c, lines: [c.name, l.gramm && l.gramm + " g"], state, tone, href: "projekt/" + p.id }; }),
      { href: "projekt/" + p.id, side: n ? rollCount(n) + " beim Drucker" : p.closed ? de(p.closed.slice(0, 10)) : "", empty: "Noch keine Farbe" });
  }
  function pageProjects(closed) {
    const all = D.projects(), list = all.filter((p) => !!p.closed === !!closed); head(closed ? "Abgeschlossene" : "Offene Projekte");
    return [!list.length && note(closed ? "Noch kein Projekt ist abgeschlossen." : "Ein Projekt sammelt die Farben für einen Druck und sagt dir grob, ob das Material reicht."), kisten(list.map(projectBox), !closed && newBox(all.length ? "Projekt anlegen" : "Erstes Projekt anlegen", () => go("projekt/neu")))];
  }
  function projectFolder(p, on) {
    const n = out(p).length, base = "projekt/" + p.id; head(p.name, p.closed ? "projekte/fertig" : "projekte", p.closed ? "Abgeschlossen am " + de(p.closed.slice(0, 10)) : p.lines.length === 1 ? "1 Farbe" : p.lines.length + " Farben", "", "Projekte");
    folder("projekt:" + p.id, on, [["farben", base, "Farben", "spule"], !p.closed && (n ? ["zurueck", base + "/zurueck", "Zurücklegen", "tausch"] : ["holen", base + "/holen", "Rollen holen", "tausch"]), ["bearbeiten", base + "/bearbeiten", "Bearbeiten", "stift"]]);
  }
  function pageProject(p) {
    projectFolder(p, "farben");
    const taken = out(p), cards = D.cards(), map = D.slotMap();
    return [p.lines.length ? h("div", { class: "list" }, p.lines.map((l) => {
      const c = cards.find((x) => x.id === l.cardId);
      if (!c) return row({ hex: "", name: l.label, state: "Nicht mehr da", tone: "deep" });
      const { away, kilo, state, tone } = lineState(p, l, c);
      return row({ card: c, level: cardLevel(c), name: c.name, sub: [brandOf(c), c.color, l.gramm && l.gramm + " g", kilo && "je Rolle mit 1 kg gerechnet", away.length > 0 && rollCount(away.length) + " in „" + [...new Set(away.map((r) => D.projects().find((q) => q.id === r.projekt).name))].join("“, „") + "“"].filter(Boolean).join(" · "), value: cardSpot(c, map), state, tone, href: "filament/" + enc(c.id) });
    }), !p.closed && row({ name: "Farbe hinzufügen", link: true, onclick: () => go("projekt/" + p.id + "/bearbeiten") })) : note("Noch keine Farbe ausgewählt."),
    taken.length > 0 && note(rollCount(taken.length) + (taken.length === 1 ? " ist" : " sind") + " gerade herausgenommen."),
    group("Projekt", row({ name: p.closed ? "Projekt wieder öffnen" : "Projekt abschließen", onclick: () => { if (!p.closed && out(p).length) return toast("Lege zuerst die Rollen zurück."); if (write([saveProject({ ...p, closed: p.closed ? undefined : new Date().toISOString() })])) p.closed ? render() || go("projekt/" + p.id) : go("projekte"); } }),
      // Immer sichtbar, nicht erst nach dem Abschließen (Leons Wunsch). Herausgenommene Rollen müssen vorher zurück.
      row({ name: "Projekt löschen", danger: true, onclick: async () => {
        if (out(p).length) return toast("Lege zuerst die Rollen zurück.");
        if (!await ask("Projekt löschen?", "„" + p.name + "“ wird gelöscht. Deine Filamente bleiben.", [["ja", "Löschen", "danger"], ["", "Behalten"]])) return;
        const old = D.projects().find((x) => x.id === p.id); if (!write([[D.PROJECTS, D.projects().filter((x) => x.id !== p.id)]])) return;
        go(p.closed ? "projekte/fertig" : "projekte"); toast("Projekt gelöscht.", old && (() => { if (!D.projects().some((x) => x.id === old.id) && write([[D.PROJECTS, [...D.projects(), old]]])) render(); }));
      } })), !p.closed && unten(taken.length ? button("Rollen zurücklegen", () => go("projekt/" + p.id + "/zurueck")) : button("Rollen zum Drucker bringen", () => go("projekt/" + p.id + "/holen")))];
  }
  function pageProjectEdit(p) {
    p ? projectFolder(p, "bearbeiten") : head("Projekt anlegen");
    const lines = new Map((p?.lines ?? []).map((l) => [l.cardId, { ...l }])), cards = D.cards(), name = input({ value: p?.name ?? "", required: true, maxLength: 80, placeholder: "z. B. Stadtmodell" }), list = h("div");
    const find = h("input", { type: "search", class: "search", placeholder: "Farbe oder Filament suchen", "aria-label": "Filament suchen", oninput: draw });
    function draw() {
      const w = D.plain(find.value).split(/\s+/).filter(Boolean);
      const show = cards.filter((c) => w.every((x) => D.plain(D.label(c) + " " + c.material).includes(x)));
      list.replaceChildren(show.length ? kiste("Farben wählen", show.map((c) => {
        const l = lines.get(c.id), g = h("input", { type: "number", min: 0, step: 1, inputmode: "numeric", value: l?.gramm ?? "", placeholder: "g", "aria-label": "Gramm für " + D.label(c), hidden: !l, class: "gram", oninput: () => { if (lines.has(c.id)) lines.get(c.id).gramm = g.value; } });
        const check = h("input", { type: "checkbox", checked: !!l, "aria-label": D.label(c), onchange: () => { check.checked ? lines.set(c.id, { cardId: c.id, label: D.label(c), gramm: g.value }) : lines.delete(c.id); g.hidden = !check.checked; } });
        return h("label", { class: "slot wahl", title: D.label(c) }, check, reel(c, cardLevel(c)), h("strong", {}, c.color), h("small", {}, brandOf(c)), h("small", {}, c.name), g);
      })) : note("Nichts gefunden."));
    }
    draw();
    return h("form", { onsubmit: (e) => {
      e.preventDefault();
      if (!name.value.trim()) return name.focus();
      // Die Suche kann eine Zeile mit falscher Zahl ausgeblendet haben.
      const wrong = [...lines.values()].find((l) => cards.some((x) => x.id === l.cardId) && !/^\d*$/.test(String(l.gramm ?? "").trim()));
      if (wrong) { const t = D.label(cards.find((x) => x.id === wrong.cardId)); find.value = ""; draw(); toast("Prüfe die Gramm bei „" + t + "“."); return list.querySelector('[aria-label="Gramm für ' + CSS.escape(t) + '"]')?.focus(); }
      // Inzwischen kann ein anderes Fenster oder Gerät etwas geändert haben. Hier zählt nur, was in diesem Formular geändert wurde.
      const cur = D.projects().find((x) => x.id === p?.id) ?? p, byCard = (x) => new Map((x?.lines ?? []).map((l) => [l.cardId, l])), was = byCard(p), now = byCard(cur), merged = [];
      for (const [id, l] of lines) { const w = was.get(id), same = w && String(w.gramm ?? "") === String(l.gramm ?? ""); if (same && !now.has(id)) continue; merged.push(same ? now.get(id) : l); }
      for (const [id, l] of now) if (!was.has(id) && !lines.has(id)) merged.push(l);
      const next = { ...(cur ?? { id: crypto.randomUUID() }), name: p && name.value.trim() === p.name ? cur.name : name.value.trim(), lines: merged };
      if (write([saveProject(next)])) { toast("Projekt gespeichert."); go("projekt/" + next.id); }
    } }, h("div", { class: "card" }, field("Name", name)), note("Die Gramm je Farbe stehen nach dem Slicen in Bambu Studio. Du kannst sie auch weglassen."), find, list, unten(h("button", { class: "button" }, "Speichern")));
  }
  // Angebrochene Rollen zuerst, und nur so viele, wie das Projekt voraussichtlich braucht. first ordnet davor, zum Beispiel nach dem Ort.
  function takeFor(p, mine, first = () => 0) {
    const picked = new Set(), left = (x) => D.percent(x.roll) ?? 99;
    for (const l of p.lines) {
      const c = D.card(l.cardId); if (!c) continue;
      const rolls = mine.filter((x) => x.card.id === c.id).sort((a, b) => first(a) - first(b) || left(a) - left(b)), take = [];
      for (const x of rolls) { take.push(x); picked.add(x.key); if (!(l.gramm > 0) || D.enough({ ...c, rolls: take.map((t) => t.roll) }, Number(l.gramm)) === "reicht") break; }
    }
    return picked;
  }
  function pageTake(p) {
    projectFolder(p, "holen");
    const all = D.allRolls(), map = D.slotMap(all), mine = all.filter((x) => p.lines.some((l) => l.cardId === x.card.id) && !D.projects().some((q) => q.id === x.roll.projekt)).sort((a, b) => D.placeName(a.roll.locationId).localeCompare(D.placeName(b.roll.locationId), "de") || (map.get(a.key) ?? 999) - (map.get(b.key) ?? 999)), picked = takeFor(p, mine);
    const guess = (D.places().find((x) => x.drucker) ?? D.places().find((x) => /drucker/i.test(x.name)))?.id ?? "", target = select(placeOptions("Ziel wählen"), guess), go2 = button("", run);
    const paint = () => { go2.disabled = !picked.size || !target.value; go2.textContent = !picked.size ? "Rollen auswählen" : target.value ? rollCount(picked.size) + " herausnehmen" : "Ziel wählen"; };
    target.onchange = paint; paint();
    async function run() {
      const to = target.value, list = mine.filter((x) => picked.has(x.key)), answer = await room(new Map([[to, list.filter((x) => x.roll.locationId !== to).length]]));
      if (answer.startsWith("umlagern:")) return go("umlagern/" + enc(answer.slice(9)));
      if (answer !== "ok") return target.focus();
      if (!write(D.rollWrites(new Map(list.map((x) => { const at = home(x.roll) ?? { id: x.roll.locationId || undefined, nr: map.get(x.key) }; return [x.key, { locationId: to, heim: at.id, heimfach: at.nr, projekt: p.id }]; }))))) return;
      toast(rollCount(list.length) + (list.length === 1 ? " liegt" : " liegen") + " jetzt in „" + D.placeName(to) + "“."); go("projekt/" + p.id); remind([to]);
    }
    if (!mine.length) return note("Für dieses Projekt liegt keine Rolle im Bestand.");
    return [note("Diese Rollen brauchst du. Sie sind schon angekreuzt."), h("div", { class: "felder" }, mine.map((x) => pickTile(x, picked, paint, spot(x.roll, x.key, map)))), h("div", { class: "card schmal" }, field("Ziel", target, !D.places().some((x) => x.drucker || /drucker/i.test(x.name)) ? "Tipp: Gib unter „Einstellungen“ beim Drucker an, wie viele Rollen dort Platz haben." : "")), unten(go2)];
  }
  function pageReturn(p) {
    projectFolder(p, "zurueck");
    const list = out(p), pick = new Map(list.map((x) => [x.key, { rest: D.level(x.roll), was: D.level(x.roll), to: D.places().some((q) => q.id === x.roll.heim) ? x.roll.heim : x.roll.locationId ?? "" }]));
    if (!list.length) return note("Es sind keine Rollen herausgenommen.");
    async function run() {
      const add = new Map();
      for (const x of list) { const q = pick.get(x.key); if (q.rest !== "leer" && newcomers([x], q.to)) add.set(q.to, (add.get(q.to) ?? 0) + 1); }
      const answer = await room(add);
      if (answer.startsWith("umlagern:")) return go("umlagern/" + enc(answer.slice(9)));
      if (answer !== "ok") return;
      // Wer nicht auf den reservierten Platz zurückgeht, bekommt einen neuen festen Platz und braucht ein neues Etikett.
      const other = list.filter((x) => { const q = pick.get(x.key), at = keptSlot(x); return q.rest !== "leer" && at && at.id !== q.to && !isPrinter(q.to); });
      if (other.length && !await ask("Neuer fester Platz?", [...other.map((x) => "„" + D.label(x.card) + "“ hat den reservierten Platz " + slotName(x.roll.heim, Number(x.roll.heimfach)) + " und zieht nach „" + D.placeName(pick.get(x.key).to) + "“ um."), "Der alte Platz wird frei und das Etikett stimmt nicht mehr."], [["ja", "Umlagern", ""], ["", "Zurück"]])) return;
      const moved = commit(D.rollWrites(new Map(list.map((x) => { const q = pick.get(x.key); return [x.key, q.rest === "leer" ? emptied(x) : { ...(q.rest === q.was ? {} : amount(q.rest)), ...relocate(x, q.to), projekt: undefined }]; }))));
      if (!moved) return;
      const say = () => toast("Rollen zurückgelegt.");
      say(); go("projekt/" + p.id); await new Promise((ok) => setTimeout(ok)); // erst nach dem Seitenwechsel, der schließt offene Fenster
      for (const id of new Set(list.filter((x) => pick.get(x.key).rest === "leer").map((x) => x.card.id))) {
        const c = D.card(id);
        if (c && !c.rolls.length && await ask("Nachkaufen?", "Von „" + D.label(c) + "“ ist keine Rolle mehr da.", [["ja", "Ja, nachkaufen", ""], ["", "Nein"]])) write([D.buyWrite(id, true)]);
      }
      render(); if (!await offerLabels(moved, say)) remind([...pick.values()].map((q) => q.to));
    }
    return [note("Wie viel ist noch auf den Rollen?"), list.map((x) => { const q = pick.get(x.key); return h("div", { class: "card" }, h("div", { class: "row-pick" }, h("span", { class: "reel" }, q.pic = spool(x.card.hex, D.fill(x.roll)), calDot(x.card)), h("span", { class: "row-main" }, h("strong", {}, [brandOf(x.card), x.card.name, x.card.color].join(" · ")))), segment([...LEFT, ["leer", "Leer"]], q.rest, (v) => { q.rest = v; const neu = spool(x.card.hex, v); q.pic.replaceWith(neu); q.pic = neu; }, "Restmenge " + x.card.color), field("Lagerort", select(placeOptions(), q.to, (v) => { q.to = v; }), x.roll.heimfach && "Bisher auf " + (D.slotCode(x.roll.heim, x.roll.heimfach) || "Platz " + x.roll.heimfach))); }), unten(button("Zurücklegen", run))];
  }

  /* ---------- Scannen und Drucken ---------- */
  const core = window.FilamentLabel, bluetooth = navigator.bluetooth;
  let camera = true;
  const canScan = () => camera || phone;
  function pageScan(wanted, code, part = "") {
    const own = wanted && D.card(wanted); own ? cardFolder(own, "etikett", spotRoll(own, code)) : head("Scannen und drucken");
    if (!own && !part) part = phone ? "scannen" : "drucken"; if (part === "scannen" && !canScan()) part = "drucken"; scanPart = part;
    const all = D.cards(), canvas = h("canvas", { class: "label", role: "img", hidden: true }), status = h("p", { class: "note", role: "status" });
    const copies = h("input", { type: "number", min: 1, max: 20, value: 1, inputmode: "numeric" }), canShare = phone && !!navigator.canShare?.({ files: [new File(["x"], "x.png", { type: "image/png" })] });
    let ready = null, busy = false, turn = 0;
    // Plätze der Rollen: der Stammplatz zählt, auch wenn die Rolle gerade in einem Projekt ist.
    const spotsOf = (c) => { const map = D.slotMap();
      return c.rolls.map((roll) => { const key = c.id + "|" + roll.id, at = fixedSpot({ roll, key }, map); return at && { ...at, key, code: D.slotCode(at.id, at.nr) }; }).filter(Boolean); };
    let spots = [];
    const noCode = h("p", { class: "note", hidden: true }, " ", h("a", { href: "#einstellungen/lagerorte" }, "Kürzel vergeben"));
    const which = h("select", { onchange: () => draw(true) }), whichField = field("Platz auf dem Etikett", which, "Zieht die Rolle um, drucke ein neues Etikett.");
    const labelOf = (c) => { const bits = c.fixed?.bits ?? ""; return { title: c.title, color: c.color, bits, short: bits ? "" : D.shortCode(c.id), ...(spots[which.value]?.code ? { platz: spots[which.value].code } : {}) }; };
    // Rollen, auf deren Dose noch der alte Platz steht.
    const due = h("div", {});
    const listDue = () => {
      const now = spots[which.value]?.key, all = labelsDue(), mine = all.find((x) => x.key === now), rest = all.filter((x) => x !== mine);
      due.replaceChildren(...[mine && row({ name: "Etikett ist schon ersetzt", link: true, onclick: () => done() }), ...rest.map((x) => row({ card: x.card, level: D.fill(x.roll), name: x.card.name, sub: [x.card.color, x.roll.altesEtikett && "bisher " + x.roll.altesEtikett].filter(Boolean).join(" · "), state: x.code, tone: "warn", href: labelHref(x) }))].filter(Boolean));
      dueBox.hidden = !all.length;
    };
    const dueBox = h("section", { hidden: true }, h("h2", {}, "Neue Etiketten nötig")); due.className = "list"; dueBox.append(due);
    const done = () => { const key = spots[which.value]?.key; if (key && labelsDue().some((x) => x.key === key)) write(D.rollWrites(new Map([[key, { altesEtikett: undefined }]]))); listDue(); };
    const print = button("Etikett drucken", async () => {
      if (!ready || busy) return;
      const n = copies.value = core.number(copies.value);
      if (!bluetooth) {
        const page = new URL("etikett.html", location.href); page.search = "?t=" + Date.now().toString(36) + "&e=" + core.pack(ready.label, n); page.hash = "";
        status.textContent = "Bluefy öffnet sich mit deinem Etikett. Passiert nichts, lade Bluefy zuerst aus dem App Store.";
        location.href = "bluefy://open?url=" + enc(page.href); return; // Ob gedruckt wurde, weiß nur die Person: „Etikett ist schon ersetzt“.
      }
      busy = true; print.disabled = true;
      if (await core.print(ready, n, (m) => { status.textContent = m; })) done();
      busy = false; print.disabled = !ready;
    });
    const share = button(canShare ? "Als Bild teilen" : "Als Bild sichern", async () => {
      if (!ready) return;
      if (canShare) { try { await navigator.share({ files: [ready.file] }); } catch (e) { if (e.name !== "AbortError") status.textContent = "Teilen ging nicht. Versuche es noch einmal."; } return; }
      const url = URL.createObjectURL(ready.file); h("a", { href: url, download: ready.file.name }).click(); setTimeout(() => URL.revokeObjectURL(url), 3e4); status.textContent = "Das Bild liegt in deinen Downloads.";
    }, "soft");
    const pick = select([["", all.length ? "Filament auswählen" : "Noch kein Filament angelegt"], ...all.map((c) => [c.id, D.label(c)])], wanted ?? "", () => draw()), canPrint = bluetooth || phone;
    async function draw(same) {
      const me = ++turn, c = all.find((x) => x.id === pick.value);
      if (!same) {
        const found = c ? spotsOf(c) : [], bare = found.find((x) => !x.code); spots = found.filter((x) => x.code);
        noCode.hidden = !bare; if (bare) noCode.firstChild.textContent = "„" + D.placeName(bare.id) + "“ hat noch kein Kürzel. ";
        const at = spots.findIndex((x) => x.code === code), open = spots.length > 1 && at < 0 && code !== "ohne";
        which.replaceChildren(...(open ? [h("option", { value: "?" }, "Bitte wählen")] : []), ...spots.map((x, i) => h("option", { value: i }, x.code + " · " + D.placeName(x.id))), h("option", { value: "ohne" }, "Ohne Platz"));
        which.value = open ? "?" : !spots.length || (at < 0 && code === "ohne") ? "ohne" : String(Math.max(0, at)); whichField.hidden = !spots.length;
      }
      listDue(); ready = null; print.disabled = share.disabled = true; canvas.hidden = !c; status.textContent = "";
      if (!c) return;
      if (which.value === "?") { canvas.hidden = true; status.textContent = "Von diesem Filament gibt es mehrere Rollen. Wähle zuerst den Platz."; return; }
      try { const made = await core.render(labelOf(c)); if (me !== turn) return; ready = made; core.show(canvas, made); print.disabled = busy; share.disabled = false; }
      catch { if (me === turn) status.textContent = "Das Etikett konnte nicht erstellt werden. Lade die App neu."; }
    }
    draw(); if (bluetooth) core.remember(() => {});
    if (part === "scannen") return [mitte([signPic("scan")], h("h3", {}, "Etikett scannen"), h("p", {}, "Halte die Kamera auf den Code. Die App öffnet dann das richtige Filament."), h("p", { id: "scan-note", class: "note", role: "status" })), unten(button("Kamera starten", openScanner), h("label", { class: "button soft" }, "QR-Foto auswählen", h("input", { type: "file", accept: "image/*", onchange: (e) => scanPhoto(e.target.files[0]) })))];
    if (part === "neu") return [note(labelsDue().length ? "Diese Rollen haben einen neuen Platz. Auf der Dose klebt noch das alte Etikett." : "Alle Etiketten stimmen."), labelsDue().length > 0 && due];
    const empty = h("div", { class: "etikett-leer" }, signPic("etikett"), h("small", {}, "Hier erscheint dein Etikett")); new MutationObserver(() => { empty.hidden = !canvas.hidden; }).observe(canvas, { attributes: true, attributeFilter: ["hidden"] }); empty.hidden = !canvas.hidden;
    return [mitte([empty, canvas], h("div", { class: "card" }, !own && field("Filament", pick), whichField, noCode, canPrint && field("Anzahl", counter(copies)), status),
      note(bluetooth ? "Schalte den Etikettendrucker ein. Beende vorher alle anderen Programme, die auf ihn zugreifen, zum Beispiel die App des Herstellers auf dem iPhone." : phone ? "Gedruckt wird über den Browser Bluefy. Schalte den Etikettendrucker ein und beende vorher die App des Herstellers." : "Safari darf nicht auf den Etikettendrucker zugreifen. Öffne die App dafür in Chrome.")), own && dueBox, canPrint ? unten(print, share) : unten(share)];
  }
  let scanPart = "";
  // Zu welcher Rolle gehört der Platz auf dem Etikett?
  const spotRoll = (c, code) => { const x = c.rolls.find((r) => labelCode({ card: c, roll: r, key: c.id + "|" + r.id }) === code); return rollOf(c, x?.id); };
  const signPic = (sign) => { const e = h("span", { class: "zeichen-gross", "aria-hidden": "true" }); e.innerHTML = '<svg viewBox="0 0 24 24">' + SIGN[sign] + "</svg>"; return e; };
  const scanner = document.getElementById("filament-scanner"), video = scanner.querySelector("video"), scanText = scanner.querySelector("p");
  let scanRun = 0, stream = null, scanInto = null;
  function stopScanner(message) { scanRun++; stream?.getTracks().forEach((t) => t.stop()); stream = null; video.srcObject = null; scanner.hidden = true; const n = document.getElementById("scan-note"); if (n && message !== undefined) n.textContent = message; else if (message && scanInto) toast(message); scanInto = null; }
  document.getElementById("scan-stop").onclick = () => stopScanner("");
  const paper = document.createElement("canvas"), ink = paper.getContext("2d", { willReadFrequently: true });
  function readCode(src, w, hh, max) {
    const f = Math.min(1, max / Math.max(w, hh)); paper.width = Math.max(1, Math.round(w * f)); paper.height = Math.max(1, Math.round(hh * f));
    ink.drawImage(src, 0, 0, paper.width, paper.height);
    const d = ink.getImageData(0, 0, paper.width, paper.height); return window.jsQR(d.data, d.width, d.height)?.data;
  }
  function openCode(text) {
    let u; try { u = new URL(text); } catch { return false; }
    const path = u.pathname.replace(/index\.html$/, "").toLowerCase(), here = location.pathname.replace(/index\.html$/, "").toLowerCase();
    if (!((u.origin === "https://coemerth.github.io" && path === "/filament-trockenbox/") || (u.origin === location.origin && path === here))) return false;
    let id; try { id = D.fromCode(decodeURIComponent(u.hash.slice(1))); } catch { return false; } // beschädigtes Etikett
    if (!id) return false;
    const into = scanInto; stopScanner(); if (into) scannedInto(id, into); else go("filament/" + enc(id)); return true;
  }
  let reader; const loadReader = () => (reader ??= new Promise((ok, no) => { if (window.jsQR) return ok(); document.head.append(h("script", { src: "./filament-jsqr.js", onload: ok, onerror: no })); }).catch((e) => { reader = null; throw e; }));
  async function openScanner(into) {
    scanInto = into?.nr ? into : null;
    if (!navigator.mediaDevices?.getUserMedia) return stopScanner("Die Kamera ist hier nicht verfügbar. Wähle stattdessen ein QR-Foto.");
    const me = ++scanRun; let since = 0, seen = false, tries = 0;
    scanner.hidden = false; scanText.textContent = "Warte auf Kamerazugriff …";
    // iOS meldet play() in Home-Bildschirm-Apps manchmal nie zurück. Darum zählt nur, ob Bilder ankommen.
    const start = async () => {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      if (me !== scanRun) return s.getTracks().forEach((t) => t.stop());
      stream = s; video.srcObject = s; video.play()?.catch(() => {}); since = Date.now();
    };
    const fail = (e) => { if (me === scanRun) stopScanner((e?.name === "NotAllowedError" ? "Der Kamerazugriff ist nicht erlaubt. Prüfe die Freigabe in den iPhone-Einstellungen unter Safari." : "Die Kamera konnte nicht gestartet werden.") + " Du kannst auch ein QR-Foto auswählen."); };
    const look = () => {
      if (me !== scanRun) return;
      if (video.videoWidth && video.readyState >= 2) {
        if (!seen) { seen = true; scanText.textContent = "Halte den QR-Code vor die Kamera."; }
        const code = window.jsQR && readCode(video, video.videoWidth, video.videoHeight, 850);
        if (code && openCode(code)) return;
        if (code) scanText.textContent = "Dieser Code gehört zu keinem Filament in deinem Bestand.";
      } else if (!seen && since && Date.now() - since > 3000) {
        if (tries++) return fail();
        since = 0; stream?.getTracks().forEach((t) => t.stop()); video.srcObject = null; start().catch(fail);
      }
      setTimeout(look, 180);
    };
    try { await Promise.all([loadReader(), start()]); look(); } catch (e) { fail(e); }
  }
  async function scanPhoto(file) {
    if (!file) return;
    const n = document.getElementById("scan-note"), url = URL.createObjectURL(file); n.textContent = "Foto wird gelesen …";
    try { const i = new Image(); i.src = url; await Promise.all([loadReader(), i.decode()]); const code = readCode(i, i.naturalWidth, i.naturalHeight, 1600); if (!code || !openCode(code)) n.textContent = code ? "Dieser Code gehört zu keinem Filament in deinem Bestand." : "Auf dem Foto wurde kein QR-Code erkannt."; }
    catch { n.textContent = "Das Foto konnte nicht gelesen werden."; } finally { URL.revokeObjectURL(url); }
  }

  /* ---------- Einstellungen ---------- */
  /* ---------- Neue Version ---------- */
  // Der Browser hebt die Seite bis zu zehn Minuten auf. Hier wird sie frisch geholt und die Fassung verglichen.
  // „content“ zählt jede Fassung hoch und dient dem Vergleich. „data-name“ ist der Name, den Leon sieht.
  const META = document.querySelector('meta[name="app-version"]'), VERSION = META.content, NAME = "Version " + META.dataset.name;
  async function newest() {
    const r = await fetch(location.pathname, { cache: "reload" });
    const v = r.ok && (await r.text()).match(/name="app-version" content="(\d+)"(?: data-name="([\d.]+)")?/);
    if (!v) throw Error("Version nicht lesbar");
    return Number(v[1]) > Number(VERSION) ? "Version " + (v[2] ?? v[1]) : "";
  }
  async function checkNow() {
    try { const v = await newest(); if (!v) return toast("Du hast die neueste Version."); toast(v + " wird geladen …"); location.reload(); }
    catch { toast("Suche ging nicht. Prüfe deine Internetverbindung."); }
  }
  let lastCheck = 0;
  // Hinweise stehen unter der Überschrift. Ganz oben liegen Suche, Plus, Hilfe und Einstellungen darüber (Leons Fund).
  async function checkQuietly() {
    if (document.hidden || Date.now() - lastCheck < 60000 || document.getElementById("update")) return;
    lastCheck = Date.now();
    try {
      const v = await newest();
      if (v && !document.getElementById("update")) document.querySelector("main>header").after(h("p", { id: "update", role: "status" }, h("span", {}, v + " ist da."), h("button", { type: "button", onclick: () => location.reload() }, "Jetzt laden")));
    } catch { /* offline, beim nächsten Mal */ }
  }
  document.addEventListener("visibilitychange", checkQuietly); window.addEventListener("focus", checkQuietly); setTimeout(checkQuietly, 1500);
  /* ---------- Neuerungen ---------- */
  // Das Wichtigste zuerst, höchstens fünf Punkte. Bei jeder neuen Version vorn einen Eintrag ergänzen.
  const NEWS = [[116, "1.31", [
    ["Nichts springt mehr", "Beim Verschieben und Verstellen der Größe bleibt „Ohne Lagerplatz“ ruhig stehen."],
    ["„Jetzt laden“ ist wieder anklickbar", "Der Hinweis auf eine neue Version steht jetzt unter der Überschrift und wird nicht mehr verdeckt."],
    ["Weitere Fehler behoben", "Rollen, deren Lagerort es nicht mehr gibt, lassen sich wieder verschieben. Von den Lizenztexten kommst du jetzt immer zurück."]]],
  [115, "1.30", [
    ["Neues App-Symbol", "Ein Ordner mit blauer Rolle. Siehst du am iPhone noch das alte Symbol, lösche es vom Home-Bildschirm und füge die App in Safari neu hinzu."]]],
  [114, "1.29", [
    ["Schönere Lasche am iPhone", "Die Lasche über der Menüleiste geht jetzt weich in die Leiste über."]]],
  [113, "1.28", [
    ["Wie ein Aktenordner", "Du öffnest etwas, und die passenden Register klappen auf. Links am Mac, oben am iPhone."],
    ["Ein Blatt je Aufgabe", "Großes Bild, wenig Text, der wichtigste Knopf immer unten rechts."],
    ["Filament neu geordnet", "Rolle, Trocknen, Druckwerte, Etikett und Angaben liegen direkt nebeneinander."],
    ["Drucker und Lagerorte als Ordner", "Fächer, Umlagern, Etiketten und Bearbeiten an einem Ort."],
    ["Kalibrieren zum Antippen", "Tippe auf die beste Stufe am Turm und trage Messwerte direkt am Würfel ein."]]], [112, "1.27", [
    ["Alle Seiten wie aus einem Guss", "Überschrift und Symbole stehen jetzt auf jeder Seite an derselben Stelle. Die farbige Kachel mit dem Pfeil links oben führt zurück."]]],
  [111, "1.26", [
    ["iPhone: Ansicht oben wählen", "„Nach Lagerort“ und „Nach Filament“ stehen jetzt über den Kästen."],
    ["iPhone: Menüleiste antippen", "Ein Tipp auf den Pfeil blendet die Leiste aus, ein weiterer Tipp holt sie zurück. Ziehen ist nicht mehr nötig."]]],
  [110, "1.25", [
    ["Neues Aussehen", "Ein dunkelblauer Rahmen, eine einheitliche Schrift, und überall dieselben Kästen mit Rollen. Der gewählte Reiter gehört sichtbar zur Seite."],
    ["Alles an festem Platz", "Tippe auf ein Symbol, und es wird zur Überschrift. Lagerorte verwaltest du jetzt direkt in den Kästen. Das Fragezeichen oben öffnet die passende Hilfe."],
    ["Ruhiger Bestand", "Hinweise stehen am Mac in einer Zeile unter „Pflege“. Am iPhone zeigt eine rote Zahl am Reiter, dass etwas offen ist."],
    ["iPhone: Kästen anordnen", "Halte den Namen kurz und ziehe den Kasten. An der Ecke änderst du die Größe. Tippe auf eine Rolle, dann klappt der Text der Reihe auf."],
    ["iPhone: Menüleiste ausblenden", "Tippe auf den Pfeil über der Leiste, wenn du mehr Platz brauchst."]]],
  [109, "1.24", [
    ["Drucker und Lagerorte frei anordnen", "Am Mac und PC ziehst du einen Kasten am Namen dorthin, wo du ihn haben willst. An der Ecke unten rechts änderst du die Größe. Wird es eng, stapeln sich die Rollen, ein Klick fächert sie auf."],
    ["AMS erscheinen von allein", "Beim Abgleichen legt die App jedes AMS selbst an. Plätze musst du nicht mehr zählen, und jedes AMS kannst du umbenennen."],
    ["Abgleichen ohne lange Liste", "Ein Klick, und alles ist eingetragen. Nur wenn am Drucker ein allgemeines Filament eingestellt ist, steht am Fach ein Fragezeichen."],
    ["Spulenhalter", "Die Rolle außen am Drucker hat jetzt ihren eigenen Platz. Über die drei Punkte blendest du ihn ein oder aus."],
    ["Hilfsprogramm erneuern", "Lade es einmal neu, in den Einstellungen. Dann erkennt die App jedes AMS einzeln."]]],
  [108, "1.23", [
    ["Mehrere Drucker abgleichen", "Jeder Drucker mit AMS hat jetzt seinen eigenen Knopf. Erneuere dafür einmal das Hilfsprogramm in den Einstellungen und verbinde deine Drucker nacheinander."],
    ["Kleine und große Ansicht", "Mit den beiden Lupen im Bestand wechselst du. Klein zeigt alle Drucker auf einen Blick, ein Klick öffnet die Rollen."],
    ["Drei Punkte für alles Weitere", "Am Drucker: alle Rollen einlagern, eine Rolle einlegen oder ein Projekt laden. Am Lagerort: Rollen verschieben und Etiketten drucken."],
    ["Kästen passen sich an", "Drucker und Lagerorte sind nur noch so breit wie ihre Plätze. In einem breiten Fenster stehen sie nebeneinander."]]],
  [107, "1.22", [
    ["Projekte löschen", "„Projekt löschen“ steht jetzt immer unten im Projekt. Vorher ging es erst, wenn das Projekt abgeschlossen war."],
    ["Falsches wieder löschen", "Auch eine falsch erfasste Trocknung, eine versehentlich angelegte Rolle und eine angefangene Kalibrierung kannst du jetzt löschen. Die App fragt vorher nach, und mit „Rückgängig“ holst du es kurz danach zurück."]]],
  [106, "1.21", [
    ["Neue Optik", "Farbige Symbole, und Blau zeigt überall, was ausgewählt ist. Am Mac nutzt die App jetzt das ganze Fenster."],
    ["Suche über alles", "Finde Filamente, Plätze wie S03, Projekte, Einstellungen und Hilfe. Am iPhone steht das Suchfeld ganz oben."],
    ["Lagerorte zuklappen", "Tippe auf den Namen eines Lagerorts. Deine anderen Geräte merken sich das mit."],
    ["Mengen kommen von selbst", "Am Mac oder PC holt die App die Mengen aus dem AMS. Pulsiert am Drucker ein Punkt, klicke auf „Aktualisieren“."],
    ["Hilfe", "Kurze Antworten zu allen Bereichen. Du findest sie über das Zahnrad oben rechts."]]],
  [105, "1.20", [
    ["Abgleichen direkt am Drucker", "Der Knopf steht jetzt im Bestand beim Drucker. Ein Klick, und die Plätze stimmen mit dem AMS überein. Geht am Mac oder PC."],
    ["Rollen wieder eingelagert?", "Kommt eine Rolle aus dem AMS, zeigt dir die App ihren Platz und fragt, ob sie dort liegt oder leer ist."],
    ["Weniger Rückfragen", "Menge und Farbe aus dem AMS gelten immer. Bei gleichen Rollen ordnet die App nach der Menge zu."],
    ["Der beste Weg ist grün", "Gibt es zwei Wege, siehst du sofort, welcher empfohlen ist."]]],
  [104, "1.19", [
    ["Neues Hilfsprogramm für Mac und Windows", "Es liest jetzt auch die Temperaturen der ersten Schicht. Benutzt du es schon, erneuere es unter „Einstellungen“."],
    ["Erste Schicht auf der Karte", "Druckt die erste Schicht mit einer anderen Temperatur, siehst du beide Werte."],
    ["Woher kommt der Wert?", "Unter „Druckwerte“ steht, was aus Bambu Studio stammt, was du kalibriert und was du selbst eingetragen hast."],
    ["System stabiler und zuverlässiger gemacht", ""]]],
  [103, "1.18", [
    ["Anleitung für Bambu Studio", "So legst du dort ein eigenes Filament an, Schritt für Schritt mit Bildern. Du findest sie unter „Kalibrierung“."],
    ["Nur einmal tippen", "Lege ein Filament in Bambu Studio an. Die App übernimmt Name und Druckwerte."],
    ["Vorsichtigere Projektplanung", "Ist das Gewicht einer Rolle unbekannt, sagt dir die App, dass sie mit 1 kg rechnet."],
    ["System stabiler und zuverlässiger gemacht", ""]]],
  [102, "1.17", [
    ["Kalibrierung ist ein eigener Menüpunkt", "Die App führt dich mit Bildern durch jeden Schritt und sagt genau, was du in Bambu Studio einträgst."],
    ["Deine Eingaben gehen nicht verloren", "Jeder Messwert ist sofort gesichert. Auf die Filamentkarte kommen die Werte erst, wenn du die Kalibrierung abschließt."],
    ["Einfacherer Volumentest", "Er kommt jetzt direkt aus Bambu Studio. Du misst nur eine Höhe, die App rechnet den Rest."],
    ["Lagerorte selbst ordnen", "Im Bestand ganz unten über „Reihenfolge ändern“."],
    ["Fächer am Drucker gleichmäßig verteilt", "Die Lücke, die wie ein leeres Fach aussah, ist weg."]]]];
  // Der Merker gehört zum Gerät und wird nicht abgeglichen.
  const SEEN = D.P + "neuerungen-gesehen";
  const newsList = (list) => h("ol", { class: "news" }, list.map(([a, b]) => h("li", {}, h("strong", {}, a), b && h("span", {}, b))));
  function showNews() {
    const r = location.hash.slice(1).split("/")[0], seen = Number(localStorage.getItem(SEEN)) || 0, fresh = NEWS.filter(([v]) => v > seen);
    if (!fresh.length || document.documentElement.dataset.gate !== undefined || document.querySelector("dialog[open]") || !scanner.hidden || !["", "bestand"].includes(r)) return;
    if (!D.cards().length) return; // Neue Nutzer sehen zuerst die App.
    try { localStorage.setItem(SEEN, VERSION); } catch { return; }
    ask("Neu in Version " + fresh[0][1], [newsList(fresh.flatMap((n) => n[2]).slice(0, 5)), note("Später nachlesen: Einstellungen, „Version“.")], [["", "Alles klar", ""]]);
  }
  setTimeout(showNews, 1200); window.addEventListener("hashchange", () => setTimeout(showNews, 400)); new MutationObserver(() => setTimeout(showNews, 1200)).observe(document.documentElement, { attributes: true, attributeFilter: ["data-gate", "data-sync"] });
  function pageSettings() {
    head("Einstellungen"); if (FRAME.side() && !D.probe) return pagePlacesEdit();
    return [h("div", { class: "wahlen" }, [...settingsList(), D.probe && ["kopie", "einstellungen/kopie", "Kopie deines Bestands laden", "spule"]].filter(Boolean).map(([, href, name, sign]) => h("a", { class: "wahl-kachel", href: "#" + href }, tileIcon(sign), h("strong", {}, name))))];
  }
  const settingsList = () => [["lagerorte", "einstellungen/lagerorte", "Lagerorte", "haus"], ["drucker", "einstellungen/drucker", "Drucker", "drucker"], ["import", "einstellungen/import", "Bambu Studio", "laden"], ["ams", "einstellungen/ams", "AMS", "tausch"], ["sicherung", "einstellungen/sicherung", "Datensicherung", "sicher"], !D.probe && ["geraete", "einstellungen/geraete", "Geräteabgleich", "geraete"], window.FilamentFreunde?.admin && ["freunde", "einstellungen/freunde", "Freunde", "freunde"], ["version", "einstellungen/version", "Version", "neu"]].filter(Boolean);
  function pageDevices() {
    head("Geräteabgleich", "einstellungen", "", "", "Einstellungen");
    return [mitte([signPic("geraete")], h("h3", {}, "Mac und iPhone auf demselben Stand"), h("p", {}, "Melde dich auf jedem Gerät mit demselben Konto an. Danach gleicht die App alles von selbst ab."), group("Stand", h("p", { class: "row", "data-sync-status": true }, document.getElementById("sync-state").textContent))), unten(h("button", { type: "button", class: "button", "data-sync-open": true }, "Geräteabgleich öffnen"))];
  }
  function pageVersion() {
    head(NAME, "einstellungen", "", "", "Einstellungen");
    return [h("h2", {}, "Neu in " + NAME + (D.probe ? " (Testversion)" : "")), newsList(NEWS[0][2]), h("p", { class: "note" }, h("a", { href: "./datenschutz.html" }, "Datenschutz"), " · ", h("a", { href: "./drittanbieter.html" }, "Software-Lizenzen")), unten(button("Nach neuer Version suchen", checkNow))];
  }
  /* ---------- Hilfe ---------- */
  const TOPICS = window.Hilfe.flatMap(([, l]) => l), topicRow = (t) => row({ name: t.titel, sub: t.wo && "Geht am " + t.wo, href: "einstellungen/hilfe/" + t.id });
  const helpOf = (id) => window.Hilfe.findIndex(([, l]) => l.some((x) => x.id === id));
  function pageHelp(id) {
    const t = TOPICS.find((x) => x.id === id), g = t ? helpOf(t.id) : Number(/^g(\d)$/.exec(id ?? "")?.[1] ?? 0), signs = ["spule", "zuhause", "tausch", "drucker", "geraete"], [name, list] = window.Hilfe[g] ?? window.Hilfe[0];
    head(t ? t.titel : "Hilfe", t ? "einstellungen/hilfe/g" + g : null, "", "", "Hilfe");
    folder("hilfe", "g" + g, window.Hilfe.map(([n], i) => ["g" + i, "einstellungen/hilfe/g" + i, n, signs[i] ?? "spule"]));
    if (!t) return h("div", { class: "wahlen" }, list.map((x) => h("a", { class: "wahl-kachel", href: "#einstellungen/hilfe/" + x.id }, h("strong", {}, x.titel), x.wo && h("small", {}, "Geht am " + x.wo))));
    return [t.wo && note("Geht am " + t.wo + "."), h("div", { class: "card help-text" }, t.text?.length > 0 && t.text.map((x) => h("p", {}, x)), t.schritte && h("ol", { class: "todo" }, t.schritte.map((x) => h("li", {}, x)))), t.ziel && !(phone && t.wo) && unten(button(t.ziel[0], () => go(t.ziel[1])))];
  }

  /* ---------- Suche über alles ---------- */
  const find = document.getElementById("find"), finder = document.getElementById("finder"), hits = document.getElementById("hits");
  const PAGES = [["Kalibrierung", "kalibrieren", ""], ["Projekte", "projekte", ""], ["Pflege", "pflege", "trocknung trocknen"], ["Scan & Druck", "scan", "etikett qr code scannen drucken"], ["Lagerorte verwalten", "einstellungen/lagerorte", "schrank kürzel plätze"], ["Drucker und Düsen", "einstellungen/drucker", "düse nebendüse"], ["Aus Bambu Studio übernehmen", "einstellungen/import", "import profil druckwerte"], ["Mit AMS abgleichen", "bestand/ams", "mengen aktualisieren"], ["AMS einrichten", "einstellungen/ams", "zugangscode hilfsprogramm verbinden"], ["Datensicherung", "einstellungen/sicherung", "backup sichern wiederherstellen"], ["Mengen eintragen", "mengen", "restmenge wiegen"], ["Projekt anlegen", "projekt/neu", "neu"], ["Neue Kalibrierung", "kalibrieren/auswahl", "neu"], ["Einstellungen", "einstellungen", "geräteabgleich konto version update freunde"], ["Hilfe", "einstellungen/hilfe", "anleitung"]];
  function showPlace(id) { go(placeHref(id)); }
  function search(q) {
    const words = D.plain(q).split(/\s+/).filter(Boolean), has = (...t) => { const s = D.plain(t.flat(2).filter(Boolean).join(" ")); return words.every((w) => s.includes(w)); };
    // Treffer am Wortanfang stehen oben: „rot“ zeigt Rot vor Karotte.
    const early = (...t) => { const l = D.plain(t.flat(2).filter(Boolean).join(" ")).split(/[^a-z0-9+]+/); return words.every((w) => l.some((x) => x.startsWith(w))) ? 0 : 1; };
    const map = D.slotMap(), bits = (c) => [c.title, c.vendor, c.name, c.color, c.material, c.rolls.map((r) => { const at = home(r); return [spot(r, c.id + "|" + r.id, map), at && slotName(at.id, at.nr)]; })];
    const cards = D.cards().filter((c) => has(bits(c))).map((c) => [early(bits(c)) + (c.rolls.length ? 0 : 2), c]).sort((a, b) => a[0] - b[0]).map(([, c]) => c), code = D.plain(q).replace(/\s/g, "");
    const free = D.places().flatMap((p) => Array.from({ length: D.slotCount(p.id) || 0 }, (_, i) => i + 1).filter((n) => D.plain(D.slotCode(p.id, n)) === code && isFree(p.id, n)).map((n) => row({ name: D.slotCode(p.id, n) + " ist frei", sub: p.name, onclick: () => showPlace(p.id) })));
    const places = D.places().filter((p) => has(p.name, p.kuerzel)).map((p) => row({ name: p.name, sub: D.freeText(D.free(p.id)), onclick: () => showPlace(p.id) }));
    const projects = D.projects().filter((p) => has(p.name, p.lines.map((l) => l.label))).map((p) => row({ name: p.name, sub: p.closed ? "Abgeschlossen" : "", href: "projekt/" + p.id }));
    const pages = PAGES.filter(([n, , w]) => has(n, w)).map(([n, to]) => row({ name: n, href: to })), topics = TOPICS.filter((t) => has(t.titel, t.worte)).map(topicRow), top = 30;
    const out = [cards.length > 0 && group("Filamente", cards.slice(0, top).map((c) => cardRow(c, map))), cards.length > top && note((cards.length - top) + " weitere. Tippe noch ein Wort dazu."), (free.length > 0 || places.length > 0) && group("Lagerorte", free, places), projects.length > 0 && group("Projekte", projects), pages.length > 0 && group("In der App", pages), topics.length > 0 && group("Hilfe", topics)].filter(Boolean);
    return out.length ? out : [note("Nichts gefunden. Versuche es mit einer Farbe, einer Marke oder einem Platz wie S03.")];
  }
  // Die Seite darunter bleibt unverändert stehen, damit angefangene Eingaben nicht verloren gehen.
  function showHits() { const q = find.value.trim(); hits.hidden = !q; view.hidden = !!q; hits.replaceChildren(...(q ? search(q) : [])); }
  const clearFind = () => { if (!find.value && hits.hidden) return; find.value = ""; showHits(); };
  find.addEventListener("input", showHits);
  find.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); clearFind(); find.blur(); } else if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); if (phone) find.blur(); else hits.querySelector("a,button")?.click(); } });
  hits.addEventListener("click", (e) => { if (e.target.closest("a,button")) setTimeout(clearFind); });
  finder.querySelector("kbd").textContent = phone ? "" : /Mac/.test(navigator.platform) ? "⌘ F" : "Strg F";
  // Beim zweiten Drücken öffnet sich wie gewohnt die Suche des Browsers.
  document.addEventListener("keydown", (e) => { if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== "f" || document.activeElement === find || !finder.offsetParent || !scanner.hidden || document.querySelector("dialog[open]")) return; e.preventDefault(); find.focus(); find.select(); });

  /* ---------- Freunde einladen, nur für den Betreiber ---------- */
  document.addEventListener("filament-freunde", () => { if (/^#einstellungen(\/freunde)?$/.test(location.hash)) render(); });
  let invited = null, fresh = null;
  const inviteText = (f) => "Hallo" + (f.name ? " " + f.name : "") + ",\n\nich lade dich zur Filamentbibliothek ein. Damit behältst du deine Filamente im Blick: was da ist, wo es liegt und wie viel noch auf der Rolle ist.\n\nSo geht es:\n1. Öffne " + location.origin + location.pathname.replace(/neu\/$/, "") + "#einladung=" + f.code + "\n2. Lege ein Konto mit genau dieser E-Mail-Adresse an und denk dir ein Passwort aus: " + f.mail + "\n\nMehr ist nicht nötig, du bist danach gleich drin.\n\nFragt die App nach einem Einladungscode, gib diesen ein: " + f.code + "\nEr gilt nur für dich. Gib ihn bitte nicht weiter.\n\nDeinen Bestand siehst nur du in der App. Andere Nutzer sehen ihn nicht.\n\nViele Grüße";
  function pageFriends() {
    head("Freunde einladen", "einstellungen", "", "", "Einstellungen");
    const F = window.FilamentFreunde;
    if (!F?.admin) return note("Einladen kann nur der Betreiber. Dafür brauchst du Internet und musst angemeldet sein.");
    const say = h("p", { class: "note", role: "status" }), mail = input({ type: "email", required: true, maxLength: 200, autocomplete: "off" }), name = input({ maxLength: 80, autocomplete: "off" });
    const load = async () => { try { invited = await F.list(); if (location.hash === "#einstellungen/freunde") render(); } catch (e) { say.textContent = F.errorText(e); } };
    if (!invited) { load(); say.textContent = "Wird geladen …"; }
    const send = (f) => h("div", { class: "card" }, h("strong", {}, "Einladung für " + (f.name || f.mail)), note("Der Zugang ist freigeschaltet. Schicke jetzt die E-Mail ab, sie ist schon fertig geschrieben."),
      h("a", { class: "button", href: "mailto:" + encodeURIComponent(f.mail).replace(/%40/g, "@") + "?subject=" + encodeURIComponent("Einladung zur Filamentbibliothek") + "&body=" + encodeURIComponent(inviteText(f).replace(/\n/g, "\r\n")) }, "E-Mail öffnen"),
      button("Text kopieren", async () => { try { await navigator.clipboard.writeText(inviteText(f)); toast("Text kopiert."); } catch { toast("Kopieren ging nicht. Nimm „E-Mail öffnen“."); } }, "soft"));
    return [note("Nur wer hier steht, kann die App benutzen. Jeder sieht nur den eigenen Bestand."),
      fresh && send(fresh),
      h("form", { class: "card", onsubmit: async (e) => {
        e.preventDefault();
        const f = { mail: mail.value.trim().toLowerCase(), name: name.value.trim() };
        if (!/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(f.mail)) { say.textContent = "Bitte prüfe die E-Mail-Adresse."; return; }
        try { f.code = await F.add(f.mail, f.name); fresh = f; invited = null; render(); } catch (err) { say.textContent = F.errorText(err); }
      } }, field("E-Mail-Adresse", mail), field("Name, wenn du magst", name), h("button", { class: "button" }, "Einladung vorbereiten")), say,
      invited?.length > 0 && group("Eingeladen", invited.map((f) => row({ name: f.name || f.mail, sub: [f.name && f.mail, !f.code && "Bitte noch einmal einladen"].filter(Boolean).join(" · "), onclick: async () => {
        const a = await ask(f.name || f.mail, "Was möchtest du tun?", [["mail", "Noch einmal einladen", ""], ["weg", "Zugang sperren", "danger"], ["", "Abbrechen"]]);
        if (a === "mail") try { fresh = { ...f, code: f.code || (await F.add(f.mail, f.name)) }; invited = null; render(); scrollTo(0, 0); } catch (e) { toast(F.errorText(e)); }
        if (a === "weg" && await ask("Zugang sperren?", (f.name || f.mail) + " kommt danach nicht mehr in die App und kann nichts mehr aus der Cloud laden. Was schon auf dem Gerät liegt, lässt sich nicht aus der Ferne löschen. Der Bestand in der Cloud bleibt, bis du ihn in Firebase löschst.", [["ja", "Sperren", "danger"], ["", "Abbrechen"]])) {
          try { await F.remove(f.mail); if (fresh?.mail === f.mail) fresh = null; invited = null; render(); toast("Zugang gesperrt."); } catch (e) { toast(F.errorText(e)); }
        }
      } }))), invited && !invited.length && note("Du hast noch niemanden eingeladen.")];
  }
  const placeEdit = (p) => [note("Änderst du das Kürzel, drucke die Etiketten neu."), placeForm(p, (id) => { render(); remind([id]); }, button("Entfernen", () => dropPlace(p), "plain danger-text"))];
  function pagePlacesEdit(id) {
    if (id && shelfPlaces().some((p) => p.id === id)) return pagePlace(id, "bearbeiten");
    D.cards().length ? head("Lagerorte verwalten", /^#bestand/.test(location.hash) ? null : "einstellungen", "", "", "Einstellungen") : head("Lagerorte verwalten", "bestand", "", "", "Bestand");
    const rolls = D.allRolls();
    // Die Kästen liegen genau wie im Bestand. Nur der Inhalt wechselt zu Knöpfen (Leons Wunsch).
    const boxes = D.places().map((p) => { const b = boxOf(p, rolls), printer = p.drucker && D.printers(true).find((x) => x.id === p.drucker);
      const change = async (n) => { if (await sizeFits(p, n) && write([[D.PLACES, D.places().map((x) => (x.id === p.id ? { ...x, platz: n ? String(n) : "" } : x))]])) render(); }, n = Number(p.platz) || 0;
      return Object.assign(b, { head: h("strong", { class: "box-name" }, p.name), fill: () => (p.drucker ? [work("Umbenennen", () => renamePlace(p.id, true)), work("AMS hinzufügen", () => addUnit(p.id)), work(p.halter ? "Spulenhalter aus" : "Spulenhalter an", () => toggleHold(p.id)), printer && work("Entfernen", () => dropPrinter(printer), "danger-text")]
        : [h("div", { class: "platzzahl" }, "Plätze", h("button", { type: "button", "aria-label": p.name + ": ein Platz weniger", disabled: n < 2, onclick: () => change(n - 1) }, "−"), h("button", { type: "button", class: "zahl-frei", title: "Anzahl eintippen", "aria-label": p.name + ": " + (n || "keine Grenze") + ", Anzahl eintippen", onclick: () => askSize(p, change) }, n ? String(n) : p.platz === undefined ? "?" : "∞"), h("button", { type: "button", "aria-label": p.name + ": ein Platz mehr", disabled: n > 998, onclick: () => change(n + 1) }, "+")),
          work("Umbenennen", () => renamePlace(p.id, true)), work("Kürzel " + (D.placeCode(p.id) || "fehlt"), () => go(placeHref(p.id, "bearbeiten"))), work("Entfernen", () => dropPlace(p), "danger-text")]) }); });
    boxes.push({ id: "+neu", units: [{ items: [] }], hold: null, cls: "neu-ort", head: "", fill: () => [work("+ Neuer Lagerort", async () => { if (await askPlace()) render(); })] });
    return h("div", { class: "lager" }, wide() ? AREA.surface(boxes, true) : AREA.pocket(boxes, true));
  }
  async function askSize(p, change) {
    const i = h("input", { type: "number", min: 1, max: 999, step: 1, inputmode: "numeric", value: p.platz ?? "", placeholder: "Leer heißt: keine Grenze" });
    if (await ask("Wie viele Rollen passen hinein?", [field("Plätze in „" + p.name + "“", i, "Leer lassen, wenn es keine Grenze gibt")], [["ja", "Speichern", ""], ["", "Abbrechen"]])) change(Math.max(0, Math.min(999, Math.floor(Number(i.value)) || 0)));
  }
  async function dropPlace(p) {
    const count = D.allRolls().filter((x) => x.roll.locationId === p.id).length; if (count) return toast("Lagere zuerst die " + rollCount(count) + " um.");
    const kept = D.allRolls().filter((x) => home(x.roll)?.id === p.id);
    if (kept.length) return ask("Hier ist noch reserviert", [...kept.map((x) => slotName(p.id, Number(x.roll.heimfach)) + " gehört zu „" + D.label(x.card) + "“."), "Gib " + (kept.length === 1 ? "dieser Rolle" : "diesen Rollen") + " zuerst einen anderen Platz. Danach lässt sich „" + p.name + "“ entfernen."], [["", "Verstanden"]]);
    if (await ask("„" + p.name + "“ entfernen?", "Der Lagerort ist leer.", [["ja", "Entfernen", "danger"], ["", "Behalten"]]) && write([[D.PLACES, D.places().filter((x) => x.id !== p.id)]])) /^#einst/.test(location.hash) ? render() : go("bestand/verwalten");
  }
  async function dropPrinter(p) {
    const at = printerPlace(p.id); if (at && D.allRolls().some((x) => x.roll.locationId === at.id)) return toast("Am Drucker liegen noch Rollen. Lagere sie zuerst um.");
    if (await ask(p.name + " entfernen?", "Die Druckwerte bleiben gespeichert. Du kannst den Drucker später zurückholen.", [["ja", "Entfernen", "danger"], ["", "Behalten"]]) && write([D.metaWrite(p.id, { archived: true }), ...(at ? [[D.PLACES, D.places().filter((x) => x.id !== at.id)]] : [])])) /^#bestand\/ort/.test(location.hash) ? go("bestand") : render();
  }
  function pagePrinters(id, inside) {
    const all = D.printers(true), one = all.some((p) => p.id === id && !p.archived);
    if (inside) { /* Überschrift und Reiter kommen vom Ort */ } else one ? head("Drucker bearbeiten", "einstellungen/drucker", "", "", "Drucker") : head("Drucker und Düsen", "einstellungen", "", "", "Einstellungen");
    return [all.filter((p) => !p.archived && (!one || p.id === id)).map((p) => {
      const list = D.rawNozzles(p, true), shown = list.filter((n) => !n.hidden), m = D.meta(p.id);
      const addSize = select([["", list.length === 1 ? "Nebendüse hinzufügen" : "Düse hinzufügen"], ...SIZES], "", (v) => {
        if (!v) return;
        const hidden = list.find((n) => n.hidden && (n.diameter || "0,4") === v);
        if (write([D.metaWrite(p.id, hidden ? { hiddenNozzles: (m.hiddenNozzles ?? []).filter((x) => x !== hidden.id) } : { extraPositions: [...(m.extraPositions ?? []), v] })])) render();
      });
      return h("section", {}, !inside && h("h2", {}, p.name), h("div", { class: "list" }, D.nozzles(p).map((n) => h("div", { class: "row" }, h("span", { class: "row-main" }, h("strong", {}, D.nozzleText(p, n))), D.nozzles(p).length > 1 && shown.length > 1 && button("Ausblenden", () => { if (write([D.metaWrite(p.id, { hiddenNozzles: [...new Set([...(m.hiddenNozzles ?? []), n.id])] })])) render(); }, "plain"))),
        h("div", { class: "row" }, addSize),
        h("div", { class: "row" }, field("Modell", select([...(m.modell ? [] : [["", "Bitte wählen"]]), ...modelOptions], m.modell ?? "", (v) => { if (write([D.metaWrite(p.id, { modell: v })])) render(); }))),
        D.units(printerPlace(p.id)).map((u, i) => row({ name: u.name || "Feste Fächer", value: u.n + (u.n === 1 ? " Fach" : " Fächer"), ...(u.art === "fest" ? {} : { onclick: (e) => unitMenu(printerPlace(p.id).id, i, e.currentTarget) }) })),
        row({ name: "AMS hinzufügen", link: true, onclick: () => addUnit(needPlace(p)) }), row({ name: printerPlace(p.id)?.halter ? "Spulenhalter ausblenden" : "Spulenhalter anzeigen", link: true, onclick: () => toggleHold(needPlace(p)) }),
        row({ name: "Umbenennen", link: true, onclick: () => renamePlace(needPlace(p)) }),
        row({ name: "Drucker entfernen", danger: true, onclick: () => dropPrinter(p) })));
    }), !one && all.some((p) => p.archived) && group("Entfernt", all.filter((p) => p.archived).map((p) => row({ name: p.name + " zurückholen", link: true, onclick: () => { if (write([D.metaWrite(p.id, { archived: false })])) render(); } }))),
    !one && h("section", {}, h("h2", {}, "Neuer Drucker"), printerForm(render))];
  }
  function pageBackup() {
    head("Datensicherung", "einstellungen", "", "", "Einstellungen");
    const last = D.text("filament-letzte-sicherung"), status = h("p", { class: "note", role: "status" });
    const undo = D.before();
    const snapshot = () => ({ ...window.FilamentPrivacy.snapshot(D.all()), appVersion: Number(VERSION) });
    const store = (data, extra, text) => { window.FilamentPrivacy.download(data, "Filament-Bestand-Sicherung " + D.today() + extra + ".json"); D.save([["filament-letzte-sicherung", new Date().toISOString()]]); status.textContent = text; };
    const restoreBefore = async () => { try { return D.restore(D.checkBackup(undo)) || (failed(), false); } catch (e) { status.textContent = e.message; return false; } };
    async function load(file) {
      if (!file) return;
      try {
        let b; try { b = JSON.parse(await file.text()); } catch { throw Error("Diese Datei ist keine Sicherung."); }
        if (b?.format === "filament-encrypted") {
          const pass = h("input", { type: "password", autocomplete: "off" });
          if (!await ask("Sicherung ist geschützt", [field("Passwort der Sicherung", pass)], [["ja", "Öffnen", ""], ["", "Abbrechen"]])) return;
          b = await window.FilamentPrivacy.decryptBackup(b, pass.value);
        }
        const records = D.checkBackup(b), n = Object.keys(records).filter((k) => k.startsWith(D.STOCK)).length;
        const a = await ask("Sicherung einspielen?", "Stand vom " + new Date(b.createdAt).toLocaleString("de-DE") + " mit " + n + " Filamenten. Dein jetziger Bestand wird " + (D.probe ? "in der Testversion" : "auf allen Geräten") + " ersetzt." + (D.probe ? "" : " War ein anderes Gerät länger offline, öffne dort vorher die App. Sonst können Änderungen von dort wieder auftauchen.") + " Der Stand davor bleibt auf diesem Gerät aufgehoben.", [["ja", "Einspielen", "danger"], ["", "Abbrechen"]], true);
        if (!a) return;
        if (!D.restore(records)) return failed();
        toast("Sicherung eingespielt."); go("bestand");
      } catch (e) { status.textContent = e.message; }
    }
    return [note(last ? "Letzte Sicherung: " + new Date(last).toLocaleString("de-DE") : "Auf diesem Gerät wurde noch keine Sicherung erstellt."),
      button("Sicherung erstellen", () => store(snapshot(), "", "Die Sicherung liegt in deinen Downloads. Sie ist nicht verschlüsselt.")),
      button("Mit Passwort sichern", async () => {
        const a = h("input", { type: "password", autocomplete: "new-password" }), b = h("input", { type: "password", autocomplete: "new-password" });
        if (!await ask("Sicherung schützen", ["Mindestens 15 Zeichen. Ohne dieses Passwort lässt sich die Sicherung nicht mehr öffnen.", field("Passwort", a), field("Passwort wiederholen", b)], [["ja", "Sichern", ""], ["", "Abbrechen"]])) return;
        if (a.value !== b.value) { status.textContent = "Die beiden Passwörter sind verschieden. Es wurde keine Sicherung erstellt."; return; }
        status.textContent = "Wird verschlüsselt …";
        try { store(await window.FilamentPrivacy.encryptBackup(snapshot(), a.value), " geschützt", "Die geschützte Sicherung liegt in deinen Downloads."); } catch (e) { status.textContent = e.message; }
      }, "soft"),
      h("label", { class: "button soft" }, "Sicherung einspielen", h("input", { type: "file", accept: ".json,application/json", onchange: (e) => { load(e.target.files[0]); e.target.value = ""; } })), status,
      undo && h("div", { class: "list space" }, row({ name: "Stand vor dem letzten Einspielen zurückholen", link: true, onclick: async () => { if (await ask("Stand zurückholen?", "Der Bestand von vor dem Einspielen kommt zurück.", [["ja", "Zurückholen", ""], ["", "Abbrechen"]]) && await restoreBefore()) go("bestand"); } }))];
  }

  /* ---------- Übernahme aus Bambu Studio ---------- */
  const B = window.Bambu, NEW = "neu";
  let profs = [], pick = {}, printerPick = {}, works = [], sorts = {}; // works: Profile von Bambu Lab, sorts: Karte → Sorte
  let plate = localStorage.getItem(D.P + "studio-platte") in D.PLATES ? localStorage.getItem(D.P + "studio-platte") : "textured";
  let studioText = "", studioHelp = false, studioBusy = false;
  function pageImport() {
    head("Aus Bambu Studio", "einstellungen", "", "", "Einstellungen");
    if (phone) return note("Bambu Studio läuft nur am Mac oder PC. Öffne die Bibliothek dort und starte die Übernahme unter „Einstellungen“. Danach erscheinen die Werte über den Abgleich von selbst auf diesem Gerät.");
    const path = PC ? "%APPDATA%\\BambuStudio" : "~/Library/Application Support/BambuStudio", status = h("p", { class: "note", role: "status" });
    const read = async (files) => {
      const at = (f) => f.webkitRelativePath || "", json = [...files].filter((f) => /\.json$/i.test(f.name) && (!at(f) || (/(^|\/)filament\//.test(at(f)) && !/(^|\/)(system|ota|cache)\//.test(at(f)))));
      const own = D.cards().filter((c) => c.factory), sys = own.length ? [...files].filter((f) => /(^|\/)system\/BBL\/filament\/(Bambu|fdm)[^/]*\.json$/i.test(at(f))) : [];
      status.textContent = "Profile werden gelesen …";
      show(await Promise.all(json.map(async (f) => ({ text: await f.text(), zeit: f.lastModified }))), await Promise.all(sys.map((f) => f.text())), "Hier liegen keine Filamentprofile. Wähle den Ordner „BambuStudio“.");
    };
    // Über das Hilfsprogramm: ein Klick, der Ordner wird von selbst gefunden.
    const direct = async () => {
      status.textContent = "Profile werden gelesen …"; studioBusy = true; go1.disabled = true;
      const a = await helper("studio", { werk: D.cards().some((c) => c.factory) }, 60);
      studioBusy = false; go1.disabled = false;
      if (location.hash !== "#einstellungen/import") return;
      if (a.stand === "weg" || a.stand === "alt" || a.stand === "fehler") { studioText = studioHelp ? "Das Hilfsprogramm antwortet noch nicht. Hast du es geöffnet und auf „" + (PC ? "Ja" : "Einrichten") + "“ geklickt?" : ""; studioHelp = true; return render(); }
      studioHelp = false; studioText = "";
      if (a.stand !== "ok") { studioText = a.stand === "kein-studio" ? "Auf diesem " + MACHINE + " wurde Bambu Studio nicht gefunden. Öffne es einmal und versuche es dann noch einmal." : AMS_TEXT[a.stand] ?? AMS_TEXT.fehler; return render(); }
      show(a.profile ?? [], a.werk ?? [], "In Bambu Studio liegen noch keine eigenen Filamentprofile.");
    };
    const show = (own1, sys, none) => {
      const own = D.cards().filter((c) => c.factory);
      profs = own1.map((x) => B.parse(x.text, x.zeit)).filter(Boolean);
      works = sys.length ? B.system(sys, new Set(D.printers().map((p) => B.printerKey(p.name)))) : [];
      if (!profs.length && !works.length) { studioText = none; return render(); }
      studioText = "";
      const all = D.cards(), bases = [...new Set(works.map((p) => p.base))]; pick = {}; printerPick = {}; sorts = {};
      if (works.length) for (const c of own) sorts[c.id] = B.factory(c, bases);
      for (const p of profs) {
        pick[p.base] ??= (() => { const m = B.match(p, all); return { ...m, to: m.id || (m.kind === "neu" ? NEW : ""), draft: B.suggest(p) }; })();
        const hit = D.printers(true).filter((x) => B.printerKey(x.name) === B.printerKey(p.printer)).sort((a, b) => a.archived - b.archived)[0];
        printerPick[p.printer] ??= !hit ? NEW : hit.archived ? "" : hit.id;
      }
      render();
    };
    const files = (dir) => h("input", { type: "file", multiple: true, ...(dir ? { webkitdirectory: true } : { accept: ".json" }), onchange: (e) => read(e.target.files) });
    status.textContent = studioText;
    const go1 = button("Aus Bambu Studio lesen", direct); go1.disabled = studioBusy;
    const paste = PC ? "Auf „Ordner auswählen“ klicken, den Pfad oben in die Adresszeile einfügen, Enter drücken und bestätigen." : "Auf „Ordner auswählen“ klicken, dort ⇧⌘G drücken, den Pfad einfügen und bestätigen.";
    return [note("Die App holt die Filamentprofile aus Bambu Studio auf diesem " + MACHINE + ". Es wird nur gelesen. Teilt ihr euch das Benutzerkonto am " + MACHINE + ", siehst du auch die Profile der anderen. Du bestätigst danach, was übernommen wird."), studioHelp && [note("Dafür brauchst du einmal das kleine Hilfsprogramm. Es ist dasselbe wie für das AMS, geht aber auch ohne AMS."), getHelper()], go1, status,
      note("Den K-Wert schreibst du in Bambu Studio in die Notizen, zum Beispiel K=0.021, dann kommt er mit."),
      h("details", { class: "card help" }, h("summary", {}, "Ohne Hilfsprogramm: Ordner selbst auswählen"), h("ol", {}, h("li", {}, "Pfad kopieren: ", h("code", {}, path), " ", button("Kopieren", async () => { try { await navigator.clipboard.writeText(path); toast("Pfad kopiert."); } catch { toast("Kopieren ging nicht. Markiere den Pfad von Hand."); } }, "plain")), h("li", {}, paste)),
        h("label", { class: "button" }, "Ordner auswählen", files(true)), h("label", { class: "button soft" }, "Einzelne Dateien", files(false)), note("Der Browser fragt, ob er die Dateien hochladen darf. Damit ist nur das Lesen gemeint, sie bleiben auf diesem " + MACHINE + ".")), (profs.length > 0 || works.length > 0) && importList()];
  }
  const RANK = { fragen: 0, neu: 1, sicher: 2, bekannt: 3 };
  // Ein neuer Drucker bekommt die Düse, für die es Profile gibt. Bei mehreren Größen gilt 0,4 mm, sonst die kleinste.
  const freshSize = (name) => { const all = [...new Set(profs.filter((p) => p.printer === name).map((p) => p.diameter))].sort((a, b) => a - b); return String(all.includes(0.4) ? 0.4 : all[0] ?? 0.4).replace(".", ","); };
  // Ausgewählte Profile, für die der Drucker keine passende Düse hat.
  const missed = (targets) => profs.filter((p) => pick[p.base].to && printerPick[p.printer] && !targets.some((t) => t.base === p.base && t.from.has(p)));
  const missText = (p) => p.printer + " hat keine Düse mit " + String(p.diameter).replace(".", ",") + " mm";
  function importTargets() {
    const res = new Map(), own = works.flatMap((p) => Object.entries(sorts).filter(([, s]) => s.base === p.base).map(([id]) => ({ p, to: id, pid: D.printers().find((x) => B.printerKey(x.name) === B.printerKey(p.printer))?.id })));
    // Zuerst die Profile von Bambu Lab, danach die eigenen. Ein eigenes Profil für dasselbe Filament geht vor.
    for (const { p, to, pid } of [...own, ...[...profs].sort((a, b) => a.time - b.time).map((p) => ({ p, to: pick[p.base].to, pid: printerPick[p.printer] }))]) {
      if (!to || !pid) continue;
      const printer = pid === NEW ? { id: NEW + p.printer, name: p.printer, fresh: true, diameter: freshSize(p.printer) } : D.printers().find((x) => x.id === pid);
      if (!printer) continue;
      // Erst die Düse mit genau dieser Größe. Gibt es keine, bekommt das Filament eigene Werte für diese Größe.
      const want = D.mm(p.diameter), built = printer.fresh ? [{ id: "0", position: 0, diameter: printer.diameter }] : D.nozzles(printer), same = built.filter((n) => D.mm(n.diameter) === want);
      for (const n of same.length ? same : D.SIZES.includes(want) && (printer.fresh || !D.mixed(printer)) ? built.map((n) => D.sized(n, want)) : []) {
        const card = to === NEW ? NEW + p.base : to, old = printer.fresh || to === NEW ? {} : D.profile(to, printer.id, n.id), next = B.values(p, n.position, plate, old);
        const slot = [card, printer.id, n.id].join("|");
        res.set(slot, { from: new Set([...(res.get(slot)?.from ?? []), p]), base: p.base, card, printer, nozzle: n, old, next, changes: Object.keys(next).filter((k) => next[k] !== old[k]),
          marks: D.sources(Object.fromEntries(Object.entries(next).filter(([k, x]) => !(old["von:" + k] === "kalibrierung" && old[k] === x))), D.today()) }); // Ein ermittelter Wert, der in Bambu Studio genauso steht, bleibt „Aus deiner Kalibrierung“.
      }
    }
    return [...res.values()];
  }
  function importList() {
    const all = D.cards(), targets = importTargets(), lost = missed(targets), bases = Object.keys(pick).sort((a, b) => RANK[pick[a].kind] - RANK[pick[b].kind] || a.localeCompare(b, "de"));
    const box = h("div");
    const items = bases.map((base) => {
      const q = pick[base], c = all.find((x) => x.id === q.to), hits = targets.filter((t) => t.base === base), d = q.draft;
      const near = q.near.map((id) => all.find((x) => x.id === id)).filter(Boolean);
      const text = q.kind === "fragen" && !q.to ? (near.length === 1 ? "Gehört dieses Profil zu „" + D.label(near[0]) + "“?" : "Zu welchem Filament gehört dieses Profil?") : c ? "Gehört zu „" + D.label(c) + "“" : q.to === NEW ? "Wird als neues Filament angelegt" : "Wird nicht übernommen";
      const opts = [["", q.kind === "fragen" ? "Bitte wählen" : "Nicht übernehmen"], ...near.map((x) => [x.id, D.label(x)]), ...all.filter((x) => !near.includes(x)).map((x) => [x.id, D.label(x)]), [NEW, "Neues Filament anlegen"]];
      return h("div", { class: "card" }, h("h3", {}, base), h("p", { class: q.kind === "fragen" && !q.to ? "warn" : "" }, text),
        q.kind === "fragen" && !q.to && near.length === 1 && button("Ja, verknüpfen", () => { q.to = near[0].id; render(); }),
        field("Filament", select(opts, q.to, (v) => { q.to = v; render(); })),
        q.to === NEW && h("div", { class: "pair" }, field("Name", input({ value: d.name, maxLength: 100, oninput: (e) => { d.name = e.target.value; } })), field("Farbe", input({ value: d.color, maxLength: 60, placeholder: "z. B. Gelb", oninput: (e) => { d.color = e.target.value; } })),
          field("Rollen im Bestand", h("input", { type: "number", min: 0, max: 20, value: d.rolls, oninput: (e) => { d.rolls = Math.min(20, Math.max(0, Math.floor(Number(e.target.value)) || 0)); } })), field("Lagerort", select(placeOptions(undefined, false), d.place, (v) => { d.place = v; }))),
        hits.map((t) => h("p", { class: "note" }, h("b", {}, t.printer.name + " · " + (t.printer.fresh ? t.nozzle.diameter + " mm" : D.nozzleText(t.printer, t.nozzle)) + ": "), !t.changes.length ? "Schon aktuell" : VALUE_ROWS.filter(([k]) => t.changes.includes(k)).map(([k, l, u]) => l + " " + (t.old[k] ? shown(k, t.old[k]) + " → " : "") + shown(k, t.next[k]) + (u ? " " + u : "")).join(" · ") || "Betttemperaturen der Platten")),
        hits.flatMap((t) => K.differs(t.card, t.printer.id, t.nozzle.id, t.next)).map((x) => h("p", { class: "note warn" }, "Weicht von deiner Kalibrierung ab. " + x + ". Trage den ermittelten Wert erst in Bambu Studio ein, sonst wird er hier ersetzt.")),
        q.to && !hits.length && !lost.some((p) => p.base === base) && h("p", { class: "note warn" }, "Hier kommen keine Druckwerte mit: In Bambu Studio gibt es dieses Profil nur für " + [...new Set(profs.filter((p) => p.base === base).map((p) => p.printer))].join(", ") + ". Wähle oben, zu welchem Drucker es gehört, oder lege das Profil in Bambu Studio für deinen Drucker an."),
        lost.filter((p) => p.base === base).map((p) => h("p", { class: "note warn" }, "Wird ausgelassen: " + missText(p) + ". Ergänze sie zuerst unter „Drucker und Düsen“.")));
    });
    // Bambu Lab: Karte und Sorte. Gezeigt wird nur, was sich ändert. Offene Karten stehen oben.
    const known = [...new Set(works.map((p) => p.base))].sort((a, b) => a.localeCompare(b, "de")), factory = Object.entries(sorts).map(([id, s]) => {
      const c = all.find((x) => x.id === id); if (!c) return null;
      const hits = targets.filter((t) => t.card === id && [...t.from].some((p) => p.system)), sizes = hits.map((t) => D.mm(t.nozzle.diameter)).sort(), fresh = hits.filter((t) => t.changes.length).length;
      return [!s.base, h("div", { class: "card" }, h("div", { class: "row-pick" }, reel(c, cardLevel(c)), h("span", { class: "row-main" }, h("strong", {}, D.label(c)), h("small", {}, s.base ? (s.known ? "Verbunden mit " : "Passt zu ") + s.base : "Keine passende Sorte gefunden"))),
        field("Sorte in Bambu Studio", select([["", s.base ? "Nicht übernehmen" : "Bitte wählen"], ...known.map((b) => [b, b])], s.base, (v) => { sorts[id] = { base: v, known: false }; render(); })),
        s.base && note(sizes.length ? "Werte für " + sizes.join(", ") + " mm" + (fresh ? "" : " · Schon aktuell") : "Für deinen Drucker gibt es hier keine Werte."))];
    }).filter(Boolean).sort((a, b) => b[0] - a[0]).map(([, e]) => e);
    const waiting = bases.filter((b) => pick[b].kind === "fragen" && !pick[b].to).length;
    const heads = h("div", { class: "card" }, Object.keys(printerPick).map((n) => field("Drucker „" + n + "“", select([["", "Nicht übernehmen"], ...D.printers().map((p) => [p.id, p.name]), [NEW, "Neu anlegen"]], printerPick[n], (v) => { printerPick[n] = v; render(); }))),
      field("Druckplatte, falls noch keine gewählt ist", select(Object.entries(D.PLATES), plate, (v) => { plate = v; localStorage.setItem(D.P + "studio-platte", v); render(); })));
    box.append(heads, ...(factory.length ? [h("h2", {}, "Deine Filamente von Bambu Lab"), ...factory] : []), ...(profs.length ? [h("h2", {}, "Deine eigenen Profile (" + profs.length + ")"), ...items] : []), button("Übernehmen", () => saveImport(targets)), waiting ? note(waiting + (waiting === 1 ? " Profil wartet" : " Profile warten") + " noch auf deine Auswahl und bleibt sonst weg.") : "");
    return box;
  }
  async function saveImport(targets) {
    const list = [], ids = {}, made = {}, recs = D.records(), before = JSON.stringify(recs), links = D.links(), printers = D.ownPrinters(), add = new Map(), stock = new Map(), used = new Map();
    for (const [base, q] of Object.entries(pick)) {
      if (!q.to) continue;
      const p = profs.find((x) => x.base === base); let id = q.to;
      if (id === NEW) {
        const name = q.draft.name.trim(), color = q.draft.color.trim();
        if (!name || !color) return toast("Bei „" + base + "“ fehlt noch Name oder Farbe.");
        const mat = B.typeOf(p), key = D.plain([name, color, mat].join("|")), twin = D.sameCard(name, color, mat);
        id = twin?.id ?? made[key];
        if (!id) {
          const rec = { id: crypto.randomUUID(), material: name, farbe: color, materialart: mat, hersteller: D.brandIn(name)[0] || D.vendorName(p.vendor), farbton: q.draft.farbton };
          recs.push(rec); id = made[key] = D.cardOf(rec);
          const n = q.draft.rolls; if (!used.has(q.draft.place)) used.set(q.draft.place, new Set(D.slots(q.draft.place).at.keys()));
          stock.set(id, D.newRolls(q.draft.place, n, used.get(q.draft.place)).map(({ rest, ...x }) => x)); // Wie viel drauf ist, weiß nur die Person.
          if (n) add.set(q.draft.place, (add.get(q.draft.place) ?? 0) + n);
        }
        made[NEW + base] = id;
      }
      const own = recs.find((r) => D.cardOf(r) === id);
      if (own && p.fid && !own.bambuId) own.bambuId = p.fid;
      links[base] = id; if (p.fid) links["id:" + p.fid] = id;
    }
    if (!Object.values(pick).some((q) => q.to) && !Object.values(sorts).some((s) => s.base)) return toast("Es ist nichts ausgewählt.");
    // Die Verbindung steht bei der Karte selbst. Sie bleibt, bis das Filament entfernt wird, auch wenn es leer ist.
    for (const c of D.cards()) { const s = sorts[c.id]; if (s?.base && s.base !== c.bambuSorte) D.cardPatch(recs, c, { bambuSorte: s.base }); }
    const lost = missed(targets);
    for (const t of targets) { // Eine frühere Auswahl wächst um die Größen, die aus Bambu Studio dazukommen.
      const rec = recs.find((x) => D.cardOf(x) === (made[t.card] ?? t.card)), own = D.chosenSizes(rec), s = D.mm(t.nozzle.diameter);
      if (own.length && !own.includes(s) && D.SIZES.includes(s)) rec.duesen = D.SIZES.filter((x) => x === s || own.includes(x)).join("|");
    }
    if (lost.length && !await ask("Nicht alle Druckwerte passen", [...new Set(lost.map((p) => "„" + p.base + "“: " + missText(p) + "."))].concat("Diese Werte werden ausgelassen."), [["ja", "Rest übernehmen", ""], ["", "Zurück"]])) return;
    const answer = await room(add);
    if (answer.startsWith("umlagern:")) return go("umlagern/" + enc(answer.slice(9)));
    if (answer !== "ok") return;
    for (const t of targets) if (t.printer.fresh && !ids[t.printer.id]) { ids[t.printer.id] = crypto.randomUUID(); printers.push({ id: ids[t.printer.id], name: t.printer.name, diameters: [t.printer.diameter] }); }
    if (Object.keys(ids).length) list.push([D.PRINTERS, printers]);
    if (JSON.stringify(recs) !== before) list.push([D.ROLLS, recs]);
    for (const [id, rolls] of stock) list.push([D.STOCK + id, rolls]);
    for (const t of targets) if (t.changes.length || Object.keys(t.marks).some((k) => t.marks[k] !== t.old[k])) list.push([D.profileKey(made[t.card] ?? t.card, ids[t.printer.id] ?? t.printer.id, t.nozzle.id), { ...t.old, ...t.next, ...t.marks }]);
    list.push([D.LINKS, links]);
    if (!write(list)) return;
    const saved = targets.filter((t) => t.changes.length).length, same = targets.length - saved, cards = stock.size, many = (n, one, more) => n > 0 && n + " " + (n === 1 ? one : more);
    profs = []; pick = {}; works = []; sorts = {};
    toast([many(cards, "Filament angelegt", "Filamente angelegt"), many(saved, "Druckprofil gespeichert", "Druckprofile gespeichert"), many(same, "war schon aktuell", "waren schon aktuell"), many(lost.length, "ausgelassen, Düse fehlt", "ausgelassen, Düse fehlt")].filter(Boolean).join(", ") + "."); go("bestand"); remind(add.keys());
  }

  /* ---------- Restmengen aus dem AMS ---------- */
  // Ein kleines Hilfsprogramm auf dem Mac fragt den Drucker. Die App spricht nur mit diesem Programm und stellt nichts um.
  const HELPER = "http://127.0.0.1:" + (window.Probe?.hafen ?? 47653) + "/";
  const amsChange = new Set(); // Drucker, bei denen im AMS etwas anders ist als in der App
  let ams = null, amsPick = [], amsNote = "", amsBusy = "", amsFor = "", quiet = null, quietAt = 0;
  const AMS_TEXT = { "code-fehlt": "Der Zugangscode deines Druckers fehlt noch.", abgelehnt: "Der Drucker hat den Zugangscode nicht angenommen. Lies ihn bitte noch einmal am Drucker ab.", "kein-drucker": "Der Drucker ist im Heimnetz nicht zu finden. Ist er eingeschaltet und nicht gerade mit einem Update beschäftigt?", "keine-angaben": "Der Drucker hat keine Angaben zum AMS geschickt.", abgebrochen: "Abgebrochen. Es wurde nichts gespeichert.", besetzt: "Es läuft schon eine Abfrage. Warte kurz und versuche es noch einmal.", fehler: "Das hat nicht geklappt. Versuche es bitte noch einmal." };
  const amsPage = "bestand/ams", SKIP = "-", META_KEY = "filament-drucker-meta", amsStep = (q) => q.to && q.to !== SKIP && !q.ask, amsSign = (x) => [x.profil, x.material, x.farbe].join("|");
  // Ein Klick gleicht ab. Alles Eindeutige wird sofort übernommen (Leons Wunsch), nur Unklares und neue Rollen führen auf eine Seite.
  async function syncAms(id = syncPlace()) {
    if (amsBusy) return;
    const place = D.places().find((p) => p.id === id && p.drucker), mark = place && syncButton(place.id);
    const from = location.hash, here = () => location.hash === from && !document.querySelector("dialog[open]"), busy = (v) => { amsBusy = v; mark?.classList.toggle("busy", !!v); mark?.setAttribute("aria-busy", String(!!v)); };
    busy("ams"); ams = null; amsPick = []; amsFor = place?.id ?? ""; amsNote = "Der Drucker wird gefragt …";
    if (from === "#" + amsPage) render();
    await quiet;
    const a = await askAms(place); quietAt = Date.now();
    busy(""); amsNote = a.stand === "ok" ? "" : a.stand === "weg" ? "Das Hilfsprogramm auf diesem " + MACHINE + " antwortet nicht. Fragt der Browser, ob die Seite auf Geräte im lokalen Netzwerk zugreifen darf, erlaube es. Safari lässt die Verbindung nicht zu." : AMS_TEXT[a.stand] ?? AMS_TEXT.fehler;
    // Dieser Drucker ist noch nicht verbunden, oder das Hilfsprogramm kennt erst einen Drucker: direkt dorthin, wo es weitergeht.
    if (a.stand === "einrichten") { amsNote = ""; if (!here()) return; setup = { step: "start", target: place.drucker }; return go(amsSetup); }
    if (a.stand === "erneuern") { amsNote = ""; if (!here()) return toast("Erneuere zuerst das Hilfsprogramm in den Einstellungen."); setup = { step: "laden", old: true, renew: true, asked: true }; return go(amsSetup); }
    // „unklar“: Das Fach meldet etwas, aber nicht, was darin liegt. Dann bleibt in der App alles, wie es ist.
    const rows = a.stand === "ok" ? a.rollen.filter((x) => !x.unklar) : [];
    ams = { stand: a.stand, answer: a, device: a.drucker?.kennung ?? "", end: a.drucker?.ende ?? "", list: rows.filter((x) => x.belegt), empty: rows.filter((x) => !x.belegt).map((x) => x.nr), odd: a.stand === "ok" ? a.rollen.filter((x) => x.unklar).map((x) => x.nr) : [] };
    // Beim allerersten Mal führt der Knopf direkt in die Einrichtung.
    if (["weg", "alt", "code-fehlt"].includes(a.stand) && here() && !D.places().some((p) => p.drucker && D.meta(p.drucker).ams === "ja") && !D.allRolls().some((x) => x.roll.restAm)) { amsNote = ""; ams = null; setup = null; return go(amsSetup); }
    if (a.stand !== "ok") return here() ? go(amsPage) : toast("Der Abgleich mit dem AMS hat nicht geklappt.");
    if (!findPlace()) return here() ? go(amsPage) : toast("Wähle auf der Seite „AMS abgleichen“ noch den Drucker.");
    takeAms(here());
  }
  // Ein Klick übernimmt alles sofort. Eine kurze Meldung sagt, was sich geändert hat (Leons Wunsch).
  async function takeAms(here) {
    const place = D.places().find((p) => p.id === ams.place), fit = place && fitUnits(place, ams.answer);
    if (fit) {
      if (fit.changed && !write([D.unitsWrite(place.id, fit.units)])) return;
      for (const x of ams.list) x.nr = fit.map(x.nr); ams.empty = ams.empty.map(fit.map); ams.odd = ams.odd.map(fit.map); ams.added = fit.added;
    }
    matchAms(); if (ams.place) markAms(ams.place, false);
    if (!applyAms()) return;
    if (location.hash === "#" + amsPage) go("bestand"); else render();
    // Ein AMS, das der Drucker nicht mehr meldet, verschwindet nie still.
    for (const name of here && fit ? fit.missing : []) {
      const a = await ask("„" + name + "“ ist nicht mehr angeschlossen", "Der Drucker meldet es nicht mehr. Soll es auch hier verschwinden?", [["ja", "Entfernen", ""], ["", "Behalten"]]), l = D.units(place.id), i = l.findIndex((u) => u.name === name); if (i < 0) continue;
      if (a !== "ja" || !await dropUnit(place.id, i, true)) write([D.unitsWrite(place.id, D.units(place.id).map((u, n) => (n === i ? { ...u, weg: 1 } : u)))]);
    }
  }
  /* Ordnet die gemeldeten Einheiten denen in der App zu. Neue kommen dazu, die Nummern der alten bleiben.
     Reihenfolge: Kennung des AMS, dann die Rollen darin, dann die Nummer am Drucker, dann die Größe. */
  function fitUnits(p, a) {
    let ht = 0; const list = (Array.isArray(a.einheiten) ? a.einheiten : (a.ams ?? []).map((n, i) => (n === 1 ? { nr: 128 + ht++, plaetze: 1 } : { nr: i, plaetze: n }))).filter((u) => u.plaetze > 0);
    if (!list.length && !Array.isArray(a.einheiten)) return null;
    let at = 0; const R = list.map((u) => { const x = { ...u, von: at + 1, own: -1 }; at += u.plaetze; return x; }), saved = Array.isArray(p.einheiten), own = D.units(p), rolls = D.slots(p.id).at, all = D.cards(), taken = new Set();
    const give = (x, i) => { x.own = i; taken.add(i); }, open = () => R.filter((x) => x.own < 0), left = (x) => own.map((u, i) => i).filter((i) => !taken.has(i) && own[i].n === x.plaetze);
    for (const x of R) if (x.kennung) { const i = own.findIndex((u, n) => !taken.has(n) && u.kennung === x.kennung); if (i >= 0) give(x, i); }
    // Umgesteckt? Mindestens zwei Rollen müssen im selben Fach wiederzuerkennen sein und mehr als an der alten Stelle.
    const score = (x, i) => (a.rollen ?? []).filter((q) => { const n = q.nr - x.von, r = q.belegt && n >= 0 && n < x.plaetze && rolls.get(own[i].von + n); return r && (q.chip || r.roll.chip ? q.chip === r.roll.chip : B.amsCards(q, all).some((c) => c.id === r.card.id)); }).length;
    for (const x of open()) { const l = left(x).filter((i) => !own[i].kennung || !x.kennung); if (l.length < 2) continue; const same = l.find((i) => own[i].nr === x.nr), best = l.map((i) => [score(x, i), i]).sort((p1, q1) => q1[0] - p1[0])[0]; if (best[0] >= 2 && (same === undefined || best[0] > score(x, same))) give(x, best[1]); }
    for (const x of open()) { const i = left(x).find((n) => own[n].nr === x.nr && !(own[n].kennung && x.kennung)); if (i !== undefined) give(x, i); }
    for (const x of open()) { const i = left(x).find((n) => own[n].nr === undefined || R.some((y) => y.own >= 0 && y.own !== n && y.nr === own[n].nr)); if (i !== undefined) give(x, i); } // Auch getauschte Stecker
    // Bisher stand nur eine Zahl da, und keine Einheit passt: Die Fächer laufen beim Drucker und in der App gleich durch.
    const fresh = !saved && !taken.size, kind = (x) => (x.plaetze === 1 ? "ht" : x.plaetze === 4 ? "ams" : "fest"), units = fresh ? [] : own.map((u) => ({ ...u })), added = [];
    for (const x of R) {
      if (x.own < 0) { const u = { art: kind(x), n: x.plaetze, name: "" }; if (u.art !== "fest") u.name = unitName(units, u.art); x.own = units.push(u) - 1; if (!fresh) added.push(u.name || "Feste Fächer"); }
      const u = units[x.own]; u.nr = x.nr; if (x.kennung) u.kennung = x.kennung; delete u.weg; if (!u.name && u.art !== "fest") u.name = unitName(units, u.art);
    }
    const sum = R.reduce((n, x) => n + x.plaetze, 0), had = own.reduce((n, u) => n + u.n, 0); if (fresh && had > sum) units.push({ art: "ht", n: had - sum, name: "Weitere Plätze" });
    let v = 1; const starts = units.map((u) => { const n = v; v += u.n; return n; }), used = new Set(R.map((x) => x.own)), clean = units.map(({ von, ...u }) => u);
    return { units: clean, added, changed: !saved || JSON.stringify(clean) !== JSON.stringify(p.einheiten), missing: units.filter((u, i) => !used.has(i) && !u.weg).map((u) => u.name), map: (n) => { const x = R.find((q) => n >= q.von && n < q.von + q.plaetze); return x ? starts[x.own] + n - x.von : n; } };
  }
  // Fragt genau den Drucker, um den es geht.
  async function askAms(place) {
    const device = place && D.meta(place.drucker).amsId, linked = D.places().filter((p) => p.drucker && D.meta(p.drucker).amsId);
    if (device) {
      const a = await helper("ams", { kennung: device }, 60);
      return a.stand === "ok" && a.drucker?.kennung !== device && linked.some((p) => D.meta(p.drucker).amsId === a.drucker?.kennung) ? { stand: "erneuern" } : a;
    }
    if (!linked.length) return helper("ams", null, 60);
    // Andere Drucker sind schon verbunden. Kennt das Hilfsprogramm noch einen, der zu keinem gehört?
    const s = await helper("status", null, 30); if (!["ok", "code-fehlt"].includes(s.stand)) return s;
    const free = (s.alle ?? (s.drucker ? [s.drucker] : [])).find((d) => !owner(d.kennung));
    return free ? helper("ams", { kennung: free.kennung }, 60) : { stand: s.fassung < HELPER_NOW ? "erneuern" : "einrichten" };
  }
  // Der Punkt am Drucker sagt: Im AMS ist etwas anders als in der App, ein Klick bringt es in Ordnung.
  function markAms(id, on) {
    if (!id) return;
    const was = amsChange.has(id); on ? amsChange.add(id) : amsChange.delete(id);
    const b = syncButton(id), text = (on ? "Aktualisieren, " : "") + "Mit AMS abgleichen"; b.classList.toggle("new", on); b.setAttribute("aria-label", text); b.title = text;
    for (const e of view.querySelectorAll(".place")) if (e.dataset.place === id) e.querySelector(".ams-was")?.toggleAttribute("hidden", !on);
    // Die kleine Ansicht nennt es in der Kachel.
    if (was !== on && small() && view.querySelector(".tiles") && !document.querySelector("dialog[open],.menu")) render();
  }
  /* Stiller Abgleich, nur am Mac und PC: beim Öffnen und alle fünf Minuten, solange die App zu sehen ist.
     Er ändert nur die Menge von Rollen, die sicher noch im selben Fach liegen. Er fragt nie, verschiebt nichts und legt nichts an (Leons Wunsch). */
  const QUIET = 5 * 60000, quietReady = () => !phone && !document.hidden && Number(localStorage.getItem(HELPER_SEEN)) > 0 && D.places().some((p) => p.drucker && D.meta(p.drucker).ams === "ja" && D.meta(p.drucker).amsId);
  // Hier ist gerade etwas in der Hand oder aufgefächert. Dann zeichnet die App nicht von selbst neu.
  const HANDS = ".raster,.getragen,.zieht,.faecher,.name-neu";
  async function quietAms() {
    if (quiet || amsBusy || Date.now() - quietAt < QUIET || !quietReady()) return;
    quietAt = Date.now();
    // Nie eine Abfrage des Browsers auslösen.
    try { if ((await navigator.permissions.query({ name: "local-network-access" })).state === "prompt") return; } catch { /* kennt nicht jeder Browser */ }
    if (amsBusy) return;
    // Ein Drucker nach dem anderen. Klickt jemand auf „Abgleichen“, hat das Vorrang.
    let saved = false;
    quiet = (async () => { for (const p of D.places().filter((p) => p.drucker && D.meta(p.drucker).ams === "ja" && D.meta(p.drucker).amsId)) { if (amsBusy) return; const a = await helper("ams", { kennung: D.meta(p.drucker).amsId }, 60); if (amsBusy) return; if (quietTake(a)) saved = true; if (a.stand === "weg") return; } })();
    try { await quiet; } finally { quiet = null; }
    const el = document.activeElement, calm = !document.querySelector("dialog[open],.ghost,.marking,.menu," + HANDS) && !(view.contains(el) && el.matches("input,select,textarea"));
    if (saved && calm && /^#?(bestand(\/(lagerort|filament))?)?$/.test(location.hash)) render();
  }
  // Ergebnis: true, wenn Mengen gespeichert wurden.
  function quietTake(a) {
    if (a.stand !== "ok" || !Array.isArray(a.rollen)) return false;
    const place = D.places().find((p) => p.drucker && a.drucker?.kennung && D.meta(p.drucker).amsId === a.drucker.kennung); if (!place) return false;
    const rolls = D.allRolls(), all = D.cards(), at = D.slots(place.id, rolls).at, size = D.slotCount(place.id), skip = { ...D.meta(place.drucker).amsOhne, ...Object.fromEntries([...openAsks(place)].map(([n, x]) => [n, amsSign(x)])) }, changes = new Map(), now = Date.now(), fit = fitUnits(place, a); let other = !!fit && (fit.added.length > 0 || fit.missing.length > 0);
    if (fit && !other && fit.changed && Array.isArray(place.einheiten)) other = place.einheiten.some((u, i) => u.nr !== undefined && u.nr !== fit.units[i]?.nr);
    if (fit?.added.length) { markAms(place.id, true); return false; }
    const chips = a.rollen.map((x) => x.chip).filter(Boolean);
    for (const y of a.rollen) {
      const x = fit ? { ...y, nr: fit.map(y.nr) } : y;
      if (x.unklar || !(x.nr <= size)) continue;
      const r = at.get(x.nr);
      if (!x.belegt) { if (r) other = true; continue; }
      if (!r) { if (!(B.generic(x) && skip[x.nr] === amsSign(x))) other = true; continue; }
      if (B.generic(x) && skip[x.nr] === amsSign(x)) continue; // Hier steht schon ein Fragezeichen.
      const same = x.chip || r.roll.chip ? x.chip === r.roll.chip && chips.filter((c) => c === x.chip).length === 1 : B.amsCards(x, all).some((c) => c.id === r.card.id) && !amsFuller(x, r.roll);
      if (!same) { other = true; continue; }
      const w = D.weighed(r.roll);
      if (!amsKnown(x) || (r.roll.rest === x.rest && r.roll.restAm && (!w || r.roll.restAm > w.am))) continue;
      changes.set(r.key, { rest: x.rest, restAm: now, ...(w ? { waage: D.useUp(r.card, r.roll, x.rest, x.gewicht, true) } : {}) });
    }
    const saved = changes.size > 0 && D.save(D.rollWrites(changes)); markAms(place.id, other);
    return saved;
  }
  setTimeout(quietAms, 2500); setInterval(quietAms, 60000); document.addEventListener("visibilitychange", quietAms);
  const amsKnown = (x) => Number.isInteger(x.rest) && x.rest >= 0 && x.rest <= 100;
  const amsTitle = (x, q) => (x.bambu ? q.name.trim() : D.fullTitle(D.vendorName(q.brand), q.name.trim()));
  // Ohne Chip lässt sich eine Rolle nicht sicher erkennen. Ist sie viel voller als zuletzt, ist es wohl eine andere.
  // Eine gewogene Rolle wird mit dem letzten AMS-Wert verglichen, nicht mit dem gewogenen.
  const amsFuller = (x, r) => D.weighed(r) ? amsKnown(x) && !!r.restAm && x.rest > Math.max(r.rest, D.percent(r)) + 5 : amsKnown(x) && D.percent(r) !== null && x.rest > D.percent(r) + (r.restAm ? 10 : 25);
  // Welcher Drucker in der App gehört zu diesem Gerät? Gemerkt ist gemerkt. Sonst wird vor der ersten Änderung gefragt.
  function findPlace() {
    const places = D.places().filter((p) => p.drucker), rolls = D.allRolls(), only = places.length === 1 && !D.meta(places[0].drucker).amsId && (!ams.device || D.meta(places[0].drucker).ams === "ja" || rolls.some((r) => r.roll.restAm)) ? places[0] : null;
    const place = ams.place !== undefined ? places.find((p) => p.id === ams.place) : places.find((p) => ams.device && D.meta(p.drucker).amsId === ams.device) ?? only;
    ams.unsure = !place && places.length > 0; if (ams.unsure) return false;
    ams.place = place?.id ?? ""; return true;
  }
  /* Die App entscheidet selbst (Leons Regeln vom 31.12.2026): Dasselbe Filament im selben Fach ist dieselbe Rolle. Ein anderes Filament ist die
     bekannte Rolle mit der passendsten Menge, sonst wird es neu angelegt. Plötzlich viel voller heißt neue Rolle, die alte kommt zu „Ohne Lagerplatz“.
     Farbe und Menge aus dem AMS gelten immer. Nur ein allgemeines Profil wie „Generic PLA“ bekommt ein Fragezeichen am Fach. */
  function matchAms() {
    const all = D.cards(), rolls = D.allRolls(), used = new Set(), place = D.places().find((p) => p.id === ams.place), at = place ? D.slots(place.id, rolls).at : new Map();
    // „Nicht übernehmen“ gilt, bis das Fach etwas anderes meldet.
    const ignored = (place && D.meta(place.drucker).amsOhne) || {}; ams.ohne = {}; ams.loose = new Set();
    ams.list = ams.list.filter((x) => { if (!B.generic(x) || ignored[x.nr] !== amsSign(x) || at.get(x.nr)) return true; ams.ohne[x.nr] = amsSign(x); return false; });
    const fits = ams.list.map((x) => B.amsCards(x, all));
    // Dieselbe Rolle kann nicht in zwei Fächern liegen. Dann zählt der Chip nicht.
    const chips = ams.list.map((x) => x.chip).filter(Boolean), double = new Set(chips.filter((c, i) => chips.indexOf(c) !== i)); ams.list.forEach((x) => { if (double.has(x.chip)) x.chip = ""; });
    amsPick = ams.list.map((x) => blankPick(x));
    const take = (i, x) => { amsPick[i].to = "r:" + x.key; used.add(x.key); }, open = (i) => !amsPick[i].to && !amsPick[i].ask;
    const mine = (i) => rolls.filter((r) => !used.has(r.key) && fits[i].some((c) => c.id === r.card.id) && (!r.roll.chip || !ams.list[i].chip || r.roll.chip === ams.list[i].chip));
    // Der Chip ist sicher. Galt die Rolle als leer und liegt wieder im AMS, ist sie zurück.
    ams.list.forEach((x, i) => { if (!x.chip) return; const hit = rolls.find((r) => r.roll.chip === x.chip); if (hit) return take(i, hit); const c = all.find((q) => q.all.some((r) => r.archived && r.chip === x.chip)); if (c) { const r = c.all.find((q) => q.archived && q.chip === x.chip); amsPick[i].wake = { card: c, roll: r, key: c.id + "|" + r.id }; amsPick[i].to = "r:" + c.id + "|" + r.id; } });
    const old = (i) => { const r = at.get(ams.list[i].nr); return r && !used.has(r.key) && fits[i].some((c) => c.id === r.card.id) && (!r.roll.chip || (!ams.list[i].chip && !B.generic(ams.list[i]))) ? r : null; }; // Eine Rolle mit Chip meldet sich nie als allgemeines Filament.
    ams.list.forEach((x, i) => { const r = open(i) && old(i); if (r && !amsFuller(x, r.roll)) take(i, r); });
    ams.list.forEach((x, i) => { if (open(i) && B.generic(x)) amsPick[i].ask = true; });
    // Sonst die Rolle, deren Menge am besten passt. Bei gleichem Abstand eher eine aus diesem Drucker, eine aus einem anderen Drucker zuletzt.
    const cost = (x, r) => (amsKnown(x) && D.percent(r.roll) !== null ? Math.abs(D.percent(r.roll) - x.rest) : 50) + (place && r.roll.locationId === place.id ? 0 : isPrinter(r.roll.locationId) ? 35 : 10), pairs = [];
    ams.list.forEach((x, i) => { if (open(i)) for (const r of mine(i)) if (!amsFuller(x, r.roll) && !(place && r.roll.locationId === place.id && r.roll.fach === D.HOLD)) pairs.push([cost(x, r), i, r]); });
    pairs.sort((a, b) => a[0] - b[0]).forEach(([, i, r]) => { if (open(i) && !used.has(r.key)) take(i, r); });
    ams.list.forEach((x, i) => {
      if (!open(i)) return; const r = old(i), q = amsPick[i];
      if (r) { ams.loose.add(r.key); q.to = "k:" + r.card.id; return; }
      const near = fits[i].find((c) => c.hex.toLowerCase() === String(x.farbe).toLowerCase()) ?? fits[i][0], twin = !near && D.sameCard(amsTitle(x, q), q.color.trim(), amsMaterial(x, q)); q.to = near || twin ? "k:" + (near ?? twin).id : NEW;
    });
  }
  // Namen für ein neues Filament. Nichts bleibt leer, damit niemand gefragt werden muss.
  function blankPick(x) {
    const c = B.suggest({ base: (B.generic(x) ? x.material : x.name || x.sorte || x.material) || "Filament", data: {} }), [brand, raw] = x.bambu ? ["", ""] : D.brandIn(c.name);
    return { to: "", ask: false, brand, name: c.name.slice(raw.length).trim() || x.material || "Filament", color: x.farbname || c.color || toneName(x.farbe) };
  }
  // Der nächste gängige Farbname zu einem Farbton.
  function toneName(hex) {
    const rgb = (t) => [1, 3, 5].map((i) => parseInt(t.slice(i, i + 2), 16)); if (!/^#[0-9a-f]{6}$/i.test(hex ?? "")) return "Farbe offen";
    const a = rgb(hex); return Object.entries(D.COLORS).filter(([, v]) => /^#[0-9a-f]{6}$/i.test(v)).map(([n, v]) => [rgb(v).reduce((t, q, i) => t + (q - a[i]) ** 2, 0), n]).sort((p, q) => p[0] - q[0])[0][1];
  }
  function amsTrouble(x, q) {
    if (q.to !== NEW) return "";
    if (!q.name.trim() || !q.color.trim() || (!x.bambu && !q.brand.trim())) return "Es fehlt noch " + (x.bambu ? "Name oder Farbe." : "Marke, Name oder Farbe.");
    const twin = D.sameCard(amsTitle(x, q), q.color.trim(), amsMaterial(x, q));
    return twin ? "„" + D.label(twin) + "“ gibt es schon. Wähle es oben aus." : "";
  }
  const amsMaterial = (x, q) => { const t = amsTitle(x, q); return D.material(t.replace(/^(.*)\bSupport\b/i, "$1Stützmaterial"), /support/i.test(t) ? "" : /\+/.test(t) && !/\+/.test(x.material) ? "" : x.material); };
  // Der Abgleich legt die Rollen in der App in dasselbe Fach wie im AMS. Ihr fester Platz im Lagerort bleibt reserviert.
  // Wer dort in der App noch liegt, aber nicht mehr im AMS ist, geht auf seinen festen Platz zurück, sonst zu „Ohne Lagerplatz“.
  function amsMoves() {
    const size = D.slotCount(ams.place), rolls = D.allRolls(), at = D.slots(ams.place, rolls).at, moves = new Map(), full = new Set(ams.empty), gone = [];
    ams.list.forEach((x, i) => { const q = amsPick[i]; if ((!amsStep(q) && q.to !== SKIP) || x.nr > size) return; full.add(x.nr); const r = q.wake ?? (q.to.startsWith("r:") && rolls.find((r) => "r:" + r.key === q.to)); if (r) moves.set(r.key, { ...(q.wake ? { archived: undefined, altfach: undefined, leerSeit: undefined } : {}), ...relocate(r, ams.place, x.nr) }); });
    for (const n of full) { const x = at.get(n); if (!x || moves.has(x.key)) continue; const h = !ams.loose?.has(x.key) && home(x.roll), to = h && !D.slots(h.id, rolls).at.has(h.nr) ? h : null; moves.set(x.key, relocate(x, to?.id ?? "", to?.nr)); gone.push(x.key); }
    return { size, moves, gone };
  }
  const numbered = () => shelfPlaces().filter((p) => D.slotCount(p.id));
  /* ---------- AMS einrichten: Schritt für Schritt ---------- */
  // Schritte: start (was gleich passiert), laden (Hilfsprogramm), suche, code, fertig.
  let setup = null;
  const PC = /Win/.test(navigator.platform || navigator.userAgent), MACHINE = PC ? "PC" : "Mac", FILES = { mac: "./hilfe/Filamentbibliothek-AMS-Mac.zip", windows: "./hilfe/Filamentbibliothek-AMS.exe" };
  // Dieses Gerät merkt sich, welche Fassung zuletzt geantwortet hat. Bei einer neuen Fassung HELPER_NOW erhöhen.
  const HELPER_NOW = 7, HELPER_SEEN = D.P + "hilfsprogramm", helperOld = () => { const n = Number(localStorage.getItem(HELPER_SEEN)); return n > 0 && n < HELPER_NOW; };
  const helperRow = () => !phone && helperOld() && row({ name: "Hilfsprogramm erneuern", sub: "Es gibt eine neue Fassung", state: "Neu", tone: "warn", onclick: () => { setup = { step: "laden", old: true, renew: true, asked: true }; go(amsSetup); } });
  async function helper(path, data, seconds) {
    try {
      const r = await fetch(HELPER + path, { method: "POST", headers: { "X-Filament": "1" }, cache: "no-store", body: data ? JSON.stringify(data) : undefined, signal: AbortSignal.timeout(seconds * 1000) });
      if (!r.ok) return { stand: r.status === 403 ? "alt" : "fehler" };
      const a = await r.json();
      if (a.fassung) try { localStorage.setItem(HELPER_SEEN, a.fassung); } catch { /* nur ein Merker */ }
      return a;
    } catch { return { stand: "weg" }; }
  }
  const CODE_WHERE = [["Code nur Nullen?", "Tippe auf das Zeichen zum Erneuern neben dem Code."]];
  function codeHelp(model) {
    const p1 = /^P1/.test(model), a1 = /^A[12]/.test(model);
    const way = p1 ? ["Geh am Drucker mit den Tasten zum Zahnrad.", "Öffne den Eintrag mit dem WLAN. Der Code steht ganz unten und heißt „Access Code“."]
      : a1 ? ["Tippe am Drucker auf das Zahnrad.", "Blättere bis „Nur-LAN-Modus“ (LAN Only Mode) und öffne die Seite. Dort steht der Zugangscode.", "Siehst du keinen Code, schalte den Modus kurz ein, lies den Code ab und schalte ihn wieder aus."]
      : ["Tippe am Drucker auf das Zahnrad.", "Öffne „Netzwerk“ oder „Nur-LAN-Modus“ (LAN Only Mode). Dort steht der Zugangscode (Access Code)."];
    return h("details", { class: "help" }, h("summary", {}, "Wo finde ich den Code?"), h("ol", {}, [...way, "Der Code hat meist 8 Zeichen. Großbuchstaben und kleine Buchstaben sind verschieden."].map((t) => h("li", {}, t))), ...CODE_WHERE.map(([a, b]) => h("p", { class: "note" }, h("strong", {}, a), " " + b)), h("p", { class: "note" }, "Der Weg kann je nach Softwarestand des Druckers etwas anders heißen. Der Nur-LAN-Modus muss nicht eingeschaltet bleiben."));
  }
  // Welcher Drucker in der App gehört zu diesem Gerät?
  const owner = (device) => D.printers().find((p) => device && D.meta(p.id).amsId === device);
  const steps3 = (n) => h("div", { class: "steps", role: "img", "aria-label": "Schritt " + n + " von 4" }, [1, 2, 3, 4].map((i) => h("span", { class: i <= n ? "on" : "" })));
  const setStep = (step, more) => { setup = { ...setup, busy: false, text: "", ...more, step }; if (location.hash === "#" + amsSetup) render(); };
  const amsSetup = "einstellungen/ams";
  async function setupCheck() {
    setStep(setup.step, { busy: true, text: "Das Hilfsprogramm wird gesucht …" });
    const a = await helper("status", null, 60);
    if (a.stand === "weg" || a.stand === "alt") return setStep("laden", { old: a.stand === "alt", text: setup.asked ? "Das Hilfsprogramm antwortet noch nicht. Hast du es geöffnet und auf „" + (PC ? "Ja" : "Einrichten") + "“ geklickt?" : "", asked: true });
    if (a.fassung < HELPER_NOW) return setStep("laden", { old: true, text: setup.asked ? "Es antwortet noch das bisherige Hilfsprogramm. Hast du das neue geöffnet und auf „" + (PC ? "Ja" : "Erneuern") + "“ geklickt?" : "", asked: true });
    if (setup.renew) { setup = null; toast("Das Hilfsprogramm ist auf dem neuesten Stand."); return go("einstellungen"); }
    setupSearch();
  }
  async function setupSearch() {
    setStep("suche", { busy: true, found: null, text: "Drucker werden gesucht. Das dauert bis zu einer Minute …" });
    const a = await helper("suche", null, 90);
    if (a.stand === "weg") return setStep("laden", {});
    const l = a.stand === "ok" ? a.drucker : [];
    setStep(l.length === 1 ? "code" : "suche", { found: l, pick: l.length === 1 ? l[0] : null, text: l.length ? "" : a.stand === "kein-drucker" ? "" : AMS_TEXT[a.stand] ?? AMS_TEXT.fehler });
  }
  async function setupCode(code) {
    setStep("code", { busy: true, text: "Der Code wird geprüft …" });
    const a = await helper("einrichten", { kennung: setup.pick.kennung, code }, 90);
    if (a.stand !== "ok") return setStep(a.stand === "weg" ? "laden" : "code", { text: AMS_TEXT[a.stand] ?? (a.stand === "weg" ? "" : AMS_TEXT.fehler) });
    const names = new Set(D.printers(true).map((p) => D.plain(p.name))), base = "Bambu Lab " + (a.drucker.modell || "Drucker"); let full = base; for (let i = 2; names.has(D.plain(full)); i++) full = base + " Nr. " + i;
    // Vorschlag: der gemerkte, der angeklickte oder der einzige passende, der noch frei ist.
    const n = (a.ams ?? []).reduce((x, y) => x + y, 0), model = D.plain(a.drucker.modell || "?"), hit = D.printers().filter((p) => !D.meta(p.id).amsId && D.plain(p.name).split(/[^a-z0-9+]+/).join(" ").includes(model));
    setStep("fertig", { ams: a.ams ?? [], total: n, full, model: a.drucker.modell || "", printer: owner(setup.pick.kennung)?.id ?? (D.printers().some((p) => p.id === setup.target) ? setup.target : hit.length === 1 ? hit[0].id : "") });
  }
  // Der Drucker in der App bekommt so viele Plätze, wie das AMS Fächer hat. Mehr Plätze bleiben, zum Beispiel für eine Rolle hinten am Drucker.
  function setupSave() {
    let p = D.printers().find((x) => x.id === setup.printer), list = [];
    if (!p) { p = { id: crypto.randomUUID(), name: setup.full }; if (D.printers(true).some((x) => D.plain(x.name) === D.plain(p.name))) return toast("Diesen Drucker gibt es schon. Wähle ihn aus."); list.push([D.PRINTERS, [...D.ownPrinters(), { ...p, diameters: ["0,4"] }]]); }
    const at = printerPlace(p.id), m = MODELS.some(([n]) => n === setup.model) ? setup.model : ""; if (!at) list.push(printerPlaceWrite(p.id, p.name, { einheiten: [] }));
    if (m && D.meta(p.id).modell !== m) list.push(D.metaWrite(p.id, { modell: m }));
    if ((list.length && !write(list)) || !bindPrinter(p.id, setup.pick.kennung)) return;
    setup = null; ams = null; amsNote = ""; go("bestand"); syncAms(printerPlace(p.id)?.id);
  }
  function getHelper() {
    const other = PC ? "mac" : "windows", mine = PC ? "windows" : "mac";
    return [
      h("a", { class: "button", href: FILES[mine], download: "" }, "Für " + (PC ? "Windows" : "Mac") + " herunterladen"),
      h("ol", { class: "todo" }, (PC ? ["Öffne die heruntergeladene Datei.", "Windows warnt vor unbekannten Programmen. Klicke auf „Weitere Informationen“ und dann auf „Trotzdem ausführen“.", "Klicke auf „Ja“."] : ["Öffne die heruntergeladene Datei und dann „Filamentbibliothek AMS“.", "Der Mac warnt, weil Apple das Programm nicht geprüft hat. Klicke auf „Fertig“.", "Öffne die Systemeinstellungen, dann „Datenschutz & Sicherheit“. Klicke ganz unten auf „Dennoch öffnen“.", "Klicke auf „" + (setup?.old ? "Erneuern" : "Einrichten") + "“."]).map((t) => h("li", {}, t))),
      group("", h("a", { class: "row row-go", href: "./ams-hilfe.html", target: "_blank", rel: "noopener" }, h("span", { class: "row-main" }, h("strong", {}, "Anleitung mit Bildern"))), h("a", { class: "row", href: FILES[other], download: "" }, h("span", { class: "row-main" }, h("strong", {}, "Datei für " + (PC ? "Mac" : "Windows")), other === "windows" && h("small", {}, "Noch nicht auf einem echten PC getestet")))),
      PC && note("Die Datei für Windows ist noch nicht auf einem echten PC getestet.")];
  }
  // Trennt nur diesen einen Drucker. Die anderen bleiben verbunden.
  async function unlink(p) {
    if (!await ask("„" + p.name + "“ trennen?", "Der Zugangscode wird von diesem " + MACHINE + " gelöscht. Dein Bestand bleibt.", [["ja", "Trennen", "danger"], ["", "Abbrechen"]])) return;
    const a = await helper("vergessen", { kennung: D.meta(p.id).amsId }, 30);
    if (a.stand !== "ok") return toast(a.stand === "weg" ? "Das Hilfsprogramm antwortet nicht." : AMS_TEXT.fehler);
    if (!write([D.metaWrite(p.id, { amsId: undefined })])) return;
    markAms(printerPlace(p.id)?.id, false); toast("„" + p.name + "“ ist getrennt."); render();
  }
  function pageAmsSetup() {
    head("AMS einrichten", "einstellungen", "", "", "Einstellungen");
    if (phone) return note("Das geht am Mac oder PC, denn nur dort läuft das Hilfsprogramm. Deine Mengen siehst du danach auch hier.");
    setup ??= { step: "start" };
    const s = setup, say = s.text && h("p", { class: "note", role: "status" }, s.text), wait = (b) => { b.disabled = !!s.busy; return b; };
    const linked = D.printers().filter((p) => D.meta(p.id).ams === "ja" && D.meta(p.id).amsId);
    if (s.step === "start") return [linked.length > 0 && group("Jeden Tag", row({ name: "Mit AMS abgleichen", sub: "Mengen und Rollen aus dem Drucker holen", href: "bestand/ams" })), helperOld() && group("Zuerst", helperRow()), linked.length > 0 && h("h2", {}, "Weiteren Drucker verbinden"), steps3(1), note(linked.length ? "Du kannst mehrere Drucker verbinden, einen nach dem anderen." : "Danach siehst du mit einem Klick, was im AMS liegt und wie viel noch auf jeder Rolle ist."),
      linked.length > 0 && group("Schon verbunden", linked.map((p) => row({ name: p.name, value: "Trennen", onclick: () => unlink(p) }))),
      group("Das brauchst du", row({ name: "Drucker von Bambu Lab", sub: "Eingeschaltet und im selben Netzwerk wie dieser " + MACHINE }), row({ name: "Den Zugangscode", sub: "Er steht am Bildschirm des Druckers. Wo genau, zeigen wir dir gleich" })),
      helperAsks(), note(HELPER_SAFE), say, wait(button("Los geht’s", setupCheck))];
    if (s.step === "laden") return [!s.renew && steps3(2), note(s.old ? "Dein Hilfsprogramm ist älter als diese App. Lade es bitte neu und wähle „" + (PC ? "Ja" : "Erneuern") + "“. Dein Zugangscode bleibt gespeichert." : "Eine Internetseite darf nicht selbst im Heimnetz suchen. Das übernimmt ein kleines Hilfsprogramm auf diesem " + MACHINE + "."), getHelper(), say, wait(button("Weiter", setupCheck))];
    if (s.step === "suche") return [steps3(3), s.busy ? [say, note("Fragt dein " + MACHINE + ", ob das Hilfsprogramm Geräte im lokalen Netzwerk finden darf, erlaube es.")] : s.found?.length ? [note("Welchen Drucker möchtest du verbinden?"), h("div", { class: "list" }, s.found.map((d) => row({ name: "Bambu Lab " + (d.modell || "Drucker") + (d.name ? " · " + d.name : ""), sub: "Seriennummer endet auf " + d.ende + (owner(d.kennung) ? " · schon verbunden mit „" + owner(d.kennung).name + "“" : ""), onclick: () => setStep("code", { pick: d }) })))]
      : [note("Kein Drucker gefunden. Sieh bitte nach:"), h("ol", { class: "todo" }, ["Ist der Drucker eingeschaltet und mit dem WLAN verbunden?", "Ist dieser " + MACHINE + " im selben Netzwerk? Ein Gastnetz oder VPN trennt die Geräte.", ...(PC ? [] : ["Steht in den Systemeinstellungen unter „Datenschutz & Sicherheit“, „Lokales Netzwerk“ der Schalter bei „Filamentbibliothek AMS“ auf Ein?"]), "Macht der Drucker gerade ein Update? Dann warte kurz."].map((t) => h("li", {}, t))), say],
      wait(button("Noch einmal suchen", setupSearch, s.found?.length ? "soft" : ""))];
    if (s.step === "code") { const code = h("input", { type: "password", autocomplete: "off", required: true, maxLength: 32, spellcheck: false, autocapitalize: "none" }); return [steps3(3), group("Gefunden", row({ name: "Bambu Lab " + (s.pick.modell || "Drucker"), sub: "Seriennummer endet auf " + s.pick.ende }), s.found?.length > 1 && row({ name: "Anderen Drucker wählen", link: true, onclick: () => setStep("suche", {}) })),
      h("form", { class: "card", onsubmit: (e) => { e.preventDefault(); const v = code.value.trim(); code.value = ""; if (v) setupCode(v); } }, field("Zugangscode", code), codeHelp(s.pick.modell || ""), wait(h("button", { class: "button" }, "Verbinden"))), say,
      note("Der Code bleibt " + (PC ? "verschlüsselt auf diesem PC" : "im Schlüsselbund dieses Macs") + ". Er wird nicht in der App oder im Internet gespeichert.")]; }
    const all = D.printers(), units = !s.ams.length ? "Ohne AMS" : s.ams.length === 1 && s.ams[0] !== 4 && s.ams[0] !== 1 ? s.ams[0] + " feste Fächer" : s.ams.length === 1 ? "1 AMS mit " + s.ams[0] + (s.ams[0] === 1 ? " Platz" : " Plätzen") : s.ams.length + " AMS mit zusammen " + s.total + " Plätzen";
    return [steps3(4), group("Verbunden", row({ name: s.full, sub: units })), all.length > 0 && h("div", { class: "card" }, field("Welcher Drucker in der App ist das?", select([...(s.printer || all.length ? all.map((p) => [p.id, p.name + (D.meta(p.id).amsId && D.meta(p.id).amsId !== s.pick.kennung ? " (anderer Drucker verbunden)" : "")]) : []), ["", "Neu anlegen: " + s.full]], s.printer, (v) => { s.printer = v; }))), note("Die App trägt gleich alle Rollen aus dem Drucker ein. Mit „Rückgängig“ nimmst du es wieder zurück."), button("Fertig und abgleichen", setupSave)];
  }

  function pageAms() {
    head("AMS abgleichen", "bestand", "", "", "Bestand");
    if (phone) return [note("Abgleichen geht am Mac oder PC, denn nur dort läuft das Hilfsprogramm.")];
    if (ams?.stand === "ok" && ams.unsure) return [note("Dieser " + MACHINE + " ist mit einem Drucker verbunden" + (ams.end ? ", dessen Seriennummer auf " + ams.end + " endet" : "") + ". Wähle einmal, welcher es in der App ist. Ist es nicht dein Drucker, geh einfach zurück, dann ändert sich nichts."), h("div", { class: "card" }, field("Welcher Drucker ist das?", select([["", "Bitte wählen"], ...D.places().filter((p) => p.drucker).map((p) => [p.id, p.name])], "", (v) => { if (!v) return; ams.place = v; ams.unsure = false; takeAms(true); })))];
    const code = ["code-fehlt", "abgelehnt", "weg", "alt"].includes(ams?.stand), again = button(ams && ams.stand !== "ok" ? "Noch einmal versuchen" : "Jetzt abgleichen", () => syncAms(amsFor || undefined), code ? "soft" : ""), enter = code && button("AMS einrichten", () => { setup = { step: "start", target: D.places().find((p) => p.id === amsFor)?.drucker }; go(amsSetup); });
    again.disabled = !!amsBusy;
    return [amsNote ? h("p", { class: "note", role: "status" }, amsNote) : note("Fragt deinen Drucker nach den Rollen im AMS. Es wird nur gelesen, am Drucker ändert sich nichts."), enter, again];
  }
  /* Eine Frage zu genau einem Fach: beim Fragezeichen, oder wenn die Person eine Zuordnung berichtigt. */
  function settle(id, nr, given) {
    const place = D.places().find((p) => p.id === id), x = given ?? openAsks(place).get(nr); if (!place || !x) return;
    const rolls = D.allRolls(), all = D.cards(), map = D.slotMap(rolls), here = D.slots(id, rolls).at.get(nr), fit = new Set(B.amsCards(x, all).map((c) => c.id)), kin = (c) => D.plain(c.material).replace("+", "") === D.plain(x.material).replace("+", "");
    const order = (c) => (fit.has(c.id) ? 0 : kin(c) ? 1 : 2), rollOpt = (r) => ["r:" + r.key, D.label(r.card) + " (" + [spot(r.roll, r.key, map), D.restText(r.roll)].filter(Boolean).join(", ") + ")"];
    const q = blankPick(x), own = rolls.filter((r) => r.key !== (given ? here?.key : "")).sort((a, b) => (b.key === here?.key) - (a.key === here?.key) || order(a.card) - order(b.card));
    if (!given && here) q.to = "r:" + here.key;
    const opts = [["", "Bitte wählen"], ...own.map(rollOpt), [NEW, "Neues Filament eintragen"], ...[...all].sort((a, b) => order(a) - order(b)).map((c) => ["k:" + c.id, "Neue Rolle: " + D.label(c)]), ...(given ? [] : [[SKIP, "Nicht übernehmen"]])];
    const fields = h("div", { class: "fields" }), paint = () => { ok.disabled = !q.to; fields.hidden = q.to !== NEW; };
    fields.append(field("Marke", input({ value: q.brand, maxLength: 60, placeholder: "Zum Beispiel SUNLU", oninput: (e) => { q.brand = e.target.value; } })), h("div", { class: "pair" }, field("Name", input({ value: q.name, maxLength: 100, oninput: (e) => { q.name = e.target.value; } })), field("Farbe", input({ value: q.color, maxLength: 60, oninput: (e) => { q.color = e.target.value; } }))));
    const ok = sheet("Welche Rolle liegt hier?", [note(place.name + ", " + slotName(id, nr) + (given ? ". Bisher: " + D.label(here.card) + "." : ". Am Drucker ist nur „" + (x.name || x.sorte || x.material) + "“ eingestellt" + (amsKnown(x) ? ", noch " + x.rest + " %." : "."))), h("div", { class: "card" }, field("Rolle", select(opts, q.to, (v) => { q.to = v; paint(); })), fields)], () => {
      if (given && q.to === NEW && !q.brand.trim()) { toast("Es fehlt noch die Marke."); return false; }
      ams = { stand: "ok", place: id, device: "", list: [{ ...x, nr, bambu: false }], empty: [], odd: [], ohne: {}, loose: new Set() }; amsPick = [q];
      if (!applyAms(true)) { ams = null; return false; }
      render();
    });
    paint();
  }
  const canCorrect = (r) => { const p = r.restAm && isPrinter(r.locationId) && D.places().find((q) => q.id === r.locationId); return !!p && r.fach >= 1 && r.fach <= D.slotCount(p.id); };
  // Die richtige Rolle bekommt Menge und Chip aus dem Fach. Die bisherige geht auf ihren festen Platz oder zu „Ohne Lagerplatz“.
  const correct = (c, r) => settle(r.locationId, r.fach, { nr: r.fach, belegt: true, bambu: c.factory, chip: r.chip ?? "", profil: "", name: c.name, sorte: c.material, material: c.material, farbe: "", farbname: "", rest: typeof r.rest === "number" ? r.rest : -1, gewicht: 0 });
  // Merkt sich, welcher Drucker in der App zu welchem Gerät gehört. Ein Gerät gehört nur zu einem Drucker.
  function bindPrinter(id, device) {
    for (const p of D.printers(true)) if (p.id !== id && D.meta(p.id).amsId === device && !write([D.metaWrite(p.id, { amsId: undefined })])) return false;
    return write([D.metaWrite(id, { ams: "ja", amsId: device })]);
  }
  // Nimmt nur zurück, was der Abgleich geändert hat. Was danach geändert wurde, bleibt.
  function undoWrites(before, after) {
    const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b), list = (v) => { try { return typeof v === "string" ? JSON.parse(v) : v ?? []; } catch { return []; } }, SPOT = ["locationId", "fach", "heim", "heimfach", "projekt"], out = new Map(); let kept = 0;
    const back = (x, b, a) => {
      const r = { ...x }, fields = new Set([...Object.keys(a), ...Object.keys(b)]), moved = SPOT.some((f) => !eq(x[f], a[f]));
      for (const f of fields) { if (eq(a[f], b[f])) continue; if (SPOT.includes(f) ? moved : !eq(x[f], a[f])) { kept++; continue; } if (b[f] === undefined) delete r[f]; else r[f] = b[f]; }
      return r;
    };
    for (const [k, old] of [...before].sort(([a], [b]) => (a === D.ROLLS) - (b === D.ROLLS))) {
      const b = list(old), a = list(after.get(k)), needed = (x) => k === D.ROLLS && !x.sourceId && (out.has(D.STOCK + D.cardOf(x)) ? out.get(D.STOCK + D.cardOf(x)) : D.stock(D.cardOf(x)))?.length;
      const next = list(D.text(k)).flatMap((x) => { const was = b.find((y) => y.id === x.id), did = a.find((y) => y.id === x.id); if (!did) return [x]; if (was) return [back(x, was, did)]; if (needed(x)) return [x]; if (!eq(x, did)) { kept++; return [x]; } return []; });
      out.set(k, !next.length && old === null ? null : next);
    }
    return { writes: [...out], kept };
  }
  // manual: Antwort auf ein Fragezeichen. Dann bleiben die anderen Fächer, wie sie sind.
  function applyAms(manual) {
    if (manual) { for (const [i, x] of ams.list.entries()) { const t = amsTrouble(x, amsPick[i]); if (t) return toast(t); } const l = amsPick.map((q) => q.to).filter((t) => t.startsWith("r:")); if (new Set(l).size < l.length) return toast("Zwei Fächer zeigen auf dieselbe Rolle. Wähle für eines eine andere."); }
    const home1 = D.places().find((p) => p.id === ams.place); if (home1?.drucker && ams.device && D.meta(home1.drucker).amsId !== ams.device && !bindPrinter(home1.drucker, ams.device)) return false;
    const now = Date.now(), changes = new Map(), fresh = new Map(), recs = D.records(), rolls = D.allRolls(), { size, moves, gone } = amsMoves(), back = gone.length, news = [], tints = new Map(); let known = 0, painted = 0;
    for (const [i, x] of ams.list.entries()) {
      const q = amsPick[i], value = { ...(amsKnown(x) ? { rest: x.rest, restAm: now } : {}), ...(x.chip ? { chip: x.chip } : {}) }; if (!amsStep(q)) continue;
      if (q.to.startsWith("r:") && amsKnown(x)) { const m = rolls.find((r) => "r:" + r.key === q.to); if (m && D.weighed(m.roll)) value.waage = D.useUp(m.card, m.roll, x.rest, x.gewicht, x.chip ? m.roll.chip === x.chip : m.roll.locationId === ams.place && D.slotMap(rolls).get(m.key) === x.nr); }
      if (q.to.startsWith("r:")) { changes.set(q.to.slice(2), value); known += amsKnown(x); }
      else {
        let id = q.to.slice(2);
        if (q.to === NEW) {
          const name = amsTitle(x, q), color = q.color.trim(), mat = amsMaterial(x, q); let rec = [...fresh.values()].flat().map((f) => f.rec).find((r) => r && r.material === name && r.farbe === color);
          if (!rec) { rec = { id: crypto.randomUUID(), material: name, farbe: color, materialart: mat, hersteller: x.bambu ? D.brandIn(name)[0] : D.vendorName(q.brand), farbton: x.farbe || "", ...(x.gewicht ? { gewicht: x.gewicht + " g" } : {}), ...(x.bambu ? { bambuSorte: x.name } : x.profil && !B.generic(x) ? { bambuId: x.profil } : {}) }; recs.push(rec); }
          id = D.cardOf(rec); value.rec = rec;
        }
        // Eine neue Rolle liegt in der App im selben Fach wie im AMS. amsMoves macht es frei.
        const free = x.nr <= size, { rest, ...base } = D.newRoll(free ? ams.place : "");
        news.push(id + "|" + base.id); fresh.set(id, [...(fresh.get(id) ?? []), { ...base, ...value, ...(free ? { fach: x.nr } : {}) }]);
      }
      // Das Bild zeigt denselben Farbton wie Bambu Studio (Leons Wunsch), auch bei fremden Marken. Der Farbname bleibt.
      const card = q.to.startsWith("r:") ? q.to.slice(2).split("|")[0] : q.to.startsWith("k:") ? q.to.slice(2) : "";
      if (card && x.farbe && !tints.has(card)) tints.set(card, x.farbe);
      // Ein Chip gehört nur zu einer Rolle.
      if (x.chip) for (const r of rolls) if (r.roll.chip === x.chip && "r:" + r.key !== q.to && !changes.has(r.key)) changes.set(r.key, { chip: undefined });
    }
    const spots = D.slotMap(rolls), placed = [...moves].filter(([key, m]) => m.locationId === ams.place && !(spots.get(key) === m.fach && rolls.find((r) => r.key === key).roll.locationId === ams.place)).length;
    for (const [key, m] of moves) changes.set(key, { ...changes.get(key), ...m });
    const list = new Map(D.rollWrites(changes));
    for (const [id, l] of fresh) list.set(D.STOCK + id, [...(list.get(D.STOCK + id) ?? D.stock(id)), ...l.map(({ rec, ...x }) => x)]);
    // Bambu-Rollen außerhalb des AMS bekommen den Farbton aus der Farbliste von Bambu Lab.
    for (const c of D.cards()) { const tone = tints.get(c.id) || (c.factory && B.shadeOf(c.bambuSorte || c.name, c.color)); if (tone && tone.toLowerCase() !== c.hex.toLowerCase()) { D.cardPatch(recs, c, { farbton: tone.toLowerCase() }); painted++; } }
    if (painted || [...fresh.values()].flat().some((x) => x.rec)) list.set(D.ROLLS, recs);
    const none = !ams.list.length && !Object.keys(ams.ohne ?? {}).length;
    const ohne = { ...(manual && home1 ? D.meta(home1.drucker).amsOhne : {}), ...ams.ohne }, asks = {};
    if (home1) for (const [n, x] of openAsks(home1)) if (manual || ams.odd.includes(n)) asks[n] = x;
    if (manual) for (const x of ams.list) { delete asks[x.nr]; delete ohne[x.nr]; }
    ams.list.forEach((x, i) => { if (amsPick[i].ask) asks[x.nr] = Object.fromEntries(["nr", "belegt", "bambu", "chip", "profil", "name", "sorte", "material", "farbe", "farbname", "rest", "gewicht"].map((k) => [k, x[k]])); });
    if (home1) { const m = D.meta(home1.drucker), some = (o) => (Object.keys(o).length ? o : undefined); if (JSON.stringify(m.amsOffen ?? {}) !== JSON.stringify(asks)) list.set(...D.metaWrite(home1.drucker, { amsOffen: some(asks) })); }
    const before = [...list.keys()].map((k) => [k, D.text(k)]);
    if (list.size && !write([...list])) return false; for (const [i, x] of ams.list.entries()) if (amsPick[i].to === SKIP) ohne[x.nr] = amsSign(x);
    if (home1?.drucker && JSON.stringify(D.meta(home1.drucker).amsOhne ?? {}) !== JSON.stringify(ohne)) write([D.metaWrite(home1.drucker, { amsOhne: Object.keys(ohne).length ? ohne : undefined })]);
    const say = [known > 0 && (known === 1 ? "1 Menge" : known + " Mengen") + " aktualisiert", placed > 0 && (manual ? "Rolle zugeordnet" : rollCount(placed) + " ins AMS gelegt"), news.length > 0 && (news.length === 1 ? "1 neue Rolle" : news.length + " neue Rollen"), back > 0 && rollCount(back) + " nicht mehr im AMS", painted > 0 && (painted === 1 ? "1 Farbe" : painted + " Farben") + " angepasst", ams.added?.length > 0 && ams.added.join(" und ") + " hinzugefügt"].filter(Boolean).join(", ");
    const many = Object.keys(asks).length, unread = (ams.odd.length ? " " + ams.odd.map((n) => slotName(ams.place, n)).join(", ") + (ams.odd.length === 1 ? " war" : " waren") + " nicht lesbar und " + (ams.odd.length === 1 ? "bleibt" : "bleiben") + " unverändert." : "") + (many && !manual ? (many === 1 ? " Ein Fach hat" : " " + many + " Fächer haben") + " ein Fragezeichen." : "");
    const undo = list.size > 0 && (() => { const { writes, kept } = undoWrites(before.filter(([k]) => k !== META_KEY), new Map([...list].filter(([k]) => k !== META_KEY))), marks = before.filter(([k]) => k === META_KEY); if (write([...writes, ...(marks.length && home1 ? [D.metaWrite(home1.drucker, { amsOffen: (() => { try { return JSON.parse(JSON.parse(marks[0][1] ?? "{}")[home1.drucker] ?? "{}").amsOffen; } catch { return undefined; } })() })] : [])])) { render(); if (kept) toast("Zurückgenommen. Was du danach geändert hast, ist geblieben."); } });
    toast((say ? say[0].toUpperCase() + say.slice(1) + "." : none && !many ? "Im AMS liegt gerade keine Rolle." : many ? "" : "Alles ist aktuell.") + unread, undo || undefined);
    ams = null; amsPick = []; return true;
  }

  /* ---------- Rechtsklick auf ein Filament, nur am Mac und PC ---------- */
  let closeMenu = null;
  function openMenu(name, items, x, y, origin) {
    closeMenu?.();
    const m = h("div", { class: "menu", role: "menu", "aria-label": name }, h("strong", {}, name), items.filter(Boolean).map(([text, run, cls]) => h("button", { type: "button", role: "menuitem", class: cls || "", onclick: () => { closeMenu(); run(); } }, text)));
    const from = scrollY, outside = (e) => { if (!m.contains(e.target)) closeMenu(); }, off = (e) => { if (e.type !== "scroll" || Math.abs(scrollY - from) > 4) closeMenu?.(); };
    const keys = (e) => {
      const l = [...m.querySelectorAll("button")], i = l.indexOf(document.activeElement), to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: l.length - 1 }[e.key];
      if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); closeMenu(); origin?.focus?.({ preventScroll: true }); } else if (to !== undefined) { e.preventDefault(); l[(to + l.length) % l.length].focus(); }
    };
    closeMenu = () => { closeMenu = null; m.remove(); removeEventListener("pointerdown", outside, true); removeEventListener("keydown", keys, true); for (const n of ["scroll", "resize", "blur", "hashchange"]) removeEventListener(n, off); };
    ([...document.querySelectorAll("dialog[open]")].at(-1) ?? document.body).append(m); // Über einem offenen Fenster liegt nur, was in ihm steht.
    m.style.left = Math.max(8, Math.min(x, innerWidth - m.offsetWidth - 8)) + "px"; m.style.top = Math.max(8, Math.min(y, innerHeight - m.offsetHeight - 8)) + "px";
    addEventListener("pointerdown", outside, true); addEventListener("keydown", keys, true); for (const n of ["scroll", "resize", "blur", "hashchange"]) addEventListener(n, off);
    m.querySelector("button").focus({ preventScroll: true });
  }
  function changeAmount(c, r) {
    let v = D.level(r); const ok = sheet("Restmenge ändern", [note(D.label(c)), segment(LEFT, v, (x) => { v = x; ok.disabled = false; }, "Restmenge")], () => {
      if (!v || !write(D.rollWrites(new Map([[c.id + "|" + r.id, amount(v)]])))) return false;
      toast("Restmenge gespeichert."); render(); remind([r.locationId]);
    });
    ok.disabled = !v;
  }
  // Merkt das Filament in einem offenen Projekt vor. Die Rolle bleibt dabei an ihrem Platz.
  function planFor(c) {
    const open = D.projects().filter((p) => !p.closed && !p.lines.some((l) => l.cardId === c.id)), name = input({ maxLength: 80, placeholder: "z. B. Stadtmodell" }), gram = h("input", { type: "number", min: 0, step: 1, inputmode: "numeric", placeholder: "Kann leer bleiben" });
    const named = field("Name des Projekts", name), pick = select([...open.map((p) => [p.id, p.name]), [NEW, "Neues Projekt …"]], open[0]?.id ?? NEW, () => { named.hidden = pick.value !== NEW; }); named.hidden = pick.value !== NEW;
    sheet("Für Projekt vormerken", h("div", { class: "card" }, field("Projekt", pick), named, field("Gramm", gram, "Steht nach dem Slicen in Bambu Studio")), () => {
      const fresh = pick.value === NEW, t = name.value.trim(); if (fresh && !t) { name.focus(); return false; }
      const p = fresh ? { id: crypto.randomUUID(), name: t, lines: [] } : D.projects().find((x) => x.id === pick.value); if (!p) return false;
      if (!write([saveProject({ ...p, lines: [...p.lines, { cardId: c.id, label: D.label(c), gramm: gram.value }] })])) return false;
      toast(c.name + " " + c.color + " ist für „" + p.name + "“ vorgemerkt.");
    });
  }
  const rollMenu = (c, r) => [["Öffnen", () => go(rollHref(c, r))], canCorrect(r) && ["Falsche Rolle? Ändern …", () => correct(c, r)], ["Lagerort ändern …", () => changePlace(c, r)], ["Restmenge ändern …", () => changeAmount(c, r)], ["Etikett drucken …", () => go("etikett/" + enc(c.id) + "/" + enc(labelCode({ card: c, roll: r, key: c.id + "|" + r.id }) || "ohne"))],
    ["Für Projekt vormerken …", () => planFor(c)], ["Trocknung erfassen …", () => dry(c, r, window.Hersteller.drying(c.specs.trocknung))], ["Rolle ist leer …", () => emptyRoll(c, r, true), "deep"]];
  function cardMenu(e) {
    if (phone || !/^#?(bestand|$)/.test(location.hash) || location.hash === "#" + amsPage) return;
    const el = e.target.closest?.("[data-menu],a[href^='#filament/']"), box1 = !el && e.target.closest?.("[data-place]:not(.marking)");
    if (box1) { e.preventDefault(); const b = box1.getBoundingClientRect(); return placeMenu(box1.dataset.place, e.clientX || b.left + 20, e.clientY || b.top + 20, box1.querySelector(".fold") ?? box1); }
    if (!el) return;
    const [cid, rid] = el.dataset.menu ? el.dataset.menu.split("|") : ((p) => [decodeURIComponent(p[1]), p[2] === "rolle" ? decodeURIComponent(p[3]) : ""])(el.getAttribute("href").split("/")), c = D.card(cid); if (!c) return;
    e.preventDefault();
    const box = el.getBoundingClientRect(), x = e.clientX || box.left + 20, y = e.clientY || box.top + 20, show = (r) => openMenu(D.label(c) + (c.rolls.length > 1 ? " · " + spot(r, c.id + "|" + r.id) : ""), rollMenu(c, r), x, y, el), one = rid ? c.rolls.find((r) => r.id === rid) : c.rolls.length === 1 && c.rolls[0];
    if (one) return show(one);
    if (c.rolls.length) return openMenu(D.label(c) + ": welche Rolle?", [...c.rolls.map((r) => [spot(r, c.id + "|" + r.id) + " · " + (D.restText(r) || OPEN), () => show(r)]), ["Filament öffnen", () => go("filament/" + enc(c.id))]], x, y, el);
    openMenu(D.label(c), [["Öffnen", () => go("filament/" + enc(c.id))], lastEmpty(c) && ["Leere Rolle zurückholen …", () => bringBack(c)], ["Neue Rolle anlegen …", () => go("anlegen/" + enc(c.id))], ["Für Projekt vormerken …", () => planFor(c)]], x, y, el);
  }
  view.addEventListener("contextmenu", cardMenu);

  /* ---------- Kalibrierung ---------- */
  const K = window.Kalibrieren({ D, B, h, head, note, button, field, input, select, segment, group, row, toast, go, ask, write, render: () => render(), phone, brandOf, cardLevel, enc, de, create: createForCal, kiste, kisten, newBox, work, mitte, unten, folder });

  /* ---------- Seiten ---------- */
  function head(text, to = null, sub = "", __, backText = "Zurück") {
    extra.textContent = sub ?? ""; title.textContent = text; title.hidden = !text; document.title = (text || "Filament") + " · Filamentbibliothek";
    back.hidden = !to; if (to) { back.href = "#" + to; back.querySelector("span").textContent = back.title = backText === "Zurück" || backText === "Abbrechen" ? backText : "Zurück zu " + backText; back.querySelector("path").setAttribute("d", backText === "Abbrechen" ? "m6 6 12 12M18 6 6 18" : "m15 5-7 7 7 7"); }
  }
  const TABS = { bestand: 0, filament: 0, anlegen: 0, umlagern: 0, mengen: 4, scan: 1, etikett: 1, kalibrieren: 2, projekte: 3, projekt: 3, trocknung: 4, pflege: 4, einstellungen: 5 };
  /* Einträge je Reiter, immer in dieser Reihenfolge: Hauptseite, Verwalten oder Anlegen, Weggelegtes (Leons Wunsch).
     Der offene Eintrag ist zugleich die Überschrift. */
  const TONES = ["#2f8a66", "#c2477f", "#c8701c", "#7a57c2", "#1c8794"], TOOL = "M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z";
  const SIGN = { zuhause: '<path d="M3 11 12 3l9 8v10h-6v-6H9v6H3z"/>', haus: '<path d="M3 11 12 3l9 8v10H3z"/><path transform="translate(6.6 9.4) scale(.45)" stroke-width="3.6" d="' + TOOL + '"/>', auge: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12ZM4 20 20 4"/><circle cx="12" cy="12" r="2.6"/>', plus: '<path d="M12 5v14M5 12h14"/>', ok: '<path d="m5 13 4.5 4.5L19 7"/>', waage: '<path d="M4 19h16M6 19l1.5-9h9L18 19M8 6h8M12 6v4"/>', scan: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M7 12h10"/>', regler: '<path d="M5 20v-7m0-4V4m7 16v-9m0-4V4m7 16v-4m0-4V4M2.5 13h5M9.5 7h5M16.5 16h5"/>', wuerfel: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"/>', spule: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/>', regal: '<path d="M4 4h16v16H4zM4 12h16M12 4v16"/>', drucker: '<path d="M4 4h16v16H4zM8 4v3.500h8V4M12 7.500V11M7 16.500h10"/>', tausch: '<path d="M4 8h14l-3.500-3.500M20 16H6l3.500 3.500"/>', etikett: '<path d="M4 6h16v12H4zM7 9h4v6H7zM14 10h3M14 14h3"/>', stift: '<path d="M4 20l1-4L16 5l3 3L8 19z"/>', temp: '<path d="M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0z"/>', karton: '<path d="M4 8l8-4 8 4v9l-8 4-8-4zM8 12h5M8 15h3"/>', kwert: '<path d="M5 5l6 7-6 7M12 5l6 7-6 7"/>', fluss: '<path d="m12 4 7 4v8l-7 4-7-4V8zM5 8l7 4 7-4"/>', volumen: '<path d="M5 20V9m5 11V6m5 14V9m5 11V4M3 20h18"/>', platte: '<path d="M3 17h18M6 17v3m12-3v3M8 5c-1.500 2 1.500 3 0 6m4-6c-1.500 2 1.500 3 0 6m4-6c-1.500 2 1.500 3 0 6"/>', laden: '<path d="M12 4v11m-5-5 5 5 5-5M4 20h16"/>', sicher: '<path d="M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6zM8.500 12l2.500 2.500 4.500-5"/>', geraete: '<path d="M3 5h13v10H3zM7 19h5M18 9h3v11h-5v-3"/>', freunde: '<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20c0-4 3-6 6.500-6s6.500 2 6.500 6M16 5a3.500 3.500 0 0 1 0 6.500M18 14.500c2.500.8 3.500 2.800 3.500 5.500"/>', neu: '<path d="M12 3l2.500 6 6.500.5-5 4.200 1.600 6.300L12 16.500 6.400 20 8 13.700 3 9.500 9.500 9z"/>', buch: '<path d="M4 5c3-1 6-.5 8 1.500C14 4.500 17 4 20 5v13c-3-1-6-.5-8 1.500C10 17.500 7 17 4 18zM12 6.500v13"/>', pflege: '<path d="M4 18a8 8 0 1 1 16 0zM12 18l4-6"/>' };
  function entriesOf(tab) {
    if (tab === 5) return FRAME.side() ? settingsList() : [];
    if (!D.cards().length || tab > 5) return [];
    const n = hiddenCards().length, done = D.projects().filter((p) => p.closed).length, due = labelsDue().length;
    return [[["zuhause", "bestand", "Lagerorte", "zuhause"], ["filamente", "bestand/filament", "Filamente", "spule"], ["orte", "bestand/verwalten", "Verwalten", "haus"], n > 0 && ["aus", "bestand/ausgeblendet", "Ausgeblendet", "auge"]],
      [canScan() && ["scannen", "scan/scannen", "Scannen", "scan"], ["drucken", "scan/drucken", "Drucken", "etikett"], (due > 0 || scanPart === "neu") && ["neu", "scan/neu", "Neu nötig (" + due + ")", "spule"]],
      [["alle", "kalibrieren", "Übersicht", "regler"], ["neu", "kalibrieren/auswahl", "Neu", "plus"], ["studio", "kalibrieren/studio", "Anleitung", "buch"]],
      [["offen", "projekte", "Offen", "wuerfel"], ["neu", "projekt/neu", "Neu", "plus"], done > 0 && ["fertig", "projekte/fertig", "Fertig (" + done + ")", "ok"]],
      [["trocknen", "pflege", "Trocknen", "pflege"], ["mengen", "mengen", "Mengen", "waage"]]][tab].filter(Boolean);
  }
  const areaTitle = (tab) => [areaName() || "Bestand", "Scan & Druck", "Kalibrierung", "Projekte", "Pflege", "Einstellungen"][tab];
  const entryNow = (hash) => (/^(bestand(\/lagerort)?)?$/.test(hash) ? "zuhause" : /^scan/.test(hash) ? scanPart : hash === "einstellungen" ? "lagerorte" : /^einstellungen\//.test(hash) ? hash.split("/")[1] : { "bestand/filament": "filamente", "bestand/verwalten": "orte", "bestand/ausgeblendet": "aus", kalibrieren: "alle", "kalibrieren/auswahl": "neu", "kalibrieren/studio": "studio", projekte: "offen", "projekt/neu": "neu", "projekte/fertig": "fertig", pflege: "trocknen", trocknung: "trocknen", mengen: "mengen" }[hash] ?? null);
  // Das Fragezeichen öffnet die Hilfe, die zur Seite passt.
  const helpFor = (r) => (r[0] === "einstellungen" ? { lagerorte: "lagerorte", import: "studio", ams: "ams-einrichten", sicherung: "sicherung" }[r[1]] : { "": "anordnen", bestand: r[1] === "ams" ? "ams-abgleichen" : r[1] === "filament" ? "farben" : "anordnen", filament: "menge", anlegen: "anlegen", umlagern: "verschieben", mengen: "menge", scan: "etikett", etikett: "etikett", kalibrieren: "kalibrieren", projekte: "projekte", projekt: "projekte", pflege: "trocknen", trocknung: "trocknen" }[r[0]]) ?? "";
  // Belegung und Lupen stehen am Mac unten links, sonst unter den Kästen.
  function placeFoot() { view.querySelectorAll(".fussteil").forEach((e) => e.remove()); if (!foot) return FRAME.bottom(); if (FRAME.bottom(...foot())) return; view.append(h("div", { class: "fussteil" }, foot())); }
  let resized = 0; addEventListener("resize", () => { clearTimeout(resized); resized = setTimeout(() => { if (foot && !document.querySelector(HANDS)) placeFoot(); }, 150); });
  matchMedia("(min-width:60rem)").addEventListener("change", () => { if (!view.querySelector("form") && !document.querySelector(HANDS)) render(); });
  function page() {
    const r = location.hash.slice(1).split("/").map((s) => { try { return decodeURIComponent(s); } catch { return s; } });
    const missing = () => { head("Nicht gefunden", "bestand", "", "", "Bestand"); return note("Diesen Eintrag gibt es nicht mehr."); };
    switch (r[0]) {
      case "": case "bestand": if (r[1] === "ams") return pageAms(); if (r[1] === "ausgeblendet") return pageHidden(); if (r[1] === "verwalten") return pagePlacesEdit(); if (r[1] === "ort") return D.places().some((p) => p.id === r[2]) ? pagePlace(r[2], r[3]) : missing(); return r[1] === "filament" ? (stockView = "bestand/filament", pageStock()) : (stockView = "bestand", D.cards().length ? pagePlaces() : pageStock());
      case "mengen": return pageAmounts();
      case "umlagern": return pageMove(r[1] ?? "");
      case "anlegen": return r[1] && !D.card(r[1]) ? missing() : pageCreate(r[1]);
      case "filament": {
        const c = D.card(r[1]) ?? D.card(D.fromCode(r[1])); if (!c) return missing();
        if (r[2] === "rolle") return pageCard(c, rollOf(c, r[3]));
        return { druckwerte: () => pageValues(c, r[3] === "aendern"), trocknen: () => pageDried(c, r[3]), angaben: () => pageFacts(c), hersteller: () => pageMaker(c), bearbeiten: () => pageEdit(c) }[r[2]]?.() ?? pageCard(c);
      }
      case "projekte": return pageProjects(r[1] === "fertig");
      case "projekt": {
        if (r[1] === "neu") return pageProjectEdit();
        const p = D.projects().find((x) => x.id === r[1]); if (!p) return missing();
        return { bearbeiten: pageProjectEdit, holen: pageTake, zurueck: pageReturn }[r[2]]?.(p) ?? pageProject(p);
      }
      case "scan": return pageScan("", "", r[1]);
      case "etikett": return pageScan(D.card(r[1])?.id, r[2]);
      case "pflege": case "trocknung": return [news(4), pageDry()];
      case "kalibrieren": {
        if (!r[1]) return [news(2), K.overview()];
        if (r[1] === "auswahl") return K.choose();
        if (r[1] === "studio") return r[2] === "karte" && !D.card(r[3]) ? missing() : K.studioPage(r[2], r[3]);
        const c = D.card(r[1]); return c ? K.page(c, r[2]) : missing();
      }
      case "einstellungen":
        // Frühere Adresse eines Lagerorts führt in seinen Ordner.
        if (r[1] === "lagerorte" && D.places().some((p) => p.id === r[2])) { history.replaceState(null, "", "#" + placeHref(r[2], "bearbeiten")); return page(); }
        return { ams: pageAmsSetup, freunde: pageFriends, lagerorte: () => pagePlacesEdit(r[2]), drucker: () => pagePrinters(r[2]), geraete: pageDevices, version: pageVersion, sicherung: pageBackup, import: pageImport, hilfe: () => pageHelp(r[2]), kopie: () => window.Probe?.page({ h, head, note, button, field, group, row, toast, go, ask, D }) ?? missing() }[r[1]]?.() ?? pageSettings();
      default: { // Adresse von einem gedruckten Etikett
        const id = D.fromCode(r[0]);
        if (id) { history.replaceState(null, "", "#filament/" + enc(id)); return page(); }
        head("Unbekanntes Etikett", "bestand", "", "", "Bestand");
        return note("Zu diesem Etikett gibt es kein Filament in deinem Bestand. Liegt es auf dem anderen Gerät, warte kurz auf den Abgleich.");
      }
    }
  }
  function render() {
    document.querySelector("#title .name-neu")?.blur(); // Ein offener neuer Name wird noch gespeichert.
    if (!scanner.hidden) stopScanner();
    let nodes, main = false; foot = null; regs = null;
    try { nodes = [page()].flat(3).filter(Boolean); main = back.hidden && !/^#einstellungen/.test(location.hash) && D.cards().length > 0; }
    catch (e) { // Notausgang: Die Datensicherung bleibt immer erreichbar.
      setTimeout(() => { throw e; });
      head("Das hat nicht geklappt", "", "", ""); nodes = [note("Diese Seite lässt sich mit den gespeicherten Daten nicht anzeigen. Deine Daten sind noch da. Du kannst eine Sicherung einspielen oder den Stand davor zurückholen."), button("Zur Datensicherung", () => go("einstellungen/sicherung"))];
    }
    view.replaceChildren(...nodes); view.querySelector(".flaeche,.tasche")?.start(); setTimeout(askMust, 60);
    const hash = location.hash.slice(1), r = hash.split("/"), tab = r[0] === "etikett" ? 0 : TABS[r[0]] ?? 0, helping = /^einstellungen\/hilfe/.test(hash);
    document.querySelectorAll("#tabbar a").forEach((a, i) => (i === tab ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
    tab === 5 && !helping ? gear.setAttribute("aria-current", "page") : gear.removeAttribute("aria-current"); helping ? helpLink.setAttribute("aria-current", "page") : helpLink.removeAttribute("aria-current");
    helpLink.href = "#einstellungen/hilfe" + (helpFor(r) ? "/" + helpFor(r) : "");
    plus.hidden = !D.cards().length || r[0] === "anlegen"; plus.href = tab === 3 ? "#projekt/neu" : tab === 2 ? "#kalibrieren/auswahl" : "#anlegen"; plus.setAttribute("aria-label", plus.title = tab === 3 ? "Projekt anlegen" : tab === 2 ? "Neue Kalibrierung" : "Filament anlegen");
    // Reiter: die des geöffneten Gegenstands, sonst die des Bereichs.
    const near = entryNow(hash), own2 = regs ?? { id: "bereich" + tab, on: near, list: entriesOf(tab) }, top = !regs && own2.list.some(([k]) => k === near), level = tab === 5 && !helping && FRAME.side();
    if (level) back.hidden = true; if ((top && back.hidden) || level) { title.textContent = areaTitle(tab); extra.textContent = ""; if (tab === 2) title.append(" ", h("em", { class: "beta" }, "Beta")); }
    title.classList.toggle("umbenennen", top && tab === 0); title.title = top && tab === 0 ? "Klicken zum Umbenennen" : ""; title.onclick = top && tab === 0 ? (e) => { if (e.target === title) nameArea(title.firstChild); } : null;
    // Jede Seite hat links oben dieselbe Kachel in der Farbe ihres Bereichs. Auf Unterseiten führt sie zurück.
    const tile = document.getElementById("kopf-bild"), own = helping ? helpLink : tab === 5 ? gear : document.querySelectorAll("#tabbar a")[tab]; document.documentElement.style.setProperty("--f", helping ? "#5a7490" : TONES[tab] ?? "#d0563c"); tile.hidden = !back.hidden; tile.replaceChildren(own.querySelector("svg").cloneNode(true));
    document.body.dataset.page = r[0]; view.classList.toggle("breit", !!view.querySelector(".lager,.kisten,.small-view")); FRAME.entries(own2.list.map(([key, href, name, sign, more]) => ({ key, href, name, icon: SIGN[sign], ...more })), own2.on, own2.id, !regs && !top); FRAME.notices(notices()); placeFoot(); FRAME.draw();
    document.body.toggleAttribute("data-main", main); if (find.value) showHits();
    document.getElementById("damaged").hidden = !D.broken();
  }
  // Nach der Anmeldung einmal neu zeichnen, denn vorher war die Seite verdeckt.
  let locked = document.documentElement.dataset.gate !== undefined; new MutationObserver(() => { const now = document.documentElement.dataset.gate !== undefined; if (locked && !now) render(); locked = now; }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-gate"] });
  const inCard = (x) => /^#(filament|etikett|anlegen|einstellungen)\//.test(x);
  function track(from, to) {
    if (!/^#(filament|etikett)\//.test(to) || inCard(from)) return;
    const p = from.slice(1).split("/"), place = p[1] === "ort" && D.places().find((x) => x.id === decodeURIComponent(p[2] ?? "")), project = p[0] === "projekt" && D.projects().find((x) => x.id === p[1]);
    origin = place ? [from.slice(1), place.name] : project ? [from.slice(1), project.name] : /^(pflege|mengen|scan)/.test(p[0]) ? [from.slice(1), p[0] === "scan" ? "Scan & Druck" : "Pflege"] : p[0] === "bestand" && p[1] === "ausgeblendet" ? [from.slice(1), "Ausgeblendet"] : null;
  }
  let lastHash = location.hash;
  window.addEventListener("hashchange", () => { document.querySelectorAll("dialog.sheet[open]").forEach((d) => { d.close(); d.remove(); }); clearFind(); if (location.hash.slice(1, 8) !== "anlegen" && location.hash.slice(1, 9) !== "umlagern") draft = null; track(lastHash, location.hash); render(); if (lastHash !== location.hash) window.scrollTo(0, 0); lastHash = location.hash; });
  window.addEventListener("storage", (e) => { if (e.key?.startsWith(D.P + "filament-") && !view.querySelector("form")) (function draw() { if (document.querySelector(HANDS)) setTimeout(draw, 800); else render(); })(); });
  if (!D.probe && "serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("./sw.js").catch(() => {});
  navigator.mediaDevices?.enumerateDevices?.().then((l) => { camera = l.some((d) => d.kind === "videoinput"); if (location.hash === "#scan") render(); }).catch(() => {});
  render();
})();
