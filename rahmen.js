// Der dunkelblaue Rahmen: verbundener Reiter, Register wie in einem Aktenordner, Mitteilungen und die Lasche am iPhone.
// Was die Einträge heißen und welche Mitteilungen es gibt, sagt app.js.
window.Rahmen = ({ h, key, pick }) => {
  const $ = (id) => document.getElementById(id), nav = $("tabbar"), grip = $("lasche"), svg = $("rahmen"), path = svg.lastElementChild, box = $("eintraege"), lamp = $("meldung"), foot = $("fuss"), tools = $("werkzeuge"), root = document.documentElement;
  const wide = matchMedia("(min-width:60rem)"), side = () => wide.matches, EDGE = 12, BIG = 16, W = 9;
  let off = 0, els = [], now = "", active = null, news = [], loose = false;
  const links = [...nav.querySelectorAll("a")], arc = (r, x, y, out) => "a" + r + " " + r + " 0 0 " + (out ? 0 : 1) + " " + x * r + " " + y * r;
  const rest = () => { const p = parseFloat(getComputedStyle(nav).paddingBottom) || 0; return p > 10 ? p * 2 : p; }, /* über dem Streifen, in dem das iPhone wischt */ deep = () => Math.max(0, nav.offsetHeight - rest()), field = () => lamp.offsetTop + lamp.offsetHeight + 10;

  /* ---------- Die helle Fläche ---------- */
  function shape() {
    const { width: w, height: t } = svg.getBoundingClientRect(); if (!w || !t) return;
    const sel = links.find((a) => a.hasAttribute("aria-current")); let d;
    if (side()) {
      const E = EDGE, R = BIG, r = 10, x = nav.offsetWidth, f = field(), a = sel?.offsetTop, b = a + sel?.offsetHeight, first = sel && a <= E + 1;
      d = "M" + (first ? E + r : x + R) + " " + E + "H" + (w - E - R) + arc(R, 1, 1) + "V" + (t - E - R) + arc(R, -1, 1) + "H" + (E + R) + arc(R, -1, -1) + "V" + (f + R) + arc(R, 1, -1) + "H" + (x - W) + arc(W, 1, -1, true);
      if (sel) d += "V" + (b + W) + arc(W, -1, -1, true) + "H" + (E + r) + arc(r, -1, -1) + "V" + (a + r) + arc(r, 1, -1) + (first ? "" : "H" + (x - W) + arc(W, 1, -1, true));
      if (!first) d += "V" + (E + R) + arc(R, 1, -1);
    } else {
      const R = BIG, r = 14, T = tools.offsetTop + tools.offsetHeight + 11, there = nav.offsetHeight > 0, y = there ? t - nav.offsetHeight + off : t, gone = !sel || !there || off >= deep() - 1;
      d = "M0 " + (T + R) + arc(R, 1, -1) + "H" + (w - R) + arc(R, 1, 1);
      if (!there) d += "V" + t + "H0";
      else {
        // Die Lasche wächst mit weichen Füßen aus der Leiste. Liegt der helle Reiter direkt daneben, ist seine Kante zugleich die der Lasche.
        const m = w / 2, H = 27, q = 13, l = gone ? 0 : sel.offsetLeft, e = gone ? 0 : l + sel.offsetWidth, b = gone ? 0 : y + sel.offsetTop + sel.offsetHeight, L = l < 2, Z = e > w - 2;
        const free = !gone && l < m && e > m, near = 2 * W + 4, atR = !gone && l >= m && l - m - 48 < near, atL = !gone && e <= m && m - 48 - e < near, wr = atR ? l : m + 48, wl = atL ? e : m - 48;
        const up = arc(W, -1, -1) + "V" + (y - H + q) + arc(q, -1, -1, true), down = "H" + (wl + q) + arc(q, -1, 1, true) + "V" + (y - W) + arc(W, -1, 1), corner = "V" + (y - R) + arc(R, -1, 1), end = "H" + R + arc(R, -1, -1);
        const foot = arc(r, -1, 1) + "H" + ((L ? 0 : l) + r) + arc(r, -1, -1), into = "H" + (e + W) + arc(W, -1, 1, true), out = "V" + (y + W) + arc(W, -1, -1, true), over = "H" + (wr + W) + up;
        if (gone) d += corner + over + down + end;
        else if (free) d += corner + into + "V" + (b - r) + foot + out + end;
        else if (e <= m) d += corner + over + (atL ? "H" + (wl + q) + arc(q, -1, 1, true) : down + into) + "V" + (b - r) + foot + (L ? "" : out + end);
        else d += (Z ? "" : corner + into) + "V" + (b - r) + foot + (atR ? "V" + (y - H + q) + arc(q, -1, -1, true) : out + over) + down + end;
        grip.classList.toggle("frei", free); grip.style.left = wl + "px"; grip.style.width = wr - wl + "px";
      }
      nav.style.transform = off ? "translateY(" + off + "px)" : "";
    }
    // Hinter dem hellen Reiter soll die Seite nicht durchscheinen.
    svg.firstElementChild.setAttribute("d", side() ? "" : "M0 " + (t - nav.offsetHeight + off) + "H" + w + "V" + t + "H0Z");
    path.setAttribute("d", "M0 0H" + w + "V" + t + "H0Z" + d + "Z");
  }

  /* ---------- Register: Am Mac links in der hellen Spalte, sonst oben am Blatt ---------- */
  const STEP = 40, view = $("view"), left = () => side() && field() + 14 + els.length * STEP < innerHeight - 20;
  function spots() {
    const at = left(), any = els.length > 0 && !(loose && !at); box.hidden = !any;
    box.classList.toggle("links", at); box.classList.toggle("oben", !at); box.style.top = at ? field() + 12 + "px" : "";
    root.classList.toggle("reg-oben", any && !at); root.classList.toggle("reg-links", any && at);
    view.classList.add("blatt"); view.classList.toggle("allein", !any || (loose && !at)); view.classList.toggle("ohne-register", loose);
    // Passen nicht alle Namen in die Reihe, steht der Name nur am offenen Register.
    box.classList.remove("eng"); if (any && !at) { const z = els.at(-1); box.classList.toggle("eng", z.offsetLeft + z.offsetWidth > box.clientWidth - 5); }
  }
  // list: { key, href, name, icon, done, later }. id: zu welchem Gegenstand die Register gehören. free: Seite ohne eigenes Register.
  function entries(list, on, id, free) {
    const next = id + "/" + list.map((q) => q.key).join(), same = next === now && els.length === list.length, turned = !same || active !== (on ?? null); now = next; active = on ?? null; loose = !!free;
    if (!same) { els = list.map((q, i) => h("a", { class: "register", "data-key": q.key, style: "--i:" + i }, h("span", { class: "kachel" }), h("b", {}))); box.replaceChildren(...els); }
    els.forEach((e, i) => {
      const q = list[i], open = q.key === on; e.href = "#" + q.href; e.title = q.name; e.setAttribute("aria-label", q.name + (q.done ? ", fertig" : "")); e.querySelector(".kachel").innerHTML = '<svg viewBox="0 0 24 24">' + q.icon + "</svg>"; e.querySelector("b").textContent = q.name;
      e.querySelector("i")?.remove(); if (q.done) e.append(h("i", { "aria-hidden": "true" }, "✓"));
      e.classList.toggle("spaet", !!q.later && !open); open ? e.setAttribute("aria-current", "page") : e.removeAttribute("aria-current");
    });
    spots(); if (turned) { view.classList.remove("um"); void view.offsetWidth; view.classList.add("um"); }
  }

  /* ---------- Mitteilungen ---------- */
  const shut = new Set(); let told = 0; // Mit dem Kreuz nur bis zum nächsten Laden weg.
  function notices(list) {
    news = list; const open = list.filter((n) => !shut.has(n.id));
    lamp.replaceChildren(h("button", { type: "button", class: "meldung-text" + (open.length ? " an" : ""), disabled: !open.length, onclick: (e) => pick(open, e.currentTarget) }, h("i", { "aria-hidden": "true" }), open.length ? open.length + (open.length === 1 ? " Mitteilung" : " Mitteilungen") : "keine Mitteilungen"),
      open.length ? h("button", { type: "button", class: "meldung-weg", "aria-label": "Mitteilungen ausblenden", title: "Bis zum nächsten Laden ausblenden", onclick: () => { open.forEach((n) => shut.add(n.id)); notices(news); } }, "×") : "");
    links.forEach((a, i) => { const n = list.filter((q) => q.tab === i).length; a.querySelector(".zahl")?.remove(); if (n) a.append(h("i", { class: "zahl", "aria-label": n === 1 ? "1 Mitteilung" : n + " Mitteilungen" }, String(n))); });
    nav.classList.toggle("neues", list.length > 0); if (list.length > told) setTimeout(hop, 900); told = list.length;
  }

  /* ---------- Die Lasche am iPhone ---------- */
  const KEEP = key + "leiste";
  const save = (down) => { try { down ? localStorage.setItem(KEEP, "unten") : localStorage.removeItem(KEEP); } catch { /* gilt dann bis zum Neuladen */ } };
  function settle() {
    const down = !side() && off > 0 && off >= deep() - 1; nav.classList.toggle("unten", down); grip.setAttribute("aria-expanded", String(!down)); grip.setAttribute("aria-label", down ? "Menüleiste zeigen" : "Menüleiste ausblenden");
    root.style.setProperty("--leiste", (side() ? 0 : nav.offsetHeight ? nav.offsetHeight - off + 28 : 0) + "px");
  }
  let frame = 0, goal = false;
  function glide(to) {
    cancelAnimationFrame(frame); goal = to > 0; save(goal); if (!to) nav.classList.remove("unten");
    const from = off, t0 = performance.now(), end = () => { off = to; shape(); settle(); if (to) setTimeout(hop, 350); };
    if (matchMedia("(prefers-reduced-motion:reduce)").matches) return end();
    frame = requestAnimationFrame(function step(t) { const q = Math.max(0, Math.min(1, (t - t0) / 320)); off = from + (to - from) * (1 - (1 - q) ** 3); shape(); q < 1 ? (frame = requestAnimationFrame(step)) : end(); });
  }
  // Einmal kurz hüpfen, wenn die Leiste unten ist und etwas wartet.
  let hopped = -1;
  function hop() { if (side() || !nav.classList.contains("unten") || !news.length || hopped === news.length) return; hopped = news.length; grip.classList.remove("hopp"); void grip.offsetWidth; grip.classList.add("hopp"); }
  grip.addEventListener("animationend", () => grip.classList.remove("hopp"));
  // Nur antippen, nicht ziehen: Am unteren Rand gehört das Wischen dem iPhone (App schließen, Einhandmodus).
  grip.addEventListener("click", () => glide(goal ? 0 : deep()));

  /* ---------- Unten links: Ansicht und Belegung, wenn dort Platz ist ---------- */
  function bottom(...kids) {
    foot.replaceChildren(...kids.filter(Boolean)); foot.hidden = !foot.childElementCount || !side(); if (foot.hidden) return false;
    const list = field() + 12 + (left() ? els.length * STEP : 0); if (foot.offsetTop > list + 6) return true;
    foot.replaceChildren(); foot.hidden = true; return false;
  }
  function draw() { if (side()) { off = 0; nav.style.transform = ""; } else off = localStorage.getItem(KEEP) === "unten" ? deep() : 0; goal = off > 0; settle(); shape(); spots(); }
  function again() { cancelAnimationFrame(frame); draw(); }
  const watch = new ResizeObserver(again); watch.observe(svg); watch.observe(nav); watch.observe(tools);
  document.fonts?.ready.then(again);
  return { side, entries, notices, bottom, shape, draw: () => { shape(); settle(); } };
};
