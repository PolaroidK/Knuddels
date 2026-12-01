# Design- und Verhaltensentscheidungen

Diese Notiz ist die dauerhafte Referenz für absichtlich getroffene Produkt-,
Darstellungs- und Spielentscheidungen. Sie beschreibt den gewünschten Zustand,
nicht den Änderungsverlauf. Wird eine dieser Entscheidungen bewusst geändert,
ist diese Datei im selben Commit anzupassen.

## Modulregel

- Jede zusätzliche, eigenständige Funktion erhält eine eigene, fachlich
  benannte Datei. Die Datei kapselt genau diese Verantwortung und wird von der
  zuständigen Ansicht oder Domänenfunktion eingebunden.
- Unmittelbarer Render- und Positionscode bleibt im zuständigen Renderer;
  er wird nicht allein wegen weniger Zeilen künstlich ausgelagert. Das gilt
  beispielsweise für die direkte Positionierung des Queue-Elements im
  Queue-Renderer.
- Für 8-Ball sind Tisch-Orchestrierung, Queue, Kugeln, Kraftanzeige,
  Kugelablage und Zeigereingabe getrennte Module. `pool-table.js` verbindet
  diese Komponenten mit dem Tischzustand und der Physik, enthält aber keine
  eigene Queue- oder Kugeldarstellung.
- Jedes Spielpaket erzeugt seinen Descriptor mit `HOG.games.<id>.create(shared)`
  selbst. Der Descriptor enthält Katalogdaten, Event-Routing, Lobby und
  Lebenszyklus; die Registry leitet daraus Katalog, Launcher und Ranglisten ab.

## HOG-weit

- Die Gewinnanimation liegt einmalig in `client/app/hog-victory.js`. Sie wird
  von Spielansichten bei einem lokalen Sieg ausgelöst, nutzt Konfetti, Raketen
  und Ton nur bei aktivierter Klangeinstellung; eine Reduced-Motion-Variante
  ist bewusst nicht vorgesehen.

- Jede sichtbare Ansicht lädt `project/src/client/app/channel-theme.js`. Die
  dort fest hinterlegte, kontrastgeprüfte Palette ist die einzige Quelle für das
  HOG-Farbschema; die Channelfarben bleiben nur als Quellwerte verfügbar
  ([Kanaldesign](KANALDESIGN-FARBEN.md)).
- Der Spielekatalog startet als kompakte, im Channel-Header zentrierte Leiste.
  Erst ein Klick auf `Alle Spiele` oder `Favoriten` klappt die Spielkarten auf;
  der Zurück-Pfeil schließt sie wieder. Das Öffnen oder Schließen eines Spiels
  selbst ändert die Headerleiste nicht.
- Katalogkacheln zeigen ausschließlich Symbol und Spielname. Erklärungen und
  Status gehören in die jeweilige Spielansicht.
- Allgemeine HOG-Symbole stammen aus kleinen PNG-Masken unter
  `client/assets/icons/`; `client/app/hog-icons.js` erzeugt dafür lediglich
  zugängliche DOM-Elemente. Die CSS-Masken färben sich ausschließlich über
  `currentColor`; die Pixel-Farbe der PNG-Datei wird nie angezeigt. Spielbilder
  werden als echte, eigenständige Assets je Spiel verwendet; neue Katalogspiele
  erhalten ihr eigenes Motiv und ein 64×64-PNG-Nicklisten-Icon bereits bei der
  Erstimplementierung gemäß den Bereichsregeln in `agent-rules.json`.
  Backend-Payloads tragen Icon-Kennungen statt Emoji-Zeichen.
- Einstellungen, Bestenlisten, Bugmeldung und Update-News öffnen das eine
  responsive 620 × 430 Pixel große HOG-Menüoverlay. Es gibt höchstens eine
  Menü-Session je Nutzer; das Menü beendet eine noch wartende Lobby-Partie
  sauber. Die Bestenliste liest die je Spiel gecachte Lobby-Rangliste erst
  beim Öffnen ihres Bereichs.
- Die persönlichen Vorgaben `Timeout`, `Privat` und Computerstärke liegen
  zusammen unter `hog.settings` und werden beim Lobby-Öffnen einmal als
  `pageData` vorbefüllt. Eine Bugmeldung ist auf 500 Zeichen und einen Versand
  je fünf Minuten begrenzt; sie nutzt die in `HogBugReport.js` festgelegten
  Teamempfänger, online als Bot-Privatnachricht und sonst als Bot-Post, sowie
  den gemeinsamen Bugpostfach-Vertrag.
- Vergrößerbare Spiel-Popups sind eine bewusste Opt-in-Entscheidung je Spiel.
  Das Backend setzt hierfür `AppContent.setResponsive(true)`. Der Client darf
  ausschließlich für `Client.getHostFrame().getAppViewMode() === 'POPUP'` und
  bei vorhandener Methode `setResizable(true)` aufrufen. Der Aufruf ist laut
  Knuddels nur im Desktop-Applet für Popups wirksam und bleibt deshalb gegen
  fehlende Client-Funktionen abgesichert. Das Layout muss Breite und Höhe
  responsiv verwerten: kein fester, über die Fensterhöhe wachsender
  Spielbereich, definierte Rasterzeilen und ein Test für Start- und größere
  Fenstergrößen. Es werden keine pauschalen Mindest- oder Höchstgrößen gesetzt.
  8-Ball nutzt dieses Muster ausdrücklich nicht, weil die präzise
  Tischgeometrie und Bedienung auf seine feste Partieansicht abgestimmt sind.

## HOG-Lobby

- Der gemeinsame Lobby-Baustein erzeugt pro Spiel eine eigene Instanz mit
  `gameId`, eigenem Event-Präfix, offener-Spiele-Liste, Statistik und
  Rangliste. Daten verschiedener Spiele werden nie zusammengeführt.
- Ein Spielpaket übergibt Titel, Symbol, Untertext, Rollen, Spielerzahl und
  eigene Optionen ausschließlich über seine Lobby-Konfiguration. Die
  gemeinsame Lobby führt weder Spielregeln noch eine automatische Suche aus.
- Offene Spiele werden nur an Nutzer mit genau dieser Lobby gesendet, enthalten
  höchstens 20 Einträge und verfallen nach zehn Minuten. Ein Instanz-Timer
  räumt abgelaufene Einträge auf; es gibt weder Polling noch Dauer-Broadcasts.
- Auch die Lobby übernimmt sämtliche sichtbaren Farben ausschließlich aus
  `channel-theme.js`; eine spielbezogene Akzentfarbe gibt es nicht.
- Partien gegen den Computer zählen weder zur persönlichen Statistik noch zur
  Rangliste.
- Die Lobby verwendet ein 620 × 430 Pixel großes Overlay. Das jeweilige Spiel
  entscheidet nach Vollbesetzung selbst, wie seine große Partieansicht öffnet.
- Die Lobby ist für jedes Mehrspielerspiel gleich aufgebaut: Links stehen nur
  Spielkennung und die kompakte persönliche Bilanz. Rechts liegen die
  Werkzeuge, die Konfiguration einer neuen Partie und darunter die Warteliste.
  Rollenbezeichnungen werden nicht als technische Kopfzeile dargestellt;
  spielbezogene Farben werden nicht verwendet.
- Die Lobby ist für jedes Spiel mit mindestens zwei menschlichen Spielern
  verbindlich. Automatische Gegnersuche gibt es nicht; Einzelspiele benötigen
  keine Lobby.
- Bietet ein Spiel eine Wahl für Spielerfarbe oder Spielfigur, treffen alle
  menschlichen Teilnehmer diese Wahl beim Erstellen beziehungsweise Beitreten.
  Die Lobby sperrt bereits gewählte Werte sichtbar; der Server erzwingt die
  Reservierung nochmals, bevor die Partie startet.

## 4-Knuddel-Gewinnt

- Die eigene HOG-Lobby öffnet als kompaktes 620 × 430 Pixel großes Overlay.
  Erst nach einem Lobby-Beitritt wechselt die Partie in ein 860 × 650 Pixel
  großes Popup, damit das Spielfeld ausreichend Platz bekommt.

## Knuddelpärchen

- Knuddelpärchen ist ein serverautoritativer Memory-Wettkampf für zwei Personen
  oder gegen den Computer. Die Lobby bleibt 620 × 430 Pixel groß, die Partie
  öffnet in einem responsiven 900 × 740 Pixel großen, vergrößerbaren Popup.
- Klein hat 4 × 4 Karten (8 Paare), Normal 8 × 4 Karten (16 Paare) und Groß
  8 × 6 Karten (24 Paare). Nach einem Paar bleibt der Spieler am Zug. Ohne Paar bleiben beide
  Karten 1,5 Sekunden sichtbar, bevor der Zug wechselt. Ein aktiviertes
  Zeitlimit beträgt 30 Sekunden; zwei Abläufe derselben Person hintereinander
  bedeuten Aufgabe.
- Verdeckte Karten liefern niemals Motiv-IDs. Die Karten werden mit DOM und
  CSS-3D gedreht; alle Oberflächenfarben stammen ausschließlich aus
  `channel-theme.js`, während Tisch und Kartenmotive eigenständige Grafik-Assets
  sind.

## 8-Ball: Bedienung und Spielablauf

- Der eigene Stoß wird sofort im Client animiert und mit der Serverbestätigung
  abgeglichen; ein abgelehnter Stoß wird auf das Ausgangsbrett zurückgesetzt.
  Während die Kugeln laufen, zeigt die Hilfe `Stoß läuft – warte bis
  alle Kugeln ruhen.`; die frühere Zugzeit darf dabei nicht weitergezählt oder
  als abgelaufen dargestellt werden.
- Ist Timeout in der 8-Ball-Lobby aktiviert, beträgt die Server-Zugzeit
  20 Sekunden und wird beim akzeptierten Stoß gestoppt; ohne Timeout gibt es
  keine Zugzeit. Der Server bleibt für Zustand und Spielergebnis autoritativ.
- Nach einem Foul heißt die Regel sichtbar **freie Platzierung der Weißen**.
  Die Weiße darf dann nur innerhalb der Tischgrenzen und mit mindestens einem
  Kugeldurchmesser plus Sicherheitsabstand zu jeder Objektkugel platziert
  werden. Stapeln oder Berühren ist ein ungültiger Zug.
- In den beiden Spielerleisten stehen nach der Gruppenzuweisung die konkreten
  Kugelnummern der jeweiligen Gruppe. Kugeln auf dem Tisch sind farbig,
  versenkte Nummern ausgegraut; eine reine Gruppenzählung reicht nicht aus.
- Bei der ersten korrekt versenkten farbigen Kugel nennt der Spielstatus beide
  Spieler und ihre Gruppen ausdrücklich (zum Beispiel `Alex: Volle · Bea: Halbe`).
- Es gibt keinen Effet: Der Trefferpunkt-Regler, seine Styles und seine
  Clientdaten sind entfernt. Der Server übernimmt keine Drallwerte aus einem
  Stoß. Alle Stöße starten mittig.
- Der Computer zeigt seine Queue-Ausrichtung vor dem Stoß sichtbar an. Die
  Verzögerung ist Teil des serverseitig reservierten Computerstoßes, damit die
  Anzeige nicht vom eigentlichen Stoß überholt wird.

## 8-Ball: Tischgeometrie und Physik

- Die Grafik `client/assets/pool/billiard-table-3d-v2.jpg` ist mit 1199 × 675 Pixeln die
  visuelle Referenz. Das physikalische Spielfeld nutzt den Pixelbereich
  `[91, 95, 1107, 552]` und den Maßstab 2,5 mm pro Pixel (siehe
  [Tischkalibrierung](BILLARD-TISCHKALIBRIERUNG.md)).
- Der effektive Kugeldurchmesser beträgt etwa 65,7 mm. Die Kugeln werden als
  reale Kreise gerendert: `pool-ball-renderer.js` setzt `--pool-ball-size` aus dem
  Kollisionsdurchmesser und gleicht den transparenten PNG-Rand aus;
  `pool-table.css` verwendet den Wert als Breite, eine eigene Höhe wird nicht
  gesetzt. Beide Bildachsen skalieren dadurch proportional.
- Jede Tasche hat eigene Koordinaten, Spitzen und Backen. Die vier optisch
  symmetrischen Ecktaschen teilen bewusst dieselben Messwerte; die beiden
  Mitteltaschen haben eigene, größere Werte. Ecktaschen: Mündung mindestens
  116,7 mm, Fangradius 35 Pixel. Mitteltaschen: Mündung 160 mm, Fangradius
  39 Pixel. Kollisionsspitzen erhalten keinen zusätzlichen Radius
  (`tipRadius: 0`), weil dieser die Mündung sonst unsichtbar verschließt.
- Die maßgebliche Geometrie liegt ausschließlich in
  `project/src/backend/shared/pool/physics/pool-geometry.js`, die Physik in
  `pool-physics-core.js` daneben. Server und Client verwenden dieselben Dateien;
  keine zweite Physikimplementierung anlegen.
- Farbig gestreifte Kugeln benötigen ein weißes Mittelband und die standardnahe
  8-Ball-Palette. Nummern bleiben auf allen Objektkugeln lesbar.

## 8-Ball: Tischoberfläche

- Der Queue behält sein langes, schlankes Seitenverhältnis aus
  `pool-cue-3d-v2.png`; seine Breite ist in `pool-table.css` auf 42 % festgelegt.
  Der Drehpunkt liegt dort auf der Queue-Spitze, damit sie an der Kugelkante
  ansetzt.
- Versenkte Objektkugeln liegen als horizontale Ablage in der unteren
  Bedienleiste, außerhalb der bespielbaren Fläche. Ohne versenkte Kugeln ist die
  Ablage ausgeblendet. Die Weiße wird nie dort abgelegt.
- Der Leistungsmesser liegt als horizontale Kraftanzeige in der Bedienleiste. Er
  ist vom Kugelablage-Bereich getrennt und verdeckt keine Tasche.

## Pflege und Prüfung

- Quelländerungen erfolgen unter `project/src/`; `dist/` entsteht ausschließlich
  über `npm run build` und muss danach mit `npm run check:dist` geprüft werden.
- Für 8-Ball sind mindestens die betroffenen Tests aus
  `project/tests/client/` und `project/tests/backend/` auszuführen. Die Tests
  zu Taschengeometrie, runden Kugeln, Kugelablage, Effet und Zugstatus schützen
  die Regeln dieser Notiz.
- Fachliche Billard-Änderungen bleiben in einem eigenen Commit. Keine Dateien
  aus anderen Spielen in denselben Commit aufnehmen.

## Verbleibende Emojis

- `🎱` und `×` stehen weiterhin in der schon bestehenden 8-Ball-Partie-
  Kopfzeile (`client/games/billiard/index.html`); `🔴` steht in der bestehenden
  4-Knuddel-Partie-Kopfzeile (`client/games/four-knuddel/index.html`). Die
  allgemeine HOG-Navigation, der Katalog und die Lobbys verwenden keine Emojis
  mehr.
