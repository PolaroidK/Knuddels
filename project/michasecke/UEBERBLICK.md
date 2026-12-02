<p align="center">
  <img src="project/src/client/assets/cat/michascat-coffee.png" alt="MichasCat – Michasecke" width="200">
</p>

# Michasecke

<p align="center">
  <img src="https://img.shields.io/badge/Platform-Knuddels%20UserApp-0079D3" alt="Knuddels UserApp">
  <img src="https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&amp;logoColor=black" alt="JavaScript">
  <a href="https://github.com/PolaroidK/Knuddels/actions/workflows/michasecke-ci.yml"><img src="https://github.com/PolaroidK/Knuddels/actions/workflows/michasecke-ci.yml/badge.svg" alt="Michasecke CI"></a>
</p>

Die Knuddels-UserApp Michasecke, Version 1.0 / Build 1, ist das digitale Wohnzimmer
für die Gemeinschaft im Knuddels-Channel `michasecke`. Besucher trinken gemeinsam
Kaffee, verteilen Snacks, nehmen auf dem Sofa Platz und erleben, wie MichasCat und
der Raum auf ihre Aktionen reagieren. Der Bereich `project/michasecke` gehört zum
gemeinsamen Repository [Knuddels](../../README.md).

## Vorschau

<p align="center">
  <img src="project/docs/screenshots/wohnzimmer-vorschau.png" alt="Michasecke: gebauter Client mit synthetischem BeispielGast und echter AppRunner-Wohnzimmeraktion" width="820">
</p>

## Funktionen

- Gemeinsame Wohnzimmeraktionen auslösen oder an eine anwesende Person richten.
- MichasCat und die wechselnde Morgen-, Tages-, Abend- und Nachtstimmung erleben.
- Im Gästebuch schreiben und besondere Momente sammeln.
- Tagesaufgaben, Besucherprofile und persönliche Erfolge ansehen.

Eine feste Headerbar bildet den Einstieg; weitere Bereiche öffnen sich als
Inhalts-Overlays. Die Verwaltung ist ein eigener, geschützter Popup-Bereich.

## Voraussetzungen und Installation

Für diese UserApp brauchst du keine Android-APK und kein gesondertes
Desktop-Programm. Sie läuft innerhalb der unterstützten Knuddels-Umgebung.

### Installation für Betreiber

Der Release [Knuddels-UserApp Michasecke 1.0](https://github.com/PolaroidK/Knuddels/releases/tag/michasecke/v1.0)
am Tag `michasecke/v1.0` verweist auf den Quellstand. Das Repository ist privat;
entsprechender GitHub-Zugang ist erforderlich. Der FTP-Stand wird aus diesen Quellen
unter `build/michasecke/dist/` erzeugt. Es gibt keine zusätzlichen Release-Archive. Der
Stand **1.0 / Build 1** enthält die eigene Buildnummer und die Versionssperre für
appinterne Update-Neustarts.

1. Den festgelegten Stand beziehen:
   `git clone --branch michasecke/v1.0 --single-branch https://github.com/PolaroidK/Knuddels.git`
   Danach im Repository-Stamm `npm ci --ignore-scripts --prefix project/michasecke/project` und
   `npm ci --ignore-scripts --prefix project/emulator/project/Emulator` ausführen.
2. Die Installationsberechtigungen und Channel-Zuordnung in der App-Konfiguration
   prüfen. Knuddels-Installationsrechte und FTP-Zugang werden benötigt.
3. Den geprüften Stand mit `node project/tools/userapp-release.cjs michasecke --publish`
   aus dem Repository-Stamm samt Freigabe bereitstellen. Ein aktiv eingerichtetes
   MyChannel Deploy kann die neue Freigabe automatisch übertragen. Das Paket enthält
   `app.config`, `config.js`, `main.js`, `server/` und `www/` ohne zusätzliche
   Verzeichnisebene.

Die lokale Prüfung und ein GitHub-Push führen keinen FTP-Upload aus. Die
[Entwicklungsanleitung](project/docs/ENTWICKLUNG.md#live-ftp-und-native-aktualisierung)
beschreibt die vorhandenen Werkzeuge und die gesondert auszulösende Live-Aktualisierung.

### Persönliche Uploadablage

Die persönliche geprüfte Uploadablage liegt unter
`<Dokumente>\Releases\Knuddels User Apps\Michasecke`. `<Dokumente>` ist die tatsächlich
bekannte Dokumentablage des jeweiligen Windows-Benutzers. Direkt im App-Ordner liegen
alle Dateien und Unterordner aus `build/michasecke/dist/`, ohne zusätzliche `dist`- oder Versionsebene.
Erst nach vollständigem Pfad-/Größen-/SHA-256-Abgleich entsteht die externe Freigabe
`<Dokumente>\Releases\Knuddels User Apps\.freigaben\Michasecke.json`.
Der [Freigabeablauf](project/docs/ENTWICKLUNG.md#persönliche-uploadablage-und-freigabe)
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

## Konfiguration und Daten

Pfade ab `project/michasecke/`:

- `project/config/app.config`: App-Version 1.0 und Installationsmetadaten.
- `project/src/backend/config.js`: Channel- und Funktionskonfiguration.

Eine vorhandene lokale FTP-Konfiguration liegt Windows-benutzergebunden unter
`.local/michasecke/ftp/` im Repository-Stamm (ignoriert) und wird für eine normale
Projektprüfung nicht benötigt. Den kontrollierten Updateablauf beschreibt
[Versionierung und Updates](project/docs/UPDATES.md).

## Entwicklung

Die [Entwicklungsanleitung](project/docs/ENTWICKLUNG.md) beschreibt Einrichtung, Aufbau,
Build, Prüfungen, Emulator, Version und Release.

- [Architektur](project/docs/ARCHITEKTUR.md) und [API-Referenzen](project/docs/API-REFERENZEN.md)
- [Plattformvertrag und Berechtigungen](project/docs/PLATTFORM-UND-BERECHTIGUNGEN.md)
- [Vorschauaufnahme](project/docs/VORSCHAU.md)
- [Änderungsprotokoll](CHANGELOG.md) und [Versionshinweise](project/docs/RELEASE_NOTES.md)

## Hilfe und Mitwirken

- [Bedienung und Konfiguration](project/docs/BEDIENUNG.md)
- [Fehler und Fragen im Issue-Tracker](https://github.com/PolaroidK/Knuddels/issues)

Fehlerberichte sollten nachvollziehbare Schritte nennen und keine echten
Gästebucheinträge, Zugangsdaten oder personenbezogenen Laufzeitdaten enthalten.

## Lizenz und Verantwortliche

Das Repository gehört [PolaroidK](https://github.com/PolaroidK).
Die App wurde von **Polaroid** für diesen Channel entwickelt; die App-Metadaten nennen
**Polaroid** als Entwickler. Das Projekt ist als `UNLICENSED` gekennzeichnet; es ist
keine Open-Source-Lizenz hinterlegt.
