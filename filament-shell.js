// Tableiste, Überschriften und Offline-Betrieb.
(function () {
  "use strict";
  const tabs = [...document.querySelectorAll("#tabbar a")], add = document.getElementById("quick-add");
  function tabOf(r) {
    if (!r) return "home";
    if (/^(einstellungen|drucker\/|meine-drucker|datensicherung|studio-import)/.test(r)) return "settings";
    if (/^projekt/.test(r)) return "project";
    if (/^(filament-scannen|scan-)/.test(r)) return "scan";
    if (/^trocknung/.test(r) || /^rolle\/.*trocknung(%2F|\/)/.test(r)) return "drying";
    return "stock";
  }
  const rolle = ["#filament-anlegen", "Filament erfassen"], projekt = ["#projekt/neu", "Neues Projekt"];
  const plus = { "filament-bestand": rolle, "bestand-lagerort": rolle, projekt, "projekt/historie": projekt, "meine-drucker": ["#meine-drucker", "Drucker hinzufügen"] };
  add.addEventListener("click", (e) => {
    if (location.hash !== "#meine-drucker") return;
    e.preventDefault();
    document.getElementById("printer-add").click();
  });
  function update() {
    const r = location.hash.slice(1), tab = tabOf(r);
    document.body.dataset.tab = tab;
    document.body.dataset.root = String(["", "filament-bestand", "bestand-lagerort", "filament-scannen", "trocknung", "einstellungen"].includes(r));
    const neu = plus[r];
    add.hidden = !neu;
    if (neu) { add.href = neu[0]; add.setAttribute("aria-label", neu[1]); }
    for (const a of tabs) a.dataset.tab === tab ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
  }
  window.addEventListener("hashchange", update);
  // Die App wechselt manche Ansichten ohne hashchange.
  for (const name of ["pushState", "replaceState"]) {
    const original = history[name];
    history[name] = function () { const out = original.apply(this, arguments); update(); return out; };
  }
  window.addEventListener("popstate", update);
  update();

  // Schmales Fenster am Mac: Die Seitenleiste klappt ein, der Pfeil öffnet sie.
  const toggle = document.getElementById("nav-toggle"), bar = document.getElementById("tabbar");
  function nav(open) {
    document.body.classList.toggle("nav-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Navigation schließen" : "Navigation öffnen");
  }
  toggle.onclick = () => nav(!document.body.classList.contains("nav-open"));
  document.getElementById("nav-shade").onclick = () => nav(false);
  bar.addEventListener("click", (e) => { if (e.target.closest("a")) nav(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && document.body.classList.contains("nav-open")) { nav(false); toggle.focus(); } });
  matchMedia("(min-width:60rem)").addEventListener("change", () => nav(false));

  // Fassung anzeigen und auf eine neue prüfen. Beim Neuladen darf der Browser sonst bis zu zehn Minuten die alte zeigen.
  const now = Number(document.querySelector('meta[name="app-version"]').content);
  const note = document.getElementById("version-status"), check = document.getElementById("version-check"), banner = document.getElementById("update-banner");
  document.getElementById("version-now").textContent = "Fassung " + now;
  let last = 0;
  async function look() {
    last = Date.now();
    const answer = await fetch(location.pathname + location.search, { cache: "reload" });
    if (!answer.ok) throw Error();
    const found = Number(/name="app-version" content="(\d+)"/.exec(await answer.text())?.[1]);
    if (!found) throw Error();
    banner.hidden = found <= now;
    return found;
  }
  check.onclick = async () => {
    check.disabled = true;
    note.textContent = "Wird geprüft …";
    try {
      if (!navigator.onLine) throw Error();
      const found = await look();
      note.textContent = found > now ? "Fassung " + found + " ist da. Tippe auf „Laden“." : "Du hast die neueste Fassung.";
    } catch { note.textContent = "Prüfen ging nicht. Bist du online?"; }
    check.disabled = false;
  };
  banner.querySelector("button").onclick = () => location.reload();
  const quiet = () => { if (!document.hidden && navigator.onLine && Date.now() - last > 60e3) look().catch(() => {}); };
  window.addEventListener("load", quiet);
  document.addEventListener("visibilitychange", quiet);
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("./sw.js").catch(() => {});
})();
