# Änderungen

## Noch nicht veröffentlicht

- Die Startdatei in der Bereichswurzel ist entfernt; der Quellstart steht als Befehl `dotnet run --project project/KCodeStudio.csproj` in `project/docs/ENTWICKLUNG.md`.
- Entwicklungswerkzeuge löschen eigene Zwischenstände, Prüfordner und ersetzte Installer direkt über `Remove-KCodePath` statt über den Windows-Papierkorb; Pfadgrenzen und Verknüpfungsschutz bleiben erhalten.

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
