<p align="center">
  <img src="project/src/client/assets/cat/michascat-coffee.png" alt="MichasCat – Michasecke" width="200">
</p>

# Michasecke

![Knuddels UserApp](https://img.shields.io/badge/Platform-Knuddels%20UserApp-0079D3) ![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black) [![Michasecke CI](https://github.com/PolaroidK/Knuddels/actions/workflows/michasecke-ci.yml/badge.svg)](https://github.com/PolaroidK/Knuddels/actions/workflows/michasecke-ci.yml)

**Knuddels-UserApp Michasecke, Version 1.0 / Build 1**

Michasecke ist das digitale Wohnzimmer für die Gemeinschaft im Knuddels-Channel
`michasecke`. Besucher trinken gemeinsam Kaffee, verteilen Snacks, nehmen auf
dem Sofa Platz und erleben, wie MichasCat und der Raum auf ihre Aktionen
reagieren. Gästebuch, besondere Momente und Erfolge ergänzen den
gemeinsamen Aufenthalt.

Der Bereich `project/michasecke` liegt im gemeinsamen Repository
[PolaroidK/Knuddels](https://github.com/PolaroidK/Knuddels). Der CI-Badge zeigt den
letzten Lauf des Workflows `michasecke-ci.yml`, der ausschließlich diesen Bereich prüft.

Dieser Bereich gehört zum gemeinsamen Repository [Knuddels](../../README.md).

## Vorschau

![Michasecke: gebauter Client mit synthetischem BeispielGast und echter AppRunner-Wohnzimmeraktion](project/docs/screenshots/wohnzimmer-vorschau.png)

Die App wurde von **Polaroid** für diesen Channel entwickelt. Eine feste
Headerbar bildet den Einstieg; weitere Bereiche öffnen sich als Inhalts-
Overlays. Die Verwaltung ist ein eigener, geschützter Popup-Bereich.

## Funktionen

- Gemeinsame Wohnzimmeraktionen auslösen oder an eine anwesende Person richten.
- MichasCat und die wechselnde Morgen-, Tages-, Abend- und Nachtstimmung erleben.
- Im Gästebuch schreiben und besondere Momente sammeln.
- Tagesaufgaben, Besucherprofile und persönliche Erfolge ansehen.

## Voraussetzungen und Installation

Der Release [Knuddels-UserApp Michasecke 1.0](https://github.com/PolaroidK/Knuddels/releases/tag/michasecke/v1.0)
am Tag `michasecke/v1.0` verweist auf den Quellstand. Der FTP-Stand wird aus diesen Quellen unter `build/michasecke/dist/` erzeugt. Nach der Umstellung auf ein privates Repository ist entsprechender GitHub-Zugang
erforderlich. Es gibt keine zusätzlichen Release-Archive. Der Stand **1.0 / Build 1** enthält
die eigene Buildnummer und die Versionssperre für appinterne Update-Neustarts. Der
Release existiert nach dem ersten Push des Tags; bis dahin ist der Link das vorgesehene Ziel.

1. Den festgelegten Stand beziehen:
   `git clone --branch michasecke/v1.0 --single-branch https://github.com/PolaroidK/Knuddels.git`
   Danach im Repository-Stamm `npm ci --ignore-scripts --prefix project/michasecke/project` und
   `npm ci --ignore-scripts --prefix project/emulator/project/Emulator` ausführen.
2. Die Installationsberechtigungen und Channel-Zuordnung in der App-Konfiguration
   prüfen. Knuddels-Installationsrechte und FTP-Zugang werden benötigt.
3. Den geprüften Stand mit `node project/tools/userapp-release.cjs michasecke --publish` aus dem Repository-Stamm samt Freigabe bereitstellen. Ein aktiv eingerichtetes MyChannel Deploy kann die neue Freigabe automatisch übertragen. Das Paket enthält `app.config`, `config.js`, `main.js`,
   `server/` und `www/` ohne zusätzliche Verzeichnisebene.

Die lokale Prüfung und ein GitHub-Push führen keinen FTP-Upload aus. Das
[Release-Verfahren](project/docs/release.md) beschreibt die vorhandenen Werkzeuge
und die gesondert auszulösende Live-Aktualisierung.

Die persönliche geprüfte Uploadablage liegt unter
`<Dokumente>\Releases\Knuddels User Apps\Michasecke`. `<Dokumente>` ist die tatsächlich
bekannte Dokumentablage des jeweiligen Windows-Benutzers. Direkt im App-Ordner liegen
alle Dateien und Unterordner aus `dist/`, ohne zusätzliche `dist`- oder Versionsebene.
Erst nach vollständigem Pfad-/Größen-/SHA-256-Abgleich entsteht die externe Freigabe
`<Dokumente>\Releases\Knuddels User Apps\.freigaben\Michasecke.json`.
Der [Freigabeablauf](project/docs/release.md#persönliche-uploadablage-und-freigabe)
kann bei aktiv eingerichteter Überwachung eine Übertragung durch MyChannel Deploy auslösen.

## Erste Schritte

Voraussetzung ist, dass Michasecke von einer berechtigten Person in Knuddels
installiert wurde. Die Konfiguration erlaubt den normalen Betrieb ausschließlich
im Channel `michasecke`; der aktuelle Live-Installationsstand wird durch dieses
Repository nicht bestätigt.

1. Den Channel betreten. Die Headerbar öffnet sich automatisch; `/ecke` führt
   zum zentralen Einstieg.
2. Mit `/wohnzimmer` das Wohnzimmer öffnen und eine gemeinsame Aktion wählen.
3. Über die Navigation oder Chatbefehle zu den weiteren Bereichen wechseln.
   Ein Inhalts-Overlay lässt sich über seinen Schließen-Button oder Escape verlassen.

| Befehl | Bereich |
| --- | --- |
| `/momente` | Moment-Galerie |
| `/heute` | Tagesübersicht |
| `/besucher` | Besucher und Stammgäste |
| `/gästebuch` | Gästebuch |
| `/erfolge` | Persönliche Erfolge |
| `/michaadmin` | Verwaltung, nur mit passender Berechtigung |

Für diese UserApp brauchst du keine Android-APK und kein gesondertes
Desktop-Programm. Sie läuft innerhalb der unterstützten Knuddels-Umgebung.

## Konfiguration und Daten

| Pfad (ab `project/michasecke/`) | Inhalt |
| --- | --- |
| `project/src/backend/` | Backend, Fachregeln, Persistenz und Transport |
| `project/src/client/` | Client, bestehende MichasCat-/Wohnzimmergrafiken |
| `project/config/app.config` | App-Version 1.0 und Installationsmetadaten |
| `project/package.json` | Projektbefehle; interne npm-Version 1.0.0 |
| `project/tools/` und `project/tests/` | Build, Prüfungen und Regressionstests |
| `project/docs/` | Ausführliche Anleitungen und die Vorschau |
| `project/API/` | Lokale Knuddels-API-Referenzdateien |
| `../../build/michasecke/dist/` | Erzeugter, nicht versionierter FTP-Kandidat |
| `../emulator/project/Emulator/` | Gemeinsame Emulator-Laufzeit (Bereich `emulator`) |
| `../api/UserApps`, `../api/UserApps.wiki` | Offizielle Knuddels-Referenzen als Submodule |
| `../../build/michasecke/` | Ignorierte temporäre Build-Kandidaten, Prüfdateien und Testdaten |

Channel- und Funktionskonfiguration stehen unter
`project/src/backend/config.js`. Eine vorhandene lokale FTP-Konfiguration liegt
Windows-benutzergebunden unter `.local/michasecke/ftp/` im Repository-Stamm
(ignoriert) und wird für eine normale Projektprüfung nicht benötigt.

## Entwicklung

Benötigt werden Git, Node.js 24, npm sowie PowerShell für die vorhandenen
PowerShell-Werkzeuge und deren Syntaxprüfung. Der Bereich nutzt die gemeinsame
Emulator-Laufzeit unter `project/emulator/project/Emulator` und die offiziellen
Knuddels-Referenzen als Submodule unter `project/api`; beides liegt im selben
Repository, ein eigenes Submodul ist nicht nötig.

Arbeitsverzeichnis für alle Paketbefehle ist `project/michasecke/project`. Aus dem
Repository-Stamm:

```powershell
git clone https://github.com/PolaroidK/Knuddels.git
cd Knuddels
git submodule update --init -- project/api
npm ci --ignore-scripts --prefix project/emulator/project/Emulator
npm ci --ignore-scripts --prefix project/michasecke/project
npm run build --prefix project/michasecke/project
npm test --prefix project/michasecke/project
npm run check:dist --prefix project/michasecke/project
npm run capture:preview --prefix project/michasecke/project
```

Die Vorschau benötigt Microsoft Edge; das lokale Transportarchiv Python 3.9
oder neuer. [Vorschauaufnahme](project/docs/vorschau.md) und
[Versionierung und Updates](project/docs/updates.md) erklären diese Wege.
Für einen lokalen Browser-Test mit synthetischen Daten:

```powershell
$env:EMULATOR_NO_BROWSER = '1'
$env:EMULATOR_HOST = '127.0.0.1'
$env:PORT = '3103'
npm run emulator --prefix project/michasecke/project
```

Danach `http://127.0.0.1:3103` öffnen. Bei belegtem Port einen freien Port wählen.
Der Startadapter verwendet ausschließlich die gemeinsame Emulator-Laufzeit des
Repositories und getrennte Daten unter `build/michasecke/emulator-data/`. Der
Emulator ersetzt keine Abnahme in den nativen Knuddels-Clients.

## Hilfe und Mitwirken

- [Bedienung und Konfiguration](project/docs/bedienung.md)
- [Build, Emulator und Release](project/docs/release.md)
- [Plattformvertrag und Berechtigungen](project/docs/plattform-und-berechtigungen.md)
- [Architektur](project/docs/architecture.md) und [API-Referenzen](project/docs/api-referenzen.md)
- [Änderungsprotokoll](CHANGELOG.md) und [Versionshinweise](project/docs/RELEASE_NOTES.md)
- [Fehler und Fragen im Issue-Tracker](https://github.com/PolaroidK/Knuddels/issues)

Fehlerberichte sollten nachvollziehbare Schritte nennen und keine echten
Gästebucheinträge, Zugangsdaten oder personenbezogenen Laufzeitdaten enthalten.

Bestehende Headerbar, Inhalts-Overlays, Verwaltungsrechte und Fachlogik mit ihren
Regressionstests erhalten. Der vollständige bisherige Funktionsstand wird als
Version **1.0** geführt. Weitere freigegebene Auslieferungen erhalten aufsteigende
Versionen wie 1.1 und 1.2 mit dem Tag `michasecke/v<Version>`.

## Lizenz und Verantwortliche

Das Repository gehört [PolaroidK](https://github.com/PolaroidK).
Die App-Metadaten nennen **Polaroid** als Entwickler. Das Projekt ist als `UNLICENSED` gekennzeichnet; es ist keine Open-Source-Lizenz hinterlegt.
