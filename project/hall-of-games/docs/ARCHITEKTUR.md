# Architektur

Dieses Dokument hält die fortgeltenden Struktur-, Darstellungs- und Verhaltensentscheidungen der Hall of Games als aktuellen Stand mit knapper Begründung fest. Aufbau, Befehle und Prüfwege stehen in [ENTWICKLUNG.md](ENTWICKLUNG.md), die Spiele in [SPIELKATALOG.md](SPIELKATALOG.md) und unter [spiele/](spiele/). Wird eine Entscheidung bewusst geändert, wird dieses Dokument im selben Commit angepasst; der Verlauf bleibt in Git.

## Module

- Jede zusätzliche, eigenständige Funktion erhält eine eigene, fachlich benannte Datei, die genau diese Verantwortung kapselt und von der zuständigen Ansicht oder Domänenfunktion eingebunden wird. So bleiben Spielpakete klein und unter der Zeichengrenze der Auslieferung.
- Unmittelbarer Render- und Positionscode bleibt im zuständigen Renderer und wird nicht allein wegen weniger Zeilen ausgelagert, etwa die Positionierung des Queues im Queue-Renderer.
- Für 8-Ball sind Tisch-Orchestrierung, Queue, Kugeln, Kraftanzeige, Kugelablage und Zeigereingabe getrennte Module unter `src/client/app/pool/`. `pool-table.js` verbindet sie mit Tischzustand und Physik, enthält aber keine eigene Queue- oder Kugeldarstellung.
- Jedes Spielpaket erzeugt seinen Descriptor mit `HOG.games.<id>.create(shared)` selbst. Der Descriptor enthält Katalogdaten, Event-Routing, Lobby und Lebenszyklus; die Registry leitet daraus Katalog, Launcher und Ranglisten ab, damit ein neues Spiel ohne Änderungen an zentralen Listen hinzukommt.

## HOG-weite Oberfläche

- Die Gewinnanimation liegt einmalig in `src/client/app/hog-victory.js` ([Gewinnanimation](GEWINNANIMATION.md)). Spielansichten lösen sie bei einem lokalen Sieg aus; Konfetti, Raketen und Ton erscheinen nur bei aktivierter Klangeinstellung. Eine Reduced-Motion-Variante ist bewusst nicht vorgesehen.
- Jede sichtbare Ansicht lädt `src/client/app/channel-theme.js`. Dessen fest hinterlegte, kontrastgeprüfte Palette ist die einzige Quelle des HOG-Farbschemas; die Channelfarben bleiben nur Quellwerte ([Kanaldesign](KANALDESIGN-FARBEN.md)). So bleibt die Lesbarkeit unabhängig vom Channel-Design.
- Der Spielekatalog startet als kompakte, im Channel-Header zentrierte Leiste. Erst `Alle Spiele` oder `Favoriten` klappt die Spielkarten auf, der Zurück-Pfeil schließt sie. Öffnen oder Schließen eines Spiels ändert die Headerleiste nicht.
- Katalogkacheln zeigen ausschließlich Symbol und Spielname; Erklärungen und Status gehören in die Spielansicht.
- Allgemeine Symbole sind kleine PNG-Masken unter `src/client/assets/icons/`; `src/client/app/hog-icons.js` erzeugt dafür zugängliche DOM-Elemente. Die Masken färben sich ausschließlich über `currentColor`. Spielbilder sind eigenständige Assets je Spiel; neue Katalogspiele erhalten bei der Erstimplementierung ein eigenes Motiv und ein 64×64-PNG-Nicklisten-Icon ([Asset-Regeln](ASSET-REGELN.md)). Backend-Payloads tragen Icon-Kennungen statt Emoji-Zeichen.
- Einstellungen, Bestenlisten, Bugmeldung und Update-News öffnen das eine responsive HOG-Menüoverlay (620 × 430 Pixel). Es gibt höchstens eine Menü-Session je Nutzer; das Menü beendet eine noch wartende Lobby-Partie sauber. Die Bestenliste liest die je Spiel gecachte Lobby-Rangliste erst beim Öffnen ihres Bereichs.
- Die persönlichen Vorgaben `Timeout`, `Privat` und Computerstärke liegen zusammen unter `hog.settings` und werden beim Öffnen einer Lobby einmal als `pageData` vorbefüllt.
- Eine Bugmeldung ist auf 500 Zeichen und einen Versand je fünf Minuten begrenzt. Sie nutzt die in `src/backend/core/HogBugReport.js` festgelegten Teamempfänger (online als Bot-Privatnachricht, sonst als Bot-Post) sowie den gemeinsamen Bugpostfach-Vertrag; den Empfang beschreibt die [Bug-Empfänger-Anleitung](BUG-EMPFAENGER-ANLEITUNG.md).
- Vergrößerbare Spiel-Popups sind eine Opt-in-Entscheidung je Spiel. Das Backend setzt `AppContent.setResponsive(true)`; der Client ruft `setResizable(true)` nur für `Client.getHostFrame().getAppViewMode() === 'POPUP'` und nur bei vorhandener Methode auf, weil Knuddels dies nur im Desktop-Applet für Popups unterstützt. Das Layout verwertet Breite und Höhe responsiv: kein über die Fensterhöhe wachsender Spielbereich, definierte Rasterzeilen, keine pauschalen Mindest- oder Höchstgrößen. 8-Ball nutzt dieses Muster nicht, weil Tischgeometrie und Bedienung auf die feste Partieansicht abgestimmt sind.
- Allgemeine Navigation, Katalog und Lobbys verwenden keine Emojis. Bestehende Ausnahmen sind `🎱` und `×` in der Kopfzeile der 8-Ball-Partie (`src/client/games/billiard/index.html`) und `🔴` in der Kopfzeile der 4-Knuddel-Partie (`src/client/games/four-knuddel/index.html`).

## Lobby

- Der gemeinsame Lobby-Baustein erzeugt je Spiel eine eigene Instanz mit `gameId`, eigenem Event-Präfix, Liste offener Spiele, Statistik und Rangliste. Daten verschiedener Spiele werden nie zusammengeführt.
- Ein Spielpaket übergibt Titel, Symbol, Untertext, Rollen, Spielerzahl und eigene Optionen ausschließlich über seine Lobby-Konfiguration. Die Lobby führt weder Spielregeln noch eine automatische Gegnersuche aus.
- Offene Spiele gehen nur an Nutzer mit genau dieser Lobby, umfassen höchstens 20 Einträge und verfallen nach zehn Minuten. Ein Instanz-Timer räumt abgelaufene Einträge auf; es gibt weder Polling noch Dauer-Broadcasts, um die Plattformgrenzen für Ereignisse einzuhalten.
- Partien gegen den Computer zählen weder zur persönlichen Statistik noch zur Rangliste.
- Die Lobby ist für jedes Spiel mit mindestens zwei menschlichen Spielern verbindlich und gleich aufgebaut: ein Overlay mit 620 × 430 Pixeln, links Spielkennung und kompakte persönliche Bilanz, rechts Werkzeuge, Konfiguration einer neuen Partie und darunter die Warteliste. Rollenbezeichnungen erscheinen nicht als technische Kopfzeile, sichtbare Farben stammen ausschließlich aus `channel-theme.js`. Einzelspiele benötigen keine Lobby. Nach Vollbesetzung entscheidet das Spiel selbst, wie seine große Partieansicht öffnet.
- Bietet ein Spiel eine Wahl für Spielerfarbe oder Spielfigur, treffen alle menschlichen Teilnehmer sie beim Erstellen beziehungsweise Beitreten. Die Lobby sperrt gewählte Werte sichtbar; der Server erzwingt die Reservierung vor dem Start erneut.

## Einzelne Spiele

- **4-Knuddel-Gewinnt:** Die Lobby öffnet als Overlay mit 620 × 430 Pixeln; erst nach dem Beitritt wechselt die Partie in ein Popup mit 860 × 650 Pixeln, damit das Spielfeld ausreichend Platz erhält ([Spielbeschreibung](spiele/4-knuddel-gewinnt.md)).
- **Knuddelpärchen:** serverautoritativer Memory-Wettkampf für zwei Personen oder gegen den Computer. Die Partie öffnet in einem responsiven, vergrößerbaren Popup mit 900 × 740 Pixeln. Klein hat 4 × 4 Karten (8 Paare), Normal 8 × 4 (16 Paare), Groß 8 × 6 (24 Paare). Nach einem Paar bleibt der Spieler am Zug; ohne Paar bleiben beide Karten 1,5 Sekunden sichtbar. Ein aktiviertes Zeitlimit beträgt 30 Sekunden, zwei Abläufe derselben Person hintereinander bedeuten Aufgabe. Verdeckte Karten liefern niemals Motiv-IDs; die Karten drehen sich mit DOM und CSS-3D, Tisch und Motive sind eigenständige Assets.

## 8-Ball

Die Spielregeln beschreibt [8-Ball](spiele/8-ball.md), die Vermessung [Tischkalibrierung](BILLARD-TISCHKALIBRIERUNG.md).

### Bedienung und Spielablauf

- Der eigene Stoß wird sofort im Client animiert und mit der Serverbestätigung abgeglichen; ein abgelehnter Stoß setzt auf das Ausgangsbrett zurück. Während die Kugeln laufen, zeigt die Hilfe `Stoß läuft – warte bis alle Kugeln ruhen.`; die Zugzeit läuft dabei nicht weiter.
- Mit aktiviertem Timeout beträgt die Server-Zugzeit 20 Sekunden und stoppt beim akzeptierten Stoß; ohne Timeout gibt es keine Zugzeit. Der Server bleibt für Zustand und Ergebnis autoritativ.
- Nach einem Foul gilt sichtbar die **freie Platzierung der Weißen**: nur innerhalb der Tischgrenzen und mit mindestens einem Kugeldurchmesser plus Sicherheitsabstand zu jeder Objektkugel. Stapeln oder Berühren ist ein ungültiger Zug.
- Nach der Gruppenzuweisung zeigen beide Spielerleisten die konkreten Kugelnummern ihrer Gruppe, Kugeln auf dem Tisch farbig, versenkte ausgegraut. Bei der ersten korrekt versenkten farbigen Kugel nennt der Status beide Spieler mit ihren Gruppen (etwa `Alex: Volle · Bea: Halbe`).
- Es gibt keinen Effet: Alle Stöße starten mittig, und der Server übernimmt keine Drallwerte.
- Der Computer zeigt seine Queue-Ausrichtung vor dem Stoß. Die Verzögerung ist Teil des serverseitig reservierten Computerstoßes, damit die Anzeige nicht vom Stoß überholt wird.

### Tischgeometrie und Physik

- Visuelle Referenz ist `src/client/assets/pool/billiard-table-3d-v2.jpg` (1199 × 675 Pixel). Das physikalische Spielfeld nutzt den Pixelbereich `[91, 95, 1107, 552]` mit 2,5 mm je Pixel.
- Der effektive Kugeldurchmesser beträgt etwa 65,7 mm. `src/client/app/pool/pool-ball-renderer.js` setzt `--pool-ball-size` aus dem Kollisionsdurchmesser und gleicht den transparenten PNG-Rand aus; `src/client/styles/pool/pool-table.css` verwendet den Wert als Breite ohne eigene Höhe, damit beide Achsen proportional skalieren.
- Jede Tasche hat eigene Koordinaten, Spitzen und Backen. Die vier optisch symmetrischen Ecktaschen teilen dieselben Messwerte (Mündung mindestens 116,7 mm, Fangradius 35 Pixel), die Mitteltaschen haben größere (Mündung 160 mm, Fangradius 39 Pixel). Kollisionsspitzen erhalten keinen zusätzlichen Radius (`tipRadius: 0`), weil dieser die Mündung sonst unsichtbar verschließt.
- Die maßgebliche Geometrie liegt ausschließlich in `src/backend/shared/pool/physics/pool-geometry.js`, die Physik in `pool-physics-core.js` daneben. Server und Client verwenden dieselben Dateien; eine zweite Physikimplementierung gibt es nicht.
- Gestreifte Kugeln haben ein weißes Mittelband und die standardnahe 8-Ball-Palette; Nummern bleiben auf allen Objektkugeln lesbar.

### Tischoberfläche

- Der Queue behält das lange, schlanke Seitenverhältnis aus `src/client/assets/pool/pool-cue-3d-v2.png`; seine Breite ist in `pool-table.css` auf 42 % festgelegt, der Drehpunkt liegt auf der Spitze, damit sie an der Kugelkante ansetzt.
- Versenkte Objektkugeln liegen als horizontale Ablage in der unteren Bedienleiste außerhalb der bespielbaren Fläche; ohne versenkte Kugeln ist die Ablage ausgeblendet, die Weiße liegt nie dort.
- Der Leistungsmesser liegt als horizontale Kraftanzeige in der Bedienleiste, getrennt von der Kugelablage, und verdeckt keine Tasche.
