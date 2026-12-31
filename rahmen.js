// Der dunkelblaue Rahmen: verbundener Reiter, wandernde Einträge, Mitteilungen und die Lasche am iPhone.
// Was die Einträge heißen und welche Mitteilungen es gibt, sagt app.js.
window.Rahmen = ({ h, key, pick }) => {
  const $ = (id) => document.getElementById(id), nav = $("tabbar"), grip = $("lasche"), svg = $("rahmen"), path = svg.lastElementChild, box = $("eintraege"), lamp = $("meldung"), foot = $("fuss"), tools = $("werkzeuge"), root = document.documentElement;
  const wide = matchMedia("(min-width:60rem)"), side = () => wide.matches, EDGE = 12, BIG = 16, W = 9;
  let off = 0, els = [], now = "", active = null, news = [];
  const links = [...nav.querySelectorAll("a")], arc = (r, x, y, out) => "a" + r + " " + r + " 0 0 " + (out ? 0 : 1) + " " + x * r + " " + y * r;
  const deep = () => Math.max(0, nav.offsetHeight - parseFloat(getComputedStyle(nav).paddingBottom)), field = () => lamp.offsetTop + lamp.offsetHeight + 10;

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
      else if (gone) d += "V" + (y - R) + arc(R, -1, 1) + "H" + R + arc(R, -1, -1);
      else {
        const l = sel.offsetLeft, e = l + sel.offsetWidth, b = y + sel.offsetTop + sel.offsetHeight, L = l < 2, Z = e > w - 2;
        d += (Z ? "V" + (b - r) + arc(r, -1, 1) : "V" + (y - R) + arc(R, -1, 1) + "H" + (e + W) + arc(W, -1, 1, true) + "V" + (b - r) + arc(r, -1, 1)) + "H" + ((L ? 0 : l) + r) + arc(r, -1, -1) + (L ? "" : "V" + (y + W) + arc(W, -1, -1, true) + "H" + R + arc(R, -1, -1));
      }
      nav.style.transform = off ? "translateY(" + off + "px)" : "";
      grip.classList.toggle("frei", !gone && sel.offsetLeft < w / 2 + 42 && sel.offsetLeft + sel.offsetWidth > w / 2 - 42);
    }
    // Hinter dem hellen Reiter soll die Seite nicht durchscheinen.
    svg.firstElementChild.setAttribute("d", side() ? "" : "M0 " + (t - nav.offsetHeight + off) + "H" + w + "V" + t + "H0Z");
    path.setAttribute("d", "M0 0H" + w + "V" + t + "H0Z" + d + "Z");
  }

  /* ---------- Einträge: Einer ist die Überschrift, die anderen stehen an ihrem festen Platz ---------- */
  function spots() {
    const w = svg.getBoundingClientRect().width, on = els.findIndex((e) => e.dataset.key === active), T = tools.offsetTop + tools.offsetHeight + 11, many = els.length - (on >= 0 ? 1 : 0);
    let n = 0;
    els.forEach((e, i) => {
      const head = i === on; let x, y, room;
      if (side()) { x = head ? nav.offsetWidth + 20 : EDGE + 10; y = head ? EDGE + 12 : field() + 12 + n++ * 40; room = head ? tools.offsetLeft - x - 60 : nav.offsetWidth - x - 44; }
      else { x = head ? 14 : w - 14 - 32 - 40 * (many - 1 - n++); y = T + 11; room = head ? w - 14 - 42 - 40 * many - 16 : 0; }
      e.classList.toggle("auf", head); e.style.transform = "translate(" + x + "px," + y + "px)"; e.querySelector("b").style.maxWidth = Math.max(0, room) + "px";
      head ? e.setAttribute("aria-current", "page") : e.removeAttribute("aria-current");
    });
    // Unterseiten haben ihre eigene Überschrift. Am iPhone ist dort kein Platz für die übrigen Symbole.
    box.classList.toggle("weg", on < 0 && !side());
  }
  // list: { key, href, name, icon, tone, chip, act }. act: Klick auf die Überschrift selbst.
  function entries(list, on, id) {
    const next = id + list.map((q) => q.key).join(), same = next === now && els.length; now = next; active = on ?? null;
    if (!same) { els = list.map((q) => h("a", { class: "eintrag", "data-key": q.key }, h("span", { class: "kachel" }), h("b", {}))); box.classList.add("still"); box.replaceChildren(...els); }
    els.forEach((e, i) => {
      const q = list[i], tile = e.querySelector(".kachel"), b = e.querySelector("b") ?? e.insertBefore(h("b", {}), null);
      e.querySelector(".name-neu")?.remove(); e.href = "#" + q.href; e.title = q.key === on && q.act ? "Klicken zum Umbenennen" : q.name; e.setAttribute("aria-label", q.name); e.style.setProperty("--f", q.tone); tile.innerHTML = '<svg viewBox="0 0 24 24">' + q.icon + "</svg>";
      b.replaceChildren(h("span", {}, q.name), q.chip && q.key === on ? h("em", { class: "beta" }, q.chip) : "");
      e.onclick = (ev) => { if (ev.target.closest("input")) return ev.preventDefault(); if (q.key !== active) return; ev.preventDefault(); q.act?.(b); };
    });
    spots(); if (!same) { void box.offsetWidth; requestAnimationFrame(() => box.classList.remove("still")); }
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
    root.style.setProperty("--leiste", (side() ? 0 : nav.offsetHeight ? nav.offsetHeight - off + 22 : 0) + "px");
  }
  let frame = 0;
  function glide(to) {
    cancelAnimationFrame(frame); save(to > 0); if (!to) nav.classList.remove("unten");
    const from = off, t0 = performance.now(), end = () => { off = to; shape(); settle(); if (to) setTimeout(hop, 350); };
    if (matchMedia("(prefers-reduced-motion:reduce)").matches) return end();
    frame = requestAnimationFrame(function step(t) { const q = Math.max(0, Math.min(1, (t - t0) / 320)); off = from + (to - from) * (1 - (1 - q) ** 3); shape(); q < 1 ? (frame = requestAnimationFrame(step)) : end(); });
  }
  // Einmal kurz hüpfen, wenn die Leiste unten ist und etwas wartet.
  let hopped = -1;
  function hop() { if (side() || !nav.classList.contains("unten") || !news.length || hopped === news.length) return; hopped = news.length; grip.classList.remove("hopp"); void grip.offsetWidth; grip.classList.add("hopp"); }
  grip.addEventListener("animationend", () => grip.classList.remove("hopp"));
  let held = null, quiet = false;
  grip.addEventListener("pointerdown", (e) => { if (e.button) return; cancelAnimationFrame(frame); grip.setPointerCapture(e.pointerId); held = { id: e.pointerId, y: e.clientY, off, far: 0 }; nav.classList.remove("unten"); });
  grip.addEventListener("pointermove", (e) => { if (!held || e.pointerId !== held.id) return; const d = e.clientY - held.y; held.far = Math.max(held.far, Math.abs(d)); off = Math.max(0, Math.min(deep(), held.off + d)); shape(); });
  for (const n of ["pointerup", "pointercancel"]) grip.addEventListener(n, () => {
    if (!held) return; const { off: was, far } = held, max = deep(), up = was < max / 2; held = null; quiet = true; setTimeout(() => { quiet = false; }, 400);
    glide((far < 5 ? up : up ? off > max * 0.3 : off > max * 0.7) ? max : 0);
  });
  grip.addEventListener("click", () => { if (!quiet) glide(off > 0 ? 0 : deep()); }); // Tastatur und Vorlesen

  /* ---------- Unten links: Ansicht und Belegung, wenn dort Platz ist ---------- */
  function bottom(...kids) {
    foot.replaceChildren(...kids.filter(Boolean)); foot.hidden = !foot.childElementCount || !side(); if (foot.hidden) return false;
    const list = field() + 12 + els.length * 40; if (foot.offsetTop > list + 6) return true;
    foot.replaceChildren(); foot.hidden = true; return false;
  }
  function draw() { if (side()) { off = 0; nav.style.transform = ""; } else off = localStorage.getItem(KEEP) === "unten" ? deep() : 0; settle(); shape(); spots(); }
  function again() { if (held) return; box.classList.add("still"); cancelAnimationFrame(frame); draw(); void box.offsetWidth; requestAnimationFrame(() => box.classList.remove("still")); }
  const watch = new ResizeObserver(again); watch.observe(svg); watch.observe(nav); watch.observe(tools);
  document.fonts?.ready.then(again);
  return { side, entries, notices, bottom, shape, draw: () => { if (!held) { shape(); settle(); } } };
};
