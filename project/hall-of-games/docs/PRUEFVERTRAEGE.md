# Tests und Prüfverträge

Hall of Games folgt dem gemeinsamen Testmodell aus [Teststufen der npm-Bereiche](../../docs/ENTWICKLUNG.md#teststufen-der-npm-bereiche) mit dem gemeinsamen Runner `project/tools/test-runner.mjs` und den Helfern unter `project/tools/testing/`. Befehle stehen in [ENTWICKLUNG.md](ENTWICKLUNG.md#prüfen). Pfade gelten ab `project/hall-of-games/tests/`.

| Ordner | Inhalt |
| --- | --- |
| `grundlagen/` | Gemeinsame Bausteine genau einmal: Versionstor am AppRunner (`defineVersionGateTest`, braucht den gebauten Stand), Updaterechte und -sperren, Build-/dist-Vertrag, Cache-Kennungen, Seitendatengrenze, Lobby, Sitzungen, Katalog, KI, Töne, Spielrahmen, Clientzustand, Würfel und ein tabellarischer Paketvertrag über alle Spiele |
| `grundtest/spiele.test.js` | Ein einheitlicher Durchlauf je Spiel: Start, ungültiger Zug abgewiesen, gültige Züge mit gesteuertem Zufall bis zum Ende (sonst Aufgabe nach der Zugobergrenze), JSON-fähige Ansicht und Wiederaufnahme |
| `funktionen/<spiel-id>/` | Nur spieleigene Regeln, als Tabellen, wenige Fälle je Spiel |
| `funktionen/verwaltung`, `saison`, `kommunikation`, `bugmeldung` | HOG-eigene Funktionen mit Rechten, Persistenz und Grenzwerten |
| `hilfen/` | Lader `backend.js`, DOM- und Ansichtshelfer sowie je Spiel `spiele/<spiel-id>.fixture.js` mit dem Grundtest-Adapter |

Jedes Spielpaket unter `src/backend/games/` braucht einen Adapter `hilfen/spiele/<spiel-id>.fixture.js` mit `grundtest` (`start`, `view`, `invalid`, `step`, `finished`, `finish`, `resume`, `maxSteps`); fehlt er, schlägt der Grundtest fehl. Die Billardfamilie und Knuddelkatapult lösen Stöße beziehungsweise Würfe im Adapter fest auf statt zu simulieren. Ein neues Spiel erhält außerdem eine Einheit in `testplan.json` mit seinen Quellpfaden.

Spielspezifische Simulationen, Lösbarkeits-, Paritäts- und Physikschleifen sowie Kopien gemeinsamer Prüfungen je Spiel gibt es nicht. Temporäre Testprojekte liegen unter `build/hall-of-games/test-temp/` und werden nach dem Test gelöscht. Prüfergebnisse werden nicht versioniert; sie stehen im Abschlussbericht und in den Läufen von `.github/workflows/hall-of-games-check.yml`.
