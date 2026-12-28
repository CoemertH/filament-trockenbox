// Geräteabgleich über das eigene Firebase-Projekt.
// Der Bestand liegt immer zuerst auf dem Gerät. Die Cloud verteilt nur Änderungen.
(function () {
  "use strict";
  const SDK = "https://www.gstatic.com/firebasejs/12.19.0/firebase-";
  const { isKey, same, mergeRecords, recordsValid } = window.FilamentMerge;
  const config = window.FilamentCloudConfig;
  const store = window.localStorage;
  const $ = (id) => document.getElementById(id);
  const dialog = $("sync-dialog"), body = $("sync-body"), message = $("sync-message"), banner = $("sync-banner");

  let fb, auth, db, user, remote, stop, timer, running = false, again = false, waiting = false, lastEdit = 0;

  // Speicher für die App: verhält sich wie localStorage und meldet jede Änderung.
  window.FilamentStorage = new Proxy(store, {
    get(target, key) {
      if (key === "setItem") return (k, v) => { target.setItem(k, v); if (isKey(k)) changed(); };
      if (key === "removeItem") return (k) => { target.removeItem(k); if (isKey(k)) changed(); };
      const v = Reflect.get(target, key, target);
      return typeof v === "function" ? v.bind(target) : v;
    },
  });

  const localRecords = () =>
    Object.fromEntries(Object.keys(store).filter(isKey).map((k) => [k, store.getItem(k)]));
  const baseKey = () => "fb-sync-base:" + user.uid;
  function readBase() {
    try {
      const v = JSON.parse(store.getItem(baseKey()));
      return v && recordsValid(v) ? v : null;
    } catch { return null; }
  }

  function status(text, state) {
    document.querySelectorAll("[data-sync-status]").forEach((e) => (e.textContent = text));
    document.documentElement.dataset.sync = state;
  }
  function changed() {
    lastEdit = 0; // gespeichert, also keine offene Eingabe mehr
    if (!user) return;
    status("Änderung wird übertragen …", "busy");
    clearTimeout(timer);
    timer = setTimeout(sync, 600);
  }
  document.addEventListener("input", (e) => {
    if (!e.target.closest("dialog") && e.target.type !== "search") lastEdit = Date.now();
  }, true);
  window.addEventListener("hashchange", () => (lastEdit = 0));
  const editing = () =>
    Date.now() - lastEdit < 10 * 60e3 || !!document.querySelector("dialog[open]") ||
    (document.activeElement?.matches("input,textarea,select") ?? false) ||
    !$("filament-scanner").hidden;

  function checkDoc(d) {
    if (!d || d.schema !== 1 || !Number.isInteger(d.revision) || !recordsValid(d.records))
      throw Error("Der Cloudstand hat ein unbekanntes Format. Auf diesem Gerät wurde nichts geändert.");
    return d;
  }
  function checkSize(records) {
    if (new TextEncoder().encode(JSON.stringify(records)).length > 750000)
      throw Error("Der Bestand ist zu groß für den Abgleich. Bitte eine Datensicherung erstellen.");
  }
  const stateDoc = () => fb.doc(db, "users", user.uid, "library", "state");

  async function sync() {
    if (!user || remote === undefined) return;
    if (running) { again = true; return; }
    running = true;
    try {
      const base = readBase(), local = localRecords();
      let result = mergeRecords(base, local, remote?.records ?? {});
      if (!remote || !same(result.records, remote.records)) {
        checkSize(result.records);
        remote = await fb.runTransaction(db, async (t) => {
          const snap = await t.get(stateDoc());
          const now = snap.exists() ? checkDoc(snap.data()) : { revision: 0, records: {} };
          result = mergeRecords(base, local, now.records);
          if (snap.exists() && same(result.records, now.records)) return now;
          checkSize(result.records); // Der Cloudstand kann inzwischen gewachsen sein.
          const next = { schema: 1, revision: now.revision + 1, records: result.records };
          t.set(stateDoc(), { ...next, updatedAt: fb.serverTimestamp() });
          return next;
        });
      }
      if (!same(localRecords(), local)) again = true;
      else if (same(result.records, local)) {
        store.setItem(baseKey(), JSON.stringify(local));
        waiting = false;
        banner.hidden = true;
        status("Auf allen Geräten aktuell", "ok");
      } else if (editing()) {
        waiting = true;
        banner.hidden = false;
        status("Neuer Stand wartet", "busy");
      } else apply(result, local);
    } catch (e) {
      status(errorText(e), "error");
    } finally {
      running = false;
      if (again) { again = false; setTimeout(sync, 100); }
    }
  }

  // Übernimmt den zusammengeführten Stand und zeigt ihn an.
  function apply({ records, conflicts }, local) {
    // Alles oder nichts: Reicht der Speicher nicht, bleibt der bisherige Stand vollständig.
    const before = [], put = (k, v) => { before.push([k, store.getItem(k)]); v === null ? store.removeItem(k) : store.setItem(k, v); };
    try {
      if (Object.keys(local).length) put("fb-sync-vorher", JSON.stringify({ createdAt: new Date().toISOString(), records: local }));
      for (const k of Object.keys(local)) if (!(k in records)) put(k, null);
      for (const [k, v] of Object.entries(records)) if (local[k] !== v) put(k, v);
      put(baseKey(), JSON.stringify(records));
    } catch {
      before.reverse();
      for (const [k] of before) store.removeItem(k); // erst Platz schaffen, dann zurückschreiben
      for (const [k, v] of before) if (v !== null) store.setItem(k, v);
      throw Error("Der Speicher dieses Browsers ist voll. Der neue Stand wurde nicht übernommen, dein Bestand hier ist unverändert.");
    }
    if (conflicts) sessionStorage.setItem("fb-sync-hinweis", String(conflicts));
    location.reload();
  }
  banner.querySelector("button").onclick = () => {
    lastEdit = 0;
    document.activeElement?.blur();
    sync();
  };
  setInterval(() => { if (waiting && !editing()) sync(); }, 3000);

  function errorText(e) {
    return {
      "permission-denied": "Zugriff verweigert. Bitte die Firestore-Regeln prüfen.",
      "unavailable": "Offline. Änderungen werden später übertragen.",
      "auth/network-request-failed": "Keine Verbindung zum Internet.",
      "auth/invalid-credential": "E-Mail-Adresse oder Passwort stimmt nicht.",
      "auth/invalid-email": "Bitte prüfe die E-Mail-Adresse.",
      "auth/user-disabled": "Dieses Konto wurde gesperrt.",
      "auth/too-many-requests": "Zu viele Versuche. Bitte warte etwas.",
    }[e.code] || e.message || "Der Abgleich ist fehlgeschlagen.";
  }

  // Mehrere Auslöser kurz hintereinander teilen sich denselben Verbindungsaufbau. Scheitert er, darf es der nächste neu versuchen.
  let connecting;
  const connect = () => (connecting ??= open().catch((e) => { connecting = null; throw e; }));
  async function open() {
    const [a, b, c] = await Promise.all(["app", "auth", "firestore"].map((n) => import(SDK + n + ".js")));
    const app = a.initializeApp(config);
    db = c.getFirestore(app);
    auth = b.getAuth(app);
    fb = { ...b, ...c };
    auth.onAuthStateChanged((u) => {
      stop?.();
      user = u;
      remote = undefined;
      if (dialog.open) render();
      if (!u) return status("Nicht angemeldet. Nur auf diesem Gerät gespeichert.", "off");
      status("Wird abgeglichen …", "busy");
      stop = fb.onSnapshot(stateDoc(), { includeMetadataChanges: true }, (snap) => {
        if (snap.metadata.hasPendingWrites) return;
        if (snap.metadata.fromCache) return status(errorText({ code: "unavailable" }), "off");
        try { remote = snap.exists() ? checkDoc(snap.data()) : null; }
        catch (e) { remote = undefined; return status(errorText(e), "error"); }
        sync();
      }, (e) => status(errorText(e), "error"));
    });
  }

  const el = (tag, text, props) => Object.assign(document.createElement(tag), text ? { textContent: text } : {}, props);
  function render() {
    message.textContent = "";
    if (!config) {
      body.replaceChildren(
        el("p", "Der Abgleich zwischen iPhone und Mac ist noch nicht eingerichtet. Bis dahin speichert die App nur auf diesem Gerät."),
        el("p", "Über „Datensicherung“ kannst du deinen Bestand jederzeit auf ein anderes Gerät übertragen."));
      return;
    }
    if (user) {
      const out = el("button", "Abmelden", { type: "button", className: "action-danger" });
      out.onclick = async () => {
        if (!confirm("Abmelden? Dein Bestand bleibt auf diesem Gerät, wird aber nicht mehr abgeglichen.")) return;
        const key = baseKey();
        try { await fb.signOut(auth); store.removeItem(key); } catch (e) { message.textContent = errorText(e); }
      };
      const now = el("p", document.querySelector("[data-sync-status]").textContent);
      now.dataset.syncStatus = "";
      body.replaceChildren(now, el("p", "Angemeldet als " + user.email), out);
      return;
    }
    const form = el("form"), mail = el("input", "", { type: "email", required: true, autocomplete: "username" }),
      pass = el("input", "", { type: "password", required: true, autocomplete: "current-password" }),
      go = el("button", "Anmelden", { type: "submit" }), reset = el("button", "Passwort vergessen", { type: "button", className: "action-secondary" });
    for (const [t, i] of [["E-Mail-Adresse", mail], ["Passwort", pass]]) { const l = el("label", t); l.append(i); form.append(l); }
    form.append(go, reset);
    form.onsubmit = async (e) => {
      e.preventDefault();
      go.disabled = true;
      message.textContent = "";
      try {
        await connect();
        await fb.signInWithEmailAndPassword(auth, mail.value.trim(), pass.value);
        pass.value = "";
        dialog.close();
      } catch (err) { message.textContent = errorText(err); }
      go.disabled = false;
    };
    reset.onclick = async () => {
      if (!mail.reportValidity()) return;
      try {
        await connect();
        await fb.sendPasswordResetEmail(auth, mail.value.trim());
        message.textContent = "Falls es ein Konto zu dieser Adresse gibt, ist eine E-Mail unterwegs.";
      } catch (err) { message.textContent = errorText(err); }
    };
    body.replaceChildren(el("p", "Melde dich auf iPhone und Mac mit demselben Konto an. Danach zeigen beide denselben Bestand."), form);
  }

  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-sync-open]")) { render(); dialog.showModal(); }
    else if (e.target === dialog) dialog.close();
  });
  $("sync-close").onclick = () => dialog.close();

  const hint = sessionStorage.getItem("fb-sync-hinweis");
  if (hint) {
    sessionStorage.removeItem("fb-sync-hinweis");
    window.addEventListener("load", () => {
      const note = el("p", "Beide Geräte hatten dieselbe Angabe geändert (" + hint + "×). Bitte prüfe kurz die zuletzt bearbeiteten Rollen.", { className: "work-panel sync-hint" });
      note.setAttribute("role", "alert");
      document.querySelector("main").prepend(note);
    });
  }

  if (!config) status("Noch nicht eingerichtet. Nur auf diesem Gerät gespeichert.", "off");
  else {
    status("Wird verbunden …", "busy");
    const start = () => connect().catch(() => status(errorText({ code: "unavailable" }), "off"));
    window.addEventListener("load", start);
    window.addEventListener("online", () => (fb ? sync() : start()));
    document.addEventListener("visibilitychange", () => { if (!document.hidden) fb ? sync() : start(); });
  }
})();
