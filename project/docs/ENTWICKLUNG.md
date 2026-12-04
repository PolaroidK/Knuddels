# Gemeinsame Entwicklung

Diese Anleitung beschreibt, was alle Bereiche gemeinsam nutzen: Werkzeuge,
Stammprüfung, Teststufen, Workflows, Secrets und den Release-Ablauf. Bauen und
Prüfen der einzelnen Bereiche stehen in `project/<bereich>/docs/ENTWICKLUNG.md`.

## Voraussetzungen

- Git mit Zugriff auf die Submodule unter `project/extern/`
- Python 3.11 oder neuer für die Stammprüfung und die Release-Werkzeuge
- Node.js 24 für die gemeinsamen Node-Werkzeuge und die npm-Bereiche

Weitere Werkzeuge nennt die Anleitung des jeweiligen Bereichs; die Übersicht
steht in der [README](../../README.md#entwickeln).

## Einrichtung

```powershell
git clone https://github.com/PolaroidK/Knuddels.git
cd Knuddels
git submodule update --init -- project/extern
```

Ausgaben aller Bereiche entstehen unter `build/<bereich>/`.

## Aufbau

- `project/<bereich>/`: je Produktbereich eine Bereichswurzel mit eigenem Überblick, Changelog und `docs/`.
- `project/tools/`: gemeinsame Werkzeuge und die Bausteine nach `project/tools/bausteine.json`, jeweils mit ihren Tests daneben.
- `project/docs/`: diese Anleitung, [SIGNIERUNG.md](SIGNIERUNG.md) und [RAMP-DATENVERTRAG.md](RAMP-DATENVERTRAG.md).
- `project/contracts/`, `project/assets/`, `project/gradle/`, `project/extern/`: gemeinsame Verträge, Ressourcen, Gradle-Eingaben und externe Referenzen.

## Prüfen

Die Stammprüfung (Baustein stammpruefung) prüft Einstiege, Regeldatei, Bereiche,
Dateikatalog, Dokumentnamen, Versionen und Tags, Verweise, Workflows und die
Bausteingleichheit:

```powershell
python -B project/tools/check_repository.py
python -B -m unittest discover -s project/tools -p "test_*.py"
```

Repositoryeigene Zusatzprüfungen für die in den Regeln benannten gemeinsamen
Quellen stehen in `project/tools/check_repository_local.py` (Test
`test_check_repository_local.py`); die Stammprüfung lädt sie selbst. Sie prüfen
die Submodule unter `project/extern/`, die einzige Fassung der
Signaturreferenzen unter `project/extern/referenz/` und das gemeinsame
Testmodell der npm-Bereiche.

Die Tests der gemeinsamen Node-Werkzeuge:

```powershell
npm ci --ignore-scripts --prefix project/emulator/Emulator
node --test project/tools/cleanup-artifacts.test.cjs project/tools/userapp-inventory.test.cjs project/tools/userapp-publish.test.cjs
node --test project/tools/test-runner.test.mjs "project/tools/testing/*.test.*"
node --test project/tools/userapp-integration.test.cjs
```

### Teststufen der npm-Bereiche

Alle npm-Bereiche prüfen nach demselben Stufenmodell, mit demselben Runner und
denselben Befehlen. Ein Bereich mit `testplan.json` folgt dem Modell; die
Stammprüfung erzwingt dann Ordner, Testplan und npm-Skripte.

#### Grundsatz

Getestet wird nur das Allernötigste (`common_standard.prompt.testing_standard`): Gemeinsames einmal in den Grundlagen, ein einheitlicher Grundtest je App oder Spiel und wenige Funktionstests für tatsächlich Eigenes. Spiel- oder appspezifische Sonderprüfungen wie eigene Simulationen, Lösbarkeits-, Paritäts- oder Physikschleifen gibt es nicht. Lange Prüfungen werden gestrichen oder verkleinert, nicht in die Abnahme verschoben. Im Zweifel wird gestrichen statt behalten.

#### Stufen und Ordner

Alle Pfade gelten relativ zum Arbeitsverzeichnis des Bereichs, also zum Ort seiner `package.json` (meist die Bereichswurzel `project/<bereich>/`, bei MischWerk `project/mischwerk/userapp`).

| Ordner | Stufe | Läuft |
| --- | --- | --- |
| `tests/grundlagen/**` | 1 – Grundlagen | bei jedem Prüflauf |
| `tests/grundtest/**` | 2 – Grundtest (Pflicht) | bei jedem Prüflauf |
| `tests/funktionen/<einheit>/**` | 3 – Funktionstests | nur bei Änderung der Einheit |
| `tests/abnahme/**` | 4 – Abnahme, nur was ohne echten Build, Installer, Gerät oder Browser nicht prüfbar ist | vor einem Release oder manuell |
| `tests/hilfen/**` | gemeinsame Testhelfer des Bereichs | nie als Test |

Testdateien heißen `*.test.js`, `*.test.cjs` oder `*.test.mjs` und werden automatisch gefunden; es gibt keine Dateilisten. Weitere Einträge unter `tests/` und Testdateien außerhalb der Stufenordner sind nicht zulässig.

#### Testplan

`testplan.json` ordnet geänderte Pfade den Funktionstests zu:

```json
{
  "einheiten": {
    "dame": ["src/client/games/dame/**", "src/backend/games/dame/**"]
  },
  "alle_bei": ["package.json"]
}
```

- Jede Einheit hat genau einen Ordner `tests/funktionen/<einheit>/` mit mindestens einem Test und umgekehrt.
- Muster gelten relativ zum Arbeitsverzeichnis; ein führender `/` bezieht sich auf den Repository-Stamm (etwa `/project/emulator/Emulator/runtime/**`). `**` umfasst beliebig viele Ordner, `*` und `?` gelten innerhalb eines Pfadteils.
- Eine Änderung unter `tests/funktionen/<einheit>/` oder an einem Muster der Einheit wählt deren Funktionstests. Eine Änderung an einem Muster aus `alle_bei` oder an `testplan.json` wählt alle Funktionstests. Sonstige Änderungen wählen keine Funktionstests; die Stufen 1 und 2 laufen ohnehin.

#### Befehle

| Befehl | Inhalt |
| --- | --- |
| `npm test` | Stufe 1 und 2 |
| `npm run test:changed -- <git-ref>` | Funktionstests der seit `<git-ref>` geänderten Einheiten (ohne Angabe gegenüber `origin/main`) |
| `npm run test:acceptance` | Stufe 4, nur wenn `tests/abnahme/` besteht |
| `npm run test:all` | alle Stufen, optional |

Die Skripte rufen den gemeinsamen Runner auf, etwa `node ../../tools/test-runner.mjs <bereich>`; direkt vom Stamm:

```text
node project/tools/test-runner.mjs <bereich> [--stufe grundlagen,grundtest|funktionen|abnahme|alle] [--geaendert [<git-ref>]] [--liste]
```

Geänderte Dateien sind `git diff <git-ref>...HEAD` zuzüglich geänderter und neuer Arbeitsdateien. Ist der Vergleichsstand nicht auflösbar (neuer Branch, erster Push, fehlende Historie), laufen alle Funktionstests. `--liste` zeigt die Auswahl ohne Ausführung. Der Runner startet `node --test` im Arbeitsverzeichnis, setzt `TEMP`, `TMP` und `TMPDIR` auf einen eigenen Ordner unter `build/<bereich>/test-temp/`, entfernt ihn danach und gibt den Exitcode weiter.

#### Gemeinsame Testhelfer

`project/tools/testing/` enthält, nutzbar aus CommonJS und ESM:

- `paths.cjs`: `areaPaths(bereich)` mit Arbeitsverzeichnis, `build/<bereich>/`, `dist` sowie den Orten aus `repositoryPaths()`: Emulator-Laufzeit `project/emulator/Emulator`, `project/extern` und Signaturreferenzen `project/extern/referenz` (die UserApps lesen sie über `project/tools/userapp-paths.cjs`); `tempDir(bereich, { t })` mit Aufräumen nach dem Test; `removeBuildPath(bereich, ziel)` löscht nur unter `build/<bereich>/` und folgt keinen Verknüpfungen.
- `clock.cjs`: `createClock()` mit `Date`, Timern und `advance(ms)` statt echter Wartezeit.
- `version-gate.cjs`: `defineVersionGateTest(adapter)` prüft das Versionstor einer UserApp am echten AppRunner auf einer Kopie ihres gebauten Stands.

#### Testläufe in der CI

Der Prüfweg führt `npm test` und die ausgewählten Funktionstests aus. Für den Vergleich braucht der Checkout Historie (`fetch-depth: 0`):

```yaml
- run: npm run test:changed --prefix <arbeitsverzeichnis> -- ${{ github.event_name == 'pull_request' && format('origin/{0}', github.base_ref) || github.event.before }}
```

Bei Push ist der Vergleichsstand `github.event.before`, bei Pull Requests `origin/<Zielbranch>`. Bei manuellem Start bleibt er leer, dann gilt `origin/main`. Der Release-Weg führt zusätzlich `npm run test:acceptance` aus.

## Version und Release

Jeder Bereich hat eine eigene Version an seiner maßgeblichen Stelle und einen
eigenen Tag `<bereich>/v<Version>`. Ein Release entsteht nur, wenn der
Release-Weg des Bereichs manuell (workflow_dispatch) auf diesem Tag gestartet
wird; ein Tag-Push startet keinen Workflow. Signierung, Sicherung und
Wiederherstellung beschreibt [SIGNIERUNG.md](SIGNIERUNG.md).

## CI

- `repository-check.yml`: Stammprüfung und Tests der gemeinsamen Werkzeuge bei
  jedem Push auf Branches und jedem Pull Request, ohne Pfadfilter; der Job
  `userapp-freigabe` prüft die UserApp-Freigabe zusammen mit MyChannel Deploy
  unter Windows.
- `repository-artifact-cleanup.yml`: Artefaktbereinigung je Bereich.
- `<bereich>-…yml`: Prüf- und Release-Wege der Bereiche mit eigenen Pfadfiltern.

## Secrets

Release-Eingaben werden bei Bedarf separat bereitgestellt und kommen weder in
Git noch in Diagnoseausgaben. Alle übrigen Jobs verwenden nur das kurzlebige
`GITHUB_TOKEN`.

| Bereich | GitHub-Actions-Secret | Sicherer Bezugsweg |
| --- | --- | --- |
| Live Studio | `MISCHWERK_FIREBASE_CONFIG_JSON` | Freigegebene Studio-Clientkonfiguration gemäß Studio-Bauanleitung |
| Musikredaktion und Verwaltung | `MISCHWERK_FIREBASE_CLIENT` | Vier freigegebene Felder der Radio-Desktop-Clientkonfiguration gemäß jeweiliger Entwicklungsanleitung |
| Android | `ANDROID_GOOGLE_SERVICES_JSON_BASE64` | Projektgenaue Android-Clientkonfiguration aus Firebase für Radio MischWerk |
| Android und Wear | `ANDROID_SIGNING_BACKUP_BASE64`, `ANDROID_SIGNING_BACKUP_PASSWORD` | Base64-Kopie der passwortverschlüsselten Signiersicherung `solvex-release-backup.tar.gpg` und ihr Archivpasswort; der Release-Weg signiert damit über den Baustein android-release |

GitHub gibt bestehende Secret-Werte über seine Verwaltungsoberfläche und API
nicht zurück. Die verschlüsselte Signiersicherung dient der Wiederherstellung
und wird weder in die APKs noch in Release-Assets eingebunden.
