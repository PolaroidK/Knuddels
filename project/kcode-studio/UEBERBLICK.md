<p align="center">
  <img src="project/assets/kcode-studio.png" alt="Logo von KCode Studio" width="160">
</p>

# KCode Studio

<p align="center">
  <img src="https://img.shields.io/badge/Platform-Windows-0078D6?logo=windows&logoColor=white" alt="Windows">
  <img src="https://img.shields.io/badge/C%23%20%2F%20.NET%2010-512BD4?logo=dotnet&logoColor=white" alt="C# / .NET 10">
  <img src="https://img.shields.io/badge/UI-WPF-512BD4?logo=windows&logoColor=white" alt="WPF">
  <a href="https://github.com/PolaroidK/Knuddels/actions/workflows/kcode-studio-windows.yml"><img src="https://github.com/PolaroidK/Knuddels/actions/workflows/kcode-studio-windows.yml/badge.svg" alt="Windows CI"></a>
</p>

KCode Studio ist ein lokaler Windows-Editor für Knuddels-KCode und ein Bereich
des gemeinsamen Repositorys [Knuddels](../../README.md). Er hilft
Channel-Betreibern, Moderation und UserApp-Entwicklern, Texte zu formatieren,
die Vorschau zu prüfen und den erzeugten Code in das gewünschte Knuddels-Feld
zu kopieren. Eingabe, Live-Vorschau und KCode stehen in getrennten Bereichen.

## Vorschau

Editor, Live-Vorschau und erzeugter KCode mit synthetischem Beispieltext.

<p align="center">
  <img src="project/docs/screenshots/kcode-studio-vorschau.png" alt="KCode Studio mit Beispieltext, Live-Vorschau und erzeugtem KCode" width="820">
</p>

## Funktionen

- Markierte Textstellen per Rechtsklick mit Farben, Schriftgrößen, Fett,
  Kursiv und weiteren für das gewählte Ziel verfügbaren Optionen formatieren.
- Neun Zielkontexte verwenden: Channel, K3, MyChannel-Thema, Zusatzinfo,
  Makro, Wildspace, Bot-Nachricht, UserApp-Nachricht und Webseite/Forum.
- Bereits formatierten KCode beim Einfügen automatisch erkennen und
  weiterbearbeiten; die Erkennung lässt sich ausschalten.
- Mehrzeilige MyChannel-Themen und Zusatzinfos einschließlich Leerzeilen und
  Channelverweisen erzeugen. Der Zähler zeigt die Grenzen von 250 bzw.
  2.000 Zeichen an, ohne Inhalte abzuschneiden.
- KCode kopieren oder die Vorschau als PNG exportieren.
  Die Verarbeitung erfolgt lokal ohne Netzwerkzugriff zur Laufzeit.

## Voraussetzungen und Installation

Benötigt wird **Windows x64**. Die .NET-10-Laufzeit ist im Installer enthalten;
zur Benutzung sind weder SDK noch PowerShell nötig. Die Installation verlangt
Administratorrechte.

1. [KCode-Studio-Setup.exe für Version 1.0 herunterladen](https://github.com/PolaroidK/Knuddels/releases/download/kcode-studio/v1.0/KCode-Studio-Setup.exe).
   Das Repository ist privat; der Download benötigt ein GitHub-Konto mit Zugriff.
2. Setup ausführen und den Installationspfad bestätigen. Vorgabe ist
   `C:\Program Files\KCode Studio`. Eine Desktop-Verknüpfung ist optional.
3. **KCode Studio** über das Startmenü oder die Desktop-Verknüpfung öffnen.

Zum Aktualisieren das neue Setup ausführen. Die Deinstallation erfolgt über
**KCode Studio** in den installierten Windows-Apps.

## Erste Schritte

1. Oben bei **Zielkontext** zum Beispiel **MyChannel-Thema** auswählen.
   Beim Start ist zunächst **Bot-Nachricht** eingestellt.
2. Unter **1 · Text schreiben** `Hallo` eingeben, den Text markieren und
   im Rechtsklick-Menü **Fett** wählen.
3. In **2 · Live-Vorschau** die Wirkung prüfen. Unter **3 · Erzeugter KCode**
   steht für dieses Beispiel `_Hallo_`. Die Eingabe selbst bleibt unformatiert.
4. **KCode kopieren** wählen und die Ausgabe in das passende Knuddels-Feld
   einfügen. Mit **Vorschau als PNG** lässt sich stattdessen ein Bild speichern.

## Konfiguration und Daten

Der Editor speichert die Arbeit nicht automatisch als Dokument. Vor dem
Schließen den KCode kopieren und bei Bedarf extern sichern; ein PNG ist ein Bild.
Die Vorschau ist eine lokale Darstellung. Die tatsächliche Verarbeitung im
gewählten Knuddels-Ziel wird dadurch nicht live geprüft.

Die [Bedienungsanleitung](project/docs/BEDIENUNG.md) erklärt Import,
Zielwechsel und Formatierung. Die vollständige
[KCode-Support-Matrix](project/docs/KCODE-UNTERSTUETZUNG.md) trennt bestätigte
Zielregeln von unbestätigten Komponenten.

## Entwicklung

KCode Studio liegt im gemeinsamen Repository `PolaroidK/Knuddels` unter
`project/kcode-studio`. Für den Quellbuild werden **Windows x64**, das
**.NET 10 SDK**, **PowerShell 7** und **Inno Setup 6** benötigt. Arbeitsverzeichnis
für die Befehle ist `project/kcode-studio/project`.

```powershell
git clone https://github.com/PolaroidK/Knuddels.git
cd Knuddels/project/kcode-studio/project
dotnet run --project tests/KCodeStudio.Checks/KCodeStudio.Checks.csproj -c Release
./build.ps1 -SkipDesktopExport
```

`Start-KCode-Anzeiger.cmd` in der Bereichswurzel bleibt der kurze Einstieg für
den Quellstart und benötigt das SDK. Der Build führt die Strukturprüfung und die
Fachprüfungen aus und erstellt den Installer direkt unter
`<Dokumente>\Releases\Windows\KCode Studio`. Windows ermittelt den tatsächlichen
Dokumente-Ordner einschließlich Umleitungen. `-SkipDesktopExport` und
`-TestOutputDir build/kcode-studio/release-check` wählen ein isoliertes Prüfziel.

Quellen und Build-Eingaben liegen in `project/`. Temporäre Dateien – SDK-Ausgaben,
Paketierung und Prüfstände – entstehen ausschließlich unter `build/kcode-studio/`
im Repository-Stamm, fertige Auslieferungen ausschließlich in der Releases-Ablage.
Ein `dist/`-Ordner entfällt. Der Workflow `kcode-studio-windows.yml` im
Repository-Stamm prüft Bereichsänderungen und veröffentlicht beim Tag
`kcode-studio/v<Version>` ausschließlich den geprüften Installer. Einzelheiten
stehen unter [Entwicklung und Auslieferung](project/docs/ENTWICKLUNG.md) und im
[Änderungsverlauf](CHANGELOG.md). Den Aufnahmeweg erklärt
[Vorschau erneuern](project/docs/VORSCHAU.md).

Die Support-Matrix verweist als Lesereferenz auf die offizielle KCode-Seite im
Submodul `project/api/UserApps.wiki`; zum Bauen und Prüfen ist das Submodul nicht
erforderlich. Bei Bedarf holt `git submodule update --init -- project/api` die
Referenz in den Klon.

## Hilfe und Mitwirken

Fehler mit Windows-Version, App-Version, Zielkontext und einem kleinen
anonymisierten Textbeispiel im
[Issue-Tracker](https://github.com/PolaroidK/Knuddels/issues)
melden. Die erwartete und die tatsächliche Ausgabe dazuschreiben.

Vorschläge und Pull Requests sind im Repository möglich.
Formatierungsänderungen müssen die Support-Matrix und die automatisierten
Fachprüfungen berücksichtigen.

## Lizenz und Verantwortliche

Das Projekt steht unter der [MIT-Lizenz](LICENSE), Copyright 2026
**KCode Studio contributors**. Repository-Inhaber ist
[PolaroidK](https://github.com/PolaroidK).
