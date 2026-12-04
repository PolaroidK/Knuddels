# Knuddelnetz

Netzwerk-Legespiel für Solo, zwei Menschen oder einen Menschen gegen Computer in drei Stufen. Die vom Nutzer bestätigte Variante verwendet die klassischen Railroad-Ink-Grundregeln ohne Erweiterungen.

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

Das Tableau ist eine vollständig gerenderte 1216×1216-PNG einschließlich Ausgängen und Mittelfläche. Ursprung 48 px und Rasterabstand 160 px steuern Grafik und Overlay gemeinsam. Kacheln und Markierungen sind 320×320-PNGs. Das Wertungsblatt verwendet ebenfalls feste gemeinsame Koordinaten. Keine Spielobjekte werden durch Canvas oder SVG ersetzt. Die [Assetdokumentation](../KNUDDELNETZ-ASSETS.md) beschreibt Generator, Vorlagen und Katalogmotiv.

Auf dem Desktop steht die Karte neben der Aktionspalette. Mobil folgen Würfel, zweizeilige Teileauswahl und Aktionen unter dem Tableau; vertikales Scrollen ist bewusst möglich. Wertungsdetails und Spezialstücke sind einklappbar. Die Gegenseite ist offen und kann zusätzlich vergrößert werden. Der Abschluss erscheint genau einmal auf dem Brett, sperrt weitere Platzierungen und bietet **Zurück zur Lobby** an.

Die anschließende optische Überarbeitung vom 03.11.2026 nähert die Spielsteine dem Katalogmotiv an: glasierte Elfenbeinkacheln mit Fasen, dunklem Asphalt, plastischen Schienen, Brücken und Stationsgebäuden. Die [Assetdokumentation](../KNUDDELNETZ-ASSETS.md#überarbeitete-spielsteine-vom-03112026) beschreibt die reproduzierbare Materialdarstellung. Regeln, Slotkoordinaten und Ausrichtung bleiben gleich.

## Quellen und Fortschritt

Die englische Grundregel wurde über die [Verlagsseite zu Railroad Ink Deep Blue](https://horribleguild.com/us/product/railroad-ink-deep-blue/) und deren verlinkte Regel-PDF geprüft (Würfelseiten, zwölf Ausgänge, Speziallimit, Wertung, Randfehler und Gleichstand). Erweiterungen sind nicht Teil der bestätigten Variante.

Plattformverträge wurden mit der [aktuellen Knuddels-API](https://developer.knuddels.de/docs/) und den betroffenen Wikiabschnitten [Best Practices](https://github.com/knuddelsgmbh/UserApps/wiki/Best-Practices), [HTML-UI](https://github.com/knuddelsgmbh/UserApps/wiki/HTML-UI), [Kommunikation](https://github.com/knuddelsgmbh/UserApps/wiki/Client-Server-Kommunikation) und [Lifecycle](https://github.com/knuddelsgmbh/UserApps/wiki/App-Lifecycle) abgeglichen. Popupmaße halten die Grenze von 1.000 px ein; bestehende zentrale Cache- und Ladeverträge werden weiterverwendet.
