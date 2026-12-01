# Domino

Implementiert am 03.11.2026 nach Prompt 05: ein Mensch gegen einen bis drei Computer, ein Doppel-Sechser-Satz mit 28 Steinen und drei Computerstufen.

## Bestätigte Regelvariante

- Bei zwei Spielenden erhält jede Seite sieben Steine, bei drei oder vier je fünf. Die übrigen Steine bilden den verdeckten Vorrat.
- Der höchste ausgeteilte Doppelstein beginnt und muss als Startstein gelegt werden. Ohne ausgeteilten Doppelstein beginnt die höchste Augensumme; bei gleicher Summe entscheidet die höhere Einzelzahl.
- An beiden offenen Enden darf nur eine gleiche Augenzahl angelegt werden. Doppelsteine liegen quer zur Kette und eröffnen keine Abzweigung.
- **Vom Nutzer ausdrücklich bestätigt:** Ohne passenden Stein genau einen Stein ziehen. Passt er, wird angelegt; andernfalls wird gepasst. Bei leerem Vorrat darf unmittelbar gepasst werden. Der gesamte Vorrat wird verwendet.
- Eine leere Hand gewinnt sofort. Bei leerem Vorrat und einer vollständigen Passrunde gewinnt die kleinste Restaugensumme. Gleiche niedrigste Summen ergeben ein geteiltes Unentschieden.
- Eine Partie endet mit dieser Entscheidung. Es gibt keinen erfundenen Zielpunktestand, keine Folgerunden und kein Zugzeitlimit. Aufgabe beendet die Partie neutral.

Die [Schmidt-Spielregel](https://www.schmidtspiele.de/files/Produkte/4/49207%20-%20Domino/49207_Domino_DE-FR-IT.pdf) dient als Referenz für Eröffnung, passende Anschlüsse und quergelegte Doppelsteine. Abweichende Nachzieh-/Vorrats- und Mehrpartienvarianten dieser Quelle werden nicht übernommen; hier gilt die bestätigte Variante.

## Architektur und gemeinsame Verträge

| Verantwortung | Dateien im Spielpaket |
| --- | --- |
| Eindeutiger Steinsatz und reine Regeln | `domain/DominoTiles.js`, `DominoRules.js` |
| Autoritativer Zustand, Zugrevision, Abschluss | `domain/DominoMatch.js` |
| Eigene Hand und redigiertes Ereignisjournal | `domain/DominoSnapshot.js` |
| Computerentscheidung mit begrenzter Sicht | `domain/DominoComputer.js` |
| Sitzungen, Wiederaufnahme und Computer-Timer | `ui/DominoEvents.js` |
| Startformular, Popup und Anleitung | `ui/DominoLobby.js`, `DominoOverlay.js`, `DominoGuide.js` |
| Physische Kettengeometrie und PNG-Zuordnung | `app/domino-geometry.js`, `domino-layout.js`, `domino-images.js` |
| Ansicht, Interaktion, Projektion und Bewegung | `app/domino-board.js`, `domino-view.js`, `domino-game.js`, `domino-projection.js`, `domino-motion.js` |

Die reinen Stein- und Regelmodule werden aus einer Quelle vom Backend für den Client gebaut. Der Server validiert Zugrecht, Match-ID, Revision, Handbesitz und Anschluss. Fremde Hände, fremde Ziehwerte und die Vorratsreihenfolge werden nicht übertragen. Alle Zustände der 162 automatischen vollständigen Partien bleiben unter 9.000 serialisierten Zeichen.

Die Computer sehen ausschließlich ihre eigene Hand, ausgelegte Steine, öffentliche Handgrößen und bekannte fehlende Zahlen nach dem Passen. Leicht trifft gelegentlich eine schwächere legale Wahl. Mittel berücksichtigt Restaugen und eigene Anschlussmöglichkeiten. Schwer berücksichtigt zusätzlich öffentliche Blockadewahrscheinlichkeiten. Keine Stufe liest fremde Hände oder die Vorratsreihenfolge.

Wiederverwendet werden HOG-Lobby, Spielerfarben, Computernamen, Zufall, KI-Stufen, Computer-Treiber, `HogSessionPublisher`, `HogStateSync`, `HogEventPlayback`, `HogBoardResult`, Aufgabe-Bestätigung, Regelhilfe, Spielrahmen und Aktivitätssteuerung. Das gemeinsame Startformular bietet Gegnerzahl, Farbe und Schwierigkeit. Öffentliche/private Menschenlobbys und Beitreten sind für die beauftragte reine Computerpartie nicht vorgesehen. Computerpartien verändern keine menschliche Sieg-Rangliste.

Schließen und Wiederöffnen bei weiterhin verbundenem Benutzer erhält die Partie. Verlassen räumt die Partie und Computer-Timer auf. Flüchtige Partien überleben keinen App-Neustart. Drain sperrt neue Starts, laufende Partien können auslaufen; Shutdown meldet den bevorstehenden Verlust.

## Darstellung und Geräusche

Eigene Steine liegen in einer horizontal scrollbar bedienbaren Hand. Fremde Ablagen zeigen nur Rückseiten und Anzahlen. Die Kette biegt ohne zusätzliche Abzweige und ohne Steinüberschneidungen ab. Beide Endaktionen bleiben auch auf 360 px erreichbar: ohne Auswahl zeigen sie das jeweilige Ende, mit passendem Stein legen sie dort an. Der Tisch lässt sich verschieben und vergrößern. Die kurze Kette startet zentriert; größere Ketten behalten ihren Maßstab und werden durch einen Ausschnitt betrachtet.

Alle Spielobjekte sind PNGs; weder Canvas noch SVG werden verwendet. Vorbereitete Querbilder vermeiden gedrehte Bildrahmen mit falschem Maßstab. Menschen- und Computersteine bewegen sich erst nach Serverbestätigung. Das gemeinsame Journal reiht Folgezustände ein, statt eine laufende Animation abzubrechen. Ein Pass wird kurz in derselben Statuszeile gezeigt. Nach dem Ende verschwinden Zughinweise und Auswahlmarkierungen; genau eine zentrale Brett-Ergebnisszene bietet die Lobby-Rückkehr an.

`HogSound.cue('piece-place')` vertont Anlegen und verdecktes Ziehen erst nach der Landung. `HogGameSounds` übernimmt Start, eigenen Zugbeginn, Fehler sowie persönlichen Sieg oder Verlust. Sofortige Stummschaltung, verworfene vorgemerkte Töne, Wiederaufnahme und doppelte Zustände verwenden die gemeinsamen Verträge. Mangels Zeitlimit gibt es keine künstliche Zeitwarnung. Die [Assetdokumentation](domino-assets.md) und [Soundbibliothek](../AUDIO-ASSETS.md) nennen Quellen und Zuordnung.

## Abnahme

Die ausgeführten Prüfungen und Bildschirmgrößen stehen im aktuellen lokalen Nachweis `.local/domino-qa/`. Die regulären Partien wurden im repository-lokalen Emulator gegen `dist/` und im integrierten Codex-Browser geprüft. Ergänzende gekennzeichnete Testansichten sind unten getrennt beschrieben. Geräte-, Live- und Hörprüfung werden separat von technischen Soundaufrufen bewertet.

| Kriterium | Beleg | Ergebnis |
| --- | --- | --- |
| Regeln, Sieg, Blockade, Gleichstand, verdeckte Daten und alle Computerstufen | 32 Tests unter `project/tests/games/domino/`; darunter 162 vollständige Partien und 1.000 lange Ketten ohne Überschneidungen | bestanden |
| Gesamte Suite und gemeinsame Verträge | `npm test`: 1.308 bestanden; die abschließenden 32 Domino-Tests ebenfalls erfolgreich | bestanden |
| Build, Paket- und Cacheverträge | `npm run build`, `npm run check:dist`, `npm run check:architecture`; FTP-Manifest `.local/ftp-manifest.txt` | bestanden |
| Reale Züge und Computerantworten | Mehrere reguläre Emulatorpartien mit einem, zwei und drei Computern; unter anderem 4–4 als Start, 2–4 rechts und 2–6 rechts; mobil drei weitere echte Züge, auch per Eingabetaste | bestanden |
| Nachziehen und Passen | In regulären Partien genau ein Nachziehstein, anschließend Anlegen beziehungsweise gesondertes Passen; Regel- und Clienttests sperren zweites Ziehen und vorzeitiges Passen | bestanden |
| Abschluss und Wiederaufnahme | Leere Computerhand in regulären Partien, genau eine Ergebnisszene; bestätigte Aufgabe und Abbrechen; geschlossene Viererpartie mit identischer Hand, Kette und Vorratszahl wieder geöffnet | bestanden |
| Ankündigung | `news.jpg`: Domino vor Knuddelnetz im Menü und zuerst in `/new`; gemeinsame Newsletter-Ankündigung im Pakettest | bestanden |
| Fehler, Fokus und Doppelsenden | `invalid-selection.jpg`; Auswahlkorrektur und Tastaturbedienung im Emulator; gezielte Client-/Sitzungstests für veraltete Revisionen und fremde Sitzungen | bestanden |
| Browser und PC-App | `browser-1280x800.jpg`, `desktop-1366x768.jpg`, `desktop-1440x900.jpg`; eigene Hand und Hauptaktionen erreichbar | bestanden |
| Android-Profile | `mobile-390x844.jpg`, `mobile-360x800.jpg`, `tablet-768x1024.jpg`, `mobile-844x390.jpg`, `result-landscape.jpg`; kein horizontaler Dokumentüberlauf | bestanden |
| Lange Kette, Vorrat leer und Blockade sichtbar | Zusätzlich gekennzeichnete Testansichten mit den ausgelieferten Clientmodulen: `fixture-long-chain.jpg` (24 Steine), `fixture-empty-stock-360x800.jpg`, `fixture-blocked-360x800.jpg`; echte Regelzustände und Seeds in `fixture-evidence.json` | bestanden |
| Klangzuordnung und Lifecycle | Echte Ziehanimation mit gemeinsamem Soundmodul im Test: Ton nach Landung, Stummschaltung während Bewegung, keine Nachholung oder verborgene Wiedergabe; Sieg/Niederlage einmal, Aufgabe/Remis neutral | bestanden |
| Tatsächlich hörbare Audioausgabe | API-/Audio-Aufrufe sind geprüft; eine Hörprüfung war über die verfügbare Browsersteuerung nicht möglich | nicht testbar |
| Echte Android-/iOS-Geräte und Knuddels-Livebetrieb | Emulator und Testansichten ersetzen keine Geräte- oder Livefreigabe | offen |

Die zusätzlichen Sonderzustände sind ausdrücklich **keine behaupteten regulären Emulatorpartien**: Sie wurden mit den unveränderten Regeln, deterministischem Zufall und legalen Computerentscheidungen erzeugt und in einer als Prüfansicht beschrifteten Browserhülle gezeigt. Die vollständige Blockade stammt aus Seed 23. Dabei wurden weder Hände noch Vorrat manipuliert. Ein temporärer lokaler Prüfserver stellte lediglich die Zustände bereit; Grafik, Geometrie, Regelhilfe und Ergebnisdarstellung kamen aus dem gebauten Domino-Paket. Der Prüfserver und sein Hilfsskript werden nach der Abnahme entfernt.

Die Plattformverträge wurden mit der [offiziellen Knuddels-API](https://developer.knuddels.de/docs/) sowie [Best Practices](https://github.com/knuddelsgmbh/UserApps/wiki/Best-Practices), [HTML-UI](https://github.com/knuddelsgmbh/UserApps/wiki/HTML-UI), [Kommunikation](https://github.com/knuddelsgmbh/UserApps/wiki/Client-Server-Kommunikation) und [Lifecycle](https://github.com/knuddelsgmbh/UserApps/wiki/App-Lifecycle) abgeglichen. Popupmaße bleiben innerhalb 1.000 px; die zentrale Ladefolge und automatisch berechneten Cache-Kennungen werden weiterverwendet.

Prompt 05 wird nach der Implementierung aus Projekt und Desktop-Sammlung entfernt. Bereichsüberblick, Katalog, Index und Manifest führen danach 72 offene Prompts. GIPF ergänzt den Backlog als eigenständiger Klassiker, sodass weiterhin 80 geplante Spiele geführt werden. Als nächster nummerierter Auftrag folgt **06 – Knuddelwolf**.
