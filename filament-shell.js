// Tableiste, Überschriften und Offline-Betrieb.
(function () {
  "use strict";
  const tabs = [...document.querySelectorAll("#tabbar a")], add = document.getElementById("quick-add");
  function tabOf(r) {
    if (!r) return "home";
    if (/^(einstellungen|meine-drucker|datensicherung|studio-import)/.test(r)) return "settings";
    if (/^projekt/.test(r)) return "project";
    if (/^(filament-scannen|scan-)/.test(r)) return "scan";
    if (/^trocknung/.test(r)) return "drying";
    return "stock";
  }
  function update() {
    const r = location.hash.slice(1), tab = tabOf(r);
    document.body.dataset.tab = tab;
    document.body.dataset.root = String(["", "filament-bestand", "bestand-lagerort", "filament-scannen", "trocknung", "einstellungen"].includes(r));
    add.hidden = !/^(filament-bestand|bestand-lagerort)$/.test(r);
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
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("./sw.js").catch(() => {});
})();
