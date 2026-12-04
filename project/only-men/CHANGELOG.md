# Änderungen

## Noch nicht veröffentlicht – Umzug in das Monorepo PolaroidK/Knuddels

- Lokale Einstellungen liegen unter `.local/only-men/`; beim Emulatorstart wird ein vorhandener Altbestand ohne Überschreiben übernommen.

- Die Tests folgen dem gemeinsamen Testmodell (`project/docs/TESTEN.md`): Grundlagen und ein Grundtest der Kernaktion am AppRunner laufen bei jedem Prüflauf, Funktionstests nur bei Änderung ihrer Einheit. Quelltext-Regex-Tests, Doppelungen, Browser- und Plattformabnahme sowie die Skripte `audit:platform`, `test:client` und `test:integration` sind entfallen; Schutztests für Altersverifikation, Rechte, Einwilligung und Datenlöschung bleiben. Eigene Pfad- und Löschhelfer sind durch die gemeinsamen Werkzeuge ersetzt.
- Entwicklungswerkzeuge löschen eigene Build- und Prüfbestände unter `build/only-men/` direkt statt über den Papierkorb (`tools/removeBuild.js` ersetzt `tools/recycleBuild.js`); Pfadprüfung und Verknüpfungsschutz bleiben.
- OnlyMen liegt als Bereich `project/only-men` im gemeinsamen Repository. Tag-Schema `only-men/v<Version>`, Workflow `only-men-ci.yml`, temporäre Ausgaben unter `build/only-men/` im Repository-Stamm.
- Gemeinsame Emulator-Laufzeit aus `project/emulator` statt eines Submoduls; offizielle Knuddels-Referenzen als Submodule unter `project/extern`. Die Emulator-Verteilung über Deploy-Keys entfällt.
- Prüfberichte vom 28. Oktober 2026 entfernt. App-Version 1.0 / Build 1 und der FTP-Stand unter `dist/` bleiben unverändert.
- Das stillgelegte Uploadskript `tools/onlymen-auto-upload.ps1` (unverschlüsseltes FTP, beobachtete den entfernten Ordner `dist/`) ist entfernt. Den automatischen Upload übernimmt MyChannel Deploy.
- Aufgeräumt: ungenutztes Hintergrundbild unter `assets/`, die zur Stammdatei doppelte `.gitattributes`, doppelte `.gitignore`-Einträge, die doppelte Workflowprüfung in `checkStructure.js`, die wirkungslose Emulator-Variable `EMULATOR_SKIP_LOCAL_DELIVERY` sowie datierte Abgleichsnotizen in Plattformreferenz und Entwicklungsdoku.

## Version 1.0 – 14. November 2026 – Starter-Stand

Build 1.

- Vollständigen vorhandenen Funktionsstand als einzigen Starter-Stand mit öffentlicher App-Version 1.0 und positiver eigener Buildnummer 1 zusammengeführt. npm führt dazu 1.0.0; künftige öffentliche Versionen bleiben X.X.
- README mit vorhandenem Logo und Nutzer-/Betreibereinstieg, vollständige Agentenregeln nach Standard 7 sowie Dokumentation, echte Vorschau und reproduzierbaren Aufnahmeweg angeglichen.
- project-/build-/dist-Struktur und atomare Build-Kandidaten erhalten; Der vollständige FTP-Kandidat wird unter build/only-men/dist erzeugt. Bestehende Funktionen, Gestaltung, Rollen, Altersprüfung und Datenschutz bleiben erhalten.
- Automatische Updates deaktiviert. Beide internen Updateeinstiege verlangen eine geänderte App-Version, eine höhere Buildnummer und das erwartete vollständige Dateiinventar vor dem Update-Neustart.
- Wiederholungs-, Fehler-, Rechte- und Shutdown-Schutz sowie gezielte Versions- und AppRunner-Gegenproben ergänzt. Grenzen von Dateiabgleich und erstmaliger Installation ausdrücklich dokumentiert.
- CI, Fach-, Plattform-, Browser- und Emulatorprüfungen sowie Header-/Keepalive-Integration aufeinander abgestimmt; lokale Testdaten bleiben isoliert. Kein Live-FTP-Upload oder echter Knuddels-Neustart.
