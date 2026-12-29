// Liest Filamentprofile aus Bambu Studio und schlägt das passende Filament vor. Kennt keine Anzeige.
window.Bambu = (() => {
  "use strict";
  const D = window.Daten, plain = D.plain;
  const FIELDS = { textured: "textured_plate_temp", smooth: "hot_plate_temp", supertack: "supertack_plate_temp", cool: "cool_plate_temp", eng: "eng_plate_temp", effect: "effect_plate_temp" };
  const NAMES = { black: "schwarz", white: "weiss", red: "rot", green: "grun", blue: "blau", grey: "grau", gray: "grau", yellow: "gelb", brown: "braun", purple: "lila", violett: "lila", violet: "lila", pink: "rosa", silver: "silber", navy: "marineblau", marine: "marineblau", turquoise: "turkis", light: "hell", dark: "dunkel" };
  const COLOR_WORDS = new Set([...Object.values(NAMES), "orange", "gold", "beige", "klein", "anthrazit", "elfenbein", "transparent"]);
  const GERMAN = { weiss: "Weiß", grun: "Grün", turkis: "Türkis" };
  const words = (s) => plain(s).replace(/\+/g, " + ").split(/[^a-z0-9+]+/).filter(Boolean).map((w) => NAMES[w] ?? (w === "matte" ? "matt" : w));
  const list = (v) => (v === undefined ? [] : [].concat(v));
  const number = (v) => (Number.isFinite(parseFloat(v)) && parseFloat(v) > 0 ? String(parseFloat(v)).replace(".", ",") : "");

  function parse(text, time) {
    let j; try { j = JSON.parse(text); } catch { return null; }
    const m = /^(.*?)\s*@\s*(.*?)\s+(\d+(?:\.\d+)?)\s*nozzle/i.exec(typeof j?.name === "string" ? j.name : "");
    if (!m || !list(j.nozzle_temperature).length) return null;
    return { base: m[1].trim(), printer: m[2].trim(), diameter: Number(m[3]), type: String(list(j.filament_type)[0] || ""), vendor: String(list(j.filament_vendor)[0] || ""), fid: /^P[0-9a-f]{7}$/i.test(j.filament_id) ? j.filament_id : "", data: j, time };
  }
  // Die Profile von Bambu Lab selbst. Ein Profil gilt für eine Sorte, nicht für eine Farbe, und erbt seine Werte von einer Grundlage.
  // Für welche Drucker und Düsengrößen es gilt, steht in „compatible_printers“.
  function system(texts, keys) {
    const byName = new Map(), out = new Map();
    for (const t of texts) { try { const j = JSON.parse(t); if (typeof j?.name === "string") byName.set(j.name, j); } catch { /* unlesbare Datei auslassen */ } }
    const full = (j, depth = 0) => ({ ...(depth < 9 && byName.has(j.inherits) ? full(byName.get(j.inherits), depth + 1) : {}), ...j });
    for (const j of byName.values()) {
      if (!/^Bambu .* @/.test(j.name) || j.instantiation !== "true") continue;
      for (const c of list(j.compatible_printers)) {
        const m = /^(.*?)\s+(\d+(?:\.\d+)?)\s*nozzle$/i.exec(c); if (!m || !keys.has(printerKey(m[1]))) continue;
        const data = full(j), base = j.name.split(" @")[0].trim(); if (!list(data.nozzle_temperature).length) continue;
        out.set([base, printerKey(m[1]), m[2]].join("|"), { base, printer: m[1], diameter: Number(m[2]), data, time: 0, system: true });
      }
    }
    return [...out.values()];
  }
  // Sorte aus dem Namen: „PLA Matt“ und „Bambu PLA Matte“ sind dieselbe, „Stützmaterial“ heißt dort „Support“.
  const kindOf = (s) => [...new Set(words(s).filter((w) => w !== "bambu" && w !== "lab").map((w) => ({ stutzmaterial: "support", fur: "for" })[w] ?? w))].sort().join(" ");
  // Farbton von Bambu Lab zu Sorte und Farbname. Nur bei genau passender Sorte und genau passendem Namen.
  const SHADES = window.BambuFarben ?? {}, shadeType = (name) => Object.keys(SHADES).find((t) => kindOf(t) === kindOf(name)) ?? "";
  const shades = (name) => Object.entries(SHADES[shadeType(name)] ?? {});
  const shadeOf = (name, color) => shades(name).find(([n]) => plain(n) === plain(color))?.[1] ?? "";
  // Was einmal verbunden ist, bleibt verbunden. Sonst entscheidet die Sorte, und nur wenn sie genau passt.
  function factory(c, bases) {
    if (c.bambuSorte && bases.includes(c.bambuSorte)) return { base: c.bambuSorte, known: true };
    return { base: bases.find((b) => kindOf(b) === kindOf(c.name)) ?? "", known: false };
  }
  // Zu welchen Karten passt eine Rolle im AMS? Eigene Profile erkennt man an ihrer Nummer, Bambu Lab an Sorte und Farbton.
  // Allgemeine Profile wie „Generic PLA“ sagen nichts über Marke und Farbe.
  const generic = (x) => !x.bambu && !/^P/i.test(x.profil);
  const hexOf = (s) => (/^#[0-9a-f]{6}$/i.test(s) ? [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) : null);
  const far = (c, x) => { const a = hexOf(c.hex), b = hexOf(x.farbe); return a && b ? Math.max(...a.map((v, i) => Math.abs(v - b[i]))) : NaN; };
  // Eigenes Profil, aber eine deutlich andere Farbe: lieber fragen.
  const amsSure = (x, c) => x.bambu || (!generic(x) && !(far(c, x) > 96));
  function amsCards(x, all) {
    const own = D.links()["id:" + x.profil], base = (s) => plain(s).replace("+", "");
    if (generic(x)) return all.filter((c) => !!x.material && base(c.material) === base(x.material) && far(c, x) <= 24);
    if (!x.bambu) return all.filter((c) => c.bambuId === x.profil || c.id === own);
    return all.filter((c) => c.factory && x.name && (c.bambuSorte ? c.bambuSorte === x.name : kindOf(c.name) === kindOf(x.name)) && (far(c, x) <= 24 || (x.farbname && plain(c.color) === plain(x.farbname))));
  }
  // K-Wert aus der Notiz des Profils, zum Beispiel „K=0,021“ oder „K-Wert: 0.021“.
  function noteK(j) {
    const text = list(j.filament_notes).join("\n").replace(/\\[nr]/g, "\n");
    const m = /(?:^|[\s,;(])K(?:[-\s]?(?:Wert|Faktor|Factor|Value))?\s*[=:]?\s*(\d*[.,]\d+)(?![\d.,]*\d)/im.exec(text), k = m ? D.kValue(m[1]) : "";
    return Number(k) > 0 && Number(k) <= 2 ? k : "";
  }
  function values(p, position, plate, old) {
    const j = p.data, variants = list(j.filament_extruder_variant);
    let i = variants.indexOf(position ? "Bowden Standard" : "Direct Drive Standard");
    if (i < 0) i = Math.max(0, variants.indexOf("Direct Drive Standard"));
    const at = (k) => number(list(j[k])[i] ?? list(j[k])[0]), out = {}, beds = {};
    for (const [k, field] of Object.entries(FIELDS)) { // 0 heißt: Diese Platte ist nicht vorgesehen.
      const raw = list(j[field])[i] ?? list(j[field])[0];
      if (raw !== undefined) beds["bett:" + k] = parseFloat(raw) === 0 ? "0" : number(raw);
    }
    const name = old.platte || D.PLATES[plate], bed = beds[D.plateKey(name)];
    out.duese = at("nozzle_temperature");
    if (bed && bed !== "0") { out.platte = name; out.bett = bed; }
    // Die erste Schicht nur merken, wenn sie abweicht oder schon einmal gemerkt wurde.
    const first = at("nozzle_temperature_initial_layer"), firstBed = at(FIELDS[Object.keys(D.PLATES).find((k) => D.PLATES[k] === name)] + "_initial_layer");
    if (first && (first !== out.duese || old.duese1)) out.duese1 = first;
    if (out.bett && firstBed && (firstBed !== out.bett || old.bett1)) out.bett1 = firstBed;
    out.fluss = at("filament_max_volumetric_speed");
    out.flussverhaeltnis = at("filament_flow_ratio");
    out.kWert = noteK(j); // Leons Regel: Der K-Wert zählt nur aus der Notiz.
    Object.assign(out, beds);
    for (const k of Object.keys(out)) if (!out[k]) delete out[k];
    return out;
  }

  const typeOf = (p) => D.material(p.base, p.type + (words(p.base).includes("+") && !p.type.includes("+") ? "+" : ""));
  const colorsOf = (s) => new Set(words(s).filter((w) => COLOR_WORDS.has(w)));
  // Vorschlag: sicher (genau eines passt), fragen (ähnliche gefunden) oder neu (nichts Ähnliches).
  function match(p, all) {
    const l = D.links(), known = all.find((c) => p.fid && c.bambuId === p.fid)?.id ?? l["id:" + p.fid] ?? l[p.base];
    if (known && all.some((c) => c.id === known)) return { kind: "bekannt", id: known, near: [] };
    const w = words(p.base), colors = colorsOf(p.base), type = plain(typeOf(p)), matt = w.includes("matt");
    const vendor = plain(D.brandIn(p.base)[0]) || (["sunlu", "bambu"].find((v) => plain(p.vendor + " " + p.base).includes(v)) ?? plain(D.vendorName(p.vendor)));
    const near = [], exact = [];
    for (const c of all) {
      const cv = plain(c.vendor), t = words(c.title), cc = colorsOf(c.color);
      if (vendor && cv && !cv.includes(vendor) && !vendor.includes(cv)) continue;
      const sameType = plain(c.material) === type, family = plain(c.material).replace("+", "") === type.replace("+", "");
      if (!family && !t.includes(type)) continue;
      const sameColor = colors.size > 0 && colors.size === cc.size && [...colors].every((x) => cc.has(x));
      const clash = colors.size > 0 && cc.size > 0 && ![...colors].some((x) => cc.has(x));
      if (sameType && sameColor && t.includes("matt") === matt) exact.push(c.id);
      else if (!clash) near.push(c.id);
    }
    if (exact.length === 1) return { kind: "sicher", id: exact[0], near };
    return exact.length || near.length ? { kind: "fragen", id: "", near: [...exact, ...near] } : { kind: "neu", id: "", near: [] };
  }
  function suggest(p) {
    const name = [], color = [];
    for (const w of p.base.replace(/\s+\+/g, "+").split(/\s+/)) {
      const k = NAMES[plain(w)] ?? plain(w);
      if (COLOR_WORDS.has(k)) color.push(GERMAN[k] ?? k[0].toUpperCase() + k.slice(1)); else name.push(/^matte$/i.test(w) ? "Matt" : w);
    }
    const shade = String(list(p.data.default_filament_colour)[0] || "");
    return { name: name.join(" ").replace(/^Bambu (?!Lab)/i, "Bambu Lab "), color: color.join(" "), farbton: /^#[0-9a-f]{6}$/i.test(shade) ? shade : "", rolls: 1, place: "" };
  }
  const printerKey = (s) => words(s).filter((w) => !["bambu", "lab", "bbl"].includes(w)).join("");
  return { parse, system, factory, amsCards, amsSure, generic, shades, shadeOf, kindOf, values, match, suggest, typeOf, printerKey };
})();
