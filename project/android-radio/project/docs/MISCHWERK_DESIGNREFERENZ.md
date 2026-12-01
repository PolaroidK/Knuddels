# MischWerk-Designreferenz

Stand 27. November 2026. Diese Referenz verbindet Web, Android und die
Knuddels-Appleiste. Die Maße sind Ausgangswerte für Entwürfe. Ein neues
Design übernimmt die geprüften Schutzzonen und Bedienregeln oder weist
seine Abweichungen in derselben Breitenmatrix nach.

## Abgenommener Stand

| Plattform | Stand und Nachweis |
| --- | --- |
| Web | Git-Stand c06c7db, Firebase Hosting 92af8699d33f4613 auf [radio-mischwerk.de](https://radio-mischwerk.de/). Alex hat 1440 und 390 px gestoppt und laufend optisch abgenommen. Beide Größen wurden in Chrome mit dem echten Stream aufgezeichnet. |
| Android | Gemeinsame Grafiken aus c06c7db. Der Debug-Build und der Emulator zeigen gestoppt, laufend und mit aktivem Sleeptimer bei 390 × 844 und 1440 × 900 px (160 dpi). Die Instrumentierung hat an beiden Größen je zwei Tests bestanden. Das ist der geprüfte App-Quellstand. |
| Knuddels | X-Mas, 0.1.463 / Build 463, Git-Stand 24af60e. Lokal freigegeben, alle 143 Paketdateien per SHA-256 geprüft. Die Breitenmessungen und Chrome-Aufnahmen am zentralen Emulator stammen aus Build 462 (3e0c104). In Build 463 sind die Rahmenmaße in den gezielten Browserprüfungen bestätigt. Alex bestätigt, dass X-Mas mit Build 463 im produktiven Knuddels-Client läuft. |

Die anschließende Ressourcenbereinigung betrifft die Projekt- und
Auslieferungsdateien. Die optische Freigabe bezieht sich auf die oben
aufgeführten Fassungen.

## Weihnachtsplayer in Web und Android (ab 27. November 2026, App/Watch 1.1)

Nach mehreren Entwurfsrunden mit dem Nutzer gilt für Web und Android dieser Stand. Knuddels übernimmt ihn über das
Übergabepaket mit Vorgabe, Bildern und Referenzcode; bis dahin zeigt Knuddels die Girlande. Die Abschnitte zur
Girlande weiter unten beschreiben diesen Knuddels- bzw. früheren Stand.

| Merkmal | Wert |
| --- | --- |
| Fläche | Breit genietete Metalltafel als 9-Slice (Rand `clamp(18px, 1.9cqw, 30px)`), kompakt nietenfreier Ausschnitt mit Goldrand und Radius 24 px. |
| Ecken | Oben Girlande (Breite `clamp(150px, 13cqw, 280px)` bzw. kompakt `clamp(110px, 34cqw, 150px)`) mit Samtschleife, unten eigene Zweige mit 64 % der Girlandenbreite; alle bündig in ihrer Ecke. |
| Lichterkette | Goldenes Kabel, fünf Glasfarben in fester Folge; oben/unten auf der Kante, seitlich eingerückt. Birnen nur auf sichtbaren Strecken, oben bis an die Girlanden, unten von Ecke zu Ecke unter den Zweigen hindurch. |
| Leuchten | Pausiert, Puffern, Fehler: aus. Spielend: jede Birne in eigenem Takt von 6,2 bis 11,4 s kurz bis 100 %, sonst ganz dunkel (Mulberry32, Seed 1225). Reduzierte Bewegung: ruhig bei 82 %. |
| Schnee | Schneefall im Player (`playerSnow`), Schneeschicht in der Fläche auf der Innenkante des Rands. |
| Inhalt | Breit fünf Spalten mit großen, zur Mitte gerückten Logos; kompakt Kranz, Titel, Thema und Lautstärke bzw. Sleeptimer mittig untereinander. Kranz ohne Innenscheibe, Symbol 40 %. |
| Geschenke | Nur breit: links zwei, rechts drei Geschenke im Schnee; rechts verkleinert unter dem Lautstärkeregler. |
| Nachweis | Web: 204 Playwright-Prüfungen inklusive Schutzzonen und Eckausrichtung bei 390 bis 2560 px. Android: Unit-Tests zur Plattformgleichheit, Instrumentierung bei 390 × 844 und 1440 × 900 dp. |

## Gemeinsame Gestaltung

- Die sichtbare Außenkante entsteht aus der freigestellten Girlande. Die
  anthrazitfarbene Fläche endet unter den Zweigen. Kontaktschatten und
  Alpha-Silhouette brauchen Platz im Layout. Logos, Texte und Bedienelemente
  liegen in der Schutzzone.
- Nordmanntanne mit flachen, stumpfen Nadeln, rubinrotes Lametta und
  einheitliche runde Glasbirnen mit Goldfassung bestimmen das Motiv.
  Einige Birnen und Kabelabschnitte liegen sichtbar zwischen den Nadeln.
  Die Materialien, der Maßstab und die Lichtrichtung stimmen über die
  Plattformen überein. Die Playerfläche verwendet die matte
  Werkhallenoptik um #141414. Die Seitenflächen liegen bei #101010 und
  #131313, Akzente bei #ffd37f, Konturen bei #81613d und helle Schrift bei
  #fff0d6. Die normalen Logos und die vorhandene Typografie bleiben die
  Markengrundlage.
- Breit sitzen Play und der gemeinsame Kranz mittig im Player. Kompakt
  liegen Web und Android mit Play links neben dem Songblock, soweit die
  Beschriftung dort Platz hat. Sehr kleine Breiten und große Schrift dürfen
  die Bedienelemente neu anordnen. Knuddels behält Play mittig. Das Thema
  hat eine eigene goldene Überschrift, gefolgt von Sendung und Moderation.
- Lautstärke und Stummschaltung gehören zu Web und Knuddels. Android bietet
  den Sleeptimer. Die Sendeplan-/Wunschbox-Aktionen von Knuddels werden nach
  Anwendungszustand angeboten. Aufruf, tatsächlicher Wiedergabestatus und
  öffentliche Titel- und Programmdaten bleiben echte Funktionen.
- Der Web-Schalter und Android lesen den bestätigten Wert aus
  appearanceSettings/current. Android verwendet beim Start und offline den
  zuletzt bestätigten Wert. Bei wiedererlangter Verbindung entscheidet der
  Server. Das gemeinsame Grafikpaket dokumentiert den visuellen Abgleich mit
  Knuddels. Die produktive Schaltsynchronität mit Knuddels ist kein Befund
  dieser Designprüfung.

### Licht, Bild und Schnee

| Merkmal | Wert |
| --- | --- |
| Gemeinsamer Umlauf | 3800 ms, drei versetzte Gruppen im Uhrzeigersinn, negative Anfangsphasen. |
| Kurve | Zeitanteil → Deckkraft der An-Ebene: 0 % → 13 %, 12 % → 24 %, 23 % → 66 %, 33 % → 100 %, 43 % → 88 %, 56 % → 54 %, 69 % → 21 %, 81 % und 100 % → 13 %. |
| Sichtbarer Effekt | Warmer Glaskern und Reflexe auf den benachbarten Nadeln und dem Lametta kommen gemeinsam aus der registrierten An-Textur. Die stärkere Fassung verstärkt das fotografische Lichtsignal. Außerhalb der registrierten Lampenflächen stimmen die geprüften An-/Aus-Grafiken pixelgenau überein. |
| Wiedergabe und reduzierte Bewegung | Startversuch, Puffern, Fehler und Stopp zeigen die Aus-Grafik. Nach bestätigter Wiedergabe wandern die Lichtgruppen. Bei reduzierter Bewegung liegt die An-Ebene in diesem Stand statisch bei 95 %. |
| Web/Android-Schnee | Dezenter Schneefall mit Tiefenstaffelung. Die Karte führt einen 120-s-Zyklus, Seed 481, Dichtefaktor 0,000068, 12–52 Partikel, drei Größen 0,70 / 1,18 / 2,75 und Geschwindigkeiten 12 / 19 / 27. Schnee auf dem Motiv und Schneefall sind getrennt. Die Knuddels-Matrix belegt die Rahmengrafik und das Licht. |

Die maßgeblichen Quellen liegen im Android/Web-Repo unter
project/assets/backgrounds. xmas-player.json und
xmas-player-knuddels-lichter.json enthalten die Bildgeometrie und die
Lichtpositionen. Die sechs An-/Aus-Texturen, der gemeinsame Kranz
und die erhaltenen Produktionsquellen stehen in project/assets/ASSETS.md.
Die Fassungen für Desktop-Web/Android und Knuddels sind proportional
verschieden. Kompakter Atlas, Kranz und die übertragenen Betriebswerte
stimmen in beiden Repositories bytegleich überein.

| Grafikprofil | Quelldaten und Schutzzone |
| --- | --- |
| Web/Android breit | 2720 × 520 Bildpixel, Nennmaß 1360 × 260, 92 Lichtpositionen. Symmetrischer Inhaltsabstand von 5,25 % der Breite plus platzabhängige Abstände im Inhaltsraster. |
| Web/Android kompakt | Atlas 700 × 1017 Bildpixel. Kopf 700 × 247, Fuß 700 × 304, Seitenstücke 119 px breit und 162 / 415 / 462 px hoch. Nennfläche ohne zusätzliche Inhaltshöhe 700 × 713. Die dynamischen Seiten wachsen mit dem Inhalt, die rechte Seite spiegelt die linke. Inhaltsabstand 19,8 % der Breite. Web und Android begrenzen dieses Profil auf 470 px bzw. dp. |
| Knuddels breit | Die Quellgrafik hat 2654 × 374 Bildpixel für das Profil 1327 × 187. Build 462 übernimmt die gemessene Normalbreite und verlängert den sichtbaren Rahmen proportional mit gespiegelten Fototeilen. Bei 1645 px Hostbreite bleiben 20 px pro Seite und die Girlande nutzt 1605 px. |

Der Prüfkandidat verwendet vier vollständige, gleich große Eckgruppen je
Rahmenprofil. Die Anordnung ist gespiegelt, alle einzelnen Motive sind
aufrecht. Quelle und SHA-256-Abgleich des gemeinsamen Kompaktatlas stehen bei
den [Ressourcen](../assets/ASSETS.md#geplante-kugeln-und-eckgruppen). Die
bisherige optische Freigabe bezieht sich auf die oben genannten Fassungen.

Chrome bestätigte am Prüfkandidaten bei 390 px den kompakten Rahmen mit
349 × 355 px und 32 Lampen und bei 1440 px den breiten Rahmen mit
1361 × 260 px und 92 Lampen. Alle vier Ecken wurden jeweils mit Licht an
und aus aufgenommen. Die optische Abnahme der neuen Rahmen steht aus.

## Breiten und offene Grenzen

Die Maße bezeichnen im Web die Playerfläche in CSS-Pixeln und in der
Knuddels-Tabelle die sichtbare Girlande. Bei Android sind Fensterauflösung
und logische dp getrennt zu protokollieren. Web-Messung in Chrome mit
bestätigter Testwiedergabe und aufgelösten Schriften. Abstände und Maße
sind wegen der Browserrundung auf ungefähr ganze Pixel gerundet.

| Web-Viewport | Playerfläche bei 100 % | Befund |
| --- | --- | --- |
| 320 px | 279 × 382, 40 Lampen | Kompakt mit zusätzlichen Seitenteilen. Play, Stummschalter und Regler treffen ihre vorgesehenen Rechtecke. |
| 390 px | 349 × 355, 32 Lampen | Kompakt, optisch abgenommen. |
| 600 / 799 / 840 / 900 / 1024 / 1180 / 1200 / 1280 px | 470 × 479, 32 Lampen | Zentriertes kompaktes Profil. Bei diesem Stand gibt es im Web kein eigenes Tablet-Rahmenmotiv. |
| 1300 / 1310 / 1320 / 1360 / 1380 px | 1221 × 233 bis 1301 × 249, 92 Lampen | Breit. Die Umschaltung liegt bei 76,25 rem verfügbarer Player-Containerbreite, bei 16 px Standardschrift also 1220 CSS-Pixeln im Container. |
| 1440 / 1645 / 1920 px | 1361 × 260 / 1557 × 298 / 1820 × 348, 92 Lampen | Breit. 1440 px ist optisch abgenommen. |
| 2560 / 3840 px | 2431 × 465 / 3665 × 701, 92 Lampen | Breit, proportional vergrößert. Schärfe bei 3840 px als eigener Sichtpunkt bei neuen Rastergrafiken einplanen. |

Bei allen oben gemessenen Web-Breiten war der horizontale Überlauf null.
Die gemessenen Ziele für Play, Stummschaltung und Lautstärke waren mindestens
48 × 48 px. Die Umschaltprobe bei 200 % Browser-Grundschrift (gleicher
CSS-Viewport) ergab 279 × 667 bei 320 px und 349 × 616 bei 390 px.
Unter denselben Bedingungen nutzten 840 und 1440 px das kompakte
470 × 550 Profil. Alle vier Messungen hatten erreichbare Ziele und
keinen horizontalen Überlauf. Bei 320 px und 200 % bricht ein längeres
Wort wie „Christmas“ innerhalb des Wortes um. Den Umbruch in diesem
Grenzfall bei weiteren Designs ausdrücklich sichten. Die Schriftprobe
und die optische Produktfreigabe sind getrennte Nachweise.

Android nutzt die breite Variante ab 1220 dp verfügbarer Breite bei
normaler Schrift. Bei größerer Schrift wächst die Schwelle proportional zum
Systemfaktor. Auf 390 × 844 px wurde die kompakte, auf 1440 × 900 px die
breite Fassung mit demselben Kranz und Sleeptimer im Emulator geprüft.
Querformat und 200 % Systemschrift wurden am vorherigen integrierten
Entwicklungsstand aufgenommen und bleiben Pflichtfälle für die erneute
Sichtprüfung jedes Designs. Die Android-Interaktion hält mindestens 48 dp
als Zielgröße ein. Der breite Titelplatzhalter bleibt auf zwei Zeilen
begrenzt.

| Knuddels-Host | Girlande in CSS-Pixeln | Befund |
| --- | --- | --- |
| 840 × 208 | 816 × 115 | Tablet/geringe Höhe, einzeilig mit kombinierter Bedienung und Lautstärke links. |
| 1200 × 230 / 1360 × 220 | 1160 × 163 / 1320 × 186 | Breite Ansicht. Bei 1360 px sind 138 Lichtpositionen sichtbar. |
| 1645 × 220 / 1920 × 220 / 3840 × 220 | 1605 × 187 / 1880 × 187 / 3800 × 187 | 168 / 194 / 390 Lichtpositionen. Build 461 hielt die Girlande auf 1327 px begrenzt. |
| 1645 × 176 | 1605 × 150 | Flacher Desktop-Host. Der Host gewährt weniger als die angefragten 220 px. |
| 320/390 × 316 | jeweils 291 × 296 | Kompakt, 32 Lampen, Play 48 × 48 px. |
| 320/390 × 360 mit Lauftext | jeweils 291 × 296 | Der eigene Lauftext belegt zusätzlich 291 × 44 px. Das gleiche Prinzip gilt für 1360/1645 × 264 mit 44 px Lauftexthöhe. |
| 320/390 × 220 mit Lauftext | 156 px hoher Rahmenkorridor | Die bedienbare Kompaktleiste zeigt den gemeinsamen Spielkranz. Der Lauftext belegt 300/370 × 44 px. |

Knuddels fordert höchstens 500 px Hosthöhe an. Bei 100 % Schrift sind die
Tabellenfälle im Emulator scrollfrei. Sichtbare Knuddels-Ziele sind
mindestens 44 × 44 px. Die Knuddels-Breitenmatrix gilt bei 100 % Schrift.

### Alex’ Designentscheidungen für Knuddels

- Die flachere Knuddels-Girlande darf eine andere Lichterdichte als die
  Web-Girlande haben. Die unterschiedliche Dichte ist akzeptiert.
- Breite Hosts brauchen eine dynamische Rahmenbreite. Knuddels darf die
  Girlande dafür proportional mit gespiegelten Fototeilen verlängern.
  Diese Darstellung ist akzeptiert.
- 200 % Schrift gehört bei Knuddels nicht zur Prüfmatrix und wird dort
  nicht weiter verfolgt. Die Schriftprüfungen für Web und Android gelten
  weiterhin.
- Das Knuddels-Grafikpaket darf größer als ca. 3 MB sein. Dateigröße und
  SHA-256 werden weiterhin gemeinsam dokumentiert.

### Knuddels-Bedienung ab Build 463

- Titel, Interpret, Thema und Moderation sind reine Textanzeigen. Es gibt
  keine Klickflächen, Hover-Kästen oder zusätzlichen Tabstopps. Auch bei
  optischer Kürzung bleibt der vollständige Text im DOM. Der Lesedialog
  für den eigenen Musikwunsch bleibt verfügbar.
- Auf dem regulären Desktop steht der Sendeplan rechts vom Thema zwischen
  Themenblock und Radiologo. Die freigegebene Wunschbox steht direkt
  darunter. Bei ausgeblendeter Wunschbox ist der Sendeplan vertikal
  mittig. Beide Tasten sind 44 px hoch, ihr Abstand beträgt 8 px. Die
  Lautstärke steht mittig unter Thema und Moderation.
- Bei Tabletbreite und in flachen Desktop-Hosts kann die Aktionsgruppe
  rechts vom Thema nebeneinander stehen. Mobil hat sie eine eigene Zeile.
  Die 44-px-Bedienziele, mittiges Play und die Breiten- und Höhenlogik
  aus der Knuddels-Tabelle gelten weiter.

## Prüf- und Übergabeablauf für weitere Designs

1. Für Web und Android wird der gemeinsame Quellsatz gepflegt. Die
   Knuddels-Verantwortlichen liefern vor der Bildproduktion die realen
   Hostmaße, Bild- und Modulgrenzen. Für Knuddels gilt beim aktuellen
   Paketweg PNG mit Alpha und strikt weniger als 9500 UTF-16-Zeichen
   pro Runtime-Textdatei. Grafikpakete über ca. 3 MB sind zulässig.
2. Ausgangs- und Lichtbilder, Positionen, Farbwerte, Schutzzonen sowie
   Ladegröße und SHA-256 gemeinsam festhalten. Knuddels übernimmt die
   freigegebenen Kopien bytegleich. Plattformabhängige Rahmenprofile
   und Bedienflächen werden mit ihren tatsächlichen Grenzen dokumentiert.
3. In Chrome und im Android-Emulator an beiden Seiten des Breakpoints
   prüfen. Zur Mindestmatrix gehören Web 320, 390, 840, 1200, 1280, 1300,
   1440, 1645, 1920 und 3840 px, Android schmal/breit/Querformat sowie
   Knuddels regulär und flach, jeweils mit und ohne Lauftext. Web und
   Android bei normaler und 200-%-Schrift prüfen, Knuddels bei 100 %.
   Lange Titel und Themen, Fallbacks, eigener Wunsch, Sleeptimer und
   Reduced Motion gehören je nach Plattform zur Prüfung. Tastatur,
   Trefferflächen und Scrollfreiheit anhand des jeweiligen Produkts festhalten.
4. Gestoppt, startend, puffernd, laufend und Fehler eindeutig unterscheiden.
   Für Sichtvergleiche dieselben Beispieldaten nutzen, etwa „Last Christmas“,
   „Wham!“, „MischWerk Radio Show“, „MischWerk am Pult“. Standbilder bei
   0 und 1200 ms plus mindestens einen vollen Zyklus aufzeichnen. Rahmen,
   Innenkante, Ecken, Lampenschein und Schutzabstände bei normaler
   Betrachtungsgröße und im Detail nebeneinander prüfen.
5. Zu jeder Breite Ergebnis, Version, Bild- oder Videopfad und offene Grenze
   notieren. Nutzerfreigabe gibt an, welche Ansichten und Zustände geprüft
   wurden. Lokaler Build, GitHub-CI, Hosting und Installation im
   Knuddels-Client sind eigene Nachweise.
6. Diese Datei im Android/Web-Repo unter
   project/docs/MISCHWERK_DESIGNREFERENZ.md führen und Änderungen mit dem
   Knuddels-Chat abstimmen. Die Desktop-Datei ist eine identische Kopie
   dieses Stands. Führende Asset- und Betriebsdokumentation stehen in
   project/assets/ASSETS.md und project/firebase/hosting/HOSTING.md.

### Lokale Nachweise

- Web/Android-Lichtvergleich, Android-Aufnahmen und Live-Videos unter
  build/christmas-publication/lichteffekt. Vergleichsdateien
  Plattformvergleich-Licht-breit.png und Plattformvergleich-Licht-mobil.png.
- Aktuelle Web-Breitenmessung und Prüfbilder unter
  build/design-asset-cleanup/breite. Die Messwerte stehen in
  Breitenmessung-Web.json.
- Knuddels-Messungen im lokalen Ordner
  %LOCALAPPDATA%/Temp/MischWerk-Designreferenz-462, insbesondere
  Chrome-Geometrie.json. Schriftprobe-200.json dokumentiert die frühere
  Modellprobe. Bilder der Beleuchtung liegen unter
  %LOCALAPPDATA%/Temp/MischWerk-Licht-462.
