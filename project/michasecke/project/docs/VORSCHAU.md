# Reproduzierbare Wohnzimmer-Vorschau

`UEBERBLICK.md` zeigt `project/docs/screenshots/wohnzimmer-vorschau.png` aus dem
gebauten Client. Aufnahme im Repository-Stamm:

```powershell
git submodule update --init -- project/api
npm ci --ignore-scripts --prefix project/emulator/project/Emulator
npm ci --ignore-scripts --prefix project/michasecke/project
npm run build --prefix project/michasecke/project
npm run capture:preview --prefix project/michasecke/project
```

Voraussetzungen: Node.js 24 und Microsoft Edge. Die gemeinsame Emulator-Laufzeit
liegt unter `project/emulator/project/Emulator` im selben Repository. Die Aufnahme
benötigt weder private FTP-Konfiguration noch eine persönliche Emulator-Registry.

Das versionierte Programm startet den tatsächlichen AppRunner der gemeinsamen
Emulator-Laufzeit mit separatem synthetischem Profil `BeispielGast`. Ein frischer
Headless-Edge-Kontext lädt ausschließlich `dist/www/` über einen eigenen Loopbackserver.
Clientereignisse werden an den tatsächlichen AppRunner geleitet, dessen Antworten
an den gebauten Client zurückgeliefert. Eine echte Kaffeeaktion wird ausgeführt.

Das Bild hat 1100 × 340 Pixel entsprechend der vorhandenen Headerbar-Höhe;
Sprache de-DE, Zeitzone Europe/Berlin und Beispielzeit sind festgelegt. Keine
Desktopaufnahme und keine echten Nutzerprofile. Externe Netzanforderungen werden
blockiert. JavaScript- und HTTP-Fehler sowie horizontaler Überlauf werden geprüft.

Die neue Datei entsteht unter `build/michasecke/preview-capture/wohnzimmer-vorschau.png`
im Repository-Stamm. Zuerst visuell prüfen, dann die bisherige versionierte Vorschau
sicher ersetzen. Entbehrliche Bilder und isolierte Testdaten gehören in den
Betriebssystem-Papierkorb. Die Aufnahme bestätigt gebauten Client und simulierte
Verbindung, keine native Knuddels- oder Geräteabnahme.
