# Filamentbibliothek

Web-App für Filamente, Rollen, Lagerorte, Trocknung und Druckwerte. Läuft auf iPhone und Mac, auch offline.

Grundlage ist die veröffentlichte Version 36. `filament-runtime.js` stammt daraus und ist minimiert. Neu in Version 37:

| Datei | Aufgabe |
|---|---|
| `ios.css` | Aussehen, hell und dunkel |
| `filament-shell.js`, `sw.js` | Tableiste, Offline-Betrieb |
| `filament-sync.js`, `filament-merge.js` | Automatischer Geräteabgleich |
| `filament-config.js` | Zugang zum eigenen Firebase-Projekt |
| `firestore.rules` | Zugriffsregeln, in der Firebase-Konsole einfügen |

Bei Änderungen die Versionsnummer in `index.html` und `sw.js` erhöhen. QR-Adressen und Karten-IDs nicht ändern, sie stehen auf gedruckten Etiketten.
