// Führt drei Stände zusammen: letzter gemeinsamer Stand, dieses Gerät, anderes Gerät.
(function (root) {
  "use strict";
  // Diese Einträge gelten nur für ein einzelnes Gerät.
  const DEVICE_ONLY = new Set(["filament-letzte-sicherung", "filament-projektentwurf"]);
  const isKey = (k) =>
    typeof k === "string" && !DEVICE_ONLY.has(k) && (k.startsWith("filament-") || k === "filament-trockenbox-rolls");

  const plain = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
  function same(a, b) {
    if (a === b) return true;
    if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => same(v, b[i]));
    if (plain(a) && plain(b)) {
      const ka = Object.keys(a), kb = Object.keys(b);
      return ka.length === kb.length && ka.every((k) => Object.hasOwn(b, k) && same(a[k], b[k]));
    }
    return false;
  }
  const idList = (v) =>
    Array.isArray(v) && v.every((x) => plain(x) && (typeof x.id === "string" || typeof x.id === "number")) &&
    new Set(v.map((x) => x.id)).size === v.length;

  // Projektfarben gehören zu einer Karte. Trocknungen haben keine Kennung, dort zählt der ganze Eintrag.
  const byId = (x) => x.id, byCard = (x) => x.cardId, whole = (x) => JSON.stringify(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1)));
  const keyed = (v, key) => v === undefined || (Array.isArray(v) && v.every((x) => plain(x) && typeof key(x) === "string") && new Set(v.map(key)).size === v.length);
  const FIELD_KEYS = { lines: byCard, drying: whole };

  // preferLocal: welcher Wert gilt, wenn beide Geräte genau dasselbe Feld geändert haben.
  function mergeValue(base, local, remote, ctx) {
    if (same(local, remote)) return remote;
    if (base !== undefined || ctx.known) {
      if (same(local, base)) return remote;
      if (same(remote, base)) return local;
    }
    if (local === undefined || remote === undefined) {
      // Eine Seite hat gelöscht, die andere geändert: die Änderung behalten.
      if (ctx.known) ctx.conflicts++;
      return local === undefined ? remote : local;
    }
    const own = FIELD_KEYS[ctx.field], key = own && [base, local, remote].every((v) => keyed(v, own)) ? own : idList(local) && idList(remote) && (base === undefined || idList(base)) ? byId : null;
    if (key) {
      const get = (list, id) => (list || []).find((x) => key(x) === id);
      const out = [];
      for (const id of new Set([...remote, ...local].map(key))) {
        const v = mergeValue(get(base, id), get(local, id), get(remote, id), ctx);
        if (v !== undefined) out.push(v);
      }
      if (key === whole) out.sort((a, b) => String(a.date).localeCompare(String(b.date)));
      return out;
    }
    if (plain(local) && plain(remote) && (base === undefined || plain(base))) {
      const out = {}, unit = ctx.rolls && PLACE.some((k) => k in local || k in remote);
      if (unit) Object.assign(out, mergePlace(base && spot(base), spot(local), spot(remote), ctx));
      for (const k of new Set([...Object.keys(remote), ...Object.keys(local)])) {
        if (unit && PLACE.includes(k)) continue;
        ctx.field = k;
        const v = mergeValue(base?.[k], local[k], remote[k], ctx);
        if (v !== undefined) out[k] = v;
      }
      return out;
    }
    if (typeof local === "string" && typeof remote === "string") {
      const l = parse(local), r = parse(remote), b = typeof base === "string" ? parse(base) : undefined;
      if (l && r) {
        const v = mergeValue(b, l, r, ctx);
        return same(v, r) ? remote : same(v, l) ? local : JSON.stringify(v);
      }
    }
    ctx.conflicts++;
    return ctx.preferLocal ? local : remote;
  }
  // Lagerort, Platznummer, Reservierung und Projekt gehören zusammen. Es gilt immer der ganze Satz von einem Gerät.
  const PLACE = ["locationId", "fach", "heim", "heimfach", "projekt"];
  const spot = (r) => Object.fromEntries(PLACE.filter((k) => r[k] !== undefined).map((k) => [k, r[k]]));
  function mergePlace(base, local, remote, ctx) {
    if (same(local, remote)) return remote;
    if (base !== undefined && same(local, base)) return remote;
    if (base !== undefined && same(remote, base)) return local;
    ctx.conflicts++;
    return ctx.preferLocal ? local : remote;
  }
  function parse(s) {
    try {
      const v = JSON.parse(s);
      return v !== null && typeof v === "object" ? v : undefined;
    } catch {
      return undefined;
    }
  }

  const ROLLS = "filament-trockenbox-rolls", STOCK = "filament-bestand:", PLACES = "filament-lagerorte";
  const listOf = (records, k) => { const v = parse(records[k] ?? ""); return idList(v) ? v : []; };
  const cardOf = (r) => r.sourceId || "eigene-rolle-" + r.id;
  const cardOfKey = (k) => k.startsWith("filament-x2d:") ? k.slice(13).replace(/:secondary$/, "") : k.startsWith("filament-druckprofil:") ? k.split(":").slice(3).join(":") : "";
  // Nach dem Zusammenführen muss der Bestand in sich stimmen. Jede Korrektur zählt als Widerspruch und wird gemeldet.
  function repair(records, sources, ctx) {
    // Gelöscht auf einem Gerät, weiterbenutzt auf dem anderen: Filament oder Lagerort bleibt erhalten.
    const bring = (key, id, needed) => {
      const list = listOf(records, key), found = [];
      for (const want of needed) {
        if (list.some((x) => id(x) === want) || found.some((x) => id(x) === want)) continue;
        const old = sources.flatMap((s) => listOf(s, key)).find((x) => id(x) === want);
        if (old) found.push(old);
      }
      if (found.length) { records[key] = JSON.stringify([...list, ...found]); ctx.conflicts += found.length; }
    };
    const stocks = Object.keys(records).filter((k) => k.startsWith(STOCK)), used = new Set(stocks.filter((k) => listOf(records, k).length).map((k) => k.slice(STOCK.length)));
    for (const c of new Set(Object.keys(records).map(cardOfKey).filter(Boolean))) {
      if (used.has(c) || !sources.some((s) => STOCK + c in s)) continue;
      used.add(c);
      if (!(STOCK + c in records)) { records[STOCK + c] = "[]"; ctx.conflicts++; }
    }
    // Auch eine begonnene Kalibrierung hält ihr Filament fest.
    for (const k of Object.keys(records)) if (k.startsWith("filament-kalibrierung:")) used.add(k.slice(22));
    bring(ROLLS, cardOf, used);
    const rolls = (r) => Object.keys(r).filter((k) => k.startsWith(STOCK)).flatMap((k) => listOf(r, k).filter((x) => !x.archived).map((roll) => ({ k, id: roll.id, key: k + "|" + roll.id, roll })));
    const all = rolls(records);
    bring(PLACES, (p) => p.id, new Set(all.flatMap((x) => [x.roll.locationId, x.roll.heim]).filter((x) => typeof x === "string" && x)));
    // Beide Geräte haben dieselbe neue Rolle aus dem AMS aufgenommen. Die aus dem Cloudstand bleibt, die andere war nur doppelt.
    const [here, there, past] = sources.map((r) => new Map(rolls(r).map((x) => [x.key, x]))), cloudChips = new Map([...there.values()].filter((x) => x.roll.chip).map((x) => [x.roll.chip, x]));
    for (const x of all.filter((x) => x.roll.chip && here.has(x.key) && !there.has(x.key) && !past.has(x.key))) {
      const twin = cloudChips.get(x.roll.chip); if (!twin || !listOf(records, twin.k).some((r) => r.id === twin.id && !r.archived)) continue;
      const left = listOf(records, x.k).filter((r) => r.id !== x.id), id = x.k.slice(STOCK.length), own = (r) => listOf(r, ROLLS).some((c) => cardOf(c) === id);
      // Das eigens dafür angelegte Filament geht mit, wenn sonst nichts darauf verweist.
      const only = !left.length && !own(sources[1]) && !own(sources[2]) && !Object.entries(records).some(([k, v]) => k !== x.k && k !== ROLLS && (k.includes(id) || v.includes(id)));
      if (only) { delete records[x.k]; records[ROLLS] = JSON.stringify(listOf(records, ROLLS).filter((c) => cardOf(c) !== id)); } else records[x.k] = JSON.stringify(left);
      all.splice(all.findIndex((y) => y.key === x.key), 1);
    }
    // Zwei Rollen auf demselben Platz: Die Rolle, die im Cloudstand schon dort war, behält ihn. Die andere bleibt ohne Nummer.
    // Eine Rolle im Drucker oder Projekt hält zwei Plätze: den dort und den reservierten.
    const claims = (x) => [[x.roll.locationId, x.roll.fach, ["fach"]], [x.roll.heim, x.roll.heimfach, ["heim", "heimfach"]]].filter(([p, n]) => p && n).map(([p, n, fields]) => ({ ...x, s: p + "|" + n, fields }));
    const [mine, cloud] = sources.slice(0, 2).map((r) => new Set(rolls(r).flatMap(claims).map((x) => x.key + "|" + x.s))), at = new Map(), lost = [];
    for (const x of all.flatMap(claims)) {
      const y = at.get(x.s);
      if (!y) { at.set(x.s, x); continue; }
      if (y.key === x.key || [mine, cloud].some((m) => m.has(x.key + "|" + x.s) && m.has(y.key + "|" + x.s))) continue; // stand schon vorher so da
      const wins = cloud.has(x.key + "|" + x.s);
      if (wins) at.set(x.s, x);
      lost.push(wins ? y : x);
    }
    for (const { k, id, fields } of lost) {
      records[k] = JSON.stringify(listOf(records, k).map((r) => (r.id === id ? Object.fromEntries(Object.entries(r).filter(([f]) => !fields.includes(f))) : r)));
      ctx.conflicts++;
    }
  }

  // base === null: Gerät war noch nie verbunden. Dann gewinnt bei Widerspruch der Cloudstand.
  function mergeRecords(base, local, remote) {
    const ctx = { conflicts: 0, preferLocal: base !== null, known: base !== null };
    const records = {};
    for (const k of new Set([...Object.keys(remote), ...Object.keys(local)])) {
      ctx.rolls = k.startsWith(STOCK); ctx.field = "";
      const v = mergeValue(base?.[k], local[k], remote[k], ctx);
      if (v !== undefined) records[k] = v;
    }
    repair(records, [local, remote, base ?? {}], ctx);
    return { records, conflicts: ctx.conflicts };
  }
  const recordsValid = (r) => plain(r) && Object.entries(r).every(([k, v]) => isKey(k) && typeof v === "string");

  root.FilamentMerge = { isKey, same, mergeRecords, recordsValid };
  if (typeof module !== "undefined") module.exports = root.FilamentMerge;
})(typeof window === "undefined" ? globalThis : window);
