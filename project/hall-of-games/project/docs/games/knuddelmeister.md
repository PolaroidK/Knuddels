# Knuddelmeister

Prüfstand: 31.10.2026. Vollständig spielbares taktisches Zugkartenspiel für zwei Menschen oder gegen Computer in drei Stufen. Das eigene 5×5-Tempelbrett, fünf offene Bewegungskarten, die beiden Meister und acht Schüler werden als PNGs dargestellt. Kein Canvas oder SVG im Spielpaket.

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

Standard-Knuddel und die passenden Kronenvarianten werden direkt aus der geschützten Originalfamilie wiederverwendet. Die 16 gedruckten Kartenmuster und temporären Zielmarkierungen werden mit [renderMeisterCards.py](../../tools/renderMeisterCards.py) aus demselben Kartenkatalog als PNG erzeugt. Die [Assetdokumentation](knuddelmeister-assets.md) hält Bildwerkzeug, Referenzen, Prompts und Dateipfade fest.

## Tatsächlich geprüfte Abläufe

Der repository-lokale Emulator läuft mit dem vollständigen `dist/` auf `http://127.0.0.1:3035`. Ausschließlich der integrierte Codex-Browser wurde verwendet. Die Nachweise liegen lokal unter `.local/knuddelmeister/`; sie werden nicht ausgeliefert.

| Kriterium | Beleg | Ergebnis |
|---|---|---|
| Desktop 1280×800 und 1366×768 | Drei echte Züge gegen Mittel; Fenster 1000×710, Aufgabe vollständig sichtbar; `desktop-moves.json`, `desktop-1366x768.png` | bestanden |
| Desktopprofil 1440×900 | Drei echte Züge gegen Leicht: Hase 20→16, Frosch 16→10, Gottesanbeterin 21→15 mit Computerantworten; `desktop-easy-moves.json`, `desktop-1440x900.png` | bestanden |
| Zusätzliches PC-App-Profil 1440×900 | Drei echte Züge gegen Mittel: Eber 20→15, Affe 15→11, Kranich 11→6; gegnerischer Meisterschlag, einmaliges Ergebnis und anschließend Statistik weiterhin 0; `pc-app-moves.json`, `pc-app-1440x900.png` | bestanden |
| Handy 390×844, Android-Profil | Kobra 20→16, Frosch 16→10, Drache 10→7 mit schweren Computerantworten; regulärer Meisterschlag und gesperrter Abschluss | bestanden |
| Handy 360×800 | Kein horizontaler Überlauf, Aktionsbereich bis y=753,6; Regeln scrollbar und per Escape schließbar | bestanden |
| Querformat 844×390 | Brettfelder 44,16 px; Aktionsbereich bis y=381; `mobile-844x390.png` | bestanden |
| Tablet 768×1024 | Brett 490×490, kein horizontaler Überlauf; ausgewählte Karte bleibt bei Größenwechsel erhalten; anschließender echter Zug | bestanden |
| Abschließende Zielmarkierung | Gegenüber dem zunächst zu ähnlichen goldenen Feldrand jetzt heller innerer Rahmen und sichtbare Rauteneinlage als PNG; am Desktop echter Zug 20→16 und Computerantwort, danach erneut Desktop-/Handyauswahl geprüft; `knuddelmeister-preview.png`, `mobile-targets.png` | bestanden |
| Private menschliche Partie | Eingeladener Spieler über „Offene Lobbys“ und eigene Beitrittsbestätigung; beide eigenen Seiten unten; langer Nick bleibt innerhalb seiner Fläche | bestanden |
| Tempelsieg | Acht echte Duellzüge, siehe unten; beide Ergebnisszenen, keine weiteren legalen Buttons; `duel-played.json`, `temple-win-phone.png`, `temple-loss-desktop.png` | bestanden |
| Wiederaufnahme und Doppelklick | Erneutes Öffnen derselben Partie nach Zug drei erhält das Brett; Doppelklick auf Zug vier führt nur einen Zug aus | bestanden |
| Aufgabe und Verlassen | Bestätigung, einmalige Ergebnisszene, Lobby-Rückkehr; getrennt geprüftes Abmelden beim vollständigen Neuladen | bestanden |
| Menschliche Spielstatistik | Frischer Spieler nach drei Zügen und Aufgabe gegen Computer weiterhin Spiele/Siege/Unentschieden/Niederlagen jeweils 0; `ai-statistics-excluded.png`; menschliches Duell separat gewertet | bestanden |
| Blockierte Karte und vollständige Blockade | Regel-/DOM-Tests und getrennte Browser-Komponentenszenen mit gezielt vorbereitetem Zustand; richtige Meldung, expliziter Kartentausch, unveränderte Figuren | bestanden |
| Tastatur | In der Browser-Komponentenszene Tiger per Enter, zweimal Shift+Tab zur Figur, Enter, Tab zum Ziel, Enter; Figur 4→9 | bestanden |
| News und Newsletter | Sichtbarer News-Bereich mit Knuddelmeister vor Knuddelkatapult, `news.png`, private Chronik `/new`; ausführlicher automatischer Newsletter und Nachrichtenlänge im Vertragstest | bestanden |
| Echte Android-/iOS-Geräte und echter Knuddels-Client | Nicht auf physischer Hardware beziehungsweise Live-Knuddels ausgeführt | offen |

Die Blockade-Komponentenszenen sind ausdrücklich vorbereitete Prüfstellungen mit dem echten Renderer und dem echten Domain-Zugablauf; sie werden nicht als natürlich erspielte Emulatorpartien ausgegeben. Ihr temporärer Server und ihre Hilfsskripte wurden nach der Prüfung entfernt. Die Browser-Prüfgröße wurde zurückgesetzt; eine frische Partie ohne Zugzeitlimit bleibt zum Ausprobieren geöffnet. `knuddelmeister-preview.png` zeigt die tatsächliche Karten-/Figurenauswahl mit legalem Zielfeld.

Der natürlich ausgeführte Tempelpfad: Orange Krabbe 3→8; Türkis Eber 22→17; Orange Ochse 8→13; Türkis Krabbe 17→12; Orange Eber 2→3; Türkis Ochse 12→7; Orange Krabbe 13→11; Türkis Eber 7→2. Beide Seiten erhalten danach genau eine zentrale Ergebnisszene.

## Prüfungen und Auslieferung

Ausgeführt und bestanden: 31 Spieltests mit `node --test project/tests/games/knuddelmeister/*.test.js`, vollständiger Lauf `npm test` mit 1.119 erfolgreichen Tests, `npm run build`, `npm run check:dist`, `npm run check:architecture` und `git diff --check`. Der vollständige Testlauf entdeckt die neuen Dateien automatisch. Der Build erzeugt die Cache-Kennungen und den vollständigen FTP-Stand atomar. Andere Spielquellen und bestätigte Billard-/Pool-Verhaltensweisen bleiben unberührt.

Die Ankündigung und der ausführliche Newsletter stammen ausschließlich aus `project/config/player-news.js`. Das eingefrorene Legacy-Verzeichnis wurde nicht erweitert. Der neue Backlog-Klassiker Surakarta ersetzt den abgearbeiteten Planungsplatz; sein Prompt wird separat erstellt.

## Referenzabgleich

Die Bewegungs- und Tauschregeln orientieren sich am [offiziellen Grundspiel-Regelheft von Arcane Wonders](https://www.arcanewonders.com/wp-content/uploads/2021/05/Onitama-Rulebook.pdf), insbesondere am obligatorischen Kartentausch bei vollständiger Blockade. Es werden eigene HOG-Grafiken verwendet.

Am 31.10.2026 online abgeglichen: [AppContentSession.sendEvent](https://developer.knuddels.de/docs/classes/AppContentSession.html), [Client-Ereignisse und Startdaten](https://developer.knuddels.de/docs/classes/Client.html), [User.getUserId](https://developer.knuddels.de/docs/classes/User.html), [AppContent](https://developer.knuddels.de/docs/classes/AppContent.html) und [offizielle Best Practices](https://github.com/knuddelsgmbh/UserApps/wiki/Best-Practices). Der bestehende zentrale Lade-/Cachevertrag bleibt erhalten; neue Spielereignisse bleiben unter dem strengeren HOG-Versandbudget von 9.000 Zeichen.
