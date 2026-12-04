# HOG-Spielkatalog

Der HOG-Name ist der sichtbare Spieltitel. Er kann ein eigener Knuddelsname, der unveränderte Originalname oder ein etablierter Titelalias sein. Der Backlog ist nach geschätztem Implementierungsumfang von klein nach groß geordnet. Innerhalb einer Umfangsstufe beginnt die Reihenfolge mit Spielen, die bestehende Assets oder gemeinsame Technik besonders gut wiederverwenden; danach folgen eigenständige Brettspiele und schließlich content- oder regelintensive Pakete. Dabei zählen Regeln, Clientdarstellung, Serverautorität, Gegnerlogik und die vorhandene gemeinsame Technik. Bei Billardvarianten wird die bestehende technische Basis berücksichtigt. Spiele mit noch ungeklärten Erwartungen an eine interaktive, glaubwürdige Physik stehen bewusst erst nach dem übrigen Backlog.

Neue Mehrspieler-Spiele werden mindestens für Partien gegen Computer geplant. Soweit die Regeln keine feste abweichende Spielerzahl verlangen, sollen ein bis vier menschliche Spielende antreten können; freie Plätze füllen Computergegner. Ein eigenständiger Solo-Modus ist zusätzlich möglich, aber nicht Voraussetzung.

## Umsetzungs-Prompts für geplante Spiele

Die vollständigen Prompttexte, stabilen Spiel-IDs, Arbeitsnummern und Bearbeitungsstände stehen in der zentralen [game-prompts.json](../tools/game-prompts/game-prompts.json). Die [Startanleitung](../tools/game-prompts/00_START_HIER.md) erklärt die Auswahl. Maßgeblich ist deren Arbeitsreihenfolge; die Umfangsstufen dieser Katalogübersicht dienen der fachlichen Orientierung.

Die JSON führt 72 offene Spiele mit vollständigem Prompt, acht Spiele ohne Prompt und fünf integrierte Spiele als Historie. Knuddelwolf beginnt mit Arbeitsnummer 1, Knuddelreich endet bei 72. Die ursprüngliche Nummer bleibt als `ursprungsnummer` erhalten. In der JSON nach der verlinkten Arbeitsnummer oder dem Spielnamen suchen. Einen Abschluss samt Belegen direkt dort nachführen und abgeschlossene Einträge erhalten; keine entfernten Markdown-Prompts oder alte CSV-Arbeitsliste weiterpflegen.

Oware, Kamisado, Surakarta, Alquerque, GIPF, Knuddelbuchstaben, Mikado und Kacheln haben noch keinen Prompt. Mikado bleibt zurückgestellt; bei Kacheln sind Regeln und Spielablauf offen. Die Zusammenführung der Prompttexte belegt keine heutige Geräte- oder Live-Abnahme. Der Katalogbestand vom 3. November 2026 ist eine historische Grundlage; tatsächliche Freigaben bleiben gesondert zu prüfen.

Spielregeln und individuelle Regieblöcke bleiben in den bestehenden Aufträgen erhalten. Geltende Projektregeln und der gemeinsame News-/Newsletter-Vertrag gelten bei einer später ausdrücklich beauftragten Umsetzung zusätzlich. Diese Dokumentationskorrektur beginnt kein neues Spiel.

## Verbindliche Grundlagen für jedes Katalogspiel

Vor der Konzeption oder Implementierung eines Katalogspiels gelten die Projektregeln des Repositories: [AGENTS.md](../../../AGENTS.md) im Repository-Stamm verweist auf die Regeldatei [agent-rules.json](../../../agent-rules.json) mit den Bereichsregeln für `project/hall-of-games`. Die Projektregeln definieren die verbindlichen Grundlagen für Architektur, Knuddels-Plattformzugriffe, Build, Tests, Spieloberfläche und die visuelle Abnahme; dieser Katalog ergänzt diese Regeln, ersetzt sie aber nicht.

Jedes Katalogspiel erhält mit seiner ersten Implementierung ein eigenes, spielbezogenes Nicklisten-Icon als 64×64-PNG unter `src/client/assets/nicklist/<spiel-id>.png`. Das Icon zeigt das konkrete Spiel und wird für Wartelobby und laufende Partie verwendet; generische Ersatzsymbole sind nicht zulässig. Gleiches gilt für ein eigenes Katalogmotiv. Diese Vorgabe gilt für alle verfügbaren, ausgeblendeten und geplanten Katalogspiele.

## Wiederverwendbare Assetbasis

Die folgenden Bestände sind die verbindliche, gemeinsame Assetbasis. Sie werden direkt aus `src/client/assets/` in `dist/www/assets/` übernommen. Neue Spiele verwenden passende vorhandene Originale oder klar benannte Ableitungen; Vorlagen werden nie überschrieben.

| Bereich | Familie und Beispiele | Verwendungszweck |
|---|---|---|
| Knuddel-Figuren | `figures/full/knuddel-{blue,green,orange,pink,purple,red,turquoise,yellow}.png` sowie jeweils `...-king.png` | Allgemeine Spielfiguren und beförderte Spielsteine für Brettspiele. |
| Klassische 3D-Würfel | `dice/hog-classic-3d/` | Vorhandene sechsseitige HOG-Würfel; Darstellungsvertrag des jeweiligen Würfelspiels beachten. |
| Spielerfarbene Würfel | `dice/player/` | Für sichtbare Brettwürfe ausschließlich die gemeinsame `HogDiceArena` mit Spielerfarben verwenden. |
| Französisches Blatt | `cards/french/` sowie `cards/backs/card-back-hall-of-games.png` | Gemeinsame Grundlage für französische Kartenspiele; Details in [FRANZOESISCHES-BLATT.md](FRANZOESISCHES-BLATT.md). |
| Knuno-Blatt | `cards/knuno/` | Ausschließlich für Knuno-Regeln und -Darstellung. |
| Gemeinsame Spielbretter | `boards/`, darunter `navy-gold-chessboard-v1.png` und vorhandene Leiterspiel-Vorlagen | Nur passende Vorlagen einsetzen; aktive Spielbretter zusätzlich im jeweiligen Spielpaket prüfen. Alte Versionsbereiche sind keine Dateiliste. |
| Schach-2D | `chess/board/`, `chess/pieces/` | Vorhandene Schachbretter, Figuren und Schatten. |
| Schach-3D | `chess3d/` | Gekapselte Schach-3D-Modelle und Layoutdaten; nur im Schachpaket verwenden. |
| Gemeinsame HOG-Elemente | `brand/`, `icons/` und `scorecards/knuffeln-scorecard-printed-v1.png` | Markenrahmen, allgemeine UI-Icons und der Knuffeln-Wertungsblock. |

Neue spielbezogene Katalogmotive liegen unter `game-art/`, Nicklisten-Icons unter `nicklist/`. Sie bleiben dem jeweiligen Spiel zugeordnet und sind keine allgemeinen Ersatzgrafiken.

**Registrierter Katalogstand (03.11.2026):** 29 Katalogpakete und 32 Client-Spielpakete, einschließlich Knuddelkatapult, Knuddelmeister, Knuddelnetz und Domino. Billard bündelt 8-Ball, 9-Ball, Snooker und Speedball; drei zusätzliche Pool-Pakete erklären den Unterschied. Knuddelturm hat im aktuellen Deskriptor `hidden: false`. MCM-Sperren werden getrennt zur Laufzeit gespeichert; daraus folgt keine bestätigte Live- oder Qualitätsfreigabe aller Spiele. Maßgebliche Bestandsquellen sind [game-packages.js](../contracts/game-packages.js) und [HogAvailableGames.js](../src/backend/core/HogAvailableGames.js).

**Portfolioziel:** Hall of Games wird auf mehr als 100 eigenständige Spiele oder vollständige Spielvarianten ausgebaut. Der aktuelle Plan umfasst 32 registrierte und 80 geplante Spiele beziehungsweise Spielvarianten. Kleine Regelmodi wie „Sperre“ oder „Englische Dame“ zählen ausdrücklich nicht zu diesem Ziel; sie bleiben Spielmodi ihres Hauptspiels. Wird ein geplanter Titel veröffentlicht, wird der Backlog um mindestens einen noch fehlenden eigenständigen Klassiker oder eine vollständige Spielvariante ergänzt, damit mindestens 100 Spiele und mindestens 40 noch ausstehende Katalogspiele erhalten bleiben.

**Kategorien:** Die Kategorie beschreibt die Spielart, nicht jedes verwendete Material. Ein Spiel mit Würfel und Spielbrett ist deshalb ein **Brettspiel**, wenn Brett, Figuren und Zugweg den Kern bilden (etwa Leiterspiel, Gänsespiel oder Mensch ärgere dich nicht). **Würfelspiel** bezeichnet eigenständige Würfel- und Wertungsspiele ohne charakteristisches Spielbrett; analoge Regeln gelten für Karten-, Lege-, Denk-, Wort-, Wissens- und Geschicklichkeitsspiele.

## Registriert – 29 Katalogspiele / 32 Spielpakete

| Kategorie | Bereich | Originalname | HOG-Name | Beschreibung | Status |
|---|---|---|---|---|
| Brettspiel | Mehrspieler | Vier gewinnt | 4 Knuddel | Vier Knuddel waagerecht, senkrecht oder diagonal verbinden. | registriert |
| Brettspiel | Einzelspiel | Reversi | Knuddelversi | Eigene Knuddel-Farbe wählen, gegnerische Reihen einschließen und gegen den Computer das Brett erobern. | registriert |
| Kartenspiel | Mehrspieler oder Computer | Memory | Knuddelpärchen | Verdeckte Karten aufdecken, passende Paare sammeln und gegen andere Spielende oder den Computer gewinnen. | registriert |
| Denkspiel | Mehrspieler oder Computer | Mastermind | Knuddelcode | Eine geheime Knuddelreihe mit Hinweisen zu Farbe und Position entschlüsseln. | registriert |
| Brettspiel | Mehrspieler oder Computer | Halma | Knuddel-Halma | Eigene Knuddel über das Sternbrett in die gegenüberliegende Ecke ziehen und springen. | registriert |
| Denkspiel | Einzelspiel oder Duell | Minesweeper | Knuddelminen | Sichere Felder aufdecken, Knuddel als Marker setzen und im Duell mehr Felder als der Gegner räumen. | registriert |
| Geschicklichkeitsspiel | Einzelspiel | Katapultspiel | Knuddelkatapult | In 24 Leveln alle Knuddel mit gezielten Würfen und Kettenreaktionen befreien; Fortschritt und Bestwerte werden pro Konto gespeichert. | registriert; Geräteabnahme offen |
| Brettspiel | 1 gegen 1 oder Computer | Taktisches Zugkartenspiel | Knuddelmeister | Meister und Schüler mit wechselnden Karten bewegen; gegnerischen Meister schlagen oder seinen Tempel erreichen. | registriert; Geräteabnahme offen |
| Geschicklichkeitsspiel | Mehrspieler, Computer oder Einzelspiel | 8-Ball, 9-Ball, Snooker, Speedball | Billard | Vier Billardvarianten über eine gemeinsame Katalogkachel und Lobby auswählen. | registriert |
| Brettspiel | Mehrspieler oder Computer | Käsekästchen | Knuddelkästchen | Linien zwischen Punkten ziehen, Kästchen schließen und sammeln. | registriert |
| Brettspiel | Mehrspieler oder Computer | Mühle | Knuddelmühle | Mühlen schließen, gegnerische Knuddel vom Brett nehmen und mit drei Knuddeln springen. | registriert |
| Würfelspiel | Mehrspieler | Kniffel / Yahtzee | Knuffeln | Mit 2–4 Spielern oder gegen den Computer Würfelkombinationen sammeln. | registriert |
| Würfelspiel | Mehrspieler oder Computer | Zehntausend | Knuddelzehn | Punktewürfel sichern, den Risikotopf klug spielen und zuerst 10.000 Punkte erreichen. | registriert |
| Würfelspiel | Mehrspieler oder Computer | Würfelpoker | Knuddelpoker | Starke Pokerhände sichern und sieben Würfelrunden gewinnen. | registriert |
| Kartenspiel | Mehrspieler oder Computer | UNO | Knuno | Passende Knuddelkarten ablegen, Strafkarten kontern und rechtzeitig Knuddel rufen. | registriert |
| Kartenspiel | Mehrspieler oder Computer | Mau-Mau | Mau-Mau | Passende Karten ablegen, Mau rufen und die eigene Hand zuerst leeren. | registriert |
| Kartenspiel | Mehrspieler oder Computer | Schwimmen | Knack | Mit drei Karten die beste Farbe sammeln, klopfen und mit Knuddel-Leben überleben. | registriert |
| Brettspiel | Mehrspieler oder Computer | Mensch ärgere dich nicht | Knuddel ärgere dich nicht | Eigene Knuddel würfeln, gegnerische zurücksetzen und alle vier ins Ziel bringen. | registriert |
| Brettspiel | Mehrspieler oder Computer | Dame | Knuddel-Dame | Diagonal ziehen, gegnerische Steine verpflichtend schlagen und zur Dame befördern. | registriert |
| Würfelspiel | Mehrspieler oder Computer | Qwixx-artiges Würfelspiel | Knuddelkreuz | Würfelwürfe auf dem eigenen Wertungsblatt klug einsetzen und Reihen schließen. | registriert |
| Brettspiel | Mehrspieler oder Computer | Leiterspiel | Knuddelleiter | Über Leitern zum Ziel klettern und gefährliche Rückschritte vermeiden. | registriert |
| Brettspiel | Mehrspieler oder Computer | Gänsespiel | Knuddelgans | Mit zwei Würfeln über Gänsefelder ziehen und die besonderen Orte meistern. | registriert |
| Brettspiel | Mehrspieler oder Computer | Pferderennen | Knuddelrennen | Im Bahn-Draft eine Würfelsumme sichern und den eigenen Knuddel mit passenden Würfen zuerst durchs Ziel führen. | registriert |
| Brettspiel | Mehrspieler oder Computer | Pfad-Legespiel | Knuddelpfade | Drehe Wegkacheln, folge dem entstehenden Pfad und bleibe länger als die anderen Knuddel auf dem Brett. | registriert |
| Brettspiel | 1 gegen 1 oder Computer | Quarto-artiges Merkmalspiel | Knuddelmerkmale | Gib deinem Gegner eine Figur vor, setze seine Wahl und bilde eine Reihe mit gemeinsamen Merkmalen. | registriert |
| Brettspiel | Mehrspieler oder Computer | Schach | Schach | Setze den gegnerischen König mit allen offiziellen Sonderregeln schachmatt. | registriert |
| Geschicklichkeitsspiel | Mehrspieler oder Computer | Turmbau | Knuddelturm | Klötze herausziehen und den Turm stabil halten. | registriert; Abnahme getrennt |
| Brettspiel | Einzelspiel, Duell oder Computer | Netzwerk-Legespiel | Knuddelnetz | Plane in sieben Runden mit gemeinsamen Streckenwürfeln ein eigenes Straßen- und Schienennetz. | registriert; Geräteabnahme offen |
| Legespiel | Ein Mensch gegen 1–3 Computer | Domino | Domino | Doppel-Sechser-Steine passend an beide Enden anlegen; einmal ziehen und bei Bedarf passen. | registriert; Geräteabnahme offen |

## Geplant – nach Implementierungsumfang

| Umfang | Kategorie | Bereich | Originalname | HOG-Name | Prompt / Hinweis | Status |
|---|---|---|---|---|---|
| Mittel | Brettspiel | 1 gegen 1 oder Computer | Oware | Oware | Prompt folgt | geplant |
| Mittel | Brettspiel | 1 gegen 1 oder Computer | Kamisado | Kamisado | Prompt folgt | geplant |
| Mittel | Brettspiel | 1 gegen 1 oder Computer | Surakarta | Surakarta | Prompt folgt | geplant |
| Mittel | Brettspiel | 1 gegen 1 oder Computer | Alquerque | Alquerque | Prompt folgt | geplant |
| Mittel | Brettspiel | Mehrspieler oder Computer | Wolf und Schafe | Knuddelwolf | [Auftrag 1](../tools/game-prompts/game-prompts.json) | geplant |
| Mittel | Brettspiel | Mehrspieler oder Computer | Hasami Shogi | Hasami Shogi | [Auftrag 2](../tools/game-prompts/game-prompts.json) | geplant |
| Mittel | Brettspiel | Mehrspieler oder Computer | Frösche und Kröten | Knuddelsprung | [Auftrag 3](../tools/game-prompts/game-prompts.json) | geplant |
| Mittel | Brettspiel | Mehrspieler oder Computer | Can't Stop-artiges Würfelspiel | Knuddelgipfel | [Auftrag 4](../tools/game-prompts/game-prompts.json) | geplant |
| Mittel | Brettspiel | Mehrspieler oder Computer | Go | Go | [Auftrag 5](../tools/game-prompts/game-prompts.json) | geplant |
| Mittel | Brettspiel | Mehrspieler oder Computer | Xiangqi | Xiangqi | [Auftrag 6](../tools/game-prompts/game-prompts.json) | geplant |
| Mittel | Brettspiel | Mehrspieler oder Computer | Shogi | Shogi | [Auftrag 7](../tools/game-prompts/game-prompts.json) | geplant |
| Mittel | Brettspiel | Mehrspieler oder Computer | Hnefatafl | Hnefatafl | [Auftrag 8](../tools/game-prompts/game-prompts.json) | geplant |
| Mittel | Brettspiel | Mehrspieler oder Computer | Kalaha | Kalaha | [Auftrag 9](../tools/game-prompts/game-prompts.json) | geplant |
| Mittel | Brettspiel | Mehrspieler oder Computer | Abalone | Abalone | [Auftrag 10](../tools/game-prompts/game-prompts.json) | geplant |
| Mittel | Brettspiel | Mehrspieler oder Computer | Hive | Hive | [Auftrag 11](../tools/game-prompts/game-prompts.json) | geplant |
| Mittel | Brettspiel | Mehrspieler oder Computer | Quoridor | Quoridor | [Auftrag 12](../tools/game-prompts/game-prompts.json) | geplant |
| Mittel | Brettspiel | Mehrspieler oder Computer | Santorini | Santorini | [Auftrag 13](../tools/game-prompts/game-prompts.json) | geplant |
| Mittel | Brettspiel | Mehrspieler oder Computer | Fanorona | Fanorona | [Auftrag 14](../tools/game-prompts/game-prompts.json) | geplant |
| Mittel | Brettspiel | Mehrspieler oder Computer | Gomoku | Gomoku | [Auftrag 15](../tools/game-prompts/game-prompts.json) | geplant |
| Mittel | Brettspiel | Mehrspieler oder Computer | Tablut | Tablut | [Auftrag 16](../tools/game-prompts/game-prompts.json) | geplant |
| Mittel | Brettspiel | Mehrspieler oder Computer | Hex | Hex | [Auftrag 17](../tools/game-prompts/game-prompts.json) | geplant |
| Mittel | Brettspiel | Mehrspieler oder Computer | Lines of Action | Lines of Action | [Auftrag 18](../tools/game-prompts/game-prompts.json) | geplant |
| Mittel | Brettspiel | Mehrspieler oder Computer | Breakthrough | Breakthrough | [Auftrag 19](../tools/game-prompts/game-prompts.json) | geplant |
| Mittel | Brettspiel | Mehrspieler oder Computer | Konane | Konane | [Auftrag 20](../tools/game-prompts/game-prompts.json) | geplant |
| Groß | Legespiel | Mehrspieler oder Computer | Mosaik-Legespiel | Knuddelmosaik | [Auftrag 37](../tools/game-prompts/game-prompts.json) | geplant |
| Groß | Legespiel | Mehrspieler oder Computer | Flicken-Legespiel | Knuddelflicken | [Auftrag 38](../tools/game-prompts/game-prompts.json) | geplant |
| Groß | Denkspiel | Einzelspiel oder Duell | Tangram | Tangram | [Auftrag 39](../tools/game-prompts/game-prompts.json) | geplant |
| Groß | Denkspiel | Einzelspiel oder Duell | Pentomino | Pentomino | [Auftrag 40](../tools/game-prompts/game-prompts.json) | geplant |
| Mittel | Kartenspiel | Mehrspieler oder Computer | Set | Set | [Auftrag 21](../tools/game-prompts/game-prompts.json) | geplant |
| Mittel | Denkspiel | Einzelspiel | Schiebepuzzle | Knuddelstau | [Auftrag 22](../tools/game-prompts/game-prompts.json) | geplant |
| Mittel | Denkspiel | Einzelspiel | Stecksolitär | Knuddelstecker | [Auftrag 23](../tools/game-prompts/game-prompts.json) | geplant |
| Mittel | Zahlenspiel | Mehrspieler oder Computer | Bingo | Bingo | [Auftrag 24](../tools/game-prompts/game-prompts.json) | geplant |
| Mittel | Zahlenspiel | Mehrspieler oder Computer | Lotto | Lotto | [Auftrag 25](../tools/game-prompts/game-prompts.json) | geplant |
| Mittel | Wortspiel | Mehrspieler oder Computer | Kreuzwortduell | Knuddelkreuzwort | [Auftrag 26](../tools/game-prompts/game-prompts.json) | geplant |
| Mittel | Wortspiel | Mehrspieler oder Computer | Anagrammduell | Knuddelanagramm | [Auftrag 27](../tools/game-prompts/game-prompts.json) | geplant |
| Mittel | Wortspiel | Mehrspieler oder Computer | Boggle | Knuddelbuchstaben | Prompt fehlt | geplant |
| Mittel | Ratespiel | Mehrspieler oder Computer | Zwanzig Fragen | Knuddelzwanzig | [Auftrag 28](../tools/game-prompts/game-prompts.json) | geplant |
| Mittel | Partyspiel | Mehrspieler | Malspiel | Knuddelmaler | [Auftrag 29](../tools/game-prompts/game-prompts.json) | geplant |
| Mittel | Würfelspiel | Mehrspieler oder Computer | Teure Sieben | Teure Sieben | [Auftrag 30](../tools/game-prompts/game-prompts.json) | geplant |
| Mittel | Würfelspiel | Mehrspieler oder Computer | Craps | Craps | [Auftrag 31](../tools/game-prompts/game-prompts.json) | geplant |
| Mittel | Würfelspiel | Mehrspieler oder Computer | Chicago | Chicago | [Auftrag 32](../tools/game-prompts/game-prompts.json) | geplant |
| Mittel | Würfelspiel | Mehrspieler oder Computer | Tausend | Tausend | [Auftrag 33](../tools/game-prompts/game-prompts.json) | geplant |
| Mittel | Würfelspiel | Mehrspieler oder Computer | Verflixte 66 | Verflixte 66 | [Auftrag 34](../tools/game-prompts/game-prompts.json) | geplant |
| Mittel | Würfelspiel | Mehrspieler oder Computer | Va banque | Va banque | [Auftrag 35](../tools/game-prompts/game-prompts.json) | geplant |
| Mittel | Kartenspiel | Mehrspieler | Quartett | Knuddelquartett | [Auftrag 36](../tools/game-prompts/game-prompts.json) | geplant |
| Groß | Brettspiel | 1 gegen 1 oder Computer | GIPF | GIPF | Prompt folgt; eigenständiges Reihen- und Reservenspiel | geplant |
| Groß | Kartenspiel | Mehrspieler | Doppelkopf | Doppelkopf | [Auftrag 41](../tools/game-prompts/game-prompts.json) | geplant |
| Sehr groß | Kartenspiel | Mehrspieler | Bridge | Bridge | [Auftrag 69](../tools/game-prompts/game-prompts.json) | geplant |
| Groß | Kartenspiel | Einzelspiel | Solitär | Solitär | [Auftrag 42](../tools/game-prompts/game-prompts.json) | geplant |
| Groß | Kartenspiel | Mehrspieler oder Computer | Hearts / Schwarze Dame | Schwarze Dame | [Auftrag 43](../tools/game-prompts/game-prompts.json) | geplant |
| Groß | Kartenspiel | Mehrspieler oder Computer | Canasta | Canasta | [Auftrag 44](../tools/game-prompts/game-prompts.json) | geplant |
| Groß | Kartenspiel | Mehrspieler oder Computer | Préférence | Préférence | [Auftrag 45](../tools/game-prompts/game-prompts.json) | geplant |
| Groß | Kartenspiel | Mehrspieler oder Computer | Spitz, pass auf! | Spitz, pass auf! | [Auftrag 46](../tools/game-prompts/game-prompts.json) | geplant |
| Groß | Kartenspiel | Mehrspieler oder Computer | Schnipp, Schnapp, Schnurr | Schnipp, Schnapp, Schnurr | [Auftrag 47](../tools/game-prompts/game-prompts.json) | geplant |
| Groß | Kartenspiel | Mehrspieler oder Computer | Herzeln | Herzeln | [Auftrag 48](../tools/game-prompts/game-prompts.json) | geplant |
| Groß | Kartenspiel | Mehrspieler oder Computer | Brandeln | Brandeln | [Auftrag 49](../tools/game-prompts/game-prompts.json) | geplant |
| Groß | Kartenspiel | Mehrspieler oder Computer | Elfern | Elfern | [Auftrag 50](../tools/game-prompts/game-prompts.json) | geplant |
| Groß | Kartenspiel | Mehrspieler oder Computer | Fünf dazu! | Fünf dazu! | [Auftrag 51](../tools/game-prompts/game-prompts.json) | geplant |
| Groß | Kartenspiel | Mehrspieler oder Computer | Hund | Hund | [Auftrag 52](../tools/game-prompts/game-prompts.json) | geplant |
| Groß | Kartenspiel | Mehrspieler oder Computer | Ecarté | Ecarté | [Auftrag 53](../tools/game-prompts/game-prompts.json) | geplant |
| Groß | Kartenspiel | Mehrspieler oder Computer | Schlafmütze | Schlafmütze | [Auftrag 54](../tools/game-prompts/game-prompts.json) | geplant |
| Groß | Kartenspiel | Mehrspieler oder Computer | Mogeln | Mogeln | [Auftrag 55](../tools/game-prompts/game-prompts.json) | geplant |
| Groß | Kartenspiel | Mehrspieler oder Computer | Der letzte Stich gewinnt | Der letzte Stich gewinnt | [Auftrag 56](../tools/game-prompts/game-prompts.json) | geplant |
| Groß | Kartenspiel | Mehrspieler oder Computer | Farbe oder Wert | Farbe oder Wert | [Auftrag 57](../tools/game-prompts/game-prompts.json) | geplant |
| Groß | Legespiel | Mehrspieler oder Computer | Qwirkle-artiges Legespiel | Knuddelmuster | [Auftrag 58](../tools/game-prompts/game-prompts.json) | geplant |
| Groß | Legespiel | Mehrspieler oder Computer | Rummikub-artiges Zahlenspiel | Knuddelsteine | [Auftrag 59](../tools/game-prompts/game-prompts.json) | geplant |
| Groß | Legespiel | Mehrspieler oder Computer | Blokus-artiges Flächenspiel | Knuddelblöcke | [Auftrag 60](../tools/game-prompts/game-prompts.json) | geplant |
| Groß | Brettspiel | Mehrspieler oder Computer | Routenbau-Spiel | Knuddelrouten | [Auftrag 61](../tools/game-prompts/game-prompts.json) | geplant |
| Groß | Brettspiel | Einzelspiel | Schiffe versenken | Knuddelflotte | [Auftrag 62](../tools/game-prompts/game-prompts.json) | geplant |
| Groß | Brettspiel | Einzelspiel | Backgammon | Backgammon | [Auftrag 63](../tools/game-prompts/game-prompts.json) | geplant |
| Groß | Legespiel | Mehrspieler oder Computer | Mahjong | Knuddeljong | [Auftrag 64](../tools/game-prompts/game-prompts.json) | geplant |
| Groß | Wortspiel | Mehrspieler oder Computer | Wortgitter | Knuddelwort | [Auftrag 65](../tools/game-prompts/game-prompts.json) | geplant |
| Groß | Wissensspiel | Mehrspieler oder Computer | Quizspiel | Knuddelquiz | [Auftrag 66](../tools/game-prompts/game-prompts.json) | geplant |
| Groß | Wortspiel | Mehrspieler | Stadt, Land, Fluss | Stadt–Land–Knuddel | [Auftrag 67](../tools/game-prompts/game-prompts.json) | geplant |
| Groß | Kartenspiel | Mehrspieler oder Computer | Sechsundsechzig | Knuddel-66 | [Auftrag 68](../tools/game-prompts/game-prompts.json) | geplant |
| Sehr groß | Kartenspiel | Einzelspiel | Rommé | Rommé | [Auftrag 70](../tools/game-prompts/game-prompts.json) | geplant |
| Sehr groß | Kartenspiel | Mehrspieler oder Computer | Skat | Knuddelskat | [Auftrag 71](../tools/game-prompts/game-prompts.json) | geplant |
| Sehr groß | Legespiel | Mehrspieler oder Computer | Kingdomino-artiger Landschaftsbau | Knuddelreich | [Auftrag 72](../tools/game-prompts/game-prompts.json) | geplant |

## Zurückgestellt – physisches Interaktionsmodell noch zu klären

Mikado wird erst nach dem übrigen Backlog angegangen. Vor einer Umsetzung muss geklärt sein, welches physische Verhalten die Spielenden erwarten, wie es nachvollziehbar und fair steuerbar bleibt und ob es ohne nur vorgetäuschte Ergebnisse in der HOG-Oberfläche umsetzbar ist. Bis dahin erhält es keinen Implementierungsvorrang.

| Kategorie | Bereich | Originalname | HOG-Name | Grund | Status |
|---|---|---|---|---|---|
| Geschicklichkeitsspiel | Mehrspieler oder Computer | Mikado | Mikado | Das Aufnehmen eines Stäbchens ohne Bewegung des Stapels verlangt ein glaubwürdiges, interaktives Kollisions- und Reaktionsmodell. | geplant, zurückgestellt |

## Geplant – Umfang noch offen

| Kategorie | Bereich | Originalname | HOG-Name | Grund | Status |
|---|---|---|---|---|
| Offen | Einzelspiel | Kacheln | Kacheln | Der konkrete Spielablauf und damit Regeln, Ziel und Interaktionen sind noch festzulegen. | geplant |

**Billard** ist ein gemeinsamer Katalogeintrag für 8-Ball, 9-Ball, Speedball und Snooker. Die Variante wird erst in der Billard-Lobby gewählt. Tisch, Queue, Kugeln, Echtzeitübertragung und Physik sind gemeinsam; Regeln, Kugelsätze und Siegbedingungen bleiben je Variante getrennt.

Surakarta wurde nach der Umsetzung von Knuddelmeister als eigenständiger Klassiker ergänzt. Referenz für den späteren Prompt: [Hersteller-Regelblatt](https://nestorgames.com/rulebooks/SURAKARTA_EN.pdf).

Alquerque wurde nach der Umsetzung von Knuddelnetz als eigenständiger Klassiker ergänzt. Referenz für den späteren Regelabgleich: [NRICH – University of Cambridge](https://nrich.maths.org/games/alquerque).

GIPF wurde nach der Umsetzung von Domino als eigenständiger Klassiker ergänzt. Referenz für den späteren Prompt: [vollständige offizielle GIPF-Regeln](https://www.gipf.com/gipf/rules/complete_rules.html).

## Varianten innerhalb bestehender Spiele

Die 150er-Sammlung enthält viele Regelvarianten. Nur Varianten eines bereits vorhandenen Hauptspiels werden nach einer eigenen fachlichen Umsetzung als auswählbare Modi ergänzt. Eigenständige Spiele erhalten eine eigene Katalogkachel – auch wenn sie Karten, Würfel oder einen ähnlichen Spielplan verwenden.

| Hauptspiel | Vorgemerkte Varianten |
|---|---|
| Knuddel ärgere dich nicht | Einigkeit macht stark, Sperre, Kette, Springen, Buntes Ärgern, Wer den Cent nicht ehrt, Schneller Pasch |
| Dame | Acht Ritter, Draught, Englische, Polnische, Türkische, Italienische, Schlag-, Eck-, Halma-, Schach-Halma-, Go-, Pyramiden- und Räuberdame sowie Mauern und Kesselschlacht |
| Knuddelmühle | Ceylonesisches Mühlespiel |

## Spielmodi bestehender und geplanter Katalogspiele

Diese Modi gehören zum jeweiligen Spiel und erzeugen keine zusätzliche Katalogkachel. Sie werden bei der jeweiligen Umsetzung als auswählbare Regeln, Spielplan- oder Spielerzahl-Optionen konkretisiert. Wo die Sammlung keine Regelvariante vorsieht, ist zunächst die klassische Ausführung vorgesehen.

| Hauptspiel | Vorgemerkte Modi oder Optionen |
|---|---|
| Knuddelleiter | Klassisches Leiterspiel |
| Knuddelgans | Klassisches Gänsespiel |
| Knuddelrennen | Klassisches Pferderennen |
| Knuddelwolf | Menschliche Spielseite: Wolf oder Schafe; Gegenpartei durch Computer besetzbar |
| Hasami Shogi | Klassisches Hasami Shogi |
| Knuddelsprung | Klassische Frösche-und-Kröten-Aufstellung |
| Knuddelpoker | Klassisches Würfelpoker |
| Knuddelzehn | Klassisches Zehntausend |
| Knuddelquartett | Klassisches Quartett |
| Knuddel-66 | Sechsundsechzig zu zweit; Sechsundsechzig zu dritt |
| Knuddelskat | Klassisches Skat für drei Spielende |

Für die geplanten Kartenspiele liegt das gemeinsame französische Knuddel-Blatt
bereits als reine Assetgrundlage vor. Es aktiviert keinen Katalogeintrag und
wird erst beim Start eines jeweiligen Kartenspiels bedarfsgerecht geladen;
Details stehen in [FRANZOESISCHES-BLATT.md](FRANZOESISCHES-BLATT.md).

## Katalogbild-Konzept

Jedes Katalogbild zeigt die Knuddel als Teil der eigentlichen Spielsituation, nie nur als Dekoration. Die Bilddatei wird erst angelegt, wenn das zugehörige Spielpaket in den Katalog aufgenommen wird; dann liefert dessen Descriptor den Pfad über das Feld `image`.

| Spiel | Rolle der Knuddel im Bild |
|---|---|
| Billard / 8-Ball | Zwei Knuddel stehen als Spielende an den Tischseiten. |
| 4-Knuddel-Gewinnt | Vier Knuddel bilden als eingesetzte Chips die Gewinn-Diagonale. |
| Knuddelpärchen | Zwei Knuddel sind das aufgedeckte, passende Kartenpaar. |
| Knuddelkästchen | Zwei Knuddel schließen mit Linien ein Kästchen ab. |
| Knuddelcode | Die farbigen Knuddel sind die Geheim- und Rate-Pins auf dem Mastermind-Brett. |
| Kacheln | Ein Knuddel räumt ein passendes Kachelpaar vom Feld. |
| Solitär / Rommé / Knack | Knuddel übernehmen auf den Bildkarten die Rollen von König, Dame und Bube und bilden Folgen, Sätze oder eine 31er-Hand. |
| Dame / Reversi | Die Knuddel übernehmen die Rolle der Spielsteine. |
| Knuddelmühle | Drei Knuddel stehen als geschlossene Mühle in einer Reihe; die Kartenansicht verwendet das vorhandene Bild. |
| 9-Ball / Snooker | Knuddel spielen die jeweils korrekte Zielkugel an. |
| Speedball | Ein Knuddel spielt den Stoß gegen eine laufende Uhr. |
| Knuddelflotte | Ein Knuddel steuert ein Schiff auf dem Raster, ein zweiter sucht die Flotte. |
| Knuffeln | Knuddel würfeln um eine klar sichtbare Kombination. |
| Domino | Knuddel setzen den passenden Stein an eine offene Seite. |
| Backgammon | Knuddel ziehen Steine entlang der Dreiecke nach Hause. |
| Knuddel ärgere dich nicht | Knuddel ziehen aus dem Haus oder werfen gegnerische Steine zurück. |
| Halma | Die Knuddel übernehmen wie bei Knuddel ärgere dich nicht die Spielfiguren und springen über das Sternbrett in die gegenüberliegende Ecke. |
| Knuddelkreuz | Knuddel würfeln gemeinsam; die Wertungsblätter zeigen ihre Farbreihen und Kreuze. |
| Knuddelgipfel | Knuddel erklimmen auf würfelbestimmten Bergpfaden den Gipfel und sichern ihre Etappen. |
| Knuddelminen | Knuddel markieren sichere Felder und warnen vor verdeckten Minen. |
| Mau-Mau | Knuddel halten eine Hand aus dem vorhandenen französischen Blatt und legen passend ab. |
| Knuddelwort | Knuddel suchen in derselben Buchstabenfläche nach Wörtern. |
| Knuddelquiz | Knuddel treten mit Antwortkarten und eindeutig sichtbaren Kategorien gegeneinander an. |
| Schwarze Dame | Knuddel spielen Stiche aus dem französischen Blatt und versuchen, die unerwünschten Karten zu vermeiden. |
| Canasta | Knuddel bilden mit dem französischen Blatt große Kartensätze und legen sie sichtbar aus. |
| Knuddelmuster | Knuddel legen farbige Symbolsteine zu passenden Reihen an. |
| Knuddelsteine | Knuddel ordnen Zahlen- und Farbensteine zu Reihen und Gruppen. |
| Knuddelblöcke | Knuddel setzen ihre Formen Ecke an Ecke auf das gemeinsame Spielfeld. |
| Knuddelreich | Knuddel erweitern mit Landschaftskacheln ihr eigenes Reich. |
| Stadt–Land–Knuddel | Knuddel füllen zu einem Buchstaben ihr gemeinsames Blatt aus. |
| Schach | Knuddel stehen als gegnerische Figuren am Schachbrett. |
| Knuddeljong | Knuddel decken freie gleiche Mahjong-Steine auf und bilden in Mehrspielerpartien wertvolle Hände. |
