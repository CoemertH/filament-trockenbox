# Filamentbibliothek

Web-App für Filamente, Rollen, Lagerorte, Trocknung, Druckwerte und Etiketten. Läuft auf iPhone und Mac, auch offline.

| Datei | Aufgabe |
|---|---|
| `index.html` | Alle Ansichten |
| `filament-runtime.js` | Kern: Bestand, Rollen, Lagerorte, Trocknung, Projekte, Drucker, Scannen, Datensicherung. Stammt aus Version 36 und ist minimiert, neuere Teile stehen lesbar darin |
| `filament-studio.js` | Übernahme aus Bambu Studio, Filament entfernen |
| `filament-label.js`, `filament-label-core.js` | Etikett zeichnen und auf dem Nelko P21 drucken |
| `etikett.html`, `etikett.js` | Druckseite für den Browser Bluefy am iPhone |
| `filament-sync.js`, `filament-merge.js` | Geräteabgleich über Firebase |
| `filament-config.js`, `firestore.rules` | Zugang und Zugriffsregeln. Die Regeln in der Firebase-Konsole einfügen |
| `filament-privacy.js` | Datensicherung verschlüsseln und herunterladen |
| `filament-shell.js`, `sw.js` | Tableiste, Fassungsprüfung, Offline-Betrieb |
| `filament.css`, `ios.css` | Grundlage und Aussehen, hell und dunkel |
| `filament-jsqr.js`, `filament-qrcode.js` | QR-Codes lesen und zeichnen (fremde Bibliotheken) |

Bei Änderungen erhöhen: `app-version` und `?v=` in `index.html`, `?v=` und Zwischenspeicher in `sw.js`, die Fassung in `etikett.html`. QR-Adressen und Karten-IDs nicht ändern, sie stehen auf gedruckten Etiketten.

