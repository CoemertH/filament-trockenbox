// Die Fläche im Bestand: Kästchen frei ablegen, einrasten, an der Ecke in der Größe ziehen, Rollen stapeln.
// Kennt nur Kästchen und Plätze. Was darin liegt und was ein Klick bewirkt, sagt app.js.
window.Flaeche = ({ h, key, narrow }) => {
  // Ein Feld ist so breit wie ein Platz. Kopf und Rand stehen in rem, damit alles mit der Schrift wächst.
  const CELL = 5.6, GAP = 0.55, HEAD = 2.5, UNIT = 6.4, HOLD_FROM = 4;
  const range = (a, b) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);
  const slotsOf = (b) => b.units.flatMap((u) => u.items);
  // Reihen, in die die AMS passen. c: Plätze nebeneinander je AMS.
  function pack(units, cols, c) {
    const rows = [[]]; let x = 0;
    for (const u of units) { const q = Math.min(c, u.items.length); if (x + q > cols && x) { rows.push([]); x = 0; } rows.at(-1).push([u, q]); x += q; }
    return rows;
  }
  const room = (h1) => h1 * CELL - GAP - HEAD;
  const unitHeight = (n) => { let h1 = 2; while (room(h1) + 0.01 < n * UNIT) h1++; return h1; };
  /* Wie sieht ein Kästchen mit w mal h Feldern aus? Ergebnis null heißt: Diese Größe hätte leere Quadrate und gibt es nicht. */
  function plan(b, w, h1, N) {
    const all = slotsOf(b), side = !!b.hold && (w >= HOLD_FROM || !all.length), cols = w - (side && all.length ? 1 : 0), rows = h1 - 1;
    if (!all.length) return w === 2 && h1 === 2 ? { side, cols, rows: 1, list: [], all: true } : null;
    if (b.grouped) {
      const c = Math.min(4, cols), parts = pack(b.units, cols, c), full = parts.flat().every(([u, q]) => q === u.items.length);
      const exact = cols <= 4 ? cols <= Math.max(...b.units.map((u) => u.items.length), 2) : full && parts.every((r) => r.reduce((n, [, q]) => n + q, 0) === cols);
      if (exact && h1 === unitHeight(parts.length) && (side || !b.hold || !full)) return { side, cols, parts, all: full && (side || !b.hold) };
      if (cols > 4) return null;
    }
    const list = side || !b.hold ? all : [...all, b.hold], cap = cols * rows;
    if (cap <= list.length) return { side, cols, rows, list, all: cap === list.length };
    // Geht es nirgends ohne Lücke auf, verteilt sich die letzte Reihe auf die ganze Breite.
    const n = all.length, even = range(2, N - (b.hold ? 1 : 0)).some((k) => n % k === 0 && (k >= 4 || n / k <= 2));
    if ((w === 2 && h1 === 2) || (!b.grouped && !even && cols * (rows - 1) < list.length && cols >= Math.min(4, N - 1))) return { side, cols, rows, list, all: true };
    return null;
  }
  function sizes(b, N) {
    if (b.cache?.N === N) return b.cache.list;
    const out = [], n = slotsOf(b).length + 1;
    for (const w of range(2, Math.min(N, Math.max(2, n)))) for (const h1 of range(2, Math.min(40, n + 2))) { const p = plan(b, w, h1, N); if (p) out.push({ w, h: h1, all: p.all }); }
    b.cache = { N, list: out }; return out;
  }
  const inside = (b, w, h1, N) => sizes(b, N).filter((s) => s.w <= w && s.h <= h1).sort((a, c) => c.w * c.h - a.w * a.h || c.w - a.w)[0] ?? { w: 2, h: 2 };
  // Von allein zeigt ein Kästchen alles, so breit und flach wie möglich.
  const first = (b, N) => { const l = sizes(b, N), full = l.filter((s) => s.all && s.w <= 15); return (full.length ? full.sort((a, c) => a.h - c.h || a.w - c.w) : [...l].filter((s) => s.h <= 4).sort((a, c) => c.w * c.h - a.w * a.h))[0] ?? { w: 2, h: 2 }; };

  /* ---------- Anordnung merken, je Gerät und je Fensterbreite ---------- */
  const load = () => { try { const v = JSON.parse(localStorage.getItem(key)); return v && typeof v === "object" ? v : {}; } catch { return {}; } };
  function stored(N) {
    const all = load(), have = Object.keys(all).map(Number).filter((n) => n > 1), best = all[N] ? N : have.filter((n) => n > N).sort((a, b) => a - b)[0] ?? have.sort((a, b) => b - a)[0];
    return (best && all[best]) || {};
  }

  /* ---------- Stapel ---------- */
  const shake = (e) => { e.classList.remove("nein"); void e.offsetWidth; e.classList.add("nein"); setTimeout(() => e.classList.remove("nein"), 420); };
  function pile(root, b, list) {
    const rolls = list.filter((t) => t.x), open = () => fan(root, b, list, el), low = rolls.some((t) => t.low), ask = list.some((t) => t.ask);
    let el;
    if (rolls.length < 2) { const t = rolls[0] ?? list[0]; el = t.node(); el.classList.add("mehr"); const u = b.grouped && b.units.length > 1 && b.units.find((q) => q.items.includes(t)); if (u && t.label && !b.el.querySelector(".einheiten")) el.querySelector("b").textContent = u.name + " · " + t.label; el.append(h("span", { class: "mehr-pfeil", "aria-hidden": "true" }, "›")); }
    else {
      const top = rolls.slice(0, 4), same = b.units.some((u) => list.every((t) => u.items.includes(t)));
      el = h("div", { class: "slot stapel" }, h("b", {}, same && list[0].label ? list[0].label + "–" + String(list.at(-1).label).replace(/^.*?(\d+)$/, "$1") : "+" + list.length),
        h("span", { class: "turm", style: "--z:" + (top.length - 1) }, top.map((t, i) => { const s = t.spool(); s.style.setProperty("--i", i); s.style.zIndex = 9 - i; return s; }), rolls.length > 4 && h("em", {}, String(rolls.length)), low && h("i", { class: "knapp", title: "Fast leer" })),
        h("strong", {}, rolls.length + " Rollen"), ask ? h("span", { class: "frage", "aria-hidden": "true" }, "?") : "");
    }
    el.setAttribute("role", "button"); el.tabIndex = 0; el.setAttribute("aria-expanded", "false"); el.setAttribute("aria-label", rolls.length < 2 ? "Weitere Plätze zeigen" : "Stapel mit " + rolls.length + " Rollen" + (low ? ", eine ist fast leer" : ""));
    el.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); open(); });
    el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
    return el;
  }
  function closeFan(root) { const f = root.querySelector(".faecher"); if (!f) return; f.remove(); root.querySelector("[aria-expanded=true]")?.setAttribute("aria-expanded", "false"); }
  function fan(root, b, list, at) {
    const again = at.getAttribute("aria-expanded") === "true"; closeFan(root); if (again) return;
    const parts = b.grouped ? b.units.map((u) => [u.name, u.items.filter((t) => list.includes(t))]).filter(([, l]) => l.length) : [["", list.filter((t) => t !== b.hold)]];
    const extra = b.hold && (b.pocket ? list.includes(b.hold) : !plan(b, b.w, b.h, b.N)?.side); // Der Halter steht sonst schon daneben.
    const f = h("div", { class: "faecher", "data-place": b.id }, parts.map(([name, l]) => l.length > 0 && [name && h("p", {}, name), h("div", { class: "faecher-reihe" }, l.map((t, i) => { const n = t.node(); n.style.setProperty("--n", i); return n; }))]), extra && [h("p", {}, "Spulenhalter"), h("div", { class: "faecher-reihe" }, b.hold.node())]);
    root.append(f); at.setAttribute("aria-expanded", "true");
    const o = root.getBoundingClientRect(), c = at.getBoundingClientRect();
    f.style.left = Math.max(0, Math.min(c.left - o.left, o.width - f.offsetWidth)) + "px"; f.style.top = c.bottom - o.top + 6 + "px";
    const over = f.getBoundingClientRect().bottom - innerHeight; if (over > 0) scrollBy({ top: Math.min(over + 12, c.top - 80), behavior: "smooth" });
  }
  document.addEventListener("pointerdown", (e) => { if (!e.target.closest(".faecher,.stapel,.mehr,.menu,dialog")) document.querySelectorAll(".flaeche,.tasche").forEach(closeFan); }, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") document.querySelectorAll(".flaeche,.tasche").forEach(closeFan); });

  /* ---------- Zeichnen ---------- */
  function cells(root, b, list, cap) { return list.length <= cap ? list.map((t) => t.node()) : [...list.slice(0, cap - 1).map((t) => t.node()), pile(root, b, list.slice(cap - 1))]; }
  function draw(root, b) {
    if (b.fill) { b.el.querySelector(".innen")?.remove(); b.el.querySelector(".place-head").after(h("div", { class: "innen werk" }, b.fill())); b.el.classList.toggle("eng", b.w < 4); return; }
    const p = plan(b, b.w, b.h, b.N) ?? plan(b, 2, 2, b.N), body = h("div", { class: "innen" });
    if (p.parts) body.append(h("div", { class: "einheiten" }, p.parts.map((r) => h("div", { class: "einheiten-reihe" }, r.map(([u, q]) => h("div", { class: "einheit", style: "flex:" + q + " 1 0" }, h("button", { type: "button", class: "einheit-name", "aria-haspopup": "menu", title: u.name, onclick: (e) => u.menu(e.currentTarget) }, u.name), h("div", { class: "faecher-zeile" }, cells(root, b, u.items, q))))))));
    else if (p.list.length) { const l = cells(root, b, p.list, p.cols * p.rows), rows = []; while (l.length) rows.push(l.splice(0, p.cols)); body.append(h("div", { class: "reihen" }, rows.map((r) => h("div", { class: "faecher-zeile" }, r)))); }
    if (p.side) body.append(h("div", { class: "halter-teil", style: p.list?.length || p.parts ? "flex:0 0 " + 100 / b.w + "%" : "" }, b.hold.node()));
    b.el.querySelector(".innen")?.remove(); b.el.querySelector(".place-head").after(body);
    b.el.classList.toggle("eng", b.w < 4);
  }

  /* boxes: { id, name, head, over, units: [{ name, items, menu }], grouped, hold }. item: { label, x, low, ask, node(), spool() }
     fixed: Alles bleibt an seinem Platz, fill zeichnet dann den Inhalt („Lagerorte verwalten“). */
  function surface(boxes, fixed = false) {
    const root = h("div", { class: "shelves flaeche" }), frame = h("div", { class: "ziel", hidden: true }); root.append(frame);
    let N = 0, X = 0, G = 0, gap = 0, busy = null;
    const hit = (b, x, y, w, h1) => boxes.some((q) => q !== b && x < q.x + q.w && q.x < x + w && y < q.y + q.h && q.y < y + h1);
    // Während des Ziehens wird die Fläche nie kleiner und wächst nur, wenn ein Kästchen wirklich tiefer reicht. Sonst springt „Ohne Lagerplatz“ darunter.
    const put = (low = 0) => { let m = Math.max(2, low, busy?.rows ?? 0); for (const b of boxes) { if (busy?.b !== b || busy.size) Object.assign(b.el.style, { left: b.x * X + "px", top: b.y * G + "px" }); Object.assign(b.el.style, { width: b.w * X - gap + "px", height: b.h * G - gap + "px" }); m = Math.max(m, b.y + b.h); } root.style.height = m * G + "px"; };
    const rowsNow = () => Math.max(2, ...boxes.map((b) => b.y + b.h));
    const keep = () => { const all = load(); all[N] = { ...all[N], ...Object.fromEntries(boxes.map((b) => [b.id, { x: b.x, y: b.y, w: b.w, h: b.h, ww: b.ww, wh: b.wh }])) }; try { localStorage.setItem(key, JSON.stringify(all)); } catch { /* gilt dann nur bis zum Neuladen */ } };
    function lay() {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), W = root.clientWidth; if (!W) return;
      gap = GAP * rem; G = CELL * rem; N = Math.max(2, Math.floor((W + gap) / G)); X = (W + gap) / N; root.style.setProperty("--x", X + "px"); root.style.setProperty("--g", G + "px"); root.style.setProperty("--l", gap + "px");
      const was = stored(N), same = !!load()[N], done = [], free = (x, y, s) => !done.some((q) => x < q.x + q.w && q.x < x + s.w && y < q.y + q.h && q.y < y + s.h);
      const old = boxes.filter((b) => was[b.id]).sort((a, b) => was[a.id].y - was[b.id].y || was[a.id].x - was[b.id].x), fresh = boxes.filter((b) => !was[b.id]);
      for (const b of old) { const s = was[b.id], f = inside(b, Math.min(s.w, N), s.h, N); let x = Math.max(0, Math.min(s.x, N - f.w)), y = same ? s.y : 0; while (!free(x, y, f)) y++; Object.assign(b, { x, y, w: f.w, h: f.h, ww: s.ww ?? s.w, wh: s.wh ?? s.h, N }); done.push(b); }
      for (const b of fresh) { const f = first(b, N); let x = 0, y = 0; while (!free(x, y, f)) { x++; if (x + f.w > N) { x = 0; y++; } } Object.assign(b, { x, y, w: f.w, h: f.h, ww: f.w, wh: f.h, N }); done.push(b); }
      closeFan(root); root.classList.add("still"); boxes.forEach((b) => draw(root, b)); put(); void root.offsetWidth; requestAnimationFrame(() => root.classList.remove("still"));
    }
    // Die Stelle, an der ein Kästchen einrastet. Es wird schmaler, wenn es sonst nicht passt, und schiebt nie ein anderes weg.
    function landing(b, px, py) {
      const cx = Math.max(0, Math.min(N - 2, Math.round(px / X))), cy = Math.max(0, Math.round(py / G)), want = inside(b, Math.min(b.ww, N), b.wh, N), far = (x, y) => Math.hypot(x * X - px, y * G - py), near = [];
      for (const dx of [0, -1, 1]) for (const dy of [0, -1, 1]) near.push([cx + dx, cy + dy]);
      const edge = Math.max(0, Math.min(cx, N - want.w)); if (cx + want.w - N <= 1) near.unshift([edge, cy]);
      const good = near.filter(([x, y]) => x >= 0 && y >= 0 && x + want.w <= N && !hit(b, x, y, want.w, want.h)).sort((p, q) => far(...p) - far(...q))[0];
      if (good) return { x: good[0], y: good[1], w: want.w, h: want.h, ok: true };
      const list = sizes(b, N).filter((s) => s.w <= want.w && s.h <= want.h).sort((p, q) => (q.h === want.h) - (p.h === want.h) || q.w * q.h - p.w * p.h || q.w - p.w);
      for (const s of [...list, { w: 2, h: 2 }]) if (cx + s.w <= N && !hit(b, cx, cy, s.w, s.h)) return { x: cx, y: cy, w: s.w, h: s.h, ok: true };
      return { x: Math.min(cx, N - 2), y: cy, w: Math.min(b.w, N - Math.min(cx, N - 2)), h: b.h, ok: false };
    }
    const show = (t) => { frame.hidden = false; frame.className = "ziel" + (t.ok ? "" : " rot"); Object.assign(frame.style, { left: t.x * X + "px", top: t.y * G + "px", width: t.w * X - gap + "px", height: t.h * G - gap + "px" }); };
    const end = () => { frame.hidden = true; root.classList.remove("raster"); busy = null; };
    const resize = (b, s) => { if (b.w === s.w && b.h === s.h) return; Object.assign(b, { w: s.w, h: s.h, ww: s.w, wh: s.h }); draw(root, b); };
    function everything(b) {
      const l = sizes(b, N).filter((s) => s.all && b.x + s.w <= N && !hit(b, b.x, b.y, s.w, s.h)).sort((p, q) => p.h - q.h || p.w - q.w)[0];
      if (!l) { shake(b.el); return false; }
      resize(b, l); put(); keep(); return true;
    }
    const edge = (y) => { const step = y < 90 ? -10 : y > innerHeight - 50 ? 10 : 0; if (step) scrollBy(0, step); };
    for (const b of boxes) {
      const corner = !fixed && h("div", { class: "ecke", title: "Größe ziehen. Doppelklick zeigt alles", "aria-hidden": "true" });
      b.el = h("div", { class: "list place" + (b.over ? " place-over" : "") + (b.cls ? " " + b.cls : ""), "data-place": b.id }, h("div", { class: "row place-head" }, b.head), corner); b.all = () => everything(b); root.append(b.el); if (fixed) continue;
      const grip = b.el.firstChild; let off = null, target = null, quiet = false;
      grip.addEventListener("pointerdown", (e) => { if (e.button || busy || e.target.closest(".dots,.ams-sync,input")) return; const o = root.getBoundingClientRect(); off = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: e.clientX - o.left - b.x * X, dy: e.clientY - o.top - b.y * G }; });
      grip.addEventListener("pointermove", (e) => {
        if (!off || e.pointerId !== off.id) return;
        if (!busy) { if (Math.hypot(e.clientX - off.x, e.clientY - off.y) < 6) return; busy = { b, rows: rowsNow() }; closeFan(root); grip.setPointerCapture(e.pointerId); b.el.classList.add("getragen"); root.classList.add("raster"); }
        edge(e.clientY); const o = root.getBoundingClientRect(), x = e.clientX - o.left - off.dx, y = e.clientY - o.top - off.dy;
        b.el.style.left = x + "px"; b.el.style.top = y + "px"; target = landing(b, x, y); show(target); put(target.y + target.h);
      });
      const drop = (ok) => {
        if (!off) return; const moved = busy?.b === b; off = null; if (!moved) return;
        quiet = true; setTimeout(() => { quiet = false; }, 60); b.el.classList.remove("getragen"); end();
        if (ok && target?.ok) { const again = target.w !== b.w || target.h !== b.h; Object.assign(b, { x: target.x, y: target.y, w: target.w, h: target.h }); if (again) draw(root, b); put(); keep(); } else { put(); shake(b.el); }
        target = null;
      };
      grip.addEventListener("pointerup", () => drop(true)); grip.addEventListener("pointercancel", () => drop(false));
      addEventListener("keydown", function esc(e) { if (!root.isConnected) return removeEventListener("keydown", esc); if (e.key === "Escape" && busy?.b === b && !busy.size) drop(false); });
      grip.addEventListener("click", (e) => { if (quiet) { e.preventDefault(); e.stopPropagation(); } }, true);
      let from = null;
      corner.addEventListener("pointerdown", (e) => { if (e.button || busy) return; e.preventDefault(); closeFan(root); corner.setPointerCapture(e.pointerId); from = { x: e.clientX, y: e.clientY, w: b.w, h: b.h }; busy = { b, size: true, rows: rowsNow() }; root.classList.add("raster"); });
      corner.addEventListener("pointermove", (e) => {
        if (!from) return; edge(e.clientY);
        const w = from.w + (e.clientX - from.x) / X, h1 = from.h + (e.clientY - from.y) / G, way = (s) => Math.hypot(s.w - w, s.h - h1);
        const near = sizes(b, N).filter((s) => b.x + s.w <= N).sort((p, q) => way(p) - way(q)), best = near[0]; if (!best) return;
        const blocked = hit(b, b.x, b.y, best.w, best.h), s = blocked ? near.find((t) => !hit(b, b.x, b.y, t.w, t.h)) : best;
        b.el.classList.toggle("rot", blocked); if (s) { resize(b, s); put(); }
      });
      const stop = () => { if (!from) return; from = null; b.el.classList.remove("rot"); end(); put(); keep(); };
      corner.addEventListener("pointerup", stop); corner.addEventListener("pointercancel", stop); corner.addEventListener("dblclick", () => everything(b));
    }
    let width = 0; new ResizeObserver(() => { const w = root.clientWidth; if (!w || Math.abs(w - width) < 1 || busy) return; width = w; if (w < 460) return narrow(); lay(); }).observe(root);
    root.start = () => { width = root.clientWidth; lay(); };
    return root;
  }

  /* ---------- Am iPhone: vier Felder breit. Kästen rücken nach oben auf, Reihen zeigen nur Rollen und klappen auf ---------- */
  const SMALL = key + "-schmal", OPEN = key + "-reihen";
  const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v && typeof v === "object" ? v : d; } catch { return d; } }, keepAs = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* gilt dann bis zum Neuladen */ } };
  let greeted = false, greeting = 0; // Beim Öffnen der App stehen die Namen kurz da.
  // Name, Sorte und Menge kommen zusammen in ein Feld, das sich auf- und zuklappt.
  function folded(node) { const l = [...node.children].filter((e) => e.matches("strong,small,.amount")); if (l.length) { const t = h("span", { class: "text" }); l[0].before(t); t.append(...l); } return node; }
  function lines(id, nodes, w) {
    const mine = new Set(read(OPEN, [])), out = [];
    for (let i = 0; nodes.length; i++) { const k = id + "|" + i; out.push(h("div", { class: "rw" + (mine.has(k) || greeting ? " auf" : ""), "data-row": k, style: "--n:" + w }, nodes.splice(0, w).map(folded))); }
    return out;
  }
  // Antippen klappt die ganze Reihe auf oder zu. Erst der Text öffnet die Rolle.
  function tapping(root) {
    root.addEventListener("click", (e) => {
      const r = e.target.closest(".rw"); if (!r || r.closest(".marking") || e.detail === 0 || e.target.closest(".text,.frage,.stapel,.mehr")) return;
      e.preventDefault(); e.stopPropagation(); const mine = new Set(read(OPEN, [])), k = r.dataset.row, on = greeting ? true : !r.classList.contains("auf");
      r.classList.toggle("auf", on); on ? mine.add(k) : mine.delete(k); keepAs(OPEN, [...mine]); calm();
    }, true);
  }
  function calm() { if (!greeting) return; clearTimeout(greeting); greeting = 0; const mine = new Set(read(OPEN, [])); document.querySelectorAll(".rw.auf").forEach((r) => { if (!mine.has(r.dataset.row)) r.classList.remove("auf"); }); }
  function greet() { if (greeted) return; greeted = true; if (matchMedia("(prefers-reduced-motion:reduce)").matches) return; greeting = setTimeout(calm, 1700); addEventListener("pointerup", () => setTimeout(calm, 30), { once: true }); addEventListener("scroll", calm, { once: true }); }

  function pocket(boxes, fixed = false) {
    const root = h("div", { class: "shelves tasche" }), frame = h("div", { class: "ziel", hidden: true }), S = 9; root.append(frame); tapping(root);
    let N = 4, X = 0, list = [], held = null, quiet = false, width = 0;
    const count = (b) => slotsOf(b).length + (b.hold ? 1 : 0);
    // Alles rückt nach oben auf. Liefert je Kasten die Höhe, in der er liegt.
    function stack(order) { const col = Array(N).fill(0), at = new Map(); for (const b of order) { const y = Math.max(...col.slice(b.x, b.x + b.w)); at.set(b, y); col.fill(y + b.el.offsetHeight + S, b.x, b.x + b.w); } at.end = Math.max(...col); return at; }
    function put() { const at = stack(list); for (const b of list) { if (b !== held?.b || held.size) Object.assign(b.el.style, { left: b.x * X + "px", top: at.get(b) + "px" }); } root.style.height = Math.max(at.end - S, held?.tief ?? 0) + "px"; return at; }
    const keep = () => { if (fixed) return; const all = read(SMALL, {}); all[N] = { ...all[N], ...Object.fromEntries(list.map((b, o) => [b.id, { x: b.x, w: b.w, r: b.r || undefined, o }])) }; keepAs(SMALL, all); };
    function fillBox(b) {
      b.pocket = true; b.el.style.width = b.w * X - S + "px"; b.el.querySelector(".innen")?.remove(); if (b.shut) return;
      let body;
      if (b.fill) body = h("div", { class: "innen werk" }, b.fill());
      else if (b.grouped) { let n = 0; body = h("div", { class: "innen" }, [...b.units, ...(b.hold ? [{ items: [b.hold] }] : [])].filter((u) => u.items.length).map((u) => [u.name && h("button", { type: "button", class: "einheit-name", "aria-haspopup": "menu", onclick: (e) => u.menu(e.currentTarget) }, u.name), lines(b.id + "|" + n++, u.items.map((t) => t.node()), b.w)])); }
      else { const l = [...slotsOf(b), ...(b.hold ? [b.hold] : [])]; body = h("div", { class: "innen" }, lines(b.id, cells(root, b, l, b.r ? b.r * b.w : l.length), b.w)); }
      b.el.querySelector(".place-head").after(body);
    }
    // So schmal wie der Name, aufgerundet auf ganze Felder.
    const least = (b) => { const n = b.el.querySelector(".place-head"), was = n.style.width; n.style.width = "max-content"; const w = n.offsetWidth; n.style.width = was; return Math.max(1, Math.min(N, Math.ceil((w + S) / X))); };
    function lay() {
      width = root.clientWidth; if (!width) return; N = width < 540 ? 4 : Math.floor((width + S) / 96); X = (width + S) / N; root.style.setProperty("--x", X + "px");
      const all = read(SMALL, {}), mem = all[N] ?? {}; closeFan(root);
      for (const b of boxes) { const s = mem[b.id], n = count(b); b.min = least(b); b.w = Math.max(b.min, Math.min(N, s?.w ?? (n <= 4 ? 2 : 4))); b.r = s?.r; b.o = s?.o ?? 1e6; b.x = s ? Math.max(0, Math.min(s.x, N - b.w)) : null; fillBox(b); }
      list = []; for (const b of [...boxes].sort((p, q) => p.o - q.o)) { if (b.x === null) { const col = Array(N).fill(0), at = list.length ? stack(list) : new Map(); for (const q of list) col.fill(at.get(q) + q.el.offsetHeight + S, q.x, q.x + q.w); let best = Infinity; for (let x = 0; x + b.w <= N; x++) { const y = Math.max(...col.slice(x, x + b.w)); if (y < best) { best = y; b.x = x; } } } list.push(b); }
      put();
    }
    const watch = new ResizeObserver(() => { if (root.isConnected && Math.abs(root.clientWidth - width) >= 1 && !held) lay(); else if (width) put(); });
    for (const b of boxes) {
      const corner = !fixed && !b.fill && h("div", { class: "ecke", "aria-hidden": "true" });
      b.el = h("div", { class: "list place" + (b.over ? " place-over" : "") + (b.shut ? " place-shut" : "") + (b.cls ? " " + b.cls : ""), "data-place": b.id }, h("div", { class: "row place-head" }, b.head), h("div", { class: "move-bar", hidden: true }), corner);
      root.append(b.el); watch.observe(b.el); b.all = () => { b.r = undefined; fillBox(b); put(); keep(); }; if (fixed) continue;
      /* Verschieben: Namen kurz halten, sonst rollt die Seite. Hier machen die anderen Platz. */
      const grip = b.el.firstChild;
      const lift = () => { if (!held) return; const o = root.getBoundingClientRect(), c = b.el.getBoundingClientRect(); calm(); closeFan(root); held.on = true; held.tief = root.offsetHeight; held.dx = held.x - c.left; held.dy = held.y - c.top; held.left = c.left - o.left; b.el.classList.add("getragen"); root.classList.add("raster"); frame.hidden = false; aim(held.x, held.y); };
      const aim = (px, py) => {
        const o = root.getBoundingClientRect(), left = px - held.dx - o.left, top = py - held.dy - o.top, was = list.indexOf(b), rest = list.filter((q) => q !== b), x0 = b.x;
        b.x = Math.max(0, Math.min(N - b.w, Math.round(left / X))); let best = null;
        for (let i = 0; i <= rest.length; i++) { const l = [...rest.slice(0, i), b, ...rest.slice(i)], far = Math.abs(stack(l).get(b) - top) + (i === was && b.x === x0 ? -0.5 : 0); if (!best || far < best.far) best = { far, l }; }
        list = best.l; const at = put(); Object.assign(b.el.style, { left: left + "px", top: top + "px" });
        Object.assign(frame.style, { left: b.x * X + "px", top: at.get(b) + "px", width: b.w * X - S + "px", height: b.el.offsetHeight + "px" });
      };
      const drop = () => { if (!held || held.b !== b || held.size) return; const { on, timer } = held; clearTimeout(timer); held = null; if (!on) return; quiet = true; setTimeout(() => { quiet = false; }, 80); b.el.classList.remove("getragen"); root.classList.remove("raster"); frame.hidden = true; put(); keep(); };
      grip.addEventListener("pointerdown", (e) => { if (e.button || held || e.target.closest(".dots,.ams-sync,input,.move-start") || b.el.classList.contains("marking")) return; const mouse = e.pointerType === "mouse"; held = { b, id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, mouse, timer: mouse ? 0 : setTimeout(lift, 300) }; });
      const move = (e) => {
        if (!root.isConnected) return removeEventListener("pointermove", move); if (!held || held.b !== b || held.size || e.pointerId !== held.id) return;
        held.x = e.clientX; held.y = e.clientY;
        if (!held.on) { if (Math.hypot(e.clientX - held.x0, e.clientY - held.y0) < 8) return; if (!held.mouse) { clearTimeout(held.timer); held = null; return; } lift(); }
        if (e.clientY < 130) scrollBy(0, -10); else if (e.clientY > innerHeight - 110) scrollBy(0, 10);
        aim(e.clientX, e.clientY);
      };
      addEventListener("pointermove", move); for (const n of ["pointerup", "pointercancel"]) addEventListener(n, function off(e) { if (!root.isConnected) return removeEventListener(n, off); if (held?.id === e.pointerId) drop(); });
      /* Größe: Breite in ganzen Feldern, Höhe in ganzen Reihen. */
      if (!corner) continue;
      corner.addEventListener("pointerdown", (e) => { if (e.button || held) return; e.preventDefault(); e.stopPropagation(); calm(); closeFan(root); corner.setPointerCapture(e.pointerId); held = { b, size: true, tief: root.offsetHeight, id: e.pointerId, x: e.clientX, y: e.clientY, w: b.w, tall: b.el.querySelector(".innen")?.offsetHeight ?? 0, row: b.el.querySelector(".rw")?.offsetHeight || 62 }; b.el.classList.add("zieht"); });
      corner.addEventListener("pointermove", (e) => {
        if (!held?.size || held.b !== b) return; const w = Math.max(b.min, Math.min(N - b.x, Math.round(held.w + (e.clientX - held.x) / X))), need = Math.ceil(count(b) / w), dy = e.clientY - held.y, r0 = b.grouped ? need : Math.max(1, Math.round((held.tall + dy) / held.row)), r = Math.abs(dy) < 20 && !b.r ? undefined : r0 >= need || b.grouped ? undefined : r0;
        if (w !== b.w || r !== b.r) { b.w = w; b.r = r; fillBox(b); put(); }
      });
      for (const n of ["pointerup", "pointercancel"]) corner.addEventListener(n, () => { if (!held?.size || held.b !== b) return; held = null; b.el.classList.remove("zieht"); put(); keep(); });
      corner.addEventListener("dblclick", () => b.all());
    }
    root.addEventListener("touchmove", (e) => { if (held?.on || held?.size) e.preventDefault(); }, { passive: false });
    root.addEventListener("contextmenu", (e) => { if (held) e.preventDefault(); });
    root.addEventListener("click", (e) => { if (quiet) { e.preventDefault(); e.stopPropagation(); } }, true);
    watch.observe(root); root.start = () => { lay(); document.fonts?.ready.then(() => { if (root.isConnected && !held) lay(); }); };
    return root;
  }
  return { surface, pocket, lines, tapping, greet, closeFan, plan, sizes };
};
