# Knuddelkatapult – spielbare Levelreise

24 frei wählbare Solo-Level in vier Abschnitten zur Prüfung von Physik, Darstellung und Bedienung. Je nach Level stehen zwei bis vier Würfe für zwei bis fünf Knuddel in zerbrechlichen Glaskugeln bereit. Unterschiedliche Holz-, Glas- und Steinkonstruktionen sowie fest verankerte Mauern stellen eigene Aufgaben. Gewinn, Verlust, bestätigte Aufgabe, Pause, Hilfe, Wiederholung und Wechsel zum nächsten Level sind erreichbar. Über HOG geöffnete Spiele speichern geschaffte Level, persönliche Bestwerte und den zuletzt gewählten Level dauerhaft im Knuddels-Konto. Die isolierte Vorschau ohne Spieleranmeldung besitzt keinen dauerhaften Spielerspeicher. Freie Übung ohne Ranglistenwertung oder Gewinnauszahlung.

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

## Grafiken und Herkunft

Die acht Originalfiguren unter `project/src/client/assets/figures/full/` bleiben unverändert. Hintergrund und Katalogmotiv wurden mit dem eingebauten Imagegen-Werkzeug erzeugt und in das Spielpaket kopiert:

- `project/src/client/games/knuddelkatapult/assets/lantern-garden-v1.png`
- `project/src/client/games/knuddelkatapult/assets/catalog-v1.png`
- Eigenes Nicklisten-PNG `project/src/client/assets/nicklist/knuddelkatapult.png`, 64 × 64 Pixel, proportional aus dem eigenen Katalogmotiv exportiert.

Die Schleuder verwendet inzwischen ein gerendertes PNG mit Leder- und Metallbeschlägen. Die physikalisch rotierenden Bauteile erhalten gerenderte, in Weltmaßen gekachelte Materialoberflächen; Glaskugeln eine transparente PNG-Überlagerung. Sie bleiben echte dynamische Spielobjekte mit derselben Kollisionsgeometrie. Herkunft und vollständige Prompts stehen in den [Grafikassets](knuddelkatapult-assets.md).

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

## Erweiterung: sechs unterschiedliche Level

Die erste Levelauswahl umfasste:

| Level | Konstruktion | Rettungsziel | Würfe |
|---|---|---:|---:|
| Der Laternengarten | ursprüngliche Holz-/Glaskonstruktion mit Steinlast | 3 | 3 |
| Die Glasbrücke | durchgehender Holzbalken auf drei Glassäulen mit belastetem Oberbau | 3 | 3 |
| Die Doppelfestung | zwei getrennte Bauwerke mit jeweils zwei Ebenen | 4 | 3 |
| Hoch hinaus | breite dreistöckige Pyramide mit Glaskugel auf dem Dach | 4 | 3 |
| Der Steinbogen | schwere Steinpfeiler und zwei überbaute Ebenen | 4 | 4 |
| Die Kronenburg | drei gestaffelte Bauwerke mit fünf Glaskugeln | 5 | 4 |

Die Auswahl verwendet die tatsächliche Körpergeometrie und dieselbe Materialdarstellung wie das Spielfeld. Sie zeigt den aktiven Level, geschaffte Level und den jeweiligen bestätigten Bestwert. Nach einem Sieg führt die gemeinsame Brett-Ergebnisszene zum nächsten Level oder zur Wiederholung/Auswahl. Im letzten Level entfällt die Weiteraktion. Ein abgebrochener Auswahlvorgang erhält den vorherigen Pausenzustand; ein Levelwechsel beginnt mit frischen Körpern, Punkten und passendem Wurfbudget.

Alle sechs Konstruktionen bleiben nach dem Einschwingen über zehn simulierte Sekunden stabil. Für jeden Level führt eine tatsächlich simulierte Wurffolge innerhalb des Budgets zum Sieg. Diese Prüfungen sichern außerdem unterschiedliche Geometrie, gültige Körpergrenzen, Zielzahlen, vier mögliche Wurffarben und korrektes Zurücksetzen ab. Die vorherigen Physik-, Eingabe-, Glasbruch- und HOG-Verträge bleiben geprüft.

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

## Dauerhafter Spielstand und neue Materialdarstellung

Der persönliche Speicher verwendet ausschließlich `user.getPersistence().getObject/setObject` unter `hog:knuddelkatapult:progress:v1`. Ein versionierter, begrenzter Datensatz enthält den zuletzt gewählten Level, bestätigte Bestwerte und höchstens eine noch zu prüfende Wurffolge. Unbekannte Level, beschädigte Werte und ungültige Eingaben werden verworfen. Die Identität kommt aus dem angemeldeten Nutzer und der aktuellen HOG-Sitzung; eine Client-Nutzerkennung wird nicht übernommen. Andere Spiele, Statistiken, Ranglisten und Auszahlungen werden nicht beschrieben.

`KatapultProgressState` prüft und projiziert die Daten, `KatapultProgressStore` kapselt die persönliche Persistenz, `KatapultVerification` wertet die Wurffolge mit dem vorhandenen Physikkern in kleinen Arbeitsschritten aus und `KatapultProgressController` verbindet Speicherung und den bestehenden Sitzungsvertrag. Clientpunkte werden nicht als Bestwert akzeptiert. Winkel, Kraft, Simulationsschritt und Simulationszeit pro Wurf erlauben die erneute Prüfung einschließlich Ruhezeiten. Lange schlafende Abschnitte werden übersprungen; es werden keine Einzelbilder übertragen. Der bestätigte Ergebniswert wird auch in HUD und derselben zentralen Ergebnisszene angezeigt. Höhere frühere Bestwerte werden nicht gesenkt.

Jede Levelwahl wird gespeichert. Nach einem bestätigten Sieg wird der nächste Level vorgemerkt, sofern inzwischen kein anderer Level gewählt wurde. Beim Wiederöffnen beginnt der gewählte Level neu; ein halbfertiger Bauwerkzustand wird nicht rekonstruiert. Die freie Auswahl aller 24 Level bleibt erhalten. Angenommene, noch ungeprüfte Wurffolgen liegen bereits im persönlichen Speicher und können nach einem Serverneustart abgeschlossen werden. Wiederholungen derselben Anfrage verändern den Bestwert nicht doppelt. Fehlgeschlagene Speicherung bleibt sichtbar und bietet „Erneut speichern“; verspätete Bestätigungen werden verarbeitet.

Wiederverwendet werden `HogGamePopup`, `HogViewSessions`, `HogClientTransport` aus `channel-theme.js`, `HogSessionPublisher` und `HogBoardResult`. Es gab keinen vorhandenen allgemeinen HOG-Vertrag für eine persönliche Solo-Levelreise; der fachliche Fortschrittsvertrag bleibt deshalb im Spielpaket. Startdaten, Speicherobjekt und tatsächlich serialisierte Nachrichten bleiben unter den jeweiligen HOG-Grenzen.

Abgleich der Plattformverträge am 31. Oktober 2026: [User.getPersistence](https://developer.knuddels.de/docs/classes/User.html), [UserPersistence](https://developer.knuddels.de/docs/classes/UserPersistence.html), [Client](https://developer.knuddels.de/docs/classes/Client.html), [AppContentSession](https://developer.knuddels.de/docs/classes/AppContentSession.html), [Datenspeicherung](https://github.com/knuddelsgmbh/UserApps/wiki/Datenspeicherung), [Kommunikation](https://github.com/knuddelsgmbh/UserApps/wiki/Client-Server-Kommunikation) und [Best Practices](https://github.com/knuddelsgmbh/UserApps/wiki/Best-Practices).

Die neue Darstellung ersetzt die einfache Schleuderzeichnung und die gestreiften Materialverläufe. Der Hintergrund und alle Original-Knuddel bleiben unverändert. Gerenderte Holzmaserung, Schiefer, Mauerwerk und Glasflächen werden durch `katapult-materials.js` für Spielfeld und Levelvorschauen gemeinsam dargestellt. Gummibänder bleiben dynamisch und sind an den Lederwicklungen der proportional dargestellten Schleuder befestigt. Die Körpermaße, 24 Konstruktionen und Bruchregeln bleiben erhalten. Es gibt weiterhin keinen Canvas-/WebGL-Renderer. Das Desktoplayout berücksichtigt die zusätzliche Speicheranzeige; Hoverzustände bleiben kontrastreich.

## Materialtiefe, kräftiger Flug und vollständige Queransicht

Dieser Stand ersetzt die zuvor dokumentierte seitlich verschiebbare Handyansicht. Schmale Hochformatgeräte starten mit der gesamten Oberfläche um 90° gedreht. Schleuder und sämtliche Ziele sind gleichzeitig sichtbar; auch auf einem physisch quer gehaltenen Gerät passt das vollständige Level. Die optionale Drehtaste erlaubt eine Hochansicht mit weiterhin vollständig eingepasstem Spielfeld. Es gibt keine parallele Nahansicht, nachführende Kamera oder seitliche Zielnavigation mehr. Welt und Figuren behalten ihr Seitenverhältnis. Die Greiffläche bleibt mindestens 44 Bildschirmpixel groß. Regeln und Levelauswahl verwenden den vorhandenen `data-game-dialog-host` innerhalb der gedrehten Oberfläche.

`HogLandscapeView` ist ein neuer konfigurierbarer HOG-Vertrag unter `app/` und `styles/`: Er hält Ansichtsmaße, Drehpräferenz und die passende Zeigerumrechnung zusammen. Die vorhandene Poolansicht ist an deren DOM und Tischgeometrie gebunden und wurde nicht verändert. `katapult-view.js` konfiguriert den allgemeinen Vertrag für dieses Spiel. Das Paketmanifest ist die einzige Quelle seiner Abhängigkeiten. Ein Ansichtswechsel bricht eine noch gehaltene Zielgeste ab und verändert keinen laufenden Wurf.

Die Rückschnellphase dauert nun 65 Millisekunden. Die Flugsimulation wird mit 1,6-facher Wiedergabegeschwindigkeit dargestellt, weiterhin ausschließlich in unveränderten Schritten von 1/180 Sekunde. Flugkurve, Impulsübertragung, Punktvorschau und serverseitige Wurfprüfung verwenden denselben Physikkern. Eine kurze native SVG-Spur folgt den tatsächlich gerenderten Knuddelpositionen; kleine Trefferreaktionen und Materialstaub verstärken den Aufprall. Reduzierte Bewegung wird berücksichtigt. Die Originalfiguren werden ausschließlich proportional skaliert und im Flug leicht geneigt.

Holz, Stein und Glas erhalten eigens gerenderte Materialkanten mit Stirnholz, gebrochenen Steinfacetten und dicken transparenten Glaslichtkanten. Die Ränder werden unabhängig von den gekachelten Vorderflächen in festen Weltmaßen projiziert. Damit werden lange Balken nicht als ganzes Rasterbild verzerrt. Die vorherigen CSS-Innenverläufe entfallen. Grafiken, Herkunft und Gestaltungsaufträge stehen in [knuddelkatapult-assets.md](knuddelkatapult-assets.md).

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
