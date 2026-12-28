// Etiketten für den Nelko P21: immer gleiches Format, 14 × 40 mm, 203 dpi.
// Druck über Web Bluetooth (Chrome). Safari kann das nicht, dort gibt es das Etikett als Bild.
(() => {
  "use strict";
  const app = window.FilamentIntern, $ = (id) => document.getElementById(id);
  const W = 320, H = 96, TEXT_X = 112, TEXT_W = W - TEXT_X - 8;
  const select = $("label-card"), canvas = $("label-canvas"), status = $("label-status"), print = $("label-print"), share = $("label-share");
  const bluetooth = navigator.bluetooth;
  const phone = /iPhone|iPad|Android/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));
  let ready = null, drawing = 0, link = null, busy = false;

  const cards = () => [...document.querySelectorAll("article[id]")].filter((c) => c.dataset.color && (c.hasAttribute("data-local") || c.dataset.recordedStock === "true"));
  const title = (c) => c.querySelector("h2").textContent.trim();

  /* ---------- Etikett zeichnen ---------- */
  let library;
  const loadQr = () => library ||= new Promise((done, fail) => {
    if (window.qrcode) return done();
    const s = document.createElement("script"); s.src = "./filament-qrcode.js"; s.onload = done; s.onerror = fail; document.head.append(s);
  }).catch((e) => { library = null; throw e; });

  // Feste Karten behalten genau den Code, der schon auf den alten Etiketten steht.
  // Eigene Karten bekommen eine kurze Adresse, damit die Punkte groß und gut lesbar sind.
  async function code(card) {
    const bits = app.printedQr(card.id);
    if (bits) { const raw = atob(bits); return { n: 37, dark: (r, c) => { const i = r * 37 + c; return !!(raw.charCodeAt(i >> 3) & (128 >> (i % 8))); } }; }
    await loadQr();
    const q = qrcode(3, "L");
    q.addData("HTTPS://COEMERTH.GITHUB.IO/", "Alphanumeric");
    q.addData("filament-trockenbox/#" + app.shortCode(card.id), "Byte");
    q.make();
    return { n: q.getModuleCount(), dark: (r, c) => q.isDark(r, c) };
  }
  const font = (size) => `bold ${size}px Arial, Helvetica, sans-serif`;
  function wrap(g, text, max) {
    const lines = [""];
    for (const word of text.split(/\s+/)) {
      const next = (lines.at(-1) + " " + word).trim();
      if (lines.at(-1) && g.measureText(next).width > max) lines.push(word); else lines[lines.length - 1] = next;
    }
    return lines;
  }
  function fit(g, text, big, small, count) {
    for (let size = big; size >= small; size--) {
      g.font = font(size);
      const lines = wrap(g, text, TEXT_W);
      if (lines.length <= count && lines.every((l) => g.measureText(l).width <= TEXT_W)) return { size, lines };
    }
    g.font = font(small);
    const lines = wrap(g, text, TEXT_W).slice(0, count).map((l) => {
      if (g.measureText(l).width <= TEXT_W) return l;
      while (l && g.measureText(l + "…").width > TEXT_W) l = l.slice(0, -1);
      return l + "…";
    });
    return { size: small, lines };
  }
  async function render(card) {
    const qr = await code(card), c = document.createElement("canvas");
    c.width = W; c.height = H;
    const g = c.getContext("2d", { willReadFrequently: true });
    g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); g.fillStyle = "#000"; g.textBaseline = "alphabetic";
    const dot = Math.floor(90 / qr.n), side = dot * qr.n, y0 = Math.floor((H - side) / 2), x0 = 12 + Math.floor((87 - side) / 2);
    for (let r = 0; r < qr.n; r++) for (let k = 0; k < qr.n; k++) if (qr.dark(r, k)) g.fillRect(x0 + k * dot, y0 + r * dot, dot, dot);
    const name = fit(g, title(card), 21, 14, 2), color = fit(g, card.dataset.color.trim(), 26, 14, name.lines.length > 1 ? 1 : 2);
    const step = (b) => Math.round(b.size * 1.12), total = step(name) * name.lines.length + 6 + step(color) * color.lines.length;
    let y = Math.round((H - total) / 2);
    for (const b of [name, color]) { g.font = font(b.size); for (const l of b.lines) { g.fillText(l, TEXT_X, y + Math.round(b.size * 0.88)); y += step(b); } y += 6; }
    // Der Thermodrucker kennt nur Schwarz und Weiß.
    const px = g.getImageData(0, 0, W, H), black = new Uint8Array(W * H);
    for (let i = 0; i < black.length; i++) { black[i] = px.data[i * 4] < 150 ? 1 : 0; px.data.fill(black[i] ? 0 : 255, i * 4, i * 4 + 3); px.data[i * 4 + 3] = 255; }
    g.putImageData(px, 0, 0);
    const big = document.createElement("canvas"); big.width = W * 4; big.height = H * 4;
    const bg = big.getContext("2d"); bg.imageSmoothingEnabled = false; bg.drawImage(c, 0, 0, W * 4, H * 4);
    const blob = await new Promise((r) => big.toBlob(r, "image/png"));
    const file = new File([blob], "Etikett " + (title(card) + " " + card.dataset.color).replace(/[\\/:*?"<>|]+/g, "-") + ".png", { type: "image/png" });
    return { card, black, big, file };
  }
  async function draw() {
    const turn = ++drawing, card = document.getElementById(select.value);
    ready = null; print.disabled = share.disabled = true;
    canvas.hidden = !card;
    if (!card) return;
    try {
      const made = await render(card);
      if (turn !== drawing) return;
      ready = made;
      canvas.width = W * 4; canvas.height = H * 4; canvas.getContext("2d").drawImage(made.big, 0, 0);
      canvas.setAttribute("aria-label", "Etikett für " + title(card) + " · " + card.dataset.color);
      print.disabled = busy; share.disabled = false;
    } catch { if (turn === drawing) status.textContent = "Das Etikett konnte nicht erstellt werden. Lade die App neu."; }
  }

  /* ---------- Nelko P21 ---------- */
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const text = (s) => new TextEncoder().encode(s);
  const PROBLEM = { 1: "Der Deckel ist offen.", 3: "Das Papier sitzt nicht richtig.", 4: "Es liegt keine Etikettenrolle im Drucker.", 0x24: "Die Etiketten sind leer.", 0x30: "Der Akku ist fast leer.", 0x80: "Der Drucker ist zu heiß. Warte ein paar Minuten.", 0x90: "Der Akku ist leer." };
  const fault = (message) => Object.assign(Error(message), { plain: true });

  async function connect() {
    if (link?.device.gatt.connected) return link;
    const device = link?.device ?? await bluetooth.requestDevice({ filters: [{ namePrefix: "P21" }], optionalServices: [0xff00] });
    status.textContent = "Verbinde mit dem Etikettendrucker …";
    let server;
    for (let i = 0; !server; i++) { try { server = await device.gatt.connect(); } catch (e) { if (i > 1) throw e; await wait(800); } }
    const service = await server.getPrimaryService(0xff00), send = await service.getCharacteristic(0xff02), answer = await service.getCharacteristic(0xff01);
    const now = { device, send, inbox: [], credits: null };
    const bytes = (e) => new Uint8Array(e.target.value.buffer, e.target.value.byteOffset, e.target.value.byteLength);
    answer.addEventListener("characteristicvaluechanged", (e) => now.inbox.push(...bytes(e)));
    await answer.startNotifications();
    try { // Der Drucker meldet, wie viele Pakete er noch annimmt.
      const flow = await service.getCharacteristic(0xff03);
      flow.addEventListener("characteristicvaluechanged", (e) => { const b = bytes(e); if (b[0] === 1 && b.length > 1) now.credits = (now.credits ?? 0) + b[1]; });
      await flow.startNotifications();
    } catch { /* geht auch ohne, dann bremst nur die Pause */ }
    await wait(500);
    return link = now;
  }
  async function write(l, data) {
    for (let i = 0; i < data.length; i += 180) { // Befehlszeilen dürfen nicht zerteilt werden, darum große Pakete
      for (let t = 0; l.credits !== null && l.credits <= 0; t++) { if (t > 100) throw fault("Der Drucker nimmt keine Daten mehr an. Schalte ihn aus und wieder ein."); await wait(50); }
      if (l.credits !== null) l.credits--;
      await l.send.writeValueWithoutResponse(data.slice(i, i + 180));
      await wait(60);
    }
  }
  async function ask(l, command, count) {
    l.inbox.length = 0;
    await write(l, text(command));
    for (let t = 0; t < 40 && l.inbox.length < count; t++) await wait(50);
    return l.inbox.slice(0, count);
  }
  async function untilReady(l, tries) {
    let s;
    for (let i = 0; i < tries; i++) {
      [s] = await ask(l, "\x1b!?\r\n", 1);
      if (s === 0) return;
      if (PROBLEM[s]) throw fault(PROBLEM[s]);
      await wait(700);
    }
    throw fault(s === undefined ? "Der Drucker antwortet nicht. Schalte ihn aus und wieder ein." : "Der Drucker ist noch beschäftigt. Versuche es gleich noch einmal.");
  }
  function job(black, copies) {
    const rows = new Uint8Array(W * 12).fill(255); // 1 Bit je Punkt, 0 druckt schwarz, Etikett läuft hochkant durch
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (black[y * W + x]) { const px = H - 1 - y; rows[x * 12 + (px >> 3)] &= ~(128 >> (px & 7)); }
    const head = text(`\r\nSIZE 14 mm,40 mm\r\nGAP 5 mm,0 mm\r\nDIRECTION 1,1\r\nDENSITY 12\r\nCLS\r\nBITMAP 0,0,12,${W},1,`), tail = text(`\r\nPRINT ${copies}\r\n`);
    const all = new Uint8Array(head.length + rows.length + tail.length);
    all.set(head); all.set(rows, head.length); all.set(tail, head.length + rows.length);
    return all;
  }
  print.onclick = async () => {
    if (!ready || busy) return;
    const label = ready, copies = Math.min(20, Math.max(1, Math.round(Number($("label-copies").value)) || 1));
    $("label-copies").value = copies; busy = true; print.disabled = true;
    try {
      status.textContent = "Wähle im Fenster von Chrome den Drucker „P21“ aus.";
      const l = await connect();
      await untilReady(l, 8);
      const roll = await ask(l, "\x1b!o\r\n", 16);
      if (roll.length === 16 && roll[11] && roll[13] && (roll[11] !== 40 || roll[13] < 14 || roll[13] > 15))
        throw fault(`Im Drucker liegen Etiketten mit ${roll[13]} × ${roll[11]} mm. Das Format braucht 14 × 40 mm.`);
      status.textContent = "Etikett wird gesendet …";
      await write(l, job(label.black, copies));
      status.textContent = (copies === 1 ? "1 Etikett" : copies + " Etiketten") + " an den Drucker gesendet: " + title(label.card) + " · " + label.card.dataset.color + ".";
    } catch (e) {
      const cancelled = e.name === "NotFoundError";
      if (!e.plain && !cancelled) { try { link?.device.gatt.disconnect(); } catch { /* schon getrennt */ } link = null; }
      status.textContent = e.plain ? e.message : cancelled ? "Kein Drucker ausgewählt. Fehlt „P21“ in der Liste, schalte ihn ein und beende die Nelko-App auf dem iPhone."
        : "Die Verbindung hat nicht geklappt. Schalte den Drucker aus und wieder ein und beende die Nelko-App auf dem iPhone. Dann drücke noch einmal.";
    } finally { busy = false; print.disabled = !ready; }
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
  print.hidden = $("label-copies-box").hidden = !bluetooth;
  share.className = bluetooth ? "action-secondary" : "action-primary";
  $("label-help").textContent = bluetooth ? "Schalte den Nelko P21 ein und beende die Nelko-App auf dem iPhone. Der Drucker kann nur eine Verbindung halten."
    : phone ? "Tippe auf „Etikett als Bild teilen“, sichere das Bild und drucke es in der Nelko-App auf 14 × 40 mm. Direkt drucken geht am Mac in Chrome."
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
  document.addEventListener("filament-view", view);
  view();
})();
