// Kleine Druckseite: bekommt genau ein Etikett über die Adresse, braucht keine Anmeldung und keinen Bestand.
(async () => {
  "use strict";
  const core = window.FilamentLabel, $ = (id) => document.getElementById(id), status = $("status"), print = $("print");
  let made;
  try {
    const { label, copies } = core.unpack(new URLSearchParams(location.search).get("e") ?? "");
    made = await core.render(label);
    $("box").hidden = false; $("copies").value = copies; core.show($("label"), made);
  } catch { $("hint").textContent = "Hier fehlt das Etikett. Öffne die Filamentbibliothek und tippe dort auf „Etikett drucken“."; return; }
  if (!navigator.bluetooth) { $("hint").textContent = "Dieser Browser kann kein Bluetooth. Öffne die Seite am iPhone in Bluefy, am Mac in Chrome."; return; }
  $("hint").textContent = "Schalte den Drucker ein und beende die App des Herstellers. Warte nach dem Drucken, bis „gedruckt“ erscheint. Leuchtet der Drucker danach weiter blau, wische Bluefy in der App-Übersicht weg.";
  print.disabled = false;
  core.remember((m) => { $("known").textContent = m && "· " + m; });
  print.onclick = async () => {
    print.disabled = true;
    const copies = $("copies").value = core.number($("copies").value);
    await core.print(made, copies, (m) => { status.textContent = m; });
    print.disabled = false;
  };
})();
