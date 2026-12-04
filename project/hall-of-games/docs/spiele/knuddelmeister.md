# Knuddelmeister

Vollständig spielbares taktisches Zugkartenspiel für zwei Menschen oder gegen Computer in drei Stufen. Das eigene 5×5-Tempelbrett, fünf offene Bewegungskarten, die beiden Meister und acht Schüler werden als PNGs dargestellt. Kein Canvas oder SVG im Spielpaket.

## Regeln und Bedienung

Zwei eigene Karten bestimmen die erlaubten Züge. Nach dem Zug wird die benutzte Karte mit der Wechselkarte getauscht. Beide Hände sind offen; ein Bewegungsmuster ist relativ zur eigenen Spielerseite zu lesen. Figuren dürfen übersprungen werden. Auf eigenen Figuren darf nicht gelandet werden; gegnerische Figuren werden durch Betreten ihres Feldes geschlagen. Der eigene Meister gewinnt durch Betreten des gegnerischen Tempels oder durch Schlagen des gegnerischen Meisters. Ein Schüler auf einem Tempel gewinnt nicht. Es gibt keine Schachpflicht und keine erfundene automatische Remisgrenze.

Nur wenn beide Karten keinen legalen Zug bieten, wird ohne Figurenbewegung eine frei gewählte eigene Karte getauscht. Eine einzelne blockierte Karte erlaubt kein Passen, wenn die andere Karte noch einen Zug anbietet. Der Kartensatz umfasst die 16 Grundmuster Tiger, Drache, Frosch, Hase, Krabbe, Elefant, Gans, Hahn, Affe, Gottesanbeterin, Pferd, Ochse, Kranich, Eber, Aal und Kobra. Fünf unterschiedliche Karten werden mit dem zentralen HOG-Zufallsvertrag gezogen; die Eröffnungsmarkierung der Wechselkarte bestimmt den Beginn.

Bedienung: Karte → eigene Figur → markiertes Ziel. Bei vollständiger Blockade erscheint stattdessen „Karte tauschen“. Native Buttons unterstützen Maus, Touch und Tastatur. Die Auswahl behält ihren Tastaturfokus. Aufgabe benötigt die zentrale Bestätigung. Ein aktiver Zug, eine Animation und eine unbeantwortete Eingabe sperren weitere Züge zuverlässig. Spielende erscheint einmal auf dem Brett, danach ist die Lobbyaktion erreichbar.

## Fachliche Aufteilung

| Verantwortung | Modul im Paket |
|---|---|
| Einziger Kartenkatalog | `domain/MeisterCards.js`, unverändert in den Client gespiegelt |
| Brett, Bewegungen, Kartentausch, Sieg | `domain/MeisterRules.js` |
| Autoritative Partien und Validierung | `domain/MeisterMatch.js` |
| Kleine öffentliche Ansichtsmodelle und Journal | `domain/MeisterSnapshot.js` |
| Drei Computerstufen | `domain/MeisterComputer.js` |
| Sitzungen, Zugzeit, Wiederaufnahme | `ui/MeisterEvents.js` |
| Lobby, Popup und Anleitung | `ui/MeisterLobby.js`, `ui/MeisterOverlay.js`, `ui/MeisterGuide.js` |
| Eingaben und lokale Auswahl | `app/meister-game.js` |
| Rendering, Bewegung, Transport, Geometrie | `app/meister-view.js`, `meister-motion.js`, `meister-transport.js`, `meister-slots.js` |

Die Computer verwenden begrenzte Alpha-Beta-Suche: Leicht mit Fehlentscheidungen und kurzer Vorausschau, Mittel bis drei, Schwer bis fünf Halbzüge. Zentrale KI-Profile begrenzen die Rechenzeit; nur offene Informationen werden verwendet. Die zentrale `computerTurns.createDriver` übernimmt Denkpause, Abbruch und einen legalen Ersatz bei Fehlern.

Wiederverwendet werden die HOG-Lobby samt Einladungen und menschlicher Duellstatistik, `HogSessionPublisher`, `HogGamePopup`, `HogStateSync`, `HogEventPlayback`, `HogBoardResult`, `HogResignConfirmation`, Regeln, Rahmen, Aktivitätssteuerung, Farben, Zufall und Computernamen. Computerpartien geben ihre Plätze frei, gehen aber nicht in die Menschenrangliste ein. Das Spiel bietet zwei feste Seiten, Türkis und Orange; eine zusätzliche Farbauswahl wird nicht angeboten.

Jede Zuganfrage enthält Match-ID und Zugnummer. Fremde Karten, falsche Personen, verbotene Ziele, veraltete Zustände und wiederholte Anfragen werden serverseitig abgewiesen. Das begrenzte Journal erhält laufende Animationen und holt fehlende Ereignisse nach. Ein erneutes Öffnen der laufenden Partie bei verbundenem Spieler erhält den Stand. Ein vollständiges Neuladen des Emulator-Chats meldet den Benutzer dagegen ab und zählt gemäß Verlassen-Regel als Niederlage. Flüchtige Mehrspielerpartien werden nicht über einen App-Neustart hinweg gespeichert.

## Darstellung und Assets

Das Brett ist eine einzelne 1254×1254-PNG mit beiden fest eingearbeiteten Tempeln. Figuren und Ziele verwenden dieselben gemessenen Felddaten: Start 60 px, Feldabstand 227 px. Der Blick der zweiten Seite wird durch die Feldzuordnung `24 − Feld` gedreht. Figuren werden dabei proportional angezeigt. Kartenmuster der Gegenseite und die Wechselkarte drehen sich passend zur kommenden Spielseite.

Standard-Knuddel und die passenden Kronenvarianten werden direkt aus der geschützten Originalfamilie wiederverwendet. Die 16 gedruckten Kartenmuster und temporären Zielmarkierungen werden mit [render_meister_cards.py](../../tools/render_meister_cards.py) aus demselben Kartenkatalog als PNG erzeugt. Die [Assetdokumentation](../KNUDDELMEISTER-ASSETS.md) hält Bildwerkzeug, Referenzen, Prompts und Dateipfade fest.

## Ankündigung

Die Ankündigung und der ausführliche Newsletter stammen ausschließlich aus `contracts/player-news.js`. Das eingefrorene Legacy-Verzeichnis wurde nicht erweitert. Der neue Backlog-Klassiker Surakarta ersetzt den abgearbeiteten Planungsplatz; sein Prompt wird separat erstellt.

## Referenzabgleich

Die Bewegungs- und Tauschregeln orientieren sich am [offiziellen Grundspiel-Regelheft von Arcane Wonders](https://www.arcanewonders.com/wp-content/uploads/2021/05/Onitama-Rulebook.pdf), insbesondere am obligatorischen Kartentausch bei vollständiger Blockade. Es werden eigene HOG-Grafiken verwendet.

Am 31.10.2026 online abgeglichen: [AppContentSession.sendEvent](https://developer.knuddels.de/docs/classes/AppContentSession.html), [Client-Ereignisse und Startdaten](https://developer.knuddels.de/docs/classes/Client.html), [User.getUserId](https://developer.knuddels.de/docs/classes/User.html), [AppContent](https://developer.knuddels.de/docs/classes/AppContent.html) und [offizielle Best Practices](https://github.com/knuddelsgmbh/UserApps/wiki/Best-Practices). Der bestehende zentrale Lade-/Cachevertrag bleibt erhalten; neue Spielereignisse bleiben unter dem strengeren HOG-Versandbudget von 9.000 Zeichen.
