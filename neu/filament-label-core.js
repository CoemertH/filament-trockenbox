// Etikett zeichnen und auf dem Nelko P21 drucken: immer gleiches Format, 14 × 40 mm, 203 dpi.
// Wird von der App und von der kleinen Druckseite etikett.html benutzt.
window.FilamentLabel = (() => {
  "use strict";
  const W = 320, H = 96, TEXT_X = 112, TEXT_W = W - TEXT_X - 8;
  const bluetooth = navigator.bluetooth, bluefy = !!bluetooth && /iPhone|iPad|iPod/.test(navigator.userAgent);
  const uuid = (s) => "0000" + s + "-0000-1000-8000-00805f9b34fb";
  let link = null, known = null;

  let library;
  const loadQr = () => library ||= new Promise((done, fail) => {
    if (window.qrcode) return done();
    const s = document.createElement("script"); s.src = "./filament-qrcode.js"; s.onload = done; s.onerror = fail; document.head.append(s);
  }).catch((e) => { library = null; throw e; });

  // Feste Karten behalten genau den Code, der schon auf den alten Etiketten steht.
  // Eigene Karten bekommen eine kurze Adresse, damit die Punkte groß und gut lesbar sind.
  async function code(label) {
    const bits = label.bits;
    if (bits) { const raw = atob(bits); return { n: 37, dark: (r, c) => { const i = r * 37 + c; return !!(raw.charCodeAt(i >> 3) & (128 >> (i % 8))); } }; }
    await loadQr();
    const q = qrcode(3, "L");
    q.addData("HTTPS://COEMERTH.GITHUB.IO/", "Alphanumeric");
    q.addData("filament-trockenbox/#" + label.short, "Byte");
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
  function fit(g, text, big, small, count, width = TEXT_W) {
    for (let size = big; size >= small; size--) {
      g.font = font(size);
      const lines = wrap(g, text, width);
      if (lines.length <= count && lines.every((l) => g.measureText(l).width <= width)) return { size, lines };
    }
    g.font = font(small);
    const lines = wrap(g, text, width).slice(0, count).map((l) => {
      if (g.measureText(l).width <= width) return l;
      while (l && g.measureText(l + "…").width > width) l = l.slice(0, -1);
      return l + "…";
    });
    return { size: small, lines };
  }
  async function render(label) {
    const qr = await code(label), c = document.createElement("canvas");
    c.width = W; c.height = H;
    const g = c.getContext("2d", { willReadFrequently: true });
    g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); g.fillStyle = "#000"; g.textBaseline = "alphabetic";
    const dot = Math.floor(90 / qr.n), side = dot * qr.n, y0 = Math.floor((H - side) / 2), x0 = 12 + Math.floor((87 - side) / 2);
    for (let r = 0; r < qr.n; r++) for (let k = 0; k < qr.n; k++) if (qr.dark(r, k)) g.fillRect(x0 + k * dot, y0 + r * dot, dot, dot);
    // Mit Platz: Hersteller, Art und Farbe wie immer, unten rechts das Kürzel mit Nummer in einem schwarzen Feld.
    let box = 0, big = 28;
    if (label.platz) { for (g.font = font(big); g.measureText(label.platz).width > 92; g.font = font(big)) big--; box = Math.ceil(g.measureText(label.platz).width) + 14; }
    // Lieber eine etwas kleinere Zeile als ein einzelnes Wort in der zweiten.
    const single = fit(g, label.title, 21, 17, 1), name = box && single.lines[0] === label.title.trim().split(/\s+/).join(" ") ? single : fit(g, label.title, 21, 14, 2), color = fit(g, label.color, 26, 14, box || name.lines.length > 1 ? 1 : 2, box ? TEXT_W - box - 6 : TEXT_W);
    const step = (b) => Math.round(b.size * 1.12);
    if (box) {
      const top = H - 38;
      let y = Math.max(2, Math.round((top - step(name) * name.lines.length) / 2));
      g.font = font(name.size); for (const l of name.lines) { g.fillText(l, TEXT_X, y + Math.round(name.size * 0.88)); y += step(name); }
      g.font = font(color.size); g.fillText(color.lines[0], TEXT_X, top + 17 + Math.round(color.size * 0.36));
      g.fillRect(W - 6 - box, top, box, 34); g.fillStyle = "#fff"; g.font = font(big); g.fillText(label.platz, W - 6 - box + 7, top + 17 + Math.round(big * 0.36)); g.fillStyle = "#000";
    } else {
      const total = step(name) * name.lines.length + 6 + step(color) * color.lines.length;
      let y = Math.round((H - total) / 2);
      for (const b of [name, color]) { g.font = font(b.size); for (const l of b.lines) { g.fillText(l, TEXT_X, y + Math.round(b.size * 0.88)); y += step(b); } y += 6; }
    }
    // Der Thermodrucker kennt nur Schwarz und Weiß.
    const px = g.getImageData(0, 0, W, H), black = new Uint8Array(W * H);
    for (let i = 0; i < black.length; i++) { black[i] = px.data[i * 4] < 150 ? 1 : 0; px.data.fill(black[i] ? 0 : 255, i * 4, i * 4 + 3); px.data[i * 4 + 3] = 255; }
    g.putImageData(px, 0, 0);
    const large = document.createElement("canvas"); large.width = W * 4; large.height = H * 4;
    const bg = large.getContext("2d"); bg.imageSmoothingEnabled = false; bg.drawImage(c, 0, 0, W * 4, H * 4);
    const blob = await new Promise((r) => large.toBlob(r, "image/png"));
    const file = new File([blob], "Etikett " + (label.title + " " + label.color).replace(/[\\/:*?"<>|]+/g, "-") + ".png", { type: "image/png" });
    return { label, black, big: large, file };
  }

  function show(canvas, made) {
    canvas.width = W * 4; canvas.height = H * 4; canvas.getContext("2d").drawImage(made.big, 0, 0);
    canvas.setAttribute("aria-label", "Etikett für " + made.label.title + " · " + made.label.color);
  }

  /* ---------- Nelko P21 ---------- */
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const text = (s) => new TextEncoder().encode(s);
  const PROBLEM = { 1: "Der Deckel ist offen.", 3: "Das Papier sitzt nicht richtig.", 4: "Es liegt keine Etikettenrolle im Drucker.", 0x24: "Die Etiketten sind leer.", 0x30: "Der Akku ist fast leer.", 0x80: "Der Drucker ist zu heiß. Warte ein paar Minuten.", 0x90: "Der Akku ist leer." };
  const fault = (message) => Object.assign(Error(message), { plain: true });

  const limit = (promise, ms) => Promise.race([promise, wait(ms).then(() => { throw Error("Zeit abgelaufen"); })]);
  // Ein schon erlaubter Drucker lässt sich ohne Liste wieder verbinden, auch wenn er noch „blau“ und darum in der Liste unsichtbar ist.
  // Bluefy nennt nicht immer den Namen und braucht nach dem Start einen Moment. Diese Seite fragt nur nach dem P21, darum gilt dort jedes gemerkte Gerät.
  let knownNote = () => {};
  // Scheitert das direkte Verbinden zweimal hintereinander, kommt gleich die Liste, damit niemand umsonst wartet.
  const failures = (n) => { try { if (n === undefined) return Number(localStorage.getItem("etikett-direkt-52")) || 0; localStorage.setItem("etikett-direkt-52", n); } catch { return 0; } };
  // Nach einem Neustart kennt das iPhone den Drucker erst wieder, wenn es ihn gehört hat. Darum erst lauschen, dann verbinden.
  function listen(device) {
    if (!device.watchAdvertisements) return;
    const stop = new AbortController();
    device.heard = new Promise((done) => device.addEventListener("advertisementreceived", () => done(true), { once: true }));
    device.quiet = () => stop.abort();
    try { Promise.resolve(device.watchAdvertisements({ signal: stop.signal })).catch((e) => { device.deaf = e?.message || String(e); }); } catch (e) { device.deaf = e?.message || String(e); }
  }
  async function direct(device) {
    let heard = "ohne Suche";
    if (device.heard) {
      heard = await Promise.race([device.heard.then(() => "gehört"), wait(6000).then(() => "nicht gehört" + (device.deaf ? ": " + device.deaf : ""))]);
      device.quiet();
    }
    try { return await limit(device.gatt.connect(), 6000); }
    catch (e) { throw Error(heard + ", " + (e?.message || e)); }
  }
  const remember = async (tell) => {
    knownNote = tell;
    if (failures() > 1) return tell("Drucker bitte aus der Liste wählen.");
    if (!bluetooth?.getDevices) return tell("Dieser Browser merkt sich den Drucker nicht.");
    let note = "";
    for (const pause of [0, 700, 1500, 3000]) {
      await wait(pause);
      if (link) return tell("");
      try {
        const all = await limit(bluetooth.getDevices(), 3000);
        known = all.find((d) => /^P21/.test(d.name ?? "")) ?? (bluefy ? all.find((d) => !d.name) : null) ?? null;
        if (known) { listen(known); return tell("Drucker gemerkt."); }
        note = "Noch kein Drucker gemerkt (" + all.length + ").";
      } catch (e) { note = "Drucker nicht gemerkt (" + (e.message || e) + ")."; }
      tell(note);
    }
  };
  async function pick() {
    const options = { filters: [{ namePrefix: "P21" }], optionalServices: [uuid("ff00")] };
    try { return await bluetooth.requestDevice(options); }
    catch (e) { // Bluefy kennt nicht jede Angabe, dann ohne Filter fragen
      if (e.name === "NotFoundError" || !bluefy) throw e;
      return bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: options.optionalServices });
    }
  }
  async function connect(say) {
    if (link?.device.gatt.connected) return link;
    let device = link?.device, server;
    if (!device && known) {
      say("Verbinde mit dem gemerkten Drucker …");
      try { server = await direct(known); device = known; failures(0); }
      catch (e) {
        try { known.gatt.disconnect(); } catch { /* war nicht verbunden */ }
        known = null; failures(failures() + 1); knownNote("Direkt verbinden ging nicht (" + (e?.message || e) + ").");
        if (!bluefy) throw fault("Der gemerkte Drucker meldet sich nicht. Ist er an? Drücke noch einmal, dann kannst du ihn aus der Liste wählen.");
        say("Wähle in der Liste den Drucker „P21“ aus."); // Bluefy zeigt die Liste auch ohne neues Tippen
      }
    }
    device ??= await pick();
    say("Verbinde mit dem Etikettendrucker …");
    for (let i = 0; !server; i++) { try { server = await device.gatt.connect(); } catch (e) { if (i > 1) throw e; await wait(800); } }
    const service = await server.getPrimaryService(uuid("ff00")), send = await service.getCharacteristic(uuid("ff02")), answer = await service.getCharacteristic(uuid("ff01"));
    const now = { device, send, answer, inbox: [], credits: null };
    const bytes = (e) => new Uint8Array(e.target.value.buffer, e.target.value.byteOffset, e.target.value.byteLength);
    answer.addEventListener("characteristicvaluechanged", (e) => now.inbox.push(...bytes(e)));
    await answer.startNotifications();
    try { // Der Drucker meldet, wie viele Pakete er noch annimmt.
      const flow = await service.getCharacteristic(uuid("ff03"));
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
      const part = data.slice(i, i + 180);
      await (l.send.writeValueWithoutResponse ? l.send.writeValueWithoutResponse(part) : l.send.writeValue(part));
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
  // Der Drucker hält nur eine Verbindung und ist sonst für andere Geräte unsichtbar. Darum nach jedem Druck trennen.
  const release = () => { try { link?.device.gatt.disconnect(); } catch { /* schon getrennt */ } };
  window.addEventListener("pagehide", release);
  async function letGo() {
    const l = link;
    if (!l?.device.gatt.connected) return;
    try { await limit(l.answer.stopNotifications(), 1000); } catch { /* Trennen reicht auch */ }
    release();
    for (let i = 0; i < 20 && l.device.gatt.connected; i++) await wait(100);
  }
  // Erst trennen, wenn der Drucker fertig ist, sonst bricht das Etikett ab.
  async function finish(l) {
    await wait(2500);
    try { await untilReady(l, 60); } catch (e) { if (Object.values(PROBLEM).includes(e.message)) throw fault("Etikett gesendet, aber: " + e.message); }
  }
  const number = (v) => Math.min(20, Math.max(1, Math.round(Number(v)) || 1));
  async function print(made, copies, say) {
    try {
      say(link || known ? "Etikett wird vorbereitet …" : "Wähle in der Liste den Drucker „P21“ aus.");
      const l = await connect(say);
      await untilReady(l, 8);
      const roll = await ask(l, "\x1b!o\r\n", 16);
      if (roll.length === 16 && roll[11] && roll[13] && (roll[11] !== 40 || roll[13] < 14 || roll[13] > 15))
        throw fault(`Im Drucker liegen Etiketten mit ${roll[13]} × ${roll[11]} mm. Das Format braucht 14 × 40 mm.`);
      say("Etikett wird gesendet …");
      await write(l, job(made.black, copies));
      say("Etikett wird gedruckt …");
      await finish(l);
      say((copies === 1 ? "1 Etikett" : copies + " Etiketten") + " gedruckt: " + made.label.title + " · " + made.label.color + ".");
      return true;
    } catch (e) {
      const cancelled = e.name === "NotFoundError" || /^\D*2\D*$/.test(String(e.message ?? e)); // Bluefy meldet beim Abbrechen nur „2“
      if (!e.plain && !cancelled) { release(); link = null; }
      say(e.plain ? e.message : cancelled ? "Kein Drucker ausgewählt. Fehlt „P21“ in der Liste, schalte den Drucker aus und wieder ein und beende die App des Herstellers."
        : "Die Verbindung hat nicht geklappt. Schalte den Drucker aus und wieder ein und beende die App des Herstellers auf dem iPhone. Dann drücke noch einmal." + (bluefy ? " Prüfe auch, ob Bluefy in den iPhone-Einstellungen Bluetooth benutzen darf. (" + (e.message || e.name || e) + ")" : ""));
      return false;
    } finally { await letGo(); }
  }

  /* ---------- Etikett an die Druckseite übergeben ---------- */
  const pack = (label, copies) => {
    let s = ""; for (const b of text(JSON.stringify({ ...label, copies }))) s += String.fromCharCode(b);
    return btoa(s).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
  };
  const unpack = (s) => {
    const o = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(atob(s.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0))));
    const str = (v, max) => typeof v === "string" && v.length <= max;
    if (!str(o.title, 200) || !o.title || !str(o.color, 200) || !o.color || !str(o.bits, 300) || !/^e[a-f0-9]{11}$|^$/.test(o.short) || !o.bits === !o.short) throw Error();
    if (o.platz !== undefined && !(str(o.platz, 9) && /^[A-ZÄÖÜ0-9-]+$/.test(o.platz))) throw Error();
    return { label: { title: o.title, color: o.color, bits: o.bits, short: o.short, ...(o.platz ? { platz: o.platz } : {}) }, copies: number(o.copies) };
  };
  return { remember, render, show, print, number, pack, unpack };
})();
