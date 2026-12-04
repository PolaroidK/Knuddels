<p align="center">
  <img src="assets/aet.png" alt="AntiExtremismusTool" width="120">
</p>

# AntiExtremismusTool (AET)

<p align="center">
  <img src="https://img.shields.io/badge/Platform-Windows%2011-0078D6?logo=windows&logoColor=white" alt="Windows 11">
  <img src="https://img.shields.io/badge/C%23%20%2F%20.NET%2010-512BD4?logo=dotnet&logoColor=white" alt="C# / .NET 10">
  <img src="https://img.shields.io/badge/UI-WPF-512BD4?logo=windows&logoColor=white" alt="WPF">
  <a href="https://github.com/PolaroidK/Knuddels/actions/workflows/anti-extremismus-tool-windows.yml"><img src="https://github.com/PolaroidK/Knuddels/actions/workflows/anti-extremismus-tool-windows.yml/badge.svg?branch=main" alt="AntiExtremismusTool (AET) prüfen"></a>
</p>

AntiExtremismusTool, ein Bereich des gemeinsamen Repositorys [Knuddels](../../README.md), unterstützt dich bei der lokalen Einordnung von Chattexten nach deinem vorhandenen Moderationskatalog. Die Windows-Anwendung zeigt passende Regeln, Fachbegriffe und Kontextsignale. Du prüfst den Zusammenhang selbst; AET führt keine Sanktionen aus und trifft keine automatische strafrechtliche Bewertung.

## Vorschau

<p align="center">
  <img src="docs/screenshots/kontextpruefung-beispiel.png" alt="AET ordnet einen neutralen synthetischen Beispieltext ein" width="820">
</p>

Die Aufnahme zeigt die echte WPF-Ansicht mit einem neutralen synthetischen Beispieltext und dem dazu ermittelten Ergebnis; sie enthält keine echten Chatverläufe.

## Funktionen

- 148 vorhandene Katalog-, Moderations-, Wissens- und Fallwissenseinträge lokal auswerten.
- Schlüsselwörter, Satzmuster sowie Bericht, Zitat, Frage, Distanzierung und Verneinung berücksichtigen.
- Mit **F7** das laufende Tool öffnen oder fokussieren; bei belegter Taste zeigt AET einen Hinweis.
- Bestätigtes eigenes Wissen hinzufügen und nach einer Rückfrage wieder entfernen.
- Eine einzige Instanz je Datenablage verwenden; ein erneuter Start öffnet das vorhandene Fenster.

Das Schließen des Fensters hält AET im Infobereich bereit. Dort lässt es sich wieder öffnen; **Beenden** beendet die Anwendung vollständig. Die Gestaltung übernimmt Pflaumenviolett, Lavendel, Elfenbein und Bernstein aus dem eigenen Logo – einschließlich Titelleiste, Wissensansichten, Auswahlfeldern und Kontextmenüs.

## Voraussetzungen und Installation

Voraussetzung ist **Windows 11 mit 64 Bit**; für die Installation sind Administratorrechte erforderlich. Die .NET-Laufzeit ist im Installer enthalten. Für die Nutzung brauchst du keine Entwicklungswerkzeuge, PowerShell, KI-Anbindung oder Internetverbindung.

1. Aus dem neuesten Release **AntiExtremismusTool <Version>** (Tag `anti-extremismus-tool/v<Version>`) unter [Releases](https://github.com/PolaroidK/Knuddels/releases) die unsignierte MSI `AntiExtremismusTool-<Version>.msi` herunterladen. Version 1.0 wurde noch als `AntiExtremismusTool-Setup-1.0.exe` ausgeliefert.
2. Die MSI öffnen und die Windows-Abfrage für die Installation bestätigen. Installiert wird für alle Benutzer nach `C:\Program Files\Solvex\AntiExtremismusTool`; eine Installation unter `Solvex\Anti-Extremismus-Tool` (bis Version 1.1) oder des früheren Setups (bis Version 1.0) entfernt der Installer dabei selbst.
3. Für den Anmeldestart im Infobereich die MSI stattdessen mit `msiexec /i AntiExtremismusTool-<Version>.msi AUTOSTART=1` installieren; ein bereits eingerichteter Anmeldestart wird übernommen.
4. AntiExtremismusTool über das Startmenü öffnen.

Das Repository ist privat; für den Download ist ein GitHub-Konto mit Zugriff erforderlich. Zum Aktualisieren die neue MSI ausführen; zur Deinstallation den Eintrag **AntiExtremismusTool** in den installierten Windows-Apps verwenden. Eigene Regeln bleiben dabei erhalten.

## Erste Schritte

1. Wortlaut und nötigen Gesprächskontext in **Chattext** einfügen.
2. **Einordnung prüfen** wählen oder **Strg+Enter** drücken.
3. **AET**, **Fachbegriffe** und **Einordnung** gemeinsam lesen. Die Hinweise nennen die gefundenen Regeln und ihre Begründungen.
4. Mit **Leeren** Eingabe und Ergebnis aus der Ansicht entfernen.

**JA** kennzeichnet einen klaren AET-Hinweis, **PRÜFEN** einen Kontextfall und **NEIN** eine Abgrenzung beziehungsweise einen regulären Meldefall. Rot, Gelb und Blau unterstützen diese Unterscheidung; die Bedeutung steht zusätzlich im Text. Ohne passenden Treffer bleibt das Ergebnis **PRÜFEN** – das ist keine Entwarnung. Katalogstufen dokumentieren die vorhandenen Projektregeln und lösen keine Maßnahme aus.

## Konfiguration und Daten

Unter **Wissen hinzufügen** Auslöser, Titel, Fachbegriff, Einordnungsstufe und Begründung hinterlegen. Die Voreinstellung behandelt den Auslöser als Wortlaut. Für einen regulären Ausdruck diese Auswahl ausschalten. Unter **Wissen verwalten** lassen sich eigene Regeln neu einlesen und nach Bestätigung entfernen; der eingebaute Katalog bleibt erhalten.

Ein vorhandener Wissensbestand aus `%LOCALAPPDATA%\AntiExtremismusTool` (bis Version 1.0) wird bei fehlender neuer Datei geprüft und bytegleich übernommen; sonst der ältere Bestand aus `AntiExtremisTool` oder `Knuddels-Aussage`. Nach erfolgreicher Übernahme wird die alte Datei gelöscht und der frühere Ordner entfernt, wenn er danach leer ist.

Eigene Regeln liegen lokal unter `%LOCALAPPDATA%\de.solvex.antiextremismustool\eigenes-wissen.json` und bleiben bei einer Deinstallation erhalten. Nur bestätigte Einordnungen speichern; keine privaten Chatverläufe in Wissensregeln übernehmen. Der eingegebene Chattext und die Ergebnisse werden von AET weder gespeichert noch übertragen. Es gibt keine externe Modellanfrage.

Eine beschädigte Wissensdatei oder ein zu langsames Muster erzeugt eine sichtbare Fehlermeldung. AET übernimmt dann keine unvollständige Einordnung. Weitere Hinweise stehen unter [Bedienung und Fehlerbehebung](docs/BEDIENUNG.md); die Sicherheitsgrenzen beschreibt [SECURITY.md](../../SECURITY.md).

## Entwicklung

Für einen Quellbuild werden **Windows x64**, das **.NET 10 SDK** und **PowerShell 7** benötigt; das WiX Toolset kommt als NuGet-Paket über das Installer-Projekt, lokal installierte Installer-Werkzeuge sind nicht nötig; private Schlüssel, GitHub-Secrets oder eine Anmeldung sind nicht nötig. Arbeitsverzeichnis für die Befehle ist `project/anti-extremismus-tool`; die Skripte unter `tools/` lösen ihre Pfade selbst auf und können von überall aufgerufen werden. Submodule werden für diesen Bereich nicht benötigt.

```powershell
git clone https://github.com/PolaroidK/Knuddels.git
cd Knuddels/project/anti-extremismus-tool
pwsh ../tools/dotnet-tests/Test-Stufen.ps1 -Bereich anti-extremismus-tool -Stufe 1
pwsh ../tools/dotnet-tests/Test-Stufen.ps1 -Bereich anti-extremismus-tool -Stufe 2
dotnet build installer/AntiExtremismusTool.Installer.wixproj -c Release -p:Version=1.1 -o ../../build/anti-extremismus-tool/package
```

Für einen festgelegten Stand `git clone --branch anti-extremismus-tool/v1.0 https://github.com/PolaroidK/Knuddels.git` verwenden. Stufe 1 prüft Katalog und Bereichsstruktur, Stufe 2 den Grundtest; der Build erzeugt die MSI `AntiExtremismusTool-<Version>.msi` unter `build/anti-extremismus-tool/package/`. Veröffentlichte EXE und MSI prüft Stufe 4; Installation, Update und Deinstallation prüft die gemeinsame Installer-Abnahme nur auf einem GitHub-Runner. Releases-Ablage: Brieftaube ruft den veröffentlichten GitHub-Release nach `<Dokumente>\Releases\Windows\AntiExtremismusTool\` ab; lokale Builds bleiben unter `build/anti-extremismus-tool/`.

Quellen und Build-Eingaben liegen in der Bereichswurzel, sämtliche temporären SDK- und Paketierungsdateien im Repository-Stamm unter `build/anti-extremismus-tool/`. Ein dauerhafter `dist/`-Ordner entfällt; die MSI ist ausschließlich ein Release-Asset. Der Workflow `anti-extremismus-tool-windows.yml` prüft jede Änderung des Bereichs mit den Stufen 1 bis 3; sein Release-Weg, manuell auf dem Tag `anti-extremismus-tool/v<Version>` gestartet, führt Stufe 4 aus und veröffentlicht die dabei gebaute MSI. Die ausführliche Anleitung steht unter [Entwicklung und Auslieferung](docs/ENTWICKLUNG.md).

## Hilfe und Mitwirken

- [Bedienung, F7, Infobereich und lokale Daten](docs/BEDIENUNG.md)
- [Kataloggrundlage und fachliche Grenzen](docs/KATALOG.md)
- [C#-Build, Funktionstests und MSI-Installer](docs/ENTWICKLUNG.md)
- [Designsystem und Logo](docs/DESIGN.md) sowie [Vorschau erneuern](docs/VORSCHAU.md)
- [Änderungsverlauf](CHANGELOG.md) und [Datenschutz und Sicherheitsgrenzen](../../SECURITY.md)

Fehler mit Programmversion, erwartetem und tatsächlichem Verhalten sowie einem synthetischen Beispieltext im [Issue-Tracker](https://github.com/PolaroidK/Knuddels/issues) melden und dabei den Bereich AntiExtremismusTool nennen; keine privaten Chatverläufe oder Zugangsdaten anhängen. Beiträge und Änderungen an fachlichen Regeln zunächst im Issue-Tracker abstimmen.

## Lizenz und Verantwortliche

Für den eigenen Programmcode ist keine Lizenz festgelegt; die Bedingungen für Weitergabe und Wiederverwendung sind offen. Die mitgelieferte .NET- und Windows-Desktop-Laufzeit behält ihre eigenen Lizenzen; Übersicht und Lizenztexte stehen in den [Drittanbieterhinweisen](THIRD_PARTY_NOTICES.md) und liegen auch im installierten Programm. Maintainer ist [PolaroidK](https://github.com/PolaroidK).
