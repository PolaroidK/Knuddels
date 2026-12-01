# MischWerk-Designreferenz

Diese Referenz verbindet Web, Android und die Knuddels-App. Die Maße sind Ausgangswerte
für Entwürfe. Ein neues Design übernimmt die Schutzzonen und Bedienregeln oder weist
seine Abweichungen in derselben Breitenmatrix nach.

## Weihnachtsplayer (ab 27. November 2026, App/Watch 1.1)

Die Metalltafel ersetzt die frühere Rundum-Girlande. Auch die Knuddels-App verwendet im
Quellstand die Tafel (`app/www/css/radio/xmas-frame.css`). Das breite Profil mit fünf
Spalten und Geschenken gilt im Web; Android behält seine Anordnung mit Play, Titel und
Sleeptimer.

| Merkmal | Wert |
| --- | --- |
| Fläche | Breit genietete Metalltafel als 9-Slice (Rand `clamp(18px, 1.9cqw, 30px)`), kompakt nietenfreier Ausschnitt mit Goldrand und Radius 24 px. |
| Ecken | Oben Girlande (Breite `clamp(150px, 13cqw, 280px)` bzw. kompakt `clamp(110px, 34cqw, 150px)`) mit Samtschleife, unten eigene Zweige mit 64 % der Girlandenbreite; alle bündig in ihrer Ecke. |
| Lichterkette | Goldenes Kabel, fünf Glasfarben in fester Folge; oben/unten auf der Kante, seitlich eingerückt. Birnen nur auf sichtbaren Strecken, oben bis an die Girlanden, unten von Ecke zu Ecke unter den Zweigen hindurch. |
| Leuchten | Pausiert, Puffern, Fehler: aus. Spielend: jede Birne in eigenem Takt von 6,2 bis 11,4 s kurz bis 100 %, sonst ganz dunkel (Mulberry32, Seed 1225). Reduzierte Bewegung: ruhig bei 82 %. |
| Schnee | Schneefall im Player (`playerSnow`), Schneeschicht in der Fläche auf der Innenkante des Rands. |
| Inhalt | Breit fünf Spalten mit großen, zur Mitte gerückten Logos; kompakt Kranz, Titel, Thema und Lautstärke bzw. Sleeptimer mittig untereinander. Kranz ohne Innenscheibe, Symbol 40 %. |
| Geschenke | Nur breit: links zwei, rechts drei Geschenke im Schnee; rechts verkleinert unter dem Lautstärkeregler. |
| Prüfung | Web: `seasonal-appearance.spec.cjs` einschließlich Schutzzonen und Eckausrichtung. Android: Unit-Tests zur Plattformgleichheit und Instrumentierung bei 390 × 844 und 1440 × 900. |

## Gemeinsame Gestaltung

- Eckmotive liegen bündig und vollständig auf dem Player. Logos, Texte und
  Bedienelemente liegen in der Schutzzone.
- Die Fläche verwendet die matte Werkhallenoptik um #141414. Die Seitenflächen liegen
  bei #101010 und #131313, Akzente bei #ffd37f, Konturen bei #81613d und helle Schrift
  bei #fff0d6. Die normalen Logos und die vorhandene Typografie bleiben die
  Markengrundlage. Das Thema hat eine eigene goldene Überschrift, gefolgt von Sendung
  und Moderation.
- Lautstärke und Stummschaltung gehören zu Web und Knuddels. Android bietet
  den Sleeptimer. Die Sendeplan-/Wunschbox-Aktionen von Knuddels werden nach
  Anwendungszustand angeboten. Aufruf, tatsächlicher Wiedergabestatus und
  öffentliche Titel- und Programmdaten bleiben echte Funktionen.
- Der Web-Schalter und Android lesen den bestätigten Wert aus
  appearanceSettings/current. Android verwendet beim Start und offline den
  zuletzt bestätigten Wert. Bei wiedererlangter Verbindung entscheidet der
  Server. Knuddels verwaltet seine Gestaltung separat.

Geometrie, Licht- und Schneewerte stehen in `project/assets/backgrounds/xmas-player.json`
und gelten für Web und Android gemeinsam: Tafel und Lichterkette mit 56 px (breit)
beziehungsweise 42 px Birnenabstand, Schneefall mit 120-s-Zyklus, Seed 481,
Dichtefaktor 0,000068, 12–52 Partikeln, drei Größen 0,70 / 1,18 / 2,75 und
Geschwindigkeiten 12 / 19 / 27; der Schneefall im Player hat eigene Werte
(`playerSnow`). Quellen und Produktionsdateien beschreibt
[ASSETS.md](../assets/ASSETS.md).

## Breiten und offene Grenzen

Die Umschaltung zum breiten Web-Profil liegt bei 76,25 rem verfügbarer
Player-Containerbreite, bei 16 px Standardschrift also 1220 CSS-Pixeln im Container. Das
kompakte Web-Profil ist auf 470 px begrenzt; zwischen 50 rem und 76,25 rem verwendet der
Player eine flache Zeile. Bei größerer Schrift wächst die Schwelle mit. Bei 320 px und
200 % bricht ein längeres Wort innerhalb des Wortes um; diesen Grenzfall bei weiteren
Designs ausdrücklich sichten. Schärfe bei 3840 px als eigenen Sichtpunkt bei neuen
Rastergrafiken einplanen.

Die Android-Interaktion hält mindestens 48 dp als Zielgröße ein. Querformat und 200 %
Systemschrift bleiben Pflichtfälle für die Sichtprüfung jedes Designs. Vom Nutzer
akzeptiert: Bei 390 dp Breite und 200 % Systemschrift füllt der Weihnachtsplayer den
Bildschirm.

Knuddels fordert höchstens 500 px Hosthöhe an; sichtbare Ziele sind mindestens
44 × 44 px. Ein flacher Desktop-Host kann weniger Höhe gewähren als angefragt. Die
Knuddels-Breitenmatrix gilt bei 100 % Schrift.

### Alex’ Designentscheidungen für Knuddels

- Knuddels darf eine andere Lichterdichte als das Web haben. Die
  unterschiedliche Dichte ist akzeptiert.
- Breite Hosts brauchen eine dynamische Rahmenbreite.
- 200 % Schrift gehört bei Knuddels nicht zur Prüfmatrix und wird dort
  nicht weiter verfolgt. Die Schriftprüfungen für Web und Android gelten
  weiterhin.
- Das Knuddels-Grafikpaket darf größer als ca. 3 MB sein. Dateigröße und
  SHA-256 werden weiterhin gemeinsam dokumentiert.

### Knuddels-Bedienung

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
  Die 44-px-Bedienziele und mittiges Play gelten weiter.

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
6. Diese Datei im Bereich android-radio unter
   project/docs/MISCHWERK-DESIGNREFERENZ.md führen und Änderungen mit dem
   Bereich mischwerk abstimmen. Führende Asset- und Betriebsdokumentation stehen in
   project/assets/ASSETS.md und project/firebase/hosting/HOSTING.md.
