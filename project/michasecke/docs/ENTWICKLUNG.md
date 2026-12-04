# Entwicklung

Der Bereich `project/michasecke` liegt im gemeinsamen privaten Repository
`PolaroidK/Knuddels`. Alle folgenden Befehle starten im Repository-Stamm;
Arbeitsverzeichnis für die Paketbefehle ist `project/michasecke`.
Bestehende Headerbar, Inhalts-Overlays, Verwaltungsrechte und Fachlogik mit ihren
Regressionstests erhalten.

## Voraussetzungen

- Git, Node.js 24 und npm.
- PowerShell für die vorhandenen PowerShell-Werkzeuge und deren Syntaxprüfung.
- Microsoft Edge für die [Vorschauaufnahme](VORSCHAU.md).
- Python 3.9 oder neuer für das lokale Transportarchiv.

Der Bereich nutzt die gemeinsame Emulator-Laufzeit unter
`project/emulator/Emulator` und die offiziellen Knuddels-Referenzen als
Submodule unter `project/extern`; beides liegt im selben Repository, ein eigenes
Submodul ist nicht nötig. Maintainer-Secrets und FTP-Zugang sind für Build, Tests,
Vorschau und lokales ZIP nicht erforderlich.

## Einrichtung

```powershell
git clone https://github.com/PolaroidK/Knuddels.git
cd Knuddels
git submodule update --init -- project/extern
npm ci --ignore-scripts --prefix project/emulator/Emulator
npm ci --ignore-scripts --prefix project/michasecke
```

## Aufbau

| Pfad (ab `project/michasecke/`) | Inhalt |
| --- | --- |
| `src/backend/` | Backend, Fachregeln, Persistenz und Transport |
| `src/client/` | Client, bestehende MichasCat-/Wohnzimmergrafiken |
| `config/app.config` | App-Version 1.1 und Installationsmetadaten |
| `package.json` | Projektbefehle; npm-Version 1.1 wie die App-Version |
| `testplan.json` | Zuordnung der Funktionstest-Einheiten zu ihren Pfaden |
| `tools/` und `tests/` | Build, Prüfungen und Regressionstests |
| `docs/` | Ausführliche Anleitungen und die Vorschau |
| `../../build/michasecke/dist/` | Erzeugter, nicht versionierter FTP-Kandidat |
| `../emulator/Emulator/` | Gemeinsame Emulator-Laufzeit (Bereich `emulator`) |
| `../extern/referenz/` | Gemeinsame Knuddels-Signaturreferenzen aller UserApps |
| `../extern/UserApps`, `../extern/UserApps.wiki` | Offizielle Knuddels-Referenzen als Submodule |
| `../../build/michasecke/` | Ignorierte temporäre Build-Kandidaten, Prüfdateien und Testdaten |

Die Bereichswurzel ist zugleich das npm-Paket. Metadaten und Build-Eingaben liegen unter `project/michasecke/`, der
vollständige erzeugte FTP-Kandidat unter `build/michasecke/dist/`; die folgenden
Abschnitte nennen ihn kurz `dist/`. Die technische Struktur beschreibt
[ARCHITEKTUR.md](ARCHITEKTUR.md), Ablage und Aktualisierung der Referenzdateien
[API-REFERENZEN.md](API-REFERENZEN.md).

## Bauen

```powershell
npm run build --prefix project/michasecke
npm run check:dist --prefix project/michasecke
```

Der Build erzeugt zunächst einen isolierten Kandidaten unter `build/michasecke/` im
Repository-Stamm und prüft ihn vollständig. Erst danach ersetzt er `dist/` atomar.
Scheitert der Build oder Austausch, bleibt der letzte erfolgreiche Stand erhalten. Ein
gescheitertes Rollback lässt die Sicherung im Arbeitsordner zur Wiederherstellung
liegen. `check:dist` baut ebenfalls unter `build/michasecke/` einen Kandidaten und
vergleicht alle Dateipfade, Größen und SHA-256-Hashes mit `dist/`.

Der FTP-Stand enthält ausschließlich `app.config`, `config.js`, `main.js`,
`server/` und `www/`. API-Referenzen, Emulator, Tests, Werkzeuge, Dokumentation und
Laufzeitdaten werden nicht ausgeliefert. Ausgelieferte JavaScript-, HTML- und
CSS-Dateien bleiben innerhalb der 9.500-Zeichen-Grenze.

### Lokales Transportarchiv

```powershell
node project/tools/userapp-release-assets.cjs michasecke --output build/michasecke/release-check
```

Das gemeinsame Werkzeug aller UserApps baut und prüft den Uploadstand und legt
`michasecke-userapp.zip` (alle geprüften `dist/`-Dateien ohne zusätzliche
Ordnerebene) und `michasecke-freigabe.json` unter `build/michasecke/release-check/` ab.
Ein vorhandenes Archiv wird nicht ungeprüft überschrieben. Dieser lokale
Prüfweg erzeugt keine zusätzlichen GitHub-Release-Assets.

### Lokale Bereinigung

Eigene entbehrliche Build- und Prüfordner unter `build/michasecke/` werden über den
gemeinsamen Helfer `removeBuildPath` aus `project/tools/testing/paths.cjs` im
Repository-Stamm direkt gelöscht; ein Papierkorb ist nicht erforderlich.
Das Werkzeug prüft vorher den aufgelösten absoluten Pfad, löscht nur unterhalb von
`build/michasecke/` und folgt keinen Verknüpfungen. Geschützte Profile, vorhandene lokale
FTP-Konfiguration und fremde offene Arbeit bleiben erhalten.

## Prüfen

Die Tests folgen dem gemeinsamen Testmodell; Stufen, Ordner, Testplan und Befehle beschreibt [TESTEN.md](../../docs/TESTEN.md).

```powershell
npm ci --ignore-scripts --prefix project/michasecke          # Abhängigkeiten aus package-lock.json installieren
npm ci --ignore-scripts --prefix project/emulator/Emulator  # gemeinsame Emulator-Laufzeit (Grundtest und Versionstor am AppRunner)
npm run build --prefix project/michasecke                   # FTP-Kandidat; Voraussetzung für npm test
npm run check:structure --prefix project/michasecke         # Bereichsstruktur und Modulgrenzen
npm run check:dist --prefix project/michasecke              # Dist-Bytegleichheit
npm test --prefix project/michasecke                        # Stufe 1 und 2: Grundlagen und App-Grundtest
npm run test:changed --prefix project/michasecke            # Stufe 3: Funktionstests der seit origin/main geänderten Einheiten
npm run test:all --prefix project/michasecke                # alle Stufen
npm audit --prefix project/michasecke --audit-level=low     # sämtliche Entwicklungsabhängigkeiten
```

Eine Abnahmestufe (Stufe 4) gibt es nicht; die Vorschau mit Microsoft Edge bleibt ein eigenes Werkzeug. Die PowerShell-Prüfung der FTP-Werkzeuge parst die Skripte nur; sie lädt keine Zugangsdaten und baut keine Verbindung auf. Die eigene Testsuite der gemeinsamen Emulator-Laufzeit läuft nur im Workflow des Bereichs `emulator`.

Die Strukturprüfung betrachtet die Bereichswurzel: erlaubte Einträge, `UEBERBLICK.md`
mit vorhandenen und versionierten Linkzielen, keine README-, AGENTS-, Regeldateien
oder `.github/` im Bereich, die Pflichtpfade wie `src/`, `config/` und `tools/`, die erreichbaren
gemeinsamen Bezüge (Emulator-Laufzeit, Signaturreferenzen, API-Submodule) sowie das
Fehlen ignorierter Rückstände außerhalb von `node_modules/`. Anschließend prüft
`tools/audit-architecture.js` Schichten, Verdrahtung, Zyklen, Clientregeln und
die Syntax von Client und Werkzeugen.

## Vorschau

Die [Vorschauaufnahme](VORSCHAU.md) beschreibt den reproduzierbaren Aufnahmeweg.

## Version und Release

Die App führt die sichtbare Version 1.1 mit eigener Buildnummer 2; die npm-Version
lautet ebenso 1.1. Weitere freigegebene Auslieferungen erhalten aufsteigende
Versionen wie 1.2 und 1.3. Die führende Versionsquelle und der geschützte
Updateablauf stehen in [UPDATES.md](UPDATES.md). Plattform-Autoupdates sind
deaktiviert. Der eigene bisher deaktivierte Monitor bleibt deaktiviert; beide
manuellen Updatewege verwenden dieselbe Versions- und Paketprüfung.

Das Tag `michasecke/v<Version>` (aktuell `michasecke/v1.1`) markiert den geprüften
Versionscommit. Der Workflow `.github/workflows/michasecke-release.yml` führt bei diesem
Tag die Prüfungen aus und legt anschließend den GitHub-Release
**Michasecke <Version>** ohne Datei-Assets an; er verweist auf den
getaggten Quellstand. Es werden keine zusätzlichen Transport-ZIPs
oder Manifeste als Release-Assets erzeugt. Für Betreiber ausschließlich den
vollständigen Inhalt von `build/michasecke/dist/` verwenden. Unpräfixierte Tags
wie `v1.0` werden im gemeinsamen Repository nicht mehr angelegt. Der Text des
Releases steht in [RELEASE_NOTES.md](RELEASE_NOTES.md), alle Versionsänderungen im
[CHANGELOG.md](../CHANGELOG.md).

## CI

Die CI installiert aus dem frischen Checkout die öffentlichen API-Submodule unter
`project/extern` sowie die Abhängigkeiten von App und gemeinsamer Emulator-Laufzeit, prüft
zunächst den erzeugten FTP-Kandidaten, führt Grundlagen, Grundtest und die Funktionstests
der geänderten Einheiten aus und bestätigt danach mit
`git diff --exit-code -- project/michasecke` den reproduzierten Stand. Alle
npm-Aufrufe und Cachepfade verwenden `project/michasecke`. Der Workflow läuft
bei Pushes auf allen Branches und in Pull Requests nur bei Änderungen an diesem Bereich, an
`project/emulator/Emulator`, `project/extern`,
`project/tools/userapp-**`, am gemeinsamen Testrunner `project/tools/test-runner.mjs`
und `project/tools/testing/**` oder an der eigenen Workflow-Datei
(`.github/workflows/michasecke-check.yml`), außerdem manuell und per `workflow_call`
aus dem Release-Weg `.github/workflows/michasecke-release.yml`. Dieser startet nur manuell per
`workflow_dispatch` auf dem Tag `michasecke/v<Version>` mit den Eingaben `tag` und `publish`, prüft
Tag, `appVersion` und Release-Notes, führt den Prüfweg vollständig aus und legt nur mit `publish`
den GitHub-Release ohne Datei-Assets an; ein vorhandener Release bleibt unverändert. Der CI-Badge im
[Überblick](../UEBERBLICK.md) zeigt den letzten Lauf dieses Workflows, der
ausschließlich diesen Bereich prüft.

## Emulator

```powershell
$env:EMULATOR_NO_BROWSER = '1'
$env:EMULATOR_HOST = '127.0.0.1'
$env:PORT = '3103'
npm run emulator --prefix project/michasecke
```

Der Startadapter baut zuerst und startet ausschließlich die gemeinsame
Emulator-Laufzeit `project/emulator/Emulator/server.js` gegen `dist/`
(von der Bereichswurzel aus `../emulator/Emulator/server.js`). Er setzt die
vom Emulator ausgewertete Variable `EMULATOR_RUNTIME_DATA_ROOT` auf
`build/michasecke/emulator-data/` und überspringt die ehemalige lokale
Emulator-Verteilung. Vorhandene Emulator- oder FTP-Daten an früheren Orten werden
dabei nicht gelöscht oder verschoben. Bei belegtem Port einen freien Port wählen.
Danach `http://127.0.0.1:3103` öffnen. Der Emulator ersetzt keine Abnahme in den
nativen Knuddels-Clients.

## Persönliche Uploadablage und Freigabe

Die persönliche geprüfte Kopie des vollständigen `dist/`-Stands liegt unter
`<Dokumente>\Releases\Knuddels User Apps\Michasecke`. Den Dokumente-Ordner über die
Windows-Known-Folder-Zuordnung ermitteln, etwa mit
`[Environment]::GetFolderPath('MyDocuments')`; keinen Benutzernamen fest einbauen.
Ein ausdrücklich konfigurierter Zielpfad hat Vorrang. Gewöhnliche Prüfbuilds und
fremde Klone brauchen diese persönliche Ablage nicht.

1. Buildvergleich, App-Tests und die passenden lokalen Prüfungen abschließen.
2. Alle `dist/`-Dateien außerhalb des endgültigen App-Ordners vorbereiten und relative
   Dateipfade, Größen und SHA-256 vollständig vergleichen. Verknüpfungen, absolute
   Pfade, `..`, doppelte Namen und zusätzliche Dateien ablehnen.
3. Den vollständigen geprüften App-Ordner bereitstellen und nochmals gegen `dist/`
   abgleichen. Direkt darin liegen `app.config`, `config.js`, `main.js`, `server/`
   und `www/`, ohne zusätzliche `dist`- oder Versionsebene. Keine ZIPs, Protokolle
   oder neuen Freigabemetadaten in den Uploadordner legen.
4. Erst danach die externe Freigabe unter
   `<Dokumente>\Releases\Knuddels User Apps\.freigaben\Michasecke.json` erzeugen.
   Sie enthält `schemaVersion: 1`, `appName: "Michasecke"`, tatsächliche `appVersion`
   und `buildNumber`, eine eindeutige `releaseId` sowie das vollständige sortierte
   `files`-Inventar mit `path` (relativ, mit `/`), `size` und `sha256`.
5. Die JSON zuerst im selben Metadatenordner unter einem temporären Namen vollständig
   schreiben und prüfen; danach atomar auf den endgültigen Namen umbenennen
   beziehungsweise ersetzen. Bei Fehlern keine neue Freigabe veröffentlichen und
   vorherige gültige Auslieferung erhalten. Version und Buildnummer bleiben dabei unverändert.

MyChannel-Deploy soll später je Profil diese konkrete Freigabe beobachten, den
App-Ordner vollständig dagegen prüfen und eine nochmals verifizierte lokale Kopie
automatisch zum zugeordneten FTP-Ziel übertragen. Teilablagen, zusätzliche Dateien
und abweichende Prüfsummen blockieren. Identische bereits übertragene Inhalte werden
nicht erneut hochgeladen. Umsetzung, `ftp.md`-Zuordnung und Aktivierung bleiben ein
gesonderter Auftrag. Die Freigabe wird nicht per FTP übertragen; die lokale
FTP-Konfiguration bleibt bei dieser Einrichtung vollständig unberührt.

## Live-FTP und native Aktualisierung

Ein echter Upload, Verbindungstest und Live-Neustart sind eigene Aufträge. Die
vorhandenen Werkzeuge bleiben verfügbar; sie werden bei dieser Prüfung nicht
gegen den Produktivserver ausgeführt.

Vorhandene FTP-Konfiguration liegt Windows-benutzergebunden unter
`.local/michasecke/ftp/` im Repository-Stamm (ignoriert). Sie wird weder gelesen,
verschoben noch ins Paket übernommen. Für eine später ausdrücklich beauftragte
erstmalige Einrichtung dient `project/michasecke/tools/Import-FtpCredential.ps1`
mit einem privaten Zugangsdokument.

Ein später beauftragter Upload verwendet:

```powershell
npm run ftp:upload --prefix project/michasecke
```

Das Skript baut zuerst, erstellt einen Vergleich zum vorhandenen Remote-Manifest
und überträgt neue beziehungsweise geänderte Dateien. Nicht mehr vorhandene
Manifest-Dateien werden gezielt entfernt; aktivierende Dateien werden zuletzt
übertragen. Fehlt ein verlässliches Manifest, greift der vorhandene Vollspiegel-
Rückfall. `-WhatIf` erlaubt die Planung ohne Remote-Änderung, benötigt aber die
lokale FTP-Konfiguration und wird deshalb nicht automatisch gestartet.

Die automatische Knuddels-Updateprüfung ist im vorhandenen App-Stand deaktiviert.
Nach einer beauftragten Übertragung löst ein berechtigter Nutzer `/update` oder
die manuelle Prüfung im Verwaltungsbereich aus. Ein GitHub-Push allein ändert
keine produktive Knuddels-Installation.
