# Testen in den npm-Bereichen

Alle npm-Bereiche prüfen nach demselben Stufenmodell, mit demselben Runner und denselben Befehlen. Ein Bereich gilt als umgestellt, sobald er `tests/testplan.json` besitzt; ab dann erzwingt die Stammprüfung (`node project/tools/check-repository.mjs`) Ordner, Testplan und npm-Skripte.

## Grundsatz

Getestet wird nur das Allernötigste (`common_standard.prompt.testing_standard`): Gemeinsames einmal in den Grundlagen, ein einheitlicher Grundtest je App oder Spiel und wenige Funktionstests für tatsächlich Eigenes. Spiel- oder appspezifische Sonderprüfungen wie eigene Simulationen, Lösbarkeits-, Paritäts- oder Physikschleifen gibt es nicht. Lange Prüfungen werden gestrichen oder verkleinert, nicht in die Abnahme verschoben. Im Zweifel wird gestrichen statt behalten.

## Stufen und Ordner

Alle Pfade gelten relativ zum Arbeitsverzeichnis des Bereichs, also zum Ort seiner `package.json` (meist die Bereichswurzel `project/<bereich>/`, bei MischWerk `project/mischwerk/userapp`).

| Ordner | Stufe | Läuft |
| --- | --- | --- |
| `tests/grundlagen/**` | 1 – Grundlagen | bei jedem Prüflauf |
| `tests/grundtest/**` | 2 – Grundtest (Pflicht) | bei jedem Prüflauf |
| `tests/funktionen/<einheit>/**` | 3 – Funktionstests | nur bei Änderung der Einheit |
| `tests/abnahme/**` | 4 – Abnahme, nur was ohne echten Build, Installer, Gerät oder Browser nicht prüfbar ist | vor einem Release oder manuell |
| `tests/hilfen/**` | gemeinsame Testhelfer des Bereichs | nie als Test |

Testdateien heißen `*.test.js`, `*.test.cjs` oder `*.test.mjs` und werden automatisch gefunden; es gibt keine Dateilisten. Weitere Einträge unter `tests/` und Testdateien außerhalb der Stufenordner sind nicht zulässig.

## Testplan

`tests/testplan.json` ordnet geänderte Pfade den Funktionstests zu:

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
- Eine Änderung unter `tests/funktionen/<einheit>/` oder an einem Muster der Einheit wählt deren Funktionstests. Eine Änderung an einem Muster aus `alle_bei` oder an `tests/testplan.json` wählt alle Funktionstests. Sonstige Änderungen wählen keine Funktionstests; die Stufen 1 und 2 laufen ohnehin.

## Befehle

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

## Gemeinsame Testhelfer

`project/tools/testing/` enthält, nutzbar aus CommonJS und ESM:

- `paths.cjs`: `areaPaths(bereich)` mit Arbeitsverzeichnis, `build/<bereich>/`, `dist` sowie den Orten aus `repositoryPaths()`: Emulator-Laufzeit `project/emulator/Emulator`, `project/extern` und Signaturreferenzen `project/extern/referenz` (die UserApps lesen sie über `project/tools/userapp-paths.cjs`); `tempDir(bereich, { t })` mit Aufräumen nach dem Test; `removeBuildPath(bereich, ziel)` löscht nur unter `build/<bereich>/` und folgt keinen Verknüpfungen.
- `clock.cjs`: `createClock()` mit `Date`, Timern und `advance(ms)` statt echter Wartezeit.
- `version-gate.cjs`: `defineVersionGateTest(adapter)` prüft das Versionstor einer UserApp am echten AppRunner auf einer Kopie ihres gebauten Stands.

## CI

Der Prüfweg führt `npm test` und die ausgewählten Funktionstests aus. Für den Vergleich braucht der Checkout Historie (`fetch-depth: 0`):

```yaml
- run: npm run test:changed --prefix <arbeitsverzeichnis> -- ${{ github.event_name == 'pull_request' && format('origin/{0}', github.base_ref) || github.event.before }}
```

Bei Push ist der Vergleichsstand `github.event.before`, bei Pull Requests `origin/<Zielbranch>`. Bei manuellem Start bleibt er leer, dann gilt `origin/main`. Der Release-Weg führt zusätzlich `npm run test:acceptance` aus.

Die Werkzeugtests des Runners und der Helfer laufen in `repository-structure.yml`.
