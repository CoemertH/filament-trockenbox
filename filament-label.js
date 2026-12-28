// Etikett drucken unter „QR-Schnellscan“. Zeichnen und Drucken stehen in filament-label-core.js.
// Safari kann kein Bluetooth. Am iPhone öffnet der Knopf darum die Druckseite etikett.html im Browser Bluefy.
(() => {
  "use strict";
  const app = window.FilamentIntern, core = window.FilamentLabel, $ = (id) => document.getElementById(id);
  const select = $("label-card"), canvas = $("label-canvas"), status = $("label-status"), print = $("label-print"), share = $("label-share");
  const bluetooth = navigator.bluetooth;
  const phone = /iPhone|iPad|Android/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));
  let ready = null, drawing = 0, busy = false;

  const cards = () => [...document.querySelectorAll("article[id]")].filter((c) => c.dataset.color && (c.hasAttribute("data-local") || c.dataset.recordedStock === "true"));
  const title = (c) => c.querySelector("h2").textContent.trim();

  const labelOf = (c) => { const bits = app.printedQr(c.id); return { title: title(c), color: c.dataset.color.trim(), bits, short: bits ? "" : app.shortCode(c.id) }; };
  async function draw() {
    const turn = ++drawing, card = document.getElementById(select.value);
    ready = null; print.disabled = share.disabled = true;
    canvas.hidden = !card;
    if (!card) return;
    try {
      const made = await core.render(labelOf(card));
      if (turn !== drawing) return;
      ready = made;
      core.show(canvas, made);
      print.disabled = busy; share.disabled = false;
    } catch { if (turn === drawing) status.textContent = "Das Etikett konnte nicht erstellt werden. Lade die App neu."; }
  }

  print.onclick = async () => {
    if (!ready || busy) return;
    const copies = $("label-copies").value = core.number($("label-copies").value);
    if (!bluetooth) {
      const page = new URL("etikett.html", location.href); page.search = "?t=" + Date.now().toString(36) + "&e=" + core.pack(ready.label, copies); // „t“ umgeht alte Zwischenspeicher
      page.hash = "";
      status.textContent = "Bluefy öffnet sich mit deinem Etikett. Passiert nichts, lade Bluefy zuerst aus dem App Store.";
      location.href = "bluefy://open?url=" + encodeURIComponent(page.href);
      return;
    }
    busy = true; print.disabled = true;
    await core.print(ready, copies, (m) => { status.textContent = m; });
    busy = false; print.disabled = !ready;
  };

  /* ---------- Bild ---------- */
  const canShare = phone && !!navigator.canShare?.({ files: [new File(["x"], "x.png", { type: "image/png" })] });
  share.textContent = canShare ? "Etikett als Bild teilen" : "Etikett als Bild sichern";
  share.onclick = async () => {
    if (!ready) return;
    if (canShare) {
      try { await navigator.share({ files: [ready.file] }); } catch (e) { if (e.name !== "AbortError") status.textContent = "Teilen ging nicht. Versuche es noch einmal."; }
      return;
    }
    const a = document.createElement("a"), url = URL.createObjectURL(ready.file);
    a.href = url; a.download = ready.file.name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 3e4);
    status.textContent = "Das Bild liegt in deinen Downloads.";
  };
  print.hidden = $("label-copies-box").hidden = !bluetooth && !phone;
  $("label-bluefy").hidden = bluetooth || !phone;
  share.className = bluetooth || phone ? "action-secondary" : "action-primary";
  $("label-help").textContent = bluetooth ? "Schalte den Nelko P21 ein und beende die Nelko-App auf dem iPhone. Der Drucker kann nur eine Verbindung halten."
    : phone ? "Beende vorher die Nelko-App. Der Drucker kann nur eine Verbindung halten."
    : "Safari darf nicht auf Bluetooth zugreifen. Öffne diese Seite in Chrome, dann kannst du direkt drucken.";

  /* ---------- Auswahl ---------- */
  let wanted = "";
  function choose(id) { wanted = id; if (location.hash === "#filament-scannen") view(); else location.hash = "filament-scannen"; setTimeout(() => $("label-panel").scrollIntoView({ block: "start" }), 120); }
  document.addEventListener("click", (e) => {
    const a = e.target.closest?.('a[href^="#etikett/"]');
    if (a) { e.preventDefault(); choose(a.getAttribute("href").slice(9)); }
  });
  select.onchange = () => { wanted = select.value; status.textContent = ""; draw(); };
  function view() {
    for (const box of document.querySelectorAll("article[id] > .printed-qr, article[id] > .local-qr")) {
      const card = box.parentElement;
      if (box.querySelector(".label-link") || (box.className === "local-qr" && box.querySelector("summary").textContent !== "QR-Etikett")) continue;
      const a = document.createElement("a"); a.href = "#etikett/" + card.id; a.className = "role-action-link label-link"; a.textContent = "Etikett drucken";
      box.querySelector("summary").after(a);
    }
    if (location.hash !== "#filament-scannen") return;
    const all = cards().sort((a, b) => (title(a) + a.dataset.color).localeCompare(title(b) + b.dataset.color, "de"));
    const keep = wanted || select.value;
    select.replaceChildren(new Option(all.length ? "Filament auswählen" : "Noch kein Filament im Bestand", ""), ...all.map((c) => new Option(title(c) + " · " + c.dataset.color, c.id)));
    select.value = all.some((c) => c.id === keep) ? keep : "";
    draw();
  }
  if (bluetooth) core?.remember(() => {});
  document.addEventListener("filament-view", view);
  view();
})();
