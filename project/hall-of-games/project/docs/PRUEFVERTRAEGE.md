# Tests und Prüfverträge

Die Tests verwenden den eingebauten Node-Testläufer. Buildtests benötigen zusätzlich die über `npm ci` installierten Entwicklungsabhängigkeiten; die AppRunner-Integration benötigt die installierte gemeinsame Emulator-Laufzeit `project/emulator/project/Emulator`. Die aktuelle Entwicklungs- und CI-Laufzeit ist Node.js 24. Die Testauswahl funktioniert ohne Shell-Globs oder eine manuelle Backend-Dateiliste. Alle folgenden npm-Aufrufe starten im Repository-Stamm; das Arbeitsverzeichnis für Paketbefehle ist `project/hall-of-games/project`.

```powershell
npm run test:list --prefix project/hall-of-games/project        # alle regulär ausgewählten Dateien auflisten
npm test --prefix project/hall-of-games/project                 # reguläre Tests einschließlich Backend, Client, Spielen und Werkzeugen
npm run test:build --prefix project/hall-of-games/project       # gezielte Build-, Konfigurations-, Cache- und Checkoutverträge
npm run test:acceptance --prefix project/hall-of-games/project  # ausschließlich die getrennte langsame 8-Ball-Abnahme
```

`project/tools/runTests.js` entdeckt rekursiv alle `*.test.js` unter `project/tests/`. Die einzige gesonderte Datei ist `backend/pool-acceptance.test.js`; dieselbe Auswahlfunktion hält sie aus dem regulären Lauf heraus und wählt sie für `--acceptance` aus. Fehlende Abnahmedateien und Testfehler liefern einen Fehlerstatus. Kurzpfade wie `backend/`, `tools/` und `support/` gelten in dieser Anleitung ab `project/tests/`. Dateien unter `support/` sind Testumgebungen und tragen bewusst keine `.test.js`-Endung. Temporäre Testprojekte und Testdaten liegen ausschließlich unter `build/hall-of-games/` im Repository-Stamm; jede Build-Fixture bildet dort ein eigenes kleines Monorepo mit Bereichswurzel `project/hall-of-games` nach.

Prüfergebnisse werden nicht im Repository versioniert; sie stehen im jeweiligen Abschlussbericht und in den Läufen des Workflows `.github/workflows/hall-of-games-ci.yml`.

## Gegenproben mit absichtlichen Verletzungen

Die Verträge enthalten negative Gegenproben, die ausschließlich Kopien im Speicher beziehungsweise temporäre Testprojekte verändern:

- Testauswahl: Neue und verschachtelte Dateien werden automatisch erfasst; alle Fixture-Dateien werden wirklich ausgeführt. Eine fehlende Abnahmedatei und ein absichtlich fehlschlagender Test liefern einen Fehlerstatus. Die Abnahme läuft nicht im regulären Lauf mit.
- Build: Fehlende oder kaputte Empfängerkonfiguration, geheime Inhalte in Fehlermeldungen, exakter Dist-Vergleich, Manifest, verbotene Inhalte, Größenprüfung nach Injektion, Synchronisierungsfehler mit Wiederherstellung und Git-Checkouts mit `core.autocrlf=true/false` werden erkannt.
- Cache: `tools/cache-dependencies.test.js` gleicht den Paketvertrag mit den tatsächlich geladenen HTML-, CSS- und Moduldateien ab; `tools/cache-runtime.test.js` führt die dynamische Bildauflösung einschließlich Pool und Reversi aus. Änderungen an gemeinsamen Modulen erneuern nur die tatsächlichen Verbraucher.
- Viewport: Entfernte Höhenmessung, fehlender Messskript-Import, entfernte Rahmenbindung sowie eine wieder starre `100vh`-Rahmen- oder Brettgröße werden erkannt.
- News: Eine sechste Meldung, fehlender Spielernutzen, ungültiges Datum und eine interne Build-/CI-Meldung werden erkannt.
- Ergebnis: Ein zusätzlich ausgegebenes Ergebnis im Status, eine versteckte Ergebnisszene und ein nach Spielende verbliebener Zughinweis werden erkannt. Ein zusätzlich aufgerufener Finale-Pfad und eine entfernte Sperre gegen doppelte gemeinsame Siegesmeldungen werden ebenfalls erkannt.
- Versionierung: `backend/hog-versioned-update-integration.test.js` lädt die echte HOG-Komposition und alle erzeugten Metadatenteile im AppRunner der gemeinsamen Emulator-Laufzeit; Versionssperre, vollständiges Inventar und unveränderter Prozessstand werden simuliert geprüft.

Die DOM-Testumgebung prüft Zustandswechsel und sichtbare/ausgeblendete Knoten. Die CSS-Auswertung prüft den Höhenvertrag; beide ersetzen keine visuelle Browser- oder Geräteabnahme.

## Getrennte 8-Ball-Abnahme

`pool-acceptance.test.js` bleibt unverändert und enthält T1, T2, T4, T5 und T6: reproduzierbare Anstöße, Computer-Anstöße, offene Zufallslagen sowie Laufzeit, Energieverlust und die Begrenzung einer nicht abklingenden Drehung. Vollständige Computerpartien (T3) gehören nicht zu diesem Lauf. Die Abnahme läuft in der CI als eigener Schritt nach den regulären Tests.
