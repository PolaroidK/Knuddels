# Knuddelkatapult – spielbare Levelreise

Prüfstand: 31. Oktober 2026. 24 frei wählbare Solo-Level in vier Abschnitten zur Prüfung von Physik, Darstellung und Bedienung. Je nach Level stehen zwei bis vier Würfe für zwei bis fünf Knuddel in zerbrechlichen Glaskugeln bereit. Unterschiedliche Holz-, Glas- und Steinkonstruktionen sowie fest verankerte Mauern stellen eigene Aufgaben. Gewinn, Verlust, bestätigte Aufgabe, Pause, Hilfe, Wiederholung und Wechsel zum nächsten Level sind erreichbar. Über HOG geöffnete Spiele speichern geschaffte Level, persönliche Bestwerte und den zuletzt gewählten Level dauerhaft im Knuddels-Konto. Die isolierte Vorschau ohne Spieleranmeldung besitzt keinen dauerhaften Spielerspeicher. Freie Übung ohne Ranglistenwertung oder Gewinnauszahlung.

## Start

Im HOG-Katalog **Knuddelkatapult** öffnen. Das Spiel verwendet den gemeinsamen responsiven Popup- und Sitzungsvertrag. Eine Lobby ist für dieses Solospiel nicht erforderlich. Der Levelname öffnet die Auswahl mit Vorschauen der tatsächlichen Konstruktionen; alle 24 Level sind von Beginn an spielbar.

Der lokale Emulator wurde ausschließlich aus der gemeinsamen Laufzeit `project/emulator/project/Emulator/` (Repository-Stamm) mit dem fertigen `dist/` gestartet, ohne externen Browser. Der Prüfserver läuft auf `http://127.0.0.1:3035`, weil Port 3000 bereits belegt war. Die statische Vorschau unter `/app/games/knuddelkatapult/index.<Buildkennung>.html` ist auch ohne Host-Verbindung spielbar; ihre Kennung stammt aus dem Build. Beim Öffnen über HOG kommen Farbwerte und Regeln aus den regulären Startdaten.

## Mechanik und Verantwortung

- `KatapultBodies`: Weltmaße, Körper, Materialien, Masse und Trägheitsmoment.
- `KatapultContacts`: Kreis-/Rechteckkontakte und rotierende Rechtecke mit zwei Auflagepunkten.
- `KatapultSolver`: feste Schritte von 1/180 Sekunde, Schwerkraft, Impulse, Drehmoment, Reibung und Einschlafen ruhender Kontaktinseln.
- `KatapultLevelCatalog`: einziger Katalog der 24 Konstruktionen, Wurfbudgets und Rettungsziele. Die weiteren thematischen Definitionen kommen aus `KatapultPrecisionLevels`, `KatapultBastionLevels` und `KatapultMasterLevels` und werden an dieser Stelle unveränderlich zusammengeführt.
- `KatapultLevel`: Körperaufbau für Vorschau und Simulation einschließlich kleiner realer Halteklötze gegen unbeabsichtigtes Wegrollen der oberen Glaskugeln.
- `KatapultMatch`: erlaubte Würfe, Aufprallschäden, physikalische Bruchstücke, Rettungen, Punkte und Abschluss.
- Client: getrennte Module für DOM-Darstellung/Kamera, Eingaben, Levelauswahl und Ablauf. `katapult-body-view.js` projiziert dieselben Körper sowohl im Spiel als auch in den Auswahlvorschauen.

Die Anwendung berechnet alle Ergebnisse aus der Simulation. Grobe Holz- und Steinbruchstücke behalten Lage, Geschwindigkeit und Drehimpuls ihres Ursprungsteils. Glas zerbirst vollständig; seine feinen, unregelmäßigen Scherben sind kurzlebige optische Partikel ohne tragende Kollisionskörper. Ruhende Körper schlafen ein; ein neuer Wurf weckt die Kontaktinsel. Die maximale Wurfgeschwindigkeit hält die reguläre Flugbahn innerhalb der oberen Szenengrenze. Die Bildwiederholrate bestimmt keine Physikschrittweite. Ein ausgeblendetes Fenster pausiert; nach der Rückkehr ist Fortsetzen erforderlich.

Die Backendquellen für Physik und Anleitung werden über `project/config/game-packages.js` in den Client gespiegelt. Es gibt keine zweite gepflegte Physik- oder Regelkopie. Die Solo-Simulation läuft lokal; der Server übernimmt daraus keine Punkte für Ranglisten oder Gewinne.

## Gemeinsame HOG-Bausteine

`HogGamePopup`, `HogViewSessions`, `channel-theme.js`, `HogAssetUrl`, `gameFrame.js`, `gameViewportMetrics.js`, `game-help.js`, `HogResignConfirmation` und `HogBoardResult`. Ergebnis und Folgeaktion stehen einmal zentral auf dem Spielfeld. Die Original-Knuddel werden proportional skaliert. Canvas, WebGL und zusätzliche Vendor-Bundles werden nicht verwendet; eine Ausnahme von den aktuellen Darstellungsregeln ist nicht nötig.

## Erstprüfung des Testlevels mit Reglern

| Bereich | Ausgeführte Prüfung |
|---|---|
| Integration | Emulatorstart gegen `dist/`, Channel betreten, Spielkatalog, eigener Katalogeintrag, Öffnen des Spiel-Popups |
| Desktop, 1280 × 800 | Gesamtes Level und Steuerung sichtbar; drei echte Würfe mit 70°/15 %, Pause und Fortsetzen während des zweiten Wurfs, danach Verlust und genau eine Ergebnisszene |
| Desktop, 1440 × 900 | Vollständige Szene, ein Spieltitel, erreichbare Schleuder- und Aufgabeaktion; keine Canvas-Elemente |
| Handy, 390 × 844 | Vergrößertes Spielfeld, erreichbare Regler und Aktionen; erster Wurf per Ziehen/Loslassen mit 25°/100 %, danach 35°/100 % und 15°/100 %; Kettenreaktionen, drei Rettungen und Sieg mit 3.825 Punkten |
| Querformat, 844 × 390 | Größenwechsel während des zweiten Wurfs ohne Neustart; vertikales Scrollen bis zu Richtung, Kraft, Schleudern und Aufgabe; Rückwechsel während des dritten Wurfs |
| Kamera | Nahansicht, seitliches Verschieben, Zum-Ziel-/Zur-Schleuder-Aktion, automatische Wurfverfolgung und Übersicht |
| Abschluss | Gewinn und Verlust sperren neue Würfe, entfernen die Handlungsanzeige und zeigen jeweils eine zentrale Szene; Wiederholung setzt Zähler und Konstruktion zurück |
| Hilfe/Aufgabe | Gemeinsame Regelhilfe, bestätigte Aufgabe und erreichbare Wiederholung |
| Stabilität | Konstruktionen bewegen sich ohne Treffer nicht; Kollisionen übertragen Impuls und Rotation; gleiche Eingaben und Schrittfolgen erzeugen identische Ergebnisse |

Die nach den Spielzügen abschließend geänderte Kamerabeschriftung und die Übersicht wurden am letzten Build nochmals interaktiv geprüft. Prüfbilder liegen lokal und ignoriert unter `.local/knuddelkatapult/` (Desktop, Handy, Querformat, Verlust, Wurf, Sieg und Zielansicht). Die statische Spielvorschau meldete bei der Prüfung keine Konsolenfehler. Ein anfänglicher allgemeiner MutationObserver-Fehler im Emulatorrahmen ließ sich in der isolierten Spielvorschau nicht reproduzieren.

Erste automatisierte Abnahme: 40 gezielte Paket-, Physik- und HOG-Katalogtests sowie 25 Build-/Cachetests bestanden. `npm run check:architecture`, `npm run build` und `npm run check:dist` erfolgreich. Alle ausgelieferten Spieltextdateien bleiben unter 9.500 Zeichen. Die Tests der Cache-Isolation behalten ihre bisherigen Aussagen; ihre neutrale Fixture wurde um die im Manifest deklarierten Laufzeitquellen ergänzt.

**Offen:** echte Android-/iOS-WebViews und ein echter Knuddels-Desktopclient auf den jeweiligen Geräten, insbesondere Touchgefühl, Bildrate und Hintergrundwechsel. Die Prüfung im integrierten Browser ersetzt diese Geräteabnahme nicht. Keine Live-Veröffentlichung, kein Commit und kein Push Bestandteil dieses Auftrags.

## Grafiken und Herkunft

Die acht Originalfiguren unter `project/src/client/assets/figures/full/` bleiben unverändert. Hintergrund und Katalogmotiv wurden mit dem eingebauten Imagegen-Werkzeug erzeugt und in das Spielpaket kopiert:

- `project/src/client/games/knuddelkatapult/assets/lantern-garden-v1.png`
- `project/src/client/games/knuddelkatapult/assets/catalog-v1.png`
- Eigenes Nicklisten-PNG `project/src/client/assets/nicklist/knuddelkatapult.png`, 64 × 64 Pixel, proportional aus dem eigenen Katalogmotiv exportiert.

Die Schleuder verwendet inzwischen ein gerendertes PNG mit Leder- und Metallbeschlägen. Die physikalisch rotierenden Bauteile erhalten gerenderte, in Weltmaßen gekachelte Materialoberflächen; Glaskugeln eine transparente PNG-Überlagerung. Sie bleiben echte dynamische Spielobjekte mit derselben Kollisionsgeometrie. Herkunft und vollständige Prompts stehen in [Grafikassets der zweiten Fassung](knuddelkatapult-assets-v2.md).

### Imagegen-Prompt: Hintergrund

Use case: stylized-concept. Asset type: finished wide 2:1 background PNG for a premium side-view 2D physics puzzle named Knuddelkatapult in Hall of Games. A beautiful miniature garden courtyard at blue hour, dark navy distant forest and softly glowing gold fireflies, mossy stone edges, subtle ancient arches far in background, elegant warm lantern light. Orthographic strictly SIDE VIEW, no perspective on the play plane. The entire central 80 percent of the image is open, uncluttered air for a slingshot and collapsible wooden structures to be rendered dynamically. A perfectly level continuous grass-topped stone ground starts at exactly 85 percent of image height, extends across entire width and fills bottom 15 percent. Beautiful tactile game art, crisp material detail with restrained depth, magical friendly atmosphere, readable medium-value background, no overwhelming bloom. No characters, no slingshot, no constructions, no blocks, no balls, no targets, no UI, no lettering, no logos, no watermark.

### Imagegen-Prompt: Katalogmotiv

Referenzen: Original `knuddel-blue.png` und `knuddelturm-catalog-v2.png`, jeweils vor der Generierung angesehen. Das zweite Bild diente ausschließlich als Material-/Stilreferenz.

Use case: stylized-concept. Asset type: premium Hall of Games catalogue card, horizontal 4:3, no text. Image 1 is the EXACT protected original blue Knuddel character; preserve its identity, face, compact round lobed body, proportions, no new face. Image 2 is a style reference for polished tactile Hall of Games game materials, NOT scene content. Show a cinematic close-up of one actual playable slingshot puzzle moment in Knuddelkatapult: original BLUE Knuddel character flying from a beautifully crafted wooden Y-shaped slingshot on the left toward a small freestanding construction of warm wooden beams, translucent pale turquoise glass columns and one slate stone block on the right. One beam is tilting naturally from the impact, glass has a fine crack; gold spark trails restrained. A small original Knuddel friend in green is visible safely inside a translucent glass bubble near the structure. Friendly physics puzzle, no violence. Magic garden at blue hour, navy and warm gold lantern light, beautiful tactile material detail. Make slingshot, flying blue Knuddel and actual structure large and unmistakable, no dominant frame, no empty area, no front-on UI screenshot. Correct weight and placement, no floating beams except a visibly falling impacted piece. No birds, pigs, Angry Birds shapes, text, letters, numbers, logos, watermark. Character proportions must match reference, never stretch or squash.

## Plattformabgleich

Für Öffnung, geringe Startdaten und Schließen wurden die aktuellen Verträge für [AppContent](https://developer.knuddels.de/docs/classes/AppContent.html) und [Client](https://developer.knuddels.de/docs/classes/Client.html) sowie die offiziellen Wiki-Kapitel zu HTML-UI, Kommunikation, Best Practices und Lifecycle herangezogen. Die Physik versendet keine Einzelbilder oder großen Zustandspakete über die Plattform.


## Nachbesserung: direktes Zielen und materialgerechter Glasbruch

Die Regler für Richtung und Kraft sowie die separate Schleudern-Schaltfläche sind aus der Spielansicht entfernt. Maus und Touch ziehen den Knuddel direkt zurück und lassen ihn zum Werfen los. Eine mindestens 52 × 52 Pixel große Greiffläche im geprüften Handyformat erleichtert das Treffen. Kurzes Antippen, zu kurzer Auszug, ein zweiter Finger, Pointer-Abbruch, Fensterverlust und Größenwechsel verbrauchen keinen Wurf. Pfeiltasten, Leertaste/Eingabe und Escape bedienen denselben Auswahlzustand als zugängliche Ergänzung.

`KatapultTrajectory` berechnet die Punkte mit derselben Zeitschrittintegration und derselben Kontaktgeometrie wie der spätere Wurf. Die Vorschau endet am ersten Hindernis. Die Schleuder schnellt vor dem Flug in rund 0,104 Sekunden zurück; Auswahl und Bewegung sind in dieser Zeit gesperrt. Die sichtbare Figur springt dadurch beim Loslassen nicht vom Auszug zum Abschusspunkt.

Der vorherige Bruchpfad zerteilte jedes Material in drei Rechtecke. Glas verwendet nun einen eigenen Effekt in `katapult-glass-shatter.js`: typischerweise 14 kleine Scherben bei einer Glassäule, vier unregelmäßige Dreiecks-/Vieleckformen, Lichtkanten, kurze aufgefächerte Flugbahnen und Ausblenden nach weniger als einer Sekunde. Auch geöffnete Glaskugeln erzeugen feine Splitter. Diese dekorativen Partikel tragen keine Konstruktion weiter; Holz und Stein behalten ihre groben physikalischen Bruchstücke. Die Scherben halten beim Pausieren an und bleiben innerhalb der seitlichen Szenen- und Bodengrenzen.

Erneut geprüft: zwei echte Treffer mit der Tastaturergänzung auf jeweils frisch gestarteten Testleveln, dabei Glasbruch im Flug angehalten und 14 Scherben mit vier unterschiedlichen Umrissen gemessen. Danach ein dritter echter Wurf per Mausziehen im Handyformat 390 × 844: zwei Rettungen, korrekte Rückkehr zur Schleuder. Ein weiterer Wurf über die Tastaturergänzung befreite den letzten Knuddel; regulärer Sieg mit einer zentralen Szene und 4.475 Punkten. Die kurze Rückschnellphase mit gesperrtem Greifpunkt wurde ebenfalls tatsächlich beobachtet. Punktvorschau, fehlende Regler und ausreichend große Greiffläche wurden in der echten Ansicht geprüft. Lösbarkeit, einmaliger Abschluss, reproduzierbare Physik, Eingabeabbrüche und die feinere Glasdarstellung sind automatisiert abgesichert. Die bisherige Dreizug-Sieglösung wurde wegen des ausdrücklich geänderten Glaszerfalls durch zwei kurze Fehlwürfe und einen erfolgreichen Wurf mit 35°/100 % ersetzt; Sieg, genau drei Würfe und drei tatsächliche Rettungen bleiben verpflichtend.

Aktueller Teststand: 49 gezielte Spiel-/Eingabe-/Glas-/Katalogtests plus 25 Build-/Cachetests, insgesamt 74 bestanden. Build, Dist-Abgleich und Architekturprüfung erfolgreich. Neue Belege: `.local/knuddelkatapult/glasscherben-neu.jpg` und `glasscherben-detail.jpg`. Die vorherigen Geräte- und Live-Abnahmelücken bleiben offen.

## Erweiterung: sechs unterschiedliche Level

Die bisherigen Prüfberichte dokumentieren die einzelnen Entwicklungsstände. Die erste Levelauswahl umfasste:

| Level | Konstruktion | Rettungsziel | Würfe |
|---|---|---:|---:|
| Der Laternengarten | ursprüngliche Holz-/Glaskonstruktion mit Steinlast | 3 | 3 |
| Die Glasbrücke | durchgehender Holzbalken auf drei Glassäulen mit belastetem Oberbau | 3 | 3 |
| Die Doppelfestung | zwei getrennte Bauwerke mit jeweils zwei Ebenen | 4 | 3 |
| Hoch hinaus | breite dreistöckige Pyramide mit Glaskugel auf dem Dach | 4 | 3 |
| Der Steinbogen | schwere Steinpfeiler und zwei überbaute Ebenen | 4 | 4 |
| Die Kronenburg | drei gestaffelte Bauwerke mit fünf Glaskugeln | 5 | 4 |

Die Auswahl verwendet die tatsächliche Körpergeometrie und dieselbe Materialdarstellung wie das Spielfeld. Sie zeigt den aktiven Level, geschaffte Level und den jeweiligen Bestwert dieser Sitzung. Nach einem Sieg führt die gemeinsame Brett-Ergebnisszene zum nächsten Level oder zur Wiederholung/Auswahl. Im letzten Level entfällt die Weiteraktion. Ein abgebrochener Auswahlvorgang erhält den vorherigen Pausenzustand; ein Levelwechsel beginnt mit frischen Körpern, Punkten und passendem Wurfbudget. Geschaffte Level und Bestwerte werden beim Schließen oder Neuladen der Spielseite verworfen.

Alle sechs Konstruktionen bleiben nach dem Einschwingen über zehn simulierte Sekunden stabil. Für jeden Level führt eine tatsächlich simulierte Wurffolge innerhalb des Budgets zum Sieg. Diese Prüfungen sichern außerdem unterschiedliche Geometrie, gültige Körpergrenzen, Zielzahlen, vier mögliche Wurffarben und korrektes Zurücksetzen ab. Die vorherigen Physik-, Eingabe-, Glasbruch- und HOG-Verträge bleiben geprüft.

Interaktive Abnahme im integrierten Browser: Levelauswahl bei 1280 × 800 und 390 × 844 mit allen sechs erreichbaren Karten und lesbaren Vorschauen; Levelwechsel zur Kronenburg mit vier Würfen und fünf Rettungszielen. Zwei echte animierte Würfe im Laternengarten führten zum Sieg mit 4.475 Punkten. „Nächstes Level“ öffnete die Glasbrücke, deren anschließender echter Wurf zum Sieg mit 4.600 Punkten führte. Die Auswahl zeigte danach zwei von sechs geschafften Leveln und die Bestwerte. Ein weiterer echter Wurf im finalen Build befreite alle fünf Knuddel der Kronenburg mit 7.700 Punkten; das Ergebnis bot korrekt nur Wiederholung und Levelauswahl an. Der Greifpunkt erhält nach einem Neustart wieder den Tastaturfokus. Keine Warnungen oder Fehler in der Spielkonsole. Lokale Prüfbilder: `levelauswahl-desktop.jpg`, `levelauswahl-handy.jpg`, `levelreise-fortschritt.jpg` und `glasbruecke-geschafft.jpg` unter `.local/knuddelkatapult/`.

Aktueller automatisierter Teststand: 63 gezielte Spiel-/Eingabe-/Glas-/Level-/Katalogtests sowie 25 Build-/Cachetests, insgesamt **88 bestanden**. `npm run build`, `npm run check:dist` und `npm run check:architecture` erfolgreich. Die Geräteprüfung auf echten Android-/iOS-WebViews und im echten Knuddels-Desktopclient bleibt offen. Keine Live-Veröffentlichung, kein Commit und kein Push.

## Erweiterung: 24 Level in vier Abschnitten

Die ersten sechs Konstruktionen bleiben erhalten. Drei weitere Abschnitte ergänzen eigene Geometrien mit Höhenwechseln, abgeschirmten Kammern und unterschiedlichen Flugbahnen:

| Abschnitt | Level | Namen |
|---|---|---|
| Einstieg | 1–6 | Laternengarten, Glasbrücke, Doppelfestung, Hoch hinaus, Steinbogen, Kronenburg |
| Flugkunst | 7–12 | Scherbenhof, Stufenweg, Hinter dem Wall, Glasorgel, Ferne Ufer, Zwillingsgipfel |
| Befestigungen | 13–18 | Steinwache, Doppelarkade, Das schmale Tor, Die drei Inseln, Glaskathedrale, Die schweren Kronen |
| Meisterstücke | 19–24 | Der verborgene Hof, Nadelspitzen, Steinlabyrinth, Krone und Keller, Die letzten Bastionen, Königsrettung |

Die freie Auswahl zeigt je Abschnitt sechs tatsächliche Vorschauen und öffnet zunächst den Abschnitt des aktuellen Levels. Die vier Abschnittsschaltflächen, der Sitzungsfortschritt und die bestehenden Bestwerte verwenden denselben Katalog. Auf kleinen und flachen Ansichten bleibt das Auswahlfenster scrollbar und die Schließen-Aktion am oberen Rand erreichbar. Originalfiguren, Materialprojektion, Physik, gemeinsame Hilfe und Brett-Ergebnisszene werden weiterverwendet.

Gemauerte, bis zum Boden reichende Steinwände sind verankerte Kollisionskörper. Sie bewegen sich nicht, nehmen keinen Schaden und unterscheiden sich durch sichtbare Mauerfugen von losen Steinlasten. Die gemeinsame Körperprojektion im Spielpaket zeigt sie identisch in Vorschau und Spielfeld; lediglich der unsichtbare Bodenkörper wird ausgelassen. Die Anleitung erklärt ihre Wirkung. Keine neue Plattformmethode und kein zusätzlicher Ereignistransport sind erforderlich; die Leveldefinitionen werden über das Paketmanifest in den Client gespiegelt und vom zentralen Build versioniert.

Alle 24 Level sind mit einer konkreten, tatsächlich simulierten Wurffolge innerhalb ihres Budgets lösbar. Zusätzlich geprüft: keine vorzeitige Rettung, höchstens vier Pixel Einschwingbewegung gegenüber der entworfenen Konstruktion, zehn weitere stabile Simulationssekunden, eindeutige Körperkennungen, korrekte Ziel-/Wurfzahlen und gültige Grenzen auch der festen Mauern. Für jedes der letzten zwölf Level scheitern sowohl ausschließlich wiederholte Würfe mit 25°/100 % als auch mit 35°/100 %. Das belegt die notwendige Variation gegenüber den einfachen Einstiegswürfen; es ersetzt keine subjektive Schwierigkeitsbewertung mit Spielenden. Die Königsrettung bietet fünf Ziele und vier Würfe.

Interaktiv im integrierten Browser geprüft: Desktop 1280 × 800 und 1440 × 900, Handy 390 × 844 und Querformat 844 × 390; Wechsel der Abschnitte, Auswahl auch der unteren Karten und frischer Levelstart. Im Steinlabyrinth führten drei echte animierte Würfe mit 46°/100 %, 64°/100 % und 43°/100 % zum regulären Sieg mit 3.300 Punkten. Genau eine Ergebnisszene bot Wiederholung, Levelauswahl und den nächsten Level an; die Auswahl übernahm den Bestwert. Die feste Mauergeometrie blieb sichtbar erhalten. Die Königsrettung wurde mit vier echten Würfen (55°/100 %, 46°/100 %, 52°/90 %, 34°/100 %) bis zum Sieg mit 5.675 Punkten gespielt. Im letzten Level fehlte die Weiteraktion korrekt; alle fünf Knuddel waren befreit und neue Würfe gesperrt. Keine Warnungen oder Fehler in der Spielkonsole. Beim Scrollen der Handyauswahl blieben die untersten Karten und die angeheftete Schließen-Aktion erreichbar. Die Hoverzustände der Karten behalten den dunklen, lesbaren Hintergrund. Lokale Belege liegen unter `.local/knuddelkatapult/`, insbesondere `steinlabyrinth-sieg.jpg`, `koenigsrettung-sieg.jpg`, `level24-handy-unten.jpg` und `level24-auswahl-desktop.jpg`.

Automatisierte Abnahme: **101 gezielte Spiel-/Eingabe-/Glas-/Level-/Katalogtests und 25 Build-/Cachetests, insgesamt 126 bestanden**. Build, Auslieferungsabgleich und Architekturprüfung erfolgreich. Alle ausgelieferten Spieltextdateien bleiben unter 9.500 Zeichen. Die bisherigen offenen Prüfungen auf echten Mobilgeräten und im echten Knuddels-Client bleiben bestehen. Keine dauerhafte Fortschrittsspeicherung, kein Commit, Push oder Live-Upload.

## Dauerhafter Spielstand und neue Materialdarstellung

Der persönliche Speicher verwendet ausschließlich `user.getPersistence().getObject/setObject` unter `hog:knuddelkatapult:progress:v1`. Ein versionierter, begrenzter Datensatz enthält den zuletzt gewählten Level, bestätigte Bestwerte und höchstens eine noch zu prüfende Wurffolge. Unbekannte Level, beschädigte Werte und ungültige Eingaben werden verworfen. Die Identität kommt aus dem angemeldeten Nutzer und der aktuellen HOG-Sitzung; eine Client-Nutzerkennung wird nicht übernommen. Andere Spiele, Statistiken, Ranglisten und Auszahlungen werden nicht beschrieben.

`KatapultProgressState` prüft und projiziert die Daten, `KatapultProgressStore` kapselt die persönliche Persistenz, `KatapultVerification` wertet die Wurffolge mit dem vorhandenen Physikkern in kleinen Arbeitsschritten aus und `KatapultProgressController` verbindet Speicherung und den bestehenden Sitzungsvertrag. Clientpunkte werden nicht als Bestwert akzeptiert. Winkel, Kraft, Simulationsschritt und Simulationszeit pro Wurf erlauben die erneute Prüfung einschließlich Ruhezeiten. Lange schlafende Abschnitte werden übersprungen; es werden keine Einzelbilder übertragen. Der bestätigte Ergebniswert wird auch in HUD und derselben zentralen Ergebnisszene angezeigt. Höhere frühere Bestwerte werden nicht gesenkt.

Jede Levelwahl wird gespeichert. Nach einem bestätigten Sieg wird der nächste Level vorgemerkt, sofern inzwischen kein anderer Level gewählt wurde. Beim Wiederöffnen beginnt der gewählte Level neu; ein halbfertiger Bauwerkzustand wird nicht rekonstruiert. Die freie Auswahl aller 24 Level bleibt erhalten. Angenommene, noch ungeprüfte Wurffolgen liegen bereits im persönlichen Speicher und können nach einem Serverneustart abgeschlossen werden. Wiederholungen derselben Anfrage verändern den Bestwert nicht doppelt. Fehlgeschlagene Speicherung bleibt sichtbar und bietet „Erneut speichern“; verspätete Bestätigungen werden verarbeitet.

Wiederverwendet werden `HogGamePopup`, `HogViewSessions`, `HogClientTransport` aus `channel-theme.js`, `HogSessionPublisher` und `HogBoardResult`. Es gab keinen vorhandenen allgemeinen HOG-Vertrag für eine persönliche Solo-Levelreise; der fachliche Fortschrittsvertrag bleibt deshalb im Spielpaket. Startdaten, Speicherobjekt und tatsächlich serialisierte Nachrichten bleiben unter den jeweiligen HOG-Grenzen.

Abgleich der Plattformverträge am 31. Oktober 2026: [User.getPersistence](https://developer.knuddels.de/docs/classes/User.html), [UserPersistence](https://developer.knuddels.de/docs/classes/UserPersistence.html), [Client](https://developer.knuddels.de/docs/classes/Client.html), [AppContentSession](https://developer.knuddels.de/docs/classes/AppContentSession.html), [Datenspeicherung](https://github.com/knuddelsgmbh/UserApps/wiki/Datenspeicherung), [Kommunikation](https://github.com/knuddelsgmbh/UserApps/wiki/Client-Server-Kommunikation) und [Best Practices](https://github.com/knuddelsgmbh/UserApps/wiki/Best-Practices).

Die neue Darstellung ersetzt die einfache Schleuderzeichnung und die gestreiften Materialverläufe. Der Hintergrund und alle Original-Knuddel bleiben unverändert. Gerenderte Holzmaserung, Schiefer, Mauerwerk und Glasflächen werden durch `katapult-materials.js` für Spielfeld und Levelvorschauen gemeinsam dargestellt. Gummibänder bleiben dynamisch und sind an den Lederwicklungen der proportional dargestellten Schleuder befestigt. Die Körpermaße, 24 Konstruktionen und Bruchregeln bleiben erhalten. Es gibt weiterhin keinen Canvas-/WebGL-Renderer. Das Desktoplayout berücksichtigt die zusätzliche Speicheranzeige; Hoverzustände bleiben kontrastreich.

Interaktive Speicherprüfung im repository-lokalen Emulator: normales Testkonto A gewann den Laternengarten und die Glasbrücke mit drei tatsächlichen Würfen. Nach Schließen und Wiederöffnen erschien Level 3 mit beiden gespeicherten Bestwerten (4.475 und 4.600 Punkte). Nach einem tatsächlichen Emulatorneustart blieben Level und Werte erhalten. Ein zweites Testkonto B begann unabhängig bei Level 1 mit null geschafften Leveln. Mit den neuen Grafiken wurden erneut zwei Würfe im Laternengarten und ein Wurf in der Glasbrücke bis zum Sieg gespielt; bestätigter HUD-Wert, Ergebnisszene und gespeicherter Bestwert stimmen überein. Die isolierte Spielansicht und der Zielbereich wurden bei 1280 × 800 beziehungsweise 390 × 844 betrachtet. Echte Mobilgeräte und der echte Knuddels-Server bleiben als Abnahme offen. Der schon zuvor beobachtete allgemeine MutationObserver-Fehler des Emulatorrahmens trat wieder auf; er stammt nicht aus der isolierten Spielansicht.

Aktueller Teststand: **117 gezielte Spiel-/Eingabe-/Glas-/Level-/Fortschritts-/Katalogtests plus 25 Build-/Cachetests, insgesamt 142 bestanden**. Die 18 Paket- und Fortschrittstests wurden nach der Ergebniswert-Angleichung gezielt erneut ausgeführt. Build, Dist-Abgleich und Architekturprüfung erfolgreich. Belege unter `.local/knuddelkatapult/`: `fortschritt-vor-neustart.jpg`, `fortschritt-nach-neustart.jpg`, `fortschritt-spieler-b.jpg`, `material-vorher.jpg` und `material-nachher-handy.jpg`. Keine Veröffentlichung, kein Commit und kein Push.

## Materialtiefe, kräftiger Flug und vollständige Queransicht

Dieser Stand ersetzt die zuvor dokumentierte seitlich verschiebbare Handyansicht. Schmale Hochformatgeräte starten mit der gesamten Oberfläche um 90° gedreht. Schleuder und sämtliche Ziele sind gleichzeitig sichtbar; auch auf einem physisch quer gehaltenen Gerät passt das vollständige Level. Die optionale Drehtaste erlaubt eine Hochansicht mit weiterhin vollständig eingepasstem Spielfeld. Es gibt keine parallele Nahansicht, nachführende Kamera oder seitliche Zielnavigation mehr. Welt und Figuren behalten ihr Seitenverhältnis. Die Greiffläche bleibt mindestens 44 Bildschirmpixel groß. Regeln und Levelauswahl verwenden den vorhandenen `data-game-dialog-host` innerhalb der gedrehten Oberfläche.

`HogLandscapeView` ist ein neuer konfigurierbarer HOG-Vertrag unter `app/` und `styles/`: Er hält Ansichtsmaße, Drehpräferenz und die passende Zeigerumrechnung zusammen. Die vorhandene Poolansicht ist an deren DOM und Tischgeometrie gebunden und wurde nicht verändert. `katapult-view.js` konfiguriert den allgemeinen Vertrag für dieses Spiel. Das Paketmanifest ist die einzige Quelle seiner Abhängigkeiten. Ein Ansichtswechsel bricht eine noch gehaltene Zielgeste ab und verändert keinen laufenden Wurf.

Die Rückschnellphase dauert nun 65 Millisekunden. Die Flugsimulation wird mit 1,6-facher Wiedergabegeschwindigkeit dargestellt, weiterhin ausschließlich in unveränderten Schritten von 1/180 Sekunde. Flugkurve, Impulsübertragung, Punktvorschau und serverseitige Wurfprüfung verwenden denselben Physikkern. Eine kurze native SVG-Spur folgt den tatsächlich gerenderten Knuddelpositionen; kleine Trefferreaktionen und Materialstaub verstärken den Aufprall. Reduzierte Bewegung wird berücksichtigt. Die Originalfiguren werden ausschließlich proportional skaliert und im Flug leicht geneigt.

Holz, Stein und Glas erhalten eigens gerenderte Materialkanten mit Stirnholz, gebrochenen Steinfacetten und dicken transparenten Glaslichtkanten. Die Ränder werden unabhängig von den gekachelten Vorderflächen in festen Weltmaßen projiziert. Damit werden lange Balken nicht als ganzes Rasterbild verzerrt. Die vorherigen CSS-Innenverläufe entfallen. Grafiken, Herkunft und Gestaltungsaufträge stehen in [knuddelkatapult-assets-v3.md](knuddelkatapult-assets-v3.md).

Die dauerhaften Status-, Material- und Bedienzeilen unter dem Feld entfallen. Pause und Aufgeben liegen direkt an der Spielfläche. Routinemeldungen zum Speichern erscheinen nur in der geöffneten Levelauswahl; echte Speicherfehler bleiben mit einer Wiederholungsaktion sichtbar. Zustandsmeldungen für Screenreader und die zentrale einmalige Ergebnisszene bleiben erhalten.

### Fachliche Modulgrenzen

| Verantwortung | Module |
|---|---|
| Körper, Kontakte, Physik, Flugvorschau | `KatapultBodies`, `KatapultContacts`, `KatapultSolver`, `KatapultTrajectory` |
| Konstruktionen, Levelkatalog und Matchregeln | Levelmodule und `KatapultMatch` |
| Spielablauf und Verdrahtung | `katapult-game.js` |
| Direkte Zeigereingabe und Tastatur | `katapult-input.js` |
| Ansichtsmaße, Drehung und Koordinaten | gemeinsamer `HogLandscapeView`, Konfiguration in `katapult-view.js` |
| Materialflächen, Körperprojektion und Szenenaufbau | `katapult-materials.js`, `katapult-body-view.js`, `katapult-scene.js` |
| Flug- und Bruchinszenierung | `katapult-flight.js`, `katapult-glass-shatter.js` |
| Persönlicher Fortschritt und Serverprüfung | `KatapultProgressState`, `KatapultProgressStore`, `KatapultVerification`, `KatapultProgressController`, `katapult-progress.js` |

Gemeinsame Spielrahmen-, Hilfe-, Ergebnis-, Aufgabe- und Transportverträge werden weiterverwendet. Keine neue Plattformmethode; keine Änderungen an anderen Spielen. Der größte ausgelieferte Spieltext bleibt unter 9.500 Zeichen; keine Minifizierung zur Einhaltung der Grenze.

Interaktive Abnahme im integrierten Browser: Desktop 1280 × 800 und 1440 × 900, Handy 390 × 844 mit tatsächlicher Drehung, physisches Querformat 844 × 390. Drei aktive Würfe nach der Umstellung: ein direkt gezogener Wurf im Laternengarten, ein Wurf mit 25°/100 % in der Glasbrücke und derselbe Wurf nach Wiederholung. Alle führten zum regulären Sieg mit einer zentralen Ergebnisszene. Beim dritten Wurf wurde die Ansicht während der Bewegung hin und zurück gewechselt. Zusätzlich geprüft: Pause im Flug, Regeln, Abschnittswechsel, Auswahl der Königsrettung mit allen fünf sichtbaren Zielen und bestätigte Aufgabe. Die Zeigerumrechnung ist automatisiert auch für gedrehte und ungedrehte Ansicht abgesichert. Keine Warnungen oder Fehler in der isolierten Spielansicht.

Mit persönlichem Emulator-Testkonto wurden drei weitere Würfe bis zu bestätigten Siegen gespielt; der Server meldete 4.475 beziehungsweise 4.600 Punkte. Nach erneutem Serverstart blieben Level 3 und beide Bestwerte erhalten. Der allgemeine, zuvor beobachtete MutationObserver-Fehler des Emulatorrahmens besteht weiterhin; die isolierte Spielansicht ist davon nicht betroffen. Echte Android-/iOS-Geräte und der echte Knuddels-Client bleiben als Prüfung offen.

Automatisierte Abnahme: **89 Spieltests, 31 Katalog-/Einstiegstests, drei neue allgemeine Drehansichtstests und 25 Build-/Cachetests, insgesamt 148 Tests**. Build, frischer Dist-Abgleich und Architekturprüfung erfolgreich. Belege unter `.local/knuddelkatapult/`: `material-v3-desktop.jpg`, `material-v3-handy.jpg`, `flug-v3-handy.jpg`, `queransicht-handy.jpg`, `queransicht-wurf.jpg`, `queransicht-sieg.jpg`, `queransicht-landscape.jpg` und `queransicht-koenigsrettung.jpg`. Kein Commit, Push oder Live-Upload.
