# Entwicklung

Der Bereich `project/michasecke` liegt im gemeinsamen privaten Repository
`PolaroidK/Knuddels`. Alle folgenden Befehle starten im Repository-Stamm;
Arbeitsverzeichnis für die Paketbefehle ist `project/michasecke`.
Bestehende Headerbar, Inhalts-Overlays, Verwaltungsrechte und Fachlogik mit ihren
Regressionstests erhalten.

## Voraussetzungen

- Git, Node.js 24 und npm.
- Microsoft Edge für die [Vorschauaufnahme](VORSCHAU.md) und die Abnahme (Stufe 4).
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
`build/michasecke/` und folgt keinen Verknüpfungen. Geschützte Profile und fremde offene Arbeit bleiben erhalten.

## Prüfen

Die Tests folgen dem gemeinsamen Testmodell; Stufen, Ordner, Testplan und Befehle beschreibt [Teststufen der npm-Bereiche](../../docs/ENTWICKLUNG.md#teststufen-der-npm-bereiche).

```powershell
npm ci --ignore-scripts --prefix project/michasecke          # Abhängigkeiten aus package-lock.json installieren
npm ci --ignore-scripts --prefix project/emulator/Emulator  # gemeinsame Emulator-Laufzeit (Grundtest und Versionstor am AppRunner)
npm run build --prefix project/michasecke                   # FTP-Kandidat; Voraussetzung für npm test
npm run check:structure --prefix project/michasecke         # Bereichsstruktur und Modulgrenzen
npm run check:dist --prefix project/michasecke              # Dist-Bytegleichheit
npm test --prefix project/michasecke                        # Stufe 1 und 2: Grundlagen und App-Grundtest
npm run test:changed --prefix project/michasecke            # Stufe 3: Funktionstests der seit origin/main geänderten Einheiten
npm run test:acceptance --prefix project/michasecke         # Stufe 4: Abnahme des gebauten Stands im Emulator mit Microsoft Edge
npm run test:all --prefix project/michasecke                # alle Stufen einschließlich Abnahme
npm audit --prefix project/michasecke --audit-level=low     # sämtliche Entwicklungsabhängigkeiten
```

Die Abnahme (Stufe 4, `tests/abnahme/`) läuft vor einem Release oder auf ausdrücklichen Start: Sie startet die gemeinsame Emulator-Laufzeit mit dem gebauten Stand (vorher `npm run build`) nur auf 127.0.0.1, bedient deren Channel-Oberfläche ohne Fenster mit Microsoft Edge und prüft Versionsangabe, Kaffee-Aktion im Wohnzimmer und den erhaltenen Stand nach dem Wiedereintritt. Laufzeitdaten liegen unter `build/michasecke/test-temp/` und werden danach gelöscht. Die Vorschau mit Microsoft Edge bleibt ein eigenes Werkzeug. Die eigene Testsuite der gemeinsamen Emulator-Laufzeit läuft nur im Workflow des Bereichs `emulator`.

Die Strukturprüfung betrachtet die Bereichswurzel: erlaubte Einträge, `UEBERBLICK.md`
mit vorhandenen und versionierten Linkzielen, keine README-, AGENTS-, Regeldateien
oder `.github/` im Bereich, die Pflichtpfade wie `src/`, `config/` und `tools/`, die erreichbaren
gemeinsamen Bezüge (Emulator-Laufzeit, Signaturreferenzen, API-Submodule) sowie das
Fehlen ignorierter Rückstände außerhalb von `node_modules/`. Anschließend prüft
`tools/audit-architecture.js` Schichten, Verdrahtung, Zyklen, Clientregeln und
die Syntax von Client und Werkzeugen.

### Abnahme

Abgenommen wird der über MyChannel Deploy übertragene Release-Stand im echten Channel `michasecke`; das Ergebnis steht im Abschlussbericht.

- [ ] Installation und Update: Der Upload über MyChannel Deploy und `/update` übernehmen die neue Version; Raumzustand, Gästebuch, Momente und Erfolge bleiben erhalten.
- [ ] Erststart und Versionsangabe: Nach dem Neustart erscheint die Headerbar, und App-Liste sowie Verwaltung zeigen die neue Version und Buildnummer.
- [ ] Hell- und Dunkelmodus: Headerbar und Inhalts-Overlays bleiben in beiden Knuddels-Darstellungen lesbar.
- [ ] Echte Clients: Headerbar und Overlays im Browser-Client, in der PC-App und in der Android-App bedienen, darunter eine Kaffee-Aktion.
- [ ] Ohne Netz: Nach Verbindungsabbruch und Wiederverbindung des Clients erscheint die Headerbar erneut mit dem gespeicherten Raumzustand.
- [ ] Rückkehr zur Vorversion: Die zuvor freigegebene Version lässt sich über MyChannel Deploy erneut bereitstellen, ohne gespeicherte Daten zu verlieren.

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

## Upload über MyChannel Deploy

Michasecke führt keine eigenen FTP-Werkzeuge. Hochgeladen wird ausschließlich über
MyChannel Deploy (Bereich `project/mychannel-deploy`, [Projektimport](../../mychannel-deploy/docs/PROJEKTIMPORT.md)).
Das fertige Paket erzeugt das gemeinsame Werkzeug aller UserApps aus dem Repository-Stamm:

```powershell
node project/tools/userapp-release.cjs michasecke --publish
```

Es baut, führt `check:structure`, `check:dist` und `test:all` (einschließlich der Abnahme)
aus und legt den vollständigen geprüften Inhalt von `build/michasecke/dist/` direkt unter
`<Dokumente>\Releases\Knuddels User Apps\Michasecke` ab: `app.config`, `config.js`,
`main.js`, `server/` und `www/`, ohne zusätzliche `dist`- oder Versionsebene und ohne ZIPs
oder Metadaten. Erst danach entsteht atomar die Freigabe
`<Dokumente>\Releases\Knuddels User Apps\.freigaben\Michasecke.json` mit `schemaVersion: 1`,
`appName: "Michasecke"`, `appVersion`, `buildNumber`, eindeutiger `releaseId` und dem
vollständigen sortierten Dateiinventar (`path`, `size`, `sha256`). `<Dokumente>` ermittelt das
Werkzeug über die Windows-Dokumentablage. Für Prüfungen ohne persönliche Ablage
`--test-root build/michasecke/<prüfordner>` verwenden.

In MyChannel Deploy ist Michasecke ein Knuddels-UserApp-Projekt mit diesem Releaseordner,
dieser Freigabedatei, dem Appnamen `Michasecke`, dem Konto Polaroid und dem FTP-Ziel
`/ftp/michasecke`. Bei aktiver Überwachung prüft MyChannel Deploy den App-Ordner vollständig
gegen die Freigabe und überträgt eine nochmals verifizierte Kopie; Teilablagen, zusätzliche
Dateien und abweichende Prüfsummen blockieren, identische Inhalte werden nicht erneut
hochgeladen, und auf dem Server entfernte Dateien werden nach dem Inventar abgeglichen. Die
Freigabedatei selbst wird nicht übertragen. Zugangsdaten verwaltet MyChannel Deploy
verschlüsselt; nach dem Import des Kontos dort kann die frühere lokale FTP-Konfiguration
unter `.local/michasecke/ftp/` im Repository-Stamm entfallen.

Ein Upload aktiviert oder startet keine Knuddels-App. Die automatische Knuddels-Updateprüfung ist im vorhandenen App-Stand deaktiviert.
Nach einer beauftragten Übertragung löst ein berechtigter Nutzer `/update` oder
die manuelle Prüfung im Verwaltungsbereich aus. Ein GitHub-Push allein ändert
keine produktive Knuddels-Installation.
