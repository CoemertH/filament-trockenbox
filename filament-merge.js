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
    if (idList(local) && idList(remote) && (base === undefined || idList(base))) {
      const get = (list, id) => (list || []).find((x) => x.id === id);
      const out = [];
      for (const id of new Set([...remote, ...local].map((x) => x.id))) {
        const v = mergeValue(get(base, id), get(local, id), get(remote, id), ctx);
        if (v !== undefined) out.push(v);
      }
      return out;
    }
    if (plain(local) && plain(remote) && (base === undefined || plain(base))) {
      const out = {};
      for (const k of new Set([...Object.keys(remote), ...Object.keys(local)])) {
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
  function parse(s) {
    try {
      const v = JSON.parse(s);
      return v !== null && typeof v === "object" ? v : undefined;
    } catch {
      return undefined;
    }
  }

  // base === null: Gerät war noch nie verbunden. Dann gewinnt bei Widerspruch der Cloudstand.
  function mergeRecords(base, local, remote) {
    const ctx = { conflicts: 0, preferLocal: base !== null, known: base !== null };
    const records = {};
    for (const k of new Set([...Object.keys(remote), ...Object.keys(local)])) {
      const v = mergeValue(base?.[k], local[k], remote[k], ctx);
      if (v !== undefined) records[k] = v;
    }
    return { records, conflicts: ctx.conflicts };
  }
  const recordsValid = (r) => plain(r) && Object.entries(r).every(([k, v]) => isKey(k) && typeof v === "string");

  root.FilamentMerge = { isKey, same, mergeRecords, recordsValid };
  if (typeof module !== "undefined") module.exports = root.FilamentMerge;
})(typeof window === "undefined" ? globalThis : window);
