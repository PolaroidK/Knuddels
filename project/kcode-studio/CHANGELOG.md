# Änderungen

## Noch nicht veröffentlicht

- Die mitinstallierten Lizenztexte der .NET- und Windows-Desktop-Laufzeit 10.0.14 stammen aus `licenses/` statt direkt aus den NuGet-Paketen; der Publish prüft, dass sie den gebündelten Runtime-Packs entsprechen. Neu: `THIRD_PARTY_NOTICES.md`.

## Version 1.1 – 4. Dezember 2026

- Der Installer ist jetzt ein Windows-Installationspaket `KCode-Studio-<Version>.msi` (WiX-Projekt `installer/KCodeStudio.Installer.wixproj`, gebaut über NuGet ohne lokal installierten Installer-Compiler) statt des Inno-Setups `KCode-Studio-Setup.exe`. Es installiert immer für alle Benutzer, ersetzt bei Updates die vorhandene Installation (MajorUpgrade) und legt einen Startmenü-Eintrag an; die optionale Desktop-Verknüpfung und der Startknopf am Ende des Setups entfallen.
- Hersteller ist jetzt Solvex: Programm (`Company`) und Installer (`Manufacturer`) tragen „Solvex“ statt „KCode Studio“. Der EXE-Name bleibt. KCode Studio speichert keine Daten und setzt weder Instanzsperre noch Autostart; daher gibt es nichts zu übernehmen.
- Neuer Installationsordner `C:\Program Files\Solvex\KCode Studio` (bisher `C:\Program Files\KCode Studio`). Das MSI entfernt eine Installation des früheren Setups (für alle Benutzer oder nur für das Konto) vor dem Kopieren still mit deren eigenem Deinstallationsprogramm.
- Versionsstelle, Hersteller, Produktname und Release-Asset stehen in `Directory.Build.props`.
- `build.ps1` legt nichts mehr unter `<Dokumente>\Releases` ab und hat keine Ausgabeparameter mehr; die geprüfte MSI bleibt unter `build/kcode-studio/release-check/`. Releases werden nur auf GitHub gebaut und veröffentlicht; Brieftaube ruft sie nach `<Dokumente>\Releases\Windows\KCode Studio\` ab.
- Die innere `project/`-Ebene ist aufgelöst; Quellen, Prüfprogramm und Werkzeuge liegen direkt in der Bereichswurzel, die als README.txt mitgelieferte Kurzanleitung liegt unter `installer/INSTALLATION.txt`. Prüfweg, Installer-Abnahme und Release laufen über `kcode-studio-windows.yml`; veröffentlicht wird manuell auf dem Versionstag.
- Die Startdatei in der Bereichswurzel ist entfernt; der Quellstart steht als Befehl `dotnet run --project KCodeStudio.csproj` in `docs/ENTWICKLUNG.md`.
- Entwicklungswerkzeuge löschen eigene Zwischenstände und Prüfordner direkt über `Remove-KCodePath` statt über den Windows-Papierkorb; Pfadgrenzen und Verknüpfungsschutz bleiben erhalten.

## Version 1.0 – 24. November 2026 – Starter-Release

- Regenbogen-Umlauf, kombinierte Formatierungen und das Einfügen von Roh-KCode
  korrigiert. Der Import erhält Fett, Kursiv und Ausrichtung. Vorschau und
  Ausgabe wenden die Regeln des Zielprofils gemeinsam an.
- Vollständigen C#/WPF-Funktionsstand als einheitlichen Starter 1.0
  zusammengeführt; MyChannel- und KCode-Verträge erhalten.

- Aktuellen Standard mit eindeutiger agent-rules.json übernommen, Releaseablage
  über Windows Known Folders eingerichtet und dauerhafte dist-Kopie ersetzt.
- Fensteraufbau, Menüs, Editor, Import, Vorschau und Export fachlich gegliedert;
  Zielprofile und KCode-Regeln erhalten.
- Wiederholbare echte README-Aufnahme, isolierte Installer- und Dateiprüfungen
  sowie Artefaktfrist von einem Tag mit automatischer Bereinigung ergänzt.

- Ausschließlich den Windows-Installer ausliefern. Offline-Kurzanleitung,
  MIT-Lizenz sowie Lizenztexte der gebündelten Laufzeit bleiben im installierten
  Programm. Der Quellstart per CMD bleibt erhalten.
