# Änderungen

## Noch nicht veröffentlicht

- Hochgeladen wird ausschließlich über MyChannel Deploy aus der Freigabe von `project/tools/userapp-release.cjs`. Die eigenen FTP-Werkzeuge (`Publish-Ftp.ps1`, `Connect-MichaseckeFtp.ps1`, `Import-FtpCredential.ps1`, `create-ftp-deploy-plan.js`) und die npm-Skripte `ftp:upload`, `sync:upload` und `dev` sind entfallen.

- Die Bereichswurzel `project/michasecke` ist zugleich das npm-Paket; die innere Ebene `project/` entfällt. Der Testplan liegt als `testplan.json` in der Bereichswurzel, die npm-Version lautet wie die App-Version 1.1, und die Prüfung läuft im Workflow `michasecke-check.yml`.
- Die Tests folgen dem gemeinsamen Testmodell (`project/docs/TESTEN.md`): Grundlagen (Versionstor, Updates, Build, Speichern, Rechte) und ein App-Grundtest mit Kaffee-Aktion und Neustart laufen bei jedem Prüflauf, Funktionstests für Wohnzimmer und Oberfläche nur bei Änderung. Spiegeltests je Use Case, Quelltext-Regex-Tests und Doppelungen sind entfallen; eigener Testläufer, Syntaxprüfung je Datei sowie eigene Pfad- und Löschhelfer sind durch die gemeinsamen Werkzeuge ersetzt. Vorschau und Transportarchiv laufen nicht mehr bei jedem Push.

## Version 1.1 – 2. Dezember 2026

Tag `michasecke/v1.1`, Release „Knuddels-UserApp Michasecke 1.1“. Ausführlich in [RELEASE_NOTES.md](docs/RELEASE_NOTES.md).

- App-Version 1.1 / Build 2 (npm 1.1.0); Cache-Kennungen der Client-Dateien folgen der neuen Version.
- Entwicklungswerkzeuge löschen eigene Build-, Prüf- und Vorschaubestände unter `build/michasecke/` direkt statt über den Papierkorb (`tools/remove-build.js` ersetzt `tools/recycle-build.js`); Pfadprüfung und Verknüpfungsschutz bleiben, der FTP-Löschplan ist unverändert.
- Ungenutzte Altbestände entfernt: neun nicht eingebundene Wohnzimmer-PNGs (`cat-sofa-contact-*`, `living-fire`, `living-sofa-foreground-*`), der Persistenzschlüssel `profileTracks` und die wirkungslose Emulator-Variable `EMULATOR_SKIP_LOCAL_DELIVERY`; Doku ohne Playlist- und WAV-Erwähnung.

## Version 1.0 – 30. November 2026 – Monorepo

- In das gemeinsame Repository `PolaroidK/Knuddels` als Bereich `project/michasecke` übernommen; Tag-Schema `michasecke/v<Version>`, Workflow `michasecke-ci.yml`, temporäre Ausgaben unter `build/michasecke/`.
- Gemeinsame Emulator-Laufzeit (`project/emulator/Emulator`) und gemeinsame API-Submodule (`project/extern`) statt eigener Submodule; Emulator-Verteilung entfällt.
- Strukturprüfung auf die Bereichswurzel umgestellt; historisches Prüfprotokoll als Altbestand entfernt.
- Produktfunktionen, Version 1.0 / Build 1 und die Produktfunktionen sind unverändert.

## Version 1.0 – 14. November 2026

- Vollständigen bisherigen Funktionsstand als einzigen Starter-Commit mit Versionstag zusammengeführt.
- Standard und kanonische lokale Agentenregeln übernommen; echte reproduzierbare Vorschau unter project/docs/.
- Eigene Buildnummer 1 und gemeinsame Versionssperre für die vorhandenen Updatewege eingeführt. Öffentliche App-Version 1.0, npm-Version 1.0.0.
- Fehler-, Rechte-, Paket-, Shutdown- und Wiederholungsprüfungen ergänzt; Plattform-Autoupdates deaktiviert und bisher deaktivierten eigenen Monitor beibehalten.
- README, Projektpfade, CI, lokales Transportarchiv und Papierkorb-Bereinigung abgestimmt. Veraltete Dokumentationsangaben zu Playlist und Audioeinstellungen korrigiert.
- Vorhandene Gestaltung, Headerbar, Inhalts-Overlays, Verwaltungsrechte und Persistenz erhalten.
- Keine zusätzlichen GitHub-Release-Assets. Live-FTP und produktive Knuddels-Aktivierung bleiben getrennte Betreiberaufträge.
