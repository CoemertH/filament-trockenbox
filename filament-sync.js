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

  let fb, auth, db, user, remote, stop, timer, sent, flushing = false, leaving = false, running = false, again = false, waiting = false, lastEdit = 0;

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
    if (!e.target.closest("dialog,#gate,.name-neu") && e.target.type !== "search") lastEdit = Date.now();
  }, true);
  window.addEventListener("hashchange", () => (lastEdit = 0));
  const editing = () =>
    Date.now() - lastEdit < 10 * 60e3 || !!document.querySelector("dialog[open],.raster,.getragen,.faecher") ||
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
    const who = user, ref = stateDoc();
    try {
      const base = readBase(), local = localRecords();
      let result = mergeRecords(base, local, remote?.records ?? {});
      if (!remote || !same(result.records, remote.records)) {
        checkSize(result.records);
        const done = await fb.runTransaction(db, async (t) => {
          if (user !== who) throw Error("Das Konto hat gewechselt.");
          const snap = await t.get(ref);
          const now = snap.exists() ? checkDoc(snap.data()) : { revision: 0, records: {} };
          result = mergeRecords(base, local, now.records);
          if (snap.exists() && same(result.records, now.records)) return now;
          checkSize(result.records); // Der Cloudstand kann inzwischen gewachsen sein.
          const next = { schema: 1, revision: now.revision + 1, records: result.records };
          t.set(ref, { ...next, updatedAt: fb.serverTimestamp() });
          return next;
        });
        if (user !== who) return;
        remote = done;
      }
      sent = local; // Alles von hier steckt jetzt im Cloudstand.
      if (flushing) return;
      if (!same(localRecords(), local)) again = true;
      else if (same(result.records, local)) {
        if (result.conflicts) hintNow(result.conflicts);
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
      if (e.code === "permission-denied") recheck(true);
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
      "permission-denied": "Zugriff verweigert. Vielleicht ist dein Zugang gesperrt.",
      "unavailable": "Offline. Änderungen werden später übertragen.",
      "auth/network-request-failed": "Keine Verbindung zum Internet.",
      "auth/invalid-credential": "E-Mail-Adresse oder Passwort stimmt nicht.",
      "auth/invalid-email": "Bitte prüfe die E-Mail-Adresse.",
      "auth/user-disabled": "Dieses Konto wurde gesperrt.",
      "auth/email-already-in-use": "Zu dieser E-Mail-Adresse gibt es schon ein Konto. Melde dich an. Hast du es nicht selbst angelegt, tippe dort auf „Passwort vergessen“ und vergib ein neues.",
      "auth/weak-password": "Das Passwort ist zu kurz. Nimm mindestens 8 Zeichen.",
      "auth/admin-restricted-operation": "Neue Konten sind gerade nicht freigeschaltet.",
      "auth/operation-not-allowed": "Neue Konten sind gerade nicht freigeschaltet.",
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
    auth.languageCode = "de";
    auth.onAuthStateChanged(entered);
  }

  /* ---------- Zugang nur mit Einladung ----------
     Die eigentliche Sperre sind die Firestore-Regeln. Hier wird nur angezeigt, was sie erlauben. */
  const ACCESS = "fb-sync-zugang", OWNER = "fb-sync-konto", INVITE = "fb-sync-einladung", root = document.documentElement;
  // Geräte aus der Zeit vor den Konten haben nur eine Vergleichsbasis und noch keinen Eigentümer.
  const known = () => !!store.getItem(ACCESS) || (!store.getItem(OWNER) && Object.keys(store).some((k) => k.startsWith("fb-sync-base:")));
  const mailId = (m) => String(m).trim().toLowerCase();
  // Der Code aus der Einladung: zwölf Zeichen in drei Gruppen, ohne leicht verwechselbare Zeichen.
  const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const newCode = () => [...crypto.getRandomValues(new Uint8Array(12))].map((x, i) => (i && i % 4 === 0 ? "-" : "") + LETTERS[x % 32]).join("");
  const cleanCode = (s) => (String(s).toUpperCase().match(/[A-Z0-9]/g) ?? []).join("").replace(/^(.{4})(.{4})(.{4})$/, "$1-$2-$3");
  const linked = /^#einladung=([\w-]+)/.exec(location.hash);
  if (linked) { store.setItem(INVITE, cleanCode(linked[1])); history.replaceState(null, "", "#einladung"); }
  // Dieses Fenster zeigt immer nur den Bestand eines Kontos. Wechselt es, wird neu geladen: Eingaben, Dialoge und laufende Anfragen sind dann weg.
  let tab, seen = store.getItem(OWNER) ?? "";
  function restart() { leaving = true; stop?.(); stop = null; clearTimeout(timer); user = null; root.toggleAttribute("data-gate", true); location.reload(); }
  window.addEventListener("storage", (e) => { if ((e.key === OWNER || e.key === null) && seen && (store.getItem(OWNER) ?? "") !== seen && !leaving) restart(); });
  let gate = "", mode = /^#einladung/.test(location.hash) ? "neu" : "";
  function lock(why) { if (why === "anmelden" && gate === why && $("gate-body").querySelector("form")) return; /* Angefangene Eingabe bleibt stehen. */ if (why && dialog.open) dialog.close(); gate = why; root.toggleAttribute("data-gate", !!why); if (!why) { document.activeElement?.closest?.("#gate") && document.activeElement.blur(); $("gate-body")?.replaceChildren(); } render(); }
  // „admin“, „gast“ oder „nein“. Eine Bestätigungs-E-Mail gibt es nicht, der Einladungscode genügt.
  async function access(u) {
    try { await fb.getDocsFromServer(fb.query(fb.collection(db, "einladungen"), fb.limit(1))); return "admin"; }
    catch (e) { if (e.code !== "permission-denied") throw e; }
    if (await allowed(u)) return "gast";
    const code = store.getItem(INVITE);
    return code && (await redeem(u, code)) && (await allowed(u)) ? "gast" : "nein";
  }
  const refused = (e) => { if (e.code !== "permission-denied") throw e; return false; };
  const allowed = (u) => fb.getDocFromServer(fb.doc(db, "users", u.uid, "library", "state")).then(() => true, refused);
  const redeem = (u, code) => fb.setDoc(fb.doc(db, "zugang", u.uid), { code }).then(() => { store.removeItem(INVITE); return true; }, refused);
  // Wird der Zugang gesperrt, während die App offen ist, soll sie das von selbst merken.
  let checked = 0;
  async function recheck(now) {
    const u = user;
    if (!u || friends.admin || (!now && Date.now() - checked < 60e3)) return;
    checked = Date.now();
    try { if (!(await allowed(u)) && user === u) entered(u); } catch { /* ohne Netz später */ }
  }
  setInterval(recheck, 5 * 60e3);
  // Alter Bestand ohne Eigentümer: Er gehört nur dann sicher diesem Konto, wenn allein dieses Konto hier abgeglichen hat.
  const unsure = (u) => {
    if (store.getItem(OWNER) || !Object.keys(localRecords()).length) return "";
    const bases = Object.keys(store).filter((k) => k.startsWith("fb-sync-base:"));
    return bases.some((k) => k !== "fb-sync-base:" + u.uid) ? "fremd" : bases.length ? "" : "offen";
  };
  async function entered(u) {
    if (leaving) return;
    const id = u?.uid ?? "";
    if ((tab && tab !== id) || (id && seen && seen !== id && store.getItem(OWNER) === id)) return restart();
    tab = id;
    stop?.(); stop = null; clearTimeout(timer);
    user = null;
    remote = undefined;
    friends.admin = false;
    if (!u) { status("Nicht angemeldet.", "off"); return lock("anmelden"); }
    status("Wird abgeglichen …", "busy");
    let a;
    try { a = await access(u); }
    catch (e) {
      if (auth.currentUser !== u || leaving) return;
      status(errorText(e), "off");
      // Ohne Netz darf weiterarbeiten, wer auf diesem Gerät schon Zugang hatte.
      if (store.getItem(OWNER) ? store.getItem(OWNER) !== u.uid || !store.getItem(ACCESS) : !store.getItem("fb-sync-base:" + u.uid) || unsure(u)) return lock("offline");
      a = "offline";
    }
    if (auth.currentUser !== u || leaving) return;
    if (a === "nein") { if (store.getItem(OWNER) === u.uid) store.removeItem(ACCESS); return lock(a); }
    const mine = owner(u);
    if (mine === null) return;
    if (!mine) return leave();
    store.setItem(ACCESS, u.uid);
    user = u;
    if (/^#einladung/.test(location.hash)) location.hash = "bestand";
    lock("");
    if (dialog.open) render();
    if (a === "admin") { friends.admin = true; document.dispatchEvent(new Event("filament-freunde")); }
    stop = fb.onSnapshot(stateDoc(), { includeMetadataChanges: true }, (snap) => {
      if (user !== u || snap.metadata.hasPendingWrites) return;
      if (snap.metadata.fromCache) return status(errorText({ code: "unavailable" }), "off");
      try { remote = snap.exists() ? checkDoc(snap.data()) : null; }
      catch (e) { remote = undefined; return status(errorText(e), "error"); }
      sync();
    }, (e) => { status(errorText(e), "error"); if (e.code === "permission-denied") recheck(true); });
  }
  // Überträgt, was noch aussteht. Liefert, ob alles in der Cloud angekommen ist.
  async function flush() {
    const open = () => !sent || !same(localRecords(), sent);
    flushing = true; clearTimeout(timer);
    try { for (let i = 0; i < 40 && open() && navigator.onLine; i++) { sync(); await new Promise((r) => setTimeout(r, 250)); } } finally { flushing = false; }
    return !open();
  }
  // Beim Abmelden geht der Bestand von diesem Gerät. Er liegt in der Cloud und kommt nach dem Anmelden wieder.
  async function leave() {
    const had = !!user;
    if (had && !(await flush()) && !confirm("Deine letzten Änderungen sind noch nicht übertragen. Meldest du dich jetzt ab, gehen sie verloren. Trotzdem abmelden?")) return sync();
    leaving = true;
    try { await fb.signOut(auth); } catch (e) { leaving = false; throw e; }
    stop?.(); stop = null; clearTimeout(timer); user = null; remote = undefined;
    if (had) wipe();
    history.replaceState(null, "", location.pathname);
    location.reload();
  }
  // Entfernt den ganzen Bestand samt aufgehobenen älteren Ständen von diesem Gerät.
  function wipe() {
    for (const k of Object.keys(store)) if (k.startsWith("filament-") || k.startsWith("fb-sync-") || k === "vorher") store.removeItem(k);
    sessionStorage.clear();
  }
  // Zwei Konten auf einem Gerät: Der Bestand des einen darf nie in das andere Konto geraten.
  function owner(u) {
    const last = store.getItem(OWNER), old = unsure(u);
    // Nein heißt: abmelden, der alte Bestand bleibt unberührt liegen.
    if (old === "offen" && !confirm("Auf diesem Gerät liegt schon ein Bestand, der noch zu keinem Konto gehört. Ist es deiner? Mit OK kommt er in dein Konto. Mit Abbrechen wirst du abgemeldet und es ändert sich nichts.")) return false;
    if ((last && last !== u.uid) || old === "fremd") {
      if (Object.keys(localRecords()).length && !confirm("Auf diesem Gerät liegt noch der Bestand eines anderen Kontos. Er wird jetzt von diesem Gerät entfernt. Im anderen Konto bleibt alles, was schon abgeglichen war. Fortfahren?")) return false;
      wipe();
      store.setItem(OWNER, u.uid); store.setItem(ACCESS, u.uid);
      restart(); // Die Ansicht zeigt sonst noch den alten Bestand.
      return null;
    }
    store.setItem(OWNER, u.uid);
    seen = u.uid; window.Daten?.konto(u.uid);
    return true;
  }
  // Leert zuerst den Cloudstand und löscht dann das Konto und den Bestand auf diesem Gerät.
  async function removeAccount(password) {
    const u = auth.currentUser, ref = fb.doc(db, "users", u.uid, "library", "state"), had = !!user, admin = friends.admin;
    await fb.reauthenticateWithCredential(u, fb.EmailAuthProvider.credential(u.email, password));
    if (auth.currentUser !== u) throw Error("Das Konto hat gewechselt.");
    stop?.(); stop = null; clearTimeout(timer); user = null; remote = undefined; leaving = true;
    try {
      if (had) await fb.runTransaction(db, async (t) => {
        const snap = await t.get(ref);
        if (snap.exists()) t.set(ref, { schema: 1, revision: snap.data().revision + 1, records: {}, updatedAt: fb.serverTimestamp() });
      });
      await fb.deleteDoc(fb.doc(db, "zugang", u.uid));
      if (!admin) await fb.deleteDoc(ref); // Geht nur ohne Zugang, deshalb zuletzt.
      await fb.deleteUser(u);
    } catch (e) { leaving = false; throw Error("Das Konto ist noch nicht ganz gelöscht. Lade die App neu und versuche es noch einmal. (" + errorText(e) + ")"); }
    // Liegt hier der Bestand eines anderen Kontos, bleibt er unberührt.
    if (store.getItem(OWNER) ? store.getItem(OWNER) === u.uid : store.getItem("fb-sync-base:" + u.uid)) wipe();
    sessionStorage.setItem("fb-sync-weg", "1");
    location.reload();
  }
  // Einladungen verwalten. Die Regeln erlauben das nur dem Betreiberkonto.
  const friends = (window.FilamentFreunde = {
    admin: false,
    async list() { return (await fb.getDocsFromServer(fb.collection(db, "einladungen"))).docs.map((d) => ({ mail: d.id, name: String(d.data().name || ""), code: String(d.data().code || "") })).sort((a, b) => (a.name || a.mail).localeCompare(b.name || b.mail, "de")); },
    // Wer schon eingeladen ist, behält seinen Code. Sonst wäre der Zugang plötzlich weg.
    async add(mail, name) {
      const ref = fb.doc(db, "einladungen", mailId(mail)), old = await fb.getDocFromServer(ref), code = (old.exists() && old.data().code) || newCode();
      await fb.setDoc(ref, { name: String(name).trim().slice(0, 80), code, am: fb.serverTimestamp() });
      return code;
    },
    remove: (mail) => fb.deleteDoc(fb.doc(db, "einladungen", mailId(mail))),
    errorText,
  });

  const el = (tag, text, props) => Object.assign(document.createElement(tag), text ? { textContent: text } : {}, props);
  function render() {
    const at = gate ? $("gate-body") : body, say = gate ? $("gate-message") : message, put = (...x) => at.replaceChildren(...x);
    if (!gate && !dialog.open) return;
    say.textContent = "";
    const act = (text, run, className = "action-secondary") => { const b = el("button", text, { type: "button", className }); b.onclick = async () => { b.disabled = true; say.textContent = ""; try { await run(); } catch (err) { say.textContent = errorText(err); } b.disabled = false; }; return b; };
    if (!config) return put(
      el("p", "Der Abgleich zwischen den Geräten ist noch nicht eingerichtet. Bis dahin speichert die App nur auf diesem Gerät."),
      el("p", "Über „Datensicherung“ kannst du deinen Bestand jederzeit auf ein anderes Gerät übertragen."));
    const remove = () => {
      const f = el("form"), p = el("input", "", { type: "password", required: true, autocomplete: "current-password" }), l = el("label", "Passwort zur Bestätigung"), yes = el("button", "Konto endgültig löschen", { type: "submit", className: "action-danger" });
      say.textContent = "";
      l.append(p); f.append(l, yes, act("Behalten", render));
      f.onsubmit = async (e) => {
        e.preventDefault(); yes.disabled = true; say.textContent = "";
        try { await removeAccount(p.value); } catch (err) { say.textContent = errorText(err); yes.disabled = false; if (!user && !gate) setTimeout(() => location.reload(), 4000); }
      };
      put(el("p", "Dein Konto und dein Bestand werden gelöscht, in der Cloud und auf diesem Gerät. Das lässt sich nicht rückgängig machen. Melde dich vorher auf deinen anderen Geräten ab, dann ist er auch dort weg. Möchtest du ihn behalten, erstelle zuerst unter „Datensicherung“ eine Datei."), f);
      p.focus();
    };
    if (user && !gate) {
      const now = el("p", document.querySelector("[data-sync-status]").textContent);
      now.dataset.syncStatus = "";
      return put(now, el("p", "Angemeldet als " + user.email), act("Abmelden", async () => { if (confirm("Abmelden? Dein Bestand wird von diesem Gerät entfernt. Er bleibt in der Cloud und erscheint wieder, sobald du dich anmeldest.")) { say.textContent = "Letzte Änderungen werden übertragen …"; await leave(); } }, "action-danger"), act("Konto löschen", remove));
    }
    const who = auth?.currentUser;
    if (gate === "offline") return put(el("p", "Keine Verbindung. Zum ersten Anmelden brauchst du Internet."), act("Noch einmal versuchen", () => location.reload()), act("Abmelden", leave));
    if (gate === "nein" && who) {
      const f = el("form"), c = el("input", "", { required: true, maxLength: 20, autocomplete: "off", spellcheck: false, placeholder: "XXXX-XXXX-XXXX" }), l = el("label", "Einladungscode"), yes = el("button", "Einladung einlösen", { type: "submit" });
      c.autocapitalize = "characters"; l.append(c); f.append(l, yes);
      f.onsubmit = async (e) => {
        e.preventDefault(); yes.disabled = true; say.textContent = "";
        try { if (await redeem(who, cleanCode(c.value))) await entered(who); else say.textContent = "Der Code passt nicht zu " + who.email + ". Prüfe den Code und ob die Einladung an diese Adresse ging."; } catch (err) { say.textContent = errorText(err); }
        yes.disabled = false;
      };
      return put(el("p", "Für " + who.email + " gibt es keine gültige Einladung. Gib den Code aus deiner Einladung ein oder frag die Person, die dich eingeladen hat."), f,
      act("Noch einmal prüfen", () => entered(who)), act("Mit anderem Konto anmelden", leave), act("Konto löschen", remove));
    }
    const neu = mode === "neu", form = el("form"), mail = el("input", "", { type: "email", required: true, autocomplete: "username" }),
      pass = el("input", "", { type: "password", required: true, autocomplete: neu ? "new-password" : "current-password", minLength: neu ? 8 : 0 }),
      go = el("button", neu ? "Konto anlegen" : "Anmelden", { type: "submit" });
    for (const [t, i] of [["E-Mail-Adresse", mail], [neu ? "Passwort, mindestens 8 Zeichen" : "Passwort", pass]]) { const l = el("label", t); l.append(i); form.append(l); }
    form.append(go, act(neu ? "Ich habe schon ein Konto" : "Ich habe eine Einladung", () => { mode = neu ? "" : "neu"; render(); }));
    if (!neu) form.append(act("Passwort vergessen", async () => {
      if (!mail.reportValidity()) return;
      await connect();
      await fb.sendPasswordResetEmail(auth, mail.value.trim());
      say.textContent = "Falls es ein Konto zu dieser Adresse gibt, ist eine E-Mail unterwegs.";
    }));
    form.onsubmit = async (e) => {
      e.preventDefault();
      go.disabled = true;
      say.textContent = "";
      try {
        await connect();
        await (neu ? fb.createUserWithEmailAndPassword : fb.signInWithEmailAndPassword)(auth, mail.value.trim(), pass.value);
        pass.value = ""; mode = "";
        if (dialog.open) dialog.close();
      } catch (err) { say.textContent = errorText(err); }
      go.disabled = false;
    };
    const info = el("p", neu ? "Nimm die E-Mail-Adresse, an die deine Einladung ging, und denk dir ein Passwort aus. Andere Nutzer sehen deinen Bestand nicht. Gespeichert wird er bei Google Firebase im Projekt des Betreibers, der technisch darauf zugreifen kann. " : "Die Filamentbibliothek gibt es nur mit Einladung. Melde dich auf allen Geräten mit demselben Konto an.");
    if (neu) info.append(el("a", "Datenschutzhinweise", { href: "./datenschutz.html" }));
    put(info, form);
    if (sessionStorage.getItem("fb-sync-weg")) { sessionStorage.removeItem("fb-sync-weg"); say.textContent = "Dein Konto und dein Bestand sind gelöscht."; }
  }

  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-sync-open]")) { dialog.showModal(); render(); }
    else if (e.target === dialog) dialog.close();
  });
  $("sync-close").onclick = () => dialog.close();

  function hintNow(n) {
    document.querySelector(".sync-hint")?.remove();
    const note = el("p", "Beide Geräte hatten dieselbe Angabe geändert (" + n + "×). Bitte prüfe kurz, was du zuletzt bearbeitet hast.", { className: "work-panel sync-hint" });
    note.setAttribute("role", "alert");
    (document.querySelector("main>header") ?? document.querySelector("main").firstElementChild).after(note);
  }
  const hint = sessionStorage.getItem("fb-sync-hinweis");
  if (hint) {
    sessionStorage.removeItem("fb-sync-hinweis");
    window.addEventListener("load", () => hintNow(hint));
  }

  if (config && !known()) lock("anmelden"); // Vor der ersten Anzeige, damit nichts aufblitzt.
  if (!config) status("Noch nicht eingerichtet. Nur auf diesem Gerät gespeichert.", "off");
  else {
    status("Wird verbunden …", "busy");
    const start = () => connect().catch(() => status(errorText({ code: "unavailable" }), "off"));
    window.addEventListener("load", start);
    const back = () => (fb ? (sync(), recheck()) : start());
    window.addEventListener("online", back);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) back(); });
  }
})();
