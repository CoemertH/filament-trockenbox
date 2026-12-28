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
  const real = () => Object.fromEntries(Object.keys(localStorage).filter((k) => k.startsWith("filament-")).map((k) => [k, localStorage.getItem(k)]));
  function page({ h, head, note, button, field, toast, go, ask, D }) {
    head("Kopie laden", "einstellungen", "", "", "Einstellungen");
    const status = h("p", { class: "note", role: "status" });
    async function take(records) {
      if (D.cards().length && !await ask("Kopie neu laden?", "Was du in der Testversion ausprobiert hast, wird durch die neue Kopie ersetzt.", [["ja", "Neu laden", ""], ["", "Abbrechen"]])) return;
      try { if (D.restore(D.checkBackup({ version: 1, records }))) { toast("Kopie geladen. Probier alles in Ruhe aus."); go("bestand"); } else status.textContent = "Die Kopie konnte nicht gespeichert werden."; }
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
      }, here ? "soft" : ""), form, status, note("Du kannst auch unter „Datensicherung“ eine Sicherungsdatei einspielen.")];
  }
  return { page };
})();
