# Knuddelnetz

Prüfstand: 03.11.2026. Netzwerk-Legespiel für Solo, zwei Menschen oder einen Menschen gegen Computer in drei Stufen. Die vom Nutzer bestätigte Variante verwendet die klassischen Railroad-Ink-Grundregeln ohne Erweiterungen. Prompt 04 ist umgesetzt; Geräte- und Live-Abnahme bleiben getrennt.

## Regeln und Bedienung

Alle bauen auf einem eigenen 7×7-Tableau mit zwölf festen Ausgängen. Sieben Runden liefern jeweils dieselben vier Würfelergebnisse für beide Seiten. Drei Streckenwürfel haben je sechs unterschiedliche Grundformen; der vierte zeigt Überführung, geraden Bahnhof und Kurvenbahnhof je zweimal. Ein neues Teil muss mindestens einen passenden Anschluss zu einer vorhandenen Strecke oder einem Ausgang haben. Straße und Schiene dürfen nicht direkt ineinanderlaufen. Ein Bahnhof verbindet beide Arten; eine Überführung hält ihre beiden Strecken getrennt.

Teil wählen → bei Bedarf drehen oder spiegeln → Feld mit Anschlussvorschau wählen → **Teil setzen**. Bereits gesetzte Würfel sind gesperrt. Die Runde kann erst abgeschlossen werden, wenn kein ungenutztes Würfelteil mehr legal passt. Ein optionales Spezialstück ist zusätzlich erlaubt: höchstens eines je Runde, drei verschiedene je Partie. Beide Seiten schließen ihre Runde unabhängig ab; erst danach werden vier neue gemeinsame Würfel geworfen. Pfeiltasten bewegen den Feldfokus, Eingabe wählt das Feld. Die Serverbestätigung löst die sichtbare Einsetzbewegung aus.

Verbundene Ausgänge zählen je Netzwerk 4 × (Ausgänge − 1) Punkte, bei allen zwölf Ausgängen 45 Punkte. Dazu kommen die längste einfache Straße, die längste einfache Schiene und je ein Punkt für jedes belegte der neun Mittelfelder. Jedes offene Ende innerhalb des Tableaus kostet einen Punkt. Strecken, die ohne Ausgang am äußeren Rand enden, erhalten keinen Fehlerpunkt. In einer längsten Strecke zählt ein Feld höchstens einmal; Verzweigungen werden nicht mehrfach addiert. Gleichstand entscheidet die geringere Fehlerzahl, danach ist es ein Unentschieden. Solo zeigt den Gesamtwert ohne erfundenes Siegziel.

Der zentrale Zeitlimit-Schalter aktiviert 30 Sekunden Entscheidungszeit zuzüglich Wurf-/Darstellungspuffer. Aktionen der Gegenseite setzen die eigene Frist nicht zurück. Aufgabe, Ablauf der Zeit und Verlassen beenden die Partie. Menschliche Duelle zählen für die gemeinsame Statistik; Solo- und Computerpartien nicht.

## Architektur und gemeinsame Verträge

| Verantwortung | Modul im Spielpaket |
|---|---|
| Einziger Formenkatalog und Würfelseiten | `domain/NetzTiles.js` |
| Gemessene PNG-Slots und zwölf Ausgänge | `domain/NetzGeometry.js` |
| Anschlussprüfung und legale Aktionen | `domain/NetzPlacement.js`, `NetzRules.js` |
| Netze, exakte längste Wege und Punkte | `domain/NetzNetworks.js`, `NetzLongestRoute.js`, `NetzScoring.js` |
| Unabhängige Spielstände, Runden, Speziallimit, Abschluss | `domain/NetzMatch.js` |
| Kleine öffentliche Projektion und begrenztes Ereignisjournal | `domain/NetzSnapshot.js` |
| Drei Computerstufen mit Wertungsvorschau | `domain/NetzComputer.js` |
| Sitzungen, Computerablauf, Fristen und Lifecycle | `ui/NetzEvents.js` |
| Gemeinsame Lobby, Popup und Anleitung konfigurieren | `ui/NetzLobby.js`, `NetzOverlay.js`, `NetzGuide.js` |
| Auswahl, Darstellung, Bewegung und Transport | `app/netz-game.js`, `netz-board.js`, `netz-view.js`, `netz-motion.js`, `netz-transport.js` |

Die Clientvorschau verwendet dieselben reinen Form-, Geometrie- und Anschlussmodule wie der Server. Das Paketmanifest erzeugt deren Clientfassungen beim Build; es gibt keinen zweiten handgepflegten Regelkatalog. Der Server prüft Match-ID, Runde, persönliche Revision, Quelle, Belegung und Ausrichtung. Veraltete und doppelte Anfragen verändern den Stand nicht. Ansichtsmodelle bleiben in den Tests unter 9.000 serialisierten Zeichen; der gemeinsame Versand prüft zusätzlich seine Plattformgrenze.

Wiederverwendet werden HOG-Lobby und Einladungen, `HogSessionPublisher`, `HogStateSync`, `HogEventPlayback`, `HogBoardResult`, `HogResignConfirmation`, Aktivitätssteuerung, Spielrahmen, Regelhilfe, Zufall, KI-Stufen und Computernamen. `HogDiceArena` erhält über einen allgemeinen registrierten Symbolsatz die drei weißen und den roten Streckenwürfel. Deren Farben bezeichnen regelrelevante Würfeltypen. Die bestehende Würfelphysik bleibt gemeinsam; ihre bisherigen Standardeinstellungen bleiben erhalten. Der optionale Lobbyvertrag `privateWhen` blendet Einladungen passend zum Duellmodus ein.

Computer planen mit Anschluss-/Wertungsvorschau. Leicht wählt aus guten legalen Alternativen, Mittel bevorzugt stärkere Netzverbindungen, Schwer prüft für die besten Kandidaten zusätzlich den folgenden Schritt. Die abschließende Wertung bleibt in allen Stufen exakt. Der gemeinsame Computer-Treiber übernimmt Denkpause und Abbruch.

Erneutes Öffnen einer laufenden Partie bei weiter verbundenem Benutzer stellt den bestehenden Stand wieder her. Ein vollständiges Neuladen des Emulator-Chats meldet den Benutzer dagegen ab und beendet ein aktives Duell als Verlassen. Flüchtige Partien überleben keinen App-Neustart. Drain sperrt neue Starts; Shutdown meldet den Verlust einer noch laufenden Partie.

## Darstellung und Assets

Das Tableau ist eine vollständig gerenderte 1216×1216-PNG einschließlich Ausgängen und Mittelfläche. Ursprung 48 px und Rasterabstand 160 px steuern Grafik und Overlay gemeinsam. Kacheln und Markierungen sind 320×320-PNGs. Das Wertungsblatt verwendet ebenfalls feste gemeinsame Koordinaten. Keine Spielobjekte werden durch Canvas oder SVG ersetzt. Die [Assetdokumentation](knuddelnetz-assets.md) beschreibt Generator, Vorlagen und Katalogmotiv.

Auf dem Desktop steht die Karte neben der Aktionspalette. Mobil folgen Würfel, zweizeilige Teileauswahl und Aktionen unter dem Tableau; vertikales Scrollen ist bewusst möglich. Wertungsdetails und Spezialstücke sind einklappbar. Die Gegenseite ist offen und kann zusätzlich vergrößert werden. Der Abschluss erscheint genau einmal auf dem Brett, sperrt weitere Platzierungen und bietet **Zurück zur Lobby** an.

Die anschließende optische Überarbeitung vom 03.11.2026 nähert die Spielsteine dem Katalogmotiv an: glasierte Elfenbeinkacheln mit Fasen, dunklem Asphalt, plastischen Schienen, Brücken und Stationsgebäuden. Die [Assetdokumentation](knuddelnetz-assets.md#überarbeitete-spielsteine-vom-03112026) beschreibt die reproduzierbare Materialdarstellung. Regeln, Slotkoordinaten und Ausrichtung bleiben gleich.

Die Nachprüfung dieser Grafikänderung umfasst 29 erfolgreiche Spieltests, Build und Dist-Abgleich sowie einen zweiten bytegleichen PNG-Renderlauf. Im Browserprofil 1280×800 wurden 13 echte Teile über drei Runden mit sichtbaren Computerantworten gesetzt. Im Android-Profil 390×844 folgten vier Würfelteile einschließlich Überführung sowie eine um 180° gedrehte und gespiegelte Bahnhofskachel. Dort bleiben die Felder 46,31 px groß. Tablet 768×1024 (52,36 px) und Querformat 844×390 zeigen ebenfalls keinen horizontalen Dokumentüberlauf. Die abschließende Aufgabe sperrt alle Brettfelder und zeigt die gemeinsame Ergebnisszene. Neue Nachweise unter `.local/knuddelnetz-qa/`: `tiles-desktop-1280x800.jpg`, `tiles-mobile-390x844.jpg`, `tiles-tablet-768x1024.jpg`, `tiles-mobile-844x390.jpg`, `tiles-result-mobile.jpg` und die beiden `tiles-*-moves.json`. Die nachfolgende Tabelle dokumentiert zusätzlich die ursprüngliche Gesamtabnahme des Spiels.

## Tatsächlich ausgeführte Abnahme

Verwendet wurden ausschließlich der repository-lokale Emulator gegen `dist/` auf Port 3000 und der integrierte Codex-Browser. Lokale Nachweise liegen unter `.local/knuddelnetz-qa/`, außerhalb des FTP-Pakets. Parallel entstandene Änderungen anderer Aufgaben wurden erhalten.

| Kriterium | Beleg | Ergebnis |
|---|---|---|
| Automatische Regeln, Sonderfälle, sieben Runden, drei Computerstufen, Sitzungen, Auswahl und Assets | 29 Tests unter `project/tests/games/knuddelnetz/`; abschließende gesamte Suite `npm test`: 1.190 bestanden | bestanden |
| Gemeinsame Verträge | Zusätzliche Tests für Symbolwürfel, unveränderte Würfelstandards, bedingte Einladungen, News, Registrierung, Cacheabhängigkeiten und Ergebnisszene | bestanden |
| Build und Auslieferung | `npm run build`, `npm run check:dist`, `npm run check:architecture`; Manifest `.local/ftp-manifest.txt` | bestanden |
| Katalog und Nickliste | Eigenes Motiv an realer Kachelgröße, PNG-Icon 64×64 bei laufender privater Partie sichtbar | bestanden |
| Spielankündigung | Menü zeigt Knuddelnetz vor Knuddelmeister; `/new` liefert die neue Meldung privat; Newslettertext und Themenzuordnung im Vertragstest geprüft; `news.jpg` | bestanden |
| Computerpartie | Vier echte Würfelteile und Straßenkreuz gesetzt, sichtbare Computerantworten, anschließend gemeinsame zweite Runde | bestanden |
| Auswahl und Fehler | Drehen/Spiegeln, ungültige Vorschau ohne Anschluss und gesperrter Setzen-Button, vierter Würfel, verbrauchtes Spezialstück; Tastaturzug mit Eingabe, Fokusbewegung per Pfeiltaste | bestanden |
| Reguläres Soloende | Sieben echte Runden, 28 Würfelteile und drei verschiedene Spezialstücke; `solo-moves.json` | bestanden |
| Nachvollziehbare Schlusswertung | 0 Ausgänge + 5 Straße + 5 Schiene + 7 Mitte − 19 offene Enden = −2; einmalige Ergebnisszene, keine aktiven Brettfelder | bestanden |
| Zwei Menschen / private Lobby | Einladung und Beitritt über offene Lobbys; beide je drei echte Züge, vierter Zug per Tastatur; Verlassen ergibt genau eine gesperrte Ergebnisszene | bestanden |
| Rückkehr und Statistik | Nach Abschluss Lobby sichtbar, Spiele 1 / Siege 1, neue Solopartie daraus gestartet; `lobby.jpg` | bestanden |
| Desktop 1366×768 | PC-App-Profil, Tableau und primäre Setzen-Aktion sichtbar; `desktop-moves.jpg` | bestanden |
| Browserprofil 1280×800 und 1440×900 | Vier echte Züge mit sichtbaren Computerantworten, davon Überführung D1; genau getrennte Straße/Schiene, danach Spezialstück und bestätigte Aufgabe; `browser-1280x800.jpg`, `desktop-1440x900.jpg`, `desktop-result.jpg` | bestanden |
| Mobil 390×844 und 360×800 | Android-Profil, quadratische Felder mindestens 45 px, kein horizontaler Dokumentüberlauf; `mobile-390x844.jpg`, `mobile-360x800-final.jpg` | bestanden |
| Querformat 844×390 | Karte, Aktionen und Ergebnis durch vertikales Scrollen erreichbar, kein horizontaler Überlauf; `mobile-844x390.jpg` | bestanden |
| Tablet 768×1024 | Felder 52,36 px, Dokumentbreite 768 px ohne Überlauf, Partie beim Größenwechsel erhalten; `tablet-768x1024.jpg` | bestanden |
| Wiederaufnahme, alte Sitzungen, Doppelsenden, Timeout und Drain | Erneutes Öffnen aus dem Katalog erhält in Runde sechs alle 20 Teile; Integrations-/Clienttests in `netz-events.test.js` und `netz-client.test.js`; tatsächlicher Emulator-Neuladevorgang bestätigt Verlassen | bestanden |
| Echte Android-/iOS-Geräte, Knuddels-Livebetrieb und Plattformfreigabe | Emulator ersetzt keine Geräte- oder Liveprüfung | offen |

Zwei frühe Lobby-Rückkehrversuche trafen während paralleler Builds auf inzwischen ersetzte Cache-Dateinamen. Nach frischem Emulatorstart wurde derselbe Abschluss-/Rückkehrweg erfolgreich geprüft. Daraus wird keine geprüfte Wiederaufnahme über einen laufenden App-Deploy abgeleitet.

## Quellen und Fortschritt

Die englische Grundregel wurde über die [Verlagsseite zu Railroad Ink Deep Blue](https://horribleguild.com/us/product/railroad-ink-deep-blue/) und deren verlinkte Regel-PDF geprüft (Würfelseiten, zwölf Ausgänge, Speziallimit, Wertung, Randfehler und Gleichstand). Erweiterungen sind nicht Teil der bestätigten Variante.

Plattformverträge wurden mit der [aktuellen Knuddels-API](https://developer.knuddels.de/docs/) und den betroffenen Wikiabschnitten [Best Practices](https://github.com/knuddelsgmbh/UserApps/wiki/Best-Practices), [HTML-UI](https://github.com/knuddelsgmbh/UserApps/wiki/HTML-UI), [Kommunikation](https://github.com/knuddelsgmbh/UserApps/wiki/Client-Server-Kommunikation) und [Lifecycle](https://github.com/knuddelsgmbh/UserApps/wiki/App-Lifecycle) abgeglichen. Popupmaße halten die Grenze von 1.000 px ein; bestehende zentrale Cache- und Ladeverträge werden weiterverwendet.

Prompt 04 wurde nach der Umsetzung aus Projekt und Desktop-Sammlung entfernt. Index, Manifest, Startdokument, Bereichsüberblick und Katalog führen nun 73 offene Prompts (05–77). Knuddelnetz ist registriert; Alquerque ergänzt den Backlog als eigenständiger Klassiker.
