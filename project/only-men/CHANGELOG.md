# Änderungen

## Unveröffentlicht – Umzug in das Monorepo PolaroidK/Knuddels

- OnlyMen liegt als Bereich `project/only-men` im gemeinsamen Repository. Tag-Schema `only-men/v<Version>`, Workflow `only-men-ci.yml`, temporäre Ausgaben unter `build/only-men/` im Repository-Stamm.
- Gemeinsame Emulator-Laufzeit aus `project/emulator` statt eines Submoduls; offizielle Knuddels-Referenzen als Submodule unter `project/api`. Die Emulator-Verteilung über Deploy-Keys entfällt.
- Prüfberichte vom 28. Oktober 2026 entfernt; der Korrekturstand steht in der Plattformreferenz. App-Version 1.0 / Build 1 und der FTP-Stand unter `dist/` bleiben unverändert.

## 1.0 / Build 1 – Starter-Stand, 14. November 2026

- Vollständigen vorhandenen Funktionsstand als einzigen Starter-Stand mit öffentlicher App-Version 1.0 und positiver eigener Buildnummer 1 zusammengeführt. npm führt dazu 1.0.0; künftige öffentliche Versionen bleiben X.X.
- README mit vorhandenem Logo und Nutzer-/Betreibereinstieg, vollständige Agentenregeln nach Standard 7 sowie Dokumentation, echte Vorschau und reproduzierbaren Aufnahmeweg angeglichen.
- project-/build-/dist-Struktur und atomare Build-Kandidaten erhalten; Der vollständige FTP-Kandidat wird unter build/only-men/dist erzeugt. Bestehende Funktionen, Gestaltung, Rollen, Altersprüfung und Datenschutz bleiben erhalten.
- Automatische Updates deaktiviert. Beide internen Updateeinstiege verlangen eine geänderte App-Version, eine höhere Buildnummer und das erwartete vollständige Dateiinventar vor dem Update-Neustart.
- Wiederholungs-, Fehler-, Rechte- und Shutdown-Schutz sowie gezielte Versions- und AppRunner-Gegenproben ergänzt. Grenzen von Dateiabgleich und erstmaliger Installation ausdrücklich dokumentiert.
- CI, Fach-, Plattform-, Browser- und Emulatorprüfungen sowie Header-/Keepalive-Integration aufeinander abgestimmt; lokale Testdaten bleiben isoliert. Kein Live-FTP-Upload oder echter Knuddels-Neustart.
