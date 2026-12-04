# Drittanbieterhinweise

Diese Übersicht nennt die fremden Bestandteile von MischWerk mit Herkunft und Lizenz. Die vollständigen, unveränderten Lizenztexte liegen unter [licenses/](licenses). Die App liefert neben jeder Schrift eine Kopie unter `userapp/app/www/fonts/` aus; der Grundlagentest `userapp/tests/grundlagen/lizenzen.test.cjs` prüft, dass jede Kopie bytegleich mit ihrem Text unter `licenses/` ist.

## Mit der Knuddels-App ausgeliefert

Die Schriftdateien liegen unter [userapp/app/www/fonts/](userapp/app/www/fonts).

| Schrift | Datei | Urheber | Lizenz | Lizenztext |
| --- | --- | --- | --- | --- |
| Schrift Outfit | `outfit-latin.woff2` | The Outfit Project Authors | SIL Open Font License 1.1 | [outfit-OFL.txt](licenses/outfit-OFL.txt) |
| Schrift Fraunces | `fraunces-latin.woff2` | The Fraunces Project Authors | SIL Open Font License 1.1 | [fraunces-OFL.txt](licenses/fraunces-OFL.txt) |
| Schrift Rajdhani Medium | `rajdhani-medium-latin.woff2` | Indian Type Foundry | SIL Open Font License 1.1 | [rajdhani-OFL.txt](licenses/rajdhani-OFL.txt) |
| Schrift Josefin Sans | `josefin-sans-semibold-latin.woff2` | The Josefin Sans Project Authors | SIL Open Font License 1.1 | [josefin-sans-OFL.txt](licenses/josefin-sans-OFL.txt) |
| Schrift Petit Formal Script | `petit-formal-script-latin.woff2` | Pablo Impallari, Brenda Gallo, Rodrigo Fuenzalida | SIL Open Font License 1.1 | [petit-formal-script-OFL.txt](licenses/petit-formal-script-OFL.txt) |

Die Schriften sind unveränderte Latin-Untermengen und werden lokal ausgeliefert, ohne externe Fontabrufe. Quellen der Lizenztexte: `OFL.txt` der jeweiligen Schrift im Repository [google/fonts](https://github.com/google/fonts) (`ofl/outfit`, `ofl/fraunces`, `ofl/rajdhani`) beziehungsweise `LICENSE` der npm-Pakete `@fontsource/josefin-sans` und `@fontsource/petit-formal-script` 5.3.0.

## Nur für Entwicklung und Prüfung

Diese Pakete werden nicht ausgeliefert: playwright 1.57.0 (Apache-2.0) und ws 8.23.1 (MIT). Der gemeinsame Emulator unter `project/emulator` besitzt eigene Drittanbieterhinweise.

## Eigene Inhalte

Logos, Radio-Grafik, MyChannel-Hintergründe, Willkommensgrafiken, Nicklisten-Icons und X-Mas-Bilder sind selbst gestaltet oder mit KI-Unterstützung erstellt und keine Drittanbieterbestandteile. Für sie und das übrige Projekt gilt die [LICENSE](LICENSE): Alle Rechte vorbehalten, keine Nutzung durch Dritte.
