// Nur für die Testversion: holt eine Kopie des Bestands. Geschrieben wird ausschließlich unter „probe:“, nie in den echten Bestand und nie in die Cloud.
window.Probe = (() => {
  "use strict";
  const SDK = "https://www.gstatic.com/firebasejs/12.19.0/firebase-";
  let fb;
  async function connect() {
    if (fb) return fb;
    const [a, b, c] = await Promise.all(["app", "auth", "firestore"].map((n) => import(SDK + n + ".js")));
    const app = a.initializeApp(window.FilamentCloudConfig), auth = b.getAuth(app);
    await auth.authStateReady();
    return (fb = { ...b, ...c, auth, db: c.getFirestore(app) });
  }
  // Beispieldaten, damit man sofort alles ausprobieren kann. Die Mengen und Plätze sind erfunden.
  function sample() {
    const D = window.Daten, a = "00000000-0000-4000-8000-000000000001", b = "00000000-0000-4000-8000-000000000002", rest = [100, 60, 80, 20];
    const out = { "filament-lagerorte": [{ id: a, name: "Schrank", kuerzel: "S", platz: "14" }, { id: b, name: "Bambu Lab X2D", platz: "4", drucker: "x2d" }], "filament-drucker-meta": { __setup: '{"legacyX2d":true}' } };
    window.FilamentKarten.forEach((c, i) => { out[D.STOCK + c.id] = [{ ...D.newRoll(a), rest: rest[i % 4], fach: i + 1 }]; });
    out[D.PROJECTS] = [{ id: "00000000-0000-4000-8000-000000000003", name: "Beispiel: Stadtmodell", lines: window.FilamentKarten.filter((c) => /^sunlu-pla/.test(c.id)).map((c) => ({ cardId: c.id, label: c.title + " · " + c.color, gramm: "150" })) }];
    return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, JSON.stringify(v)]));
  }
  // Die Testseite spricht mit einem eigenen Hilfsprogramm, damit das echte unberührt bleibt.
  const hafen = location.hostname === "127.0.0.1" ? Number(localStorage.getItem("probe-hafen")) || 47653 : 47654;
  let guests = [{ mail: "freund@example.com", name: "Beispiel" }];
  window.FilamentFreunde = { admin: true, errorText: (e) => e.message, list: async () => guests, add: async (mail, name) => { const code = guests.find((g) => g.mail === mail)?.code || "ABCD-EFGH-2345"; guests = [...guests.filter((g) => g.mail !== mail), { mail, name, code }]; return code; }, remove: async (mail) => { guests = guests.filter((g) => g.mail !== mail); } };
  const begun = "probe-begonnen";
  if (!localStorage.getItem(begun)) { localStorage.setItem(begun, "1"); if (!window.Daten.keys().length) window.Daten.restore(sample()); }
  const real = () => Object.fromEntries(Object.keys(localStorage).filter((k) => k.startsWith("filament-")).map((k) => [k, localStorage.getItem(k)]));
  function page({ h, head, note, button, field, toast, go, ask, D }) {
    head("Kopie laden", "einstellungen", "", "", "Einstellungen");
    const status = h("p", { class: "note", role: "status" });
    async function take(records) {
      if (D.cards().length && !await ask("Testdaten ersetzen?", "Was du in der Testversion ausprobiert hast, wird dadurch ersetzt.", [["ja", "Ersetzen", ""], ["", "Abbrechen"]])) return;
      try { if (D.restore(D.checkBackup({ version: 1, records }))) { toast("Geladen. Probier alles in Ruhe aus."); go("bestand"); } else status.textContent = "Die Kopie konnte nicht gespeichert werden."; }
      catch (e) { status.textContent = e.message; }
    }
    async function cloud() {
      const snap = await fb.getDoc(fb.doc(fb.db, "users", fb.auth.currentUser.uid, "library", "state"));
      const d = snap.exists() ? snap.data() : null;
      if (!d?.records || !Object.keys(d.records).length) throw Error("In deinem Konto liegt noch kein Bestand.");
      await take(d.records);
    }
    const mail = h("input", { type: "email", required: true, autocomplete: "username" }), pass = h("input", { type: "password", required: true, autocomplete: "current-password" });
    const form = h("form", { class: "card", hidden: true, onsubmit: async (e) => {
      e.preventDefault(); status.textContent = "Wird angemeldet …";
      try { await fb.signInWithEmailAndPassword(fb.auth, mail.value.trim(), pass.value); pass.value = ""; form.hidden = true; status.textContent = ""; await cloud(); }
      catch (x) { status.textContent = /credential|password|user/.test(x.code ?? "") ? "E-Mail-Adresse oder Passwort stimmt nicht." : x.code ? "Das ging nicht. Bist du online?" : x.message; }
    } }, field("E-Mail-Adresse", mail), field("Passwort", pass), h("button", { class: "button" }, "Anmelden und Kopie laden"));
    const here = Object.keys(real()).some((k) => k.startsWith("filament-bestand:"));
    return [note("Die Testversion arbeitet mit einer eigenen Kopie. Ihre Änderungen werden nicht abgeglichen."),
      here && button("Kopie von diesem Gerät laden", () => take(real())),
      button("Kopie aus deinem Konto laden", async () => {
        status.textContent = "Wird verbunden …";
        try { await connect(); if (!fb.auth.currentUser) { form.hidden = false; status.textContent = "Melde dich mit demselben Konto an wie in deiner App."; mail.focus(); return; } status.textContent = ""; await cloud(); }
        catch (e) { status.textContent = e.code || !e.message || /fetch|import/i.test(e.message) ? "Keine Verbindung. Bist du online?" : e.message; }
      }, here ? "soft" : ""), form, status, h("h2", {}, "Oder ohne deinen Bestand"), button("Beispieldaten laden", () => take(sample()), "soft"), button("Leer anfangen und Einrichtung ausprobieren", () => take({}), "soft"), note("Du kannst auch unter „Datensicherung“ eine Sicherungsdatei einspielen.")];
  }
  return { hafen, page };
})();
