# Gemeinsame Ressourcen

Hier liegen die führenden, bytegleich übernommenen Quellen: `logos/`, `icons/`,
`backgrounds/`, `fonts/`, `team/` und `licenses/`. Dateinamen beschreiben Motiv und
Variante. Das vollständige Original liegt unter `logos/mischwerk-logo.png`;
seine 512er-Medienableitung und die freigestellte Variante bleiben getrennt.

`manifest.json` ordnet jeder Quelle ihre technisch erforderlichen Ziele zu.
Android-Ressourcen entstehen beim Build unter `build/android-radio/design/generated/shared-*`
und `build/android-radio/player-ui/generated/shared-res`; ihre vorhandenen Ressourcen-IDs
bleiben gleich. Die Schriftlizenzen werden in die APK übernommen.
Adaptive XML-Launcher bleiben in den jeweiligen App-Modulen. Raster-Fallbacks
für Android vor API 26 werden bei Mindest-API 30/31 nicht benötigt.

Die getrennten Webausgaben behalten ihre bisherigen Asset-URLs. Sie sind
bytegleiche technische Kopien, keine weiteren bearbeitbaren Originale.

```powershell
node project/tools/prepare-assets.cjs --check
# Nur bei bewusster Änderung der gemeinsamen Ressourcen:
node project/tools/prepare-assets.cjs --web
```

Der Abgleich kopiert ausschließlich Ressourcen und ist kein Hosting-Deployment.
`prepare-launcher-assets.py` liest die freigestellte führende Logoquelle und
erzeugt Emblem, Monochromvariante und eine Maskenprüfung. Dokumentationsaufnahmen
bleiben unter `project/docs/screenshots/`; Prüfaufnahmen und Caches unter `build/android-radio/`.

## Winterlicher Seitenabschluss

`backgrounds/christmas-page-snow.png` ist die transparente Originalgrafik
für den Seitenabschluss auf Web-Unterseiten und großzügigen Android-Ansichten.
Die Kopien für Vorschau, Hosting und Android stehen im Asset-Manifest.
Die Grafik wurde mit dem eingebauten ImageGen-Werkzeug erzeugt. Die
Sendeplan-Vorschau bestimmte Motiv und Lichtstimmung.
Die Wunschbox-Vorlage bestimmt die Oberflächenfarben für Web und Android.
`#101010` und `#131313` sind die dunklen Flächen, `#81613d` die Kontur,
`#ffd37f` der Goldakzent und `#fff0d6` die helle Schriftfarbe.

## Gemeinsamer Weihnachtsplayer

Seit dem 27. November 2026 (App und Watch 1.1) zeigen Web und Android eine genietete Metalltafel mit
Tannengirlanden und Samtschleifen oben, eigenen Zweigen unten, einer fotografierten Lichterkette mit goldenem
Kabel und bunten Birnen, Schneefall, Schneeschicht und im breiten Profil zwei Geschenk-Szenen. Die Fotos stellte
der Nutzer bereit; `tools/prepare-xmas-player.cjs` und `tools/prepare-xmas-cable.cjs` erzeugen daraus die
verteilten Fassungen. Knuddels erhält dieselben Dateien über das Übergabepaket.

| Ressource unter `backgrounds/` | Einsatz |
| --- | --- |
| `xmas-tafel-foto.png` → `xmas-tafel.png`, `xmas-tafel-kompakt.png` | Metalltafel: breit als 9-Slice (Rand 44 px), kompakt als nietenfreier Ausschnitt. |
| `xmas-eckgirlande-foto.png` → `xmas-eckgirlande.png` | Girlande oben links, rechts gespiegelt. |
| `xmas-schleife-foto.png` → `xmas-schleife.png` | Samtschleife auf den oberen Girlanden. |
| `xmas-zweig-unten-links-foto.png`, `xmas-zweig-unten-rechts-foto.png` → ohne `-foto` | Eigene Zweige für die unteren Ecken. |
| `xmas-birne-<farbe>-foto.png` → `xmas-birne-<farbe>-aus.png`, `-an.png` | Fünf Glasfarben (warmweiß, rot, grün, bernstein, eisblau); die Aus-Fassung ist erzeugt (dunkles Farbglas). |
| `xmas-kabel-foto.png` → `xmas-kabel.png` | Goldenes Kabel, nahtlos kachelbar mit ganzen Verdrillungen. |
| `xmas-kranz-schmal-foto.png` → `xmas-kranz-schmal.png` | Kranz um den Play-Knopf. |
| `xmas-geschenk-<motiv>-foto.png` → ohne `-foto` | Fünf Geschenke für die beiden Szenen im breiten Profil. |
| `xmas-player.json` | Gemeinsame Szene: Umschaltbreite, Lichterkette (Abstände, Birnen, Farben, Kabel, Takt, `dim` 0), Seiten- und Player-Schnee. |
| `xmas-player-breit-aus.png`, `xmas-player-breit-an.png` | Früherer Web/Android-Rahmen, 2720 × 520 Bildpixel für 1360 × 260. Nur noch Quelle. |
| `xmas-player-kompakt-aus.png`, `xmas-player-kompakt-an.png` | Früherer gemeinsamer Atlas mit 700 × 1017 Bildpixeln. Nur noch Quelle. |
| `xmas-player-knuddels-aus.png`, `xmas-player-knuddels-an.png` | Knuddels. 2654 × 374 Bildpixel für das Quellprofil 1327 × 187. Build 462 folgt der tatsächlich gewährten Hostbreite. |
| `xmas-player-knuddels-lichter.json` | Registrierte Lampenpositionen der Knuddels-Girlande. |
| `xmas-player-kranz.png` | 384er-Ableitung des 1254er-Originals `xmas-spielkranz-nordmanntanne.png`. Ausgangsbild für den Kranz mit Kugeln; Knuddels verwendet ihn weiter direkt. |
| `xmas-play-inlay.png` | Dunkle Mitte unter dem Spielkranz in Knuddels. Nur noch Quelle, Web und Android verwenden sie nicht mehr. |
| `xmas-kugel.png`, `xmas-reglergriff.png` | Bewertungskugel in den Web-Chartstürmern und Reglergriff im Web. Knuddels verwendet denselben Reglergriff. |
| `xmas-zierlinie.png` | Führende Grafik für die Titel- und Themenlinie in Knuddels. Die Web- und Android-Kopien sind entfallen. |
| `xmas-corner-bow.png`, `xmas-corner-fir.png`, `xmas-snow.png` | Gemeinsamer Kopfschmuck aus den Knuddels-Dialogen: Schleife mit Kugel links, Tannenzweig rechts, Schneekante oben. Web zeigt ihn auf der Wunschbox-Karte und der Sendeplan-Karte, Android im Seitenkopf von Wunschbox und Sendeplan. Breiten wie bei Knuddels: Schleife 27 % (86–134), Zweig 24 % (76–152). |

Die Knuddels-Rahmen `xmas-player-knuddels-aus.png` und `-an.png` entsprechen
seit dem 27. November 2026 bytegleich dem Knuddels-Stand Build 464 auf `X-Mas`
(SHA-256 `8552b1ec…` aus, `e1aef045…` an). Der Kopfschmuck stammt bytegleich
aus demselben Stand.

Die freigegebenen Produktionsquellen bestehen aus den geraden Teilstücken A,
B und C, dem breiten linken Endstück v2, den finalen linken Handy-Ecken
oben und unten sowie den drei senkrechten Handy-Seitenstücken kurz, lang A und
lang B. Zu jedem Teil gehören Aus-, An-Grafik und Lichterkarte. Die breiten
Rahmen für Web/Android und Knuddels kombinieren A, B und C in unterschiedlichen
Folgen, mit dem breiten Endstück und seiner Spiegelung. Der kompakte Atlas
verwendet die Handy-Ecken und die Geraden, bei variabler Höhe die drei
Seitenstücke mit gespiegelt gerenderter rechter Seite. Das hochauflösende
Kranzoriginal bleibt für die gemeinsame Rasterableitung erhalten.
Die Produktionsquellen werden für die Bearbeitung aufbewahrt. Das Manifest
verteilt die fertigen Rahmen, die gemeinsame Karte und die benötigten
Einzelgrafiken.

Die ersetzten Einzeldekorationen, alten Lichttexturen samt Lichterkarte,
das Zahnrad, alte Schneekanten und die ungenutzte Metallfläche sind aus den
Quellen und Zielkopien entfernt. Aus den bisherigen Vorschauproben wurden
Atelier-Rahmen, separate Gläser, frühere Rahmenatlanten, alter Spielkranz und
die Vorstufe der oberen Handy-Ecke entfernt. Die Bewertungskugel bleibt im
Web, ihre bisherige Android-Zielkopie entfällt. `christmas-page-snow.png` bleibt für
die Seite aktiv; `christmas-stage.png` ist durch `designs-weihnachten.webp`
ersetzt und nur noch Quelle. Knuddels
verwendet außerdem eigene Grafiken für die Sendeplan- und Wunschbox-Dialoge.

Die Innenfläche beginnt im kompakten Atlas 58 Pixel vom Außenrand, Radius
60 Pixel. Web und Android halten rund 19,8 Prozent der kompakten Breite als
Inhaltsabstand frei. Die weiche Schattenkante folgt der Girlande.

Der Umlauf dauert 3,8 Sekunden. Drei Gruppen laufen im Uhrzeigersinn
mit kleinen versetzten Phasen. Die gemeinsame Kurve reicht von 13 bis
100 Prozent Deckkraft und verwendet den Schein aus der jeweiligen
warmen An-Aufnahme. Die Aus-Grafiken und die registrierten Lampenpositionen
bestimmen die Form. Für die stärkere Lichtwirkung wurden die lokalen
Helligkeitsdifferenzen aus den ursprünglichen An-Aufnahmen aus `f02affb`
verstärkt und die weichen Reflexe aus diesem Bildsignal abgeleitet. Beim
Pixelvergleich stimmen die Alpha-Werte und alle Pixel außerhalb der
registrierten Lampenflächen exakt mit den Aus-Grafiken überein.
Bei reduzierter Bewegung sind die registrierten Lichtflächen
während bestätigter Wiedergabe statisch bei 95 Prozent. Bei Stopp,
Startversuch, Puffern und Fehlern gilt ausschließlich die Aus-Grafik. Die
Schneefallwerte stehen im gemeinsamen JSON. Der Player übernimmt vom
Normalmodus die matte Fläche `#141414` und die Werkhallenstruktur.

Die [gemeinsame Designreferenz](../docs/MISCHWERK-DESIGNREFERENZ.md) enthält
die geprüften Ansichten, Hostgrenzen und das Verfahren für weitere Designs.

### Geplante Kugeln und Eckgruppen

Die [gespeicherte Kugelvorlage](../docs/screenshots/xmas-kugeln-a-b-c.png) zeigt
die gewählte Mischung aus glattem Hochglanzglas (A), satiniertem Glas (B) und
geripptem Glas (C). Entlang der Girlande wechseln die drei Oberflächen. Für
die spiegelbaren Eckgruppen sind zwei unterschiedliche Oberflächen vorgesehen.
Die freigegebenen Rahmen bleiben bis zur erneuten optischen Abnahme aktiv.

Die transparente [Freisteller-Vorlage](backgrounds/xmas-kugeln-freisteller.png)
enthält die drei Kugeln und die Eckgruppe einzeln auf einer RGBA-Fläche.
Sie dient als Arbeitsquelle für die Knuddels-Montage. Das Asset-Manifest
verteilt weiterhin die fertigen Rahmenbilder.

- Vier gleich große und vollständige Eckgruppen je Rahmenprofil mit zwei
  roten Glaskugeln, Tannenzapfen und Ilex. Beim Spiegeln ändern sich die
  Anker der Anordnung. Die Einzelmotive behalten ihre aufrechte Orientierung.
  Öse und Kappe der Kugeln liegen oben. Lampenflächen und die innere
  Schutzzone für Texte und Bedienung bleiben frei.
- Bei Knuddels 1645 × 176 px ist die Girlande 1605 × 150 px groß. Das größte
  Element jeder Gruppe misst mindestens 24 CSS-Pixel, also rund 16 % der
  Girlandenhöhe. Im fertigen Knuddels-PNG entspricht das mindestens 60
  Bildpixeln bei 374 px Quellhöhe. Für die breite und kompakte Web-/Android-
  Referenz dasselbe Verhältnis zur sichtbaren Girlandenhöhe anstreben und
  am Referenzmaß prüfen. Die bestehende dynamische Skalierung bleibt erhalten.
- Kleine Kugeln ungefähr in jeder dritten bis vierten Birnenlücke platzieren,
  abwechselnd zur äußeren und inneren Seite des Dekorationsstreifens. Die
  Innenkante bleibt frei. Reihenfolge A–B–C entlang der Quellen führen
  und an gespiegelten Ausschnitten in Gegenrichtung fortsetzen. Die
  Knuddels-Verlängerung anhand der tatsächlich verwendeten Schnittkanten
  sichten. An Spiegelachsen dürfen Kugeln weder angeschnitten noch zu
  sichtbaren Doppelmotiven werden. Der Spielkranz bleibt unverändert.

**Produktionsquellen unter `backgrounds/`**

| Teil | RGBA-Quellmaß | Aus / An | Lichterkarte |
| --- | --- | --- | --- |
| Gerade A | 2172 × 724 | `xmas-girlande-gerade-aus.png` / `xmas-girlande-gerade-an.png` | `xmas-girlande-gerade-lichter.json` |
| Gerade B | 2172 × 724 | `xmas-girlande-gerade-b-aus.png` / `xmas-girlande-gerade-b-an.png` | `xmas-girlande-gerade-b-lichter.json` |
| Gerade C | 2172 × 724 | `xmas-girlande-gerade-c-aus.png` / `xmas-girlande-gerade-c-an.png` | `xmas-girlande-gerade-c-lichter.json` |
| Breites Endstück v2 links | 1012 × 1554 | `xmas-girlande-breit-ende-links-aus-v2.png` / `xmas-girlande-breit-ende-links-v2-an.png` | `xmas-girlande-breit-ende-links-v2-lichter.json` |
| Handy-Ecke oben links | 1254 × 1254 | `xmas-girlande-handy-ecke-oben-links-aus-final.png` / `xmas-girlande-handy-ecke-oben-links-an.png` | `xmas-girlande-handy-ecke-oben-links-lichter.json` |
| Handy-Ecke unten links | 1254 × 1254 | `xmas-girlande-handy-ecke-unten-links-aus-final.png` / `xmas-girlande-handy-ecke-unten-links-an.png` | `xmas-girlande-handy-ecke-unten-links-lichter.json` |
| Handy-Seite kurz links | 465 × 665 | `xmas-handy-seitenteil-kurz-links-aus.png` / `xmas-handy-seitenteil-kurz-links-an.png` | `xmas-handy-seitenteil-kurz-links-lichter.json` |
| Handy-Seite lang A links | 465 × 1620 | `xmas-handy-seitenteil-lang-a-links-aus.png` / `xmas-handy-seitenteil-lang-a-links-an.png` | `xmas-handy-seitenteil-lang-a-links-lichter.json` |
| Handy-Seite lang B links | 465 × 1804 | `xmas-handy-seitenteil-lang-b-links-aus.png` / `xmas-handy-seitenteil-lang-b-links-an.png` | `xmas-handy-seitenteil-lang-b-links-lichter.json` |

**Englischer Bildprompt**

Je Tabellenzeile die zugehörige Aus-Quelle, Lichterkarte und die gespeicherte
Kugelvorlage bereitstellen. Den Grundprompt um den passenden Teilsatz ergänzen.

```text
Edit the supplied OFF garland photograph in place on its exact original RGBA
canvas. Preserve the existing Nordmann fir, ruby-red tinsel, warm lamp hardware,
alpha silhouette, color palette, protected inner edge and adjoining crop edges.
Use every lamp center and protected patch radius from the supplied part's
*-lichter.json as fixed source-pixel coordinates. Keep those areas untouched.
The reference sheet shows A smooth polished, B satin and C shallow-ribbed
ruby-red glass. Use the three finishes in rotation, with the same ruby hue
and champagne brass caps. Add small baubles in about every third or fourth
free lamp gap, alternating toward the outer and inner sides of the garland
band. Keep them inside the silhouette and clear of every lamp patch and the
protected inner boundary. Preserve the lamp count, lamp centers, original
glow, tint and transparency. Deliver the same ornament pixels for ON and OFF.

Straight strips A, B and C: Edit at 2172 × 724 px. Stagger the ornament
positions across neighboring strips and keep their joins clean in both
original and mirrored orientations.
Wide left end v2: Edit at 1012 × 1554 px. Use two different ruby glass
finishes in the upper group of two baubles, pine cone and holly. Mirror the placement of the group in the lower corners. Keep every
individual ornament upright, with the cap and loop above each bauble.
Use the same motif sizes and preserve the registered lamp pixels.
Phone corners: Edit each upper/lower left source at 1254 × 1254 px.
Use the same four upright motifs and sizes on every corner. Mirror their
placement only and preserve every source's lamp positions. The atlas already
contains the right corners, while only the separate side strips reflect at runtime.
Phone side strips: Edit short 465 × 665, long A 465 × 1620 and long B
465 × 1804 px. Carry the alternating pattern through joins and crops.
```

Nach Freigabe die An-Fassung aus der neuen Aus-Fassung und den bestehenden
registrierten Lichtflächen ableiten. Der Pixelvergleich prüft identische
Alpha-Kanäle sowie identische Pixel außerhalb der Lampenflächen. Kugeln
liegen direkt in beiden Rahmenbildern. Die Zielformate bleiben 2720 × 520
(breit), 700 × 1017 (kompakt) und 2654 × 374 (Knuddels). `xmas-player.json`
und `xmas-player-knuddels-lichter.json` mit Lampenanzahl, Koordinaten,
Lichtkurve und Schutzzonen bleiben bytegleich. Farben, Bedienung und
Breitenmatrix bleiben erhalten. Knuddels übernimmt die fertigen PNGs
später bytegleich und weist die Übernahme mit SHA-256 nach.

Nach dem Austausch in Chrome die
[vollständige Breitenmatrix](../docs/MISCHWERK-DESIGNREFERENZ.md#breiten-und-offene-grenzen)
prüfen und alle vier Ecken je Host als Detail aufnehmen: Knuddels
1645 × 176 und 1645 × 220, Web 390 und 1440 px, jeweils An und Aus.
Die bisherige optische Abnahme für Knuddels Build 463 und die gemeinsamen
Grafiken aus `c06c7db` bleibt der Nachweis für den bisherigen Rahmen.
Der neue Rahmen benötigt die erneute optische Abnahme durch Alex.

Der 700 × 1017 px große Kompaktatlas wird hier unter `backgrounds/` geführt.
Die Web-Zielkopien und der Atlas auf Knuddels `X-Mas` haben dieselben Bytes.
Der breite Web-/Android-Rahmen hat alle vier Eckgruppen in derselben
aufrechten Ausführung. Der gemeinsame Atlas bleibt ein Prüfkandidat bis zur
optischen Abnahme.

```text
58b9e8e7a307f0f815f38032d085a18d838fdb946412446ff18ded8575646459  xmas-player-kompakt-aus.png
a2ce4ea7ad93a6edaef15729b588500332647fd0be6cd7f2e3f400efac493b2c  xmas-player-kompakt-an.png
```


## Gemeinsame hellere Bühne

`backgrounds/homepage-stage-mobile-readable.png` ist die am 11. November 2026
beauftragte hellere Ableitung für Startszene, App-Startseite und Homepage.
Die getrennten Webausgaben verwenden dieselbe PNG unter
`assets/homepage-stage-readable.png`. Die dunklen Originaldateien bleiben
unverändert für die nachvollziehbare Herkunft erhalten.
Android verwendet weiterhin dieselbe Ressourcen-ID; es gibt keine zusätzlichen
Logoebenen und keine Änderung an Launcher oder MediaSession-Artwork.
Die Ableitung wurde mit dem eingebauten Imagegen-Werkzeug als Beleuchtungsbearbeitung
erstellt: vorhandene Bühne, vier Scheinwerfer, Geometrie und MischWerk-Schriftzug
erhalten; Metall, Lichtkegel und Gold besser sichtbar machen, schwarze Randverläufe
beibehalten. Die ausgewählte PNG wird ohne weitere Bildbearbeitung eingebunden.

Outfit und Fraunces werden mit ihren Lizenzen in Android eingebunden. Rajdhani
wird weiterhin für den Web-Lauftext verwendet; die ursprüngliche TTF und ihre
Lizenz bleiben als Quelle erhalten. Nach Entfernen der nativen Senderlauftext-
Leiste wird diese Schrift nicht mehr in Android kopiert. Die dunklen Bühnen-
Webkopien bleiben für die bereits veröffentlichten alten Asset-URLs erhalten;
ihr Entfall für mögliche externe Aufrufer ist nicht nachgewiesen.

## Launcher-Ableitungen reproduzieren

Nur für die bewusste Neuerzeugung der Launcher-PNGs wird Pillow benötigt.
Die normale Gradle-/Screenshot-/Signierprüfung verwendet Python-Standardmodule.
Aus dem Repository-Stamm eine eigene lokale Umgebung anlegen:

```powershell
python -m venv build/python-assets
build/python-assets/Scripts/python.exe -m pip install -r project/tools/requirements.txt
build/python-assets/Scripts/python.exe project/tools/prepare-launcher-assets.py
```

Pillow ist auf die geprüfte Version festgelegt. Die Original-Logoquelle bleibt
bytegleich; die erzeugten Emblemdateien sind bewusste Build-Eingaben. Nach der
Neuerzeugung Quellenvergleich und `npm --prefix project/tools run check` ausführen.
Temporäre Maskenansichten liegen unter `build/android-radio/launcher-assets/`.

Die zusätzliche 512er-Ableitung `icons/mischwerk-store.png` wird für den
APK-Store-Vertrag aus demselben hochauflösenden Originalmotiv erzeugt. Sie liegt
einmal zentral und wird von Smartphone und Watch als `assets/store-icon.png`
eingebettet. Das bisherige 64er-Favicon bleibt ausschließlich eine Webressource.
Aufnahmen und Paketprüfung beschreibt [Android-Store-Inhalte](../docs/ANDROID-STORE-INHALTE.md).


## README-Header

`backgrounds/radio-header.png` ist der mit dem eingebauten Bildgenerierungswerkzeug
am 21. November 2026 erzeugte breite README-Banner. Referenzen sind die zentrale
Store-Icon-Ableitung und `backgrounds/homepage-stage-desktop.png`; die Originale
bleiben unverändert. Der Banner enthält den vollständigen Schriftzug, Werkstatt-
material und Goldlicht und wird ausschließlich von der README verwendet.
Die Datei ist kein App-Screenshot und wird nicht als solcher in APKs eingebettet.

Verwendeter Bildprompt (eingebauter Modus, kein API-/CLI-Lauf):

```text
Use case: ads-marketing. Asset type: finished wide GitHub README header banner for Radio MischWerk, landscape about 3:1. Primary request: a polished editorial brand banner, not a standalone app icon. Reference image 1 is the existing cream/gold gear-vinyl-mixing-console emblem, a brand identity reference that must remain recognizably the exact same emblem, no redesign. Reference image 2 is the existing dark radio workshop/stage environment and mood reference. Create a premium dark graphite/black radio-workshop scene with subtle brushed metal, a restrained warm golden light sweep, and the recognizable emblem integrated on the right as a high quality illuminated sign, with the full brand wordmark 'MischWerk' below it. On the left place large beautiful exceptionally legible cream typography 'Radio MischWerk', and the exact German tagline 'Die Mischung macht’s.' underneath in warm gold. Smaller restrained line 'Android · Wear OS · Web' below. Make the entire left typography and right emblem visually balanced with generous safe margins and clearly readable at GitHub README width, banner filled across the canvas, no giant empty void. Rich charcoal materials, quiet gold highlights, tasteful depth, no neon rainbow, no generic stock music notes, no fake phones or invented app screenshots, no extra words, no watermarks. Preserve the spelling MischWerk including capital W and German punctuation. This is a new README illustration derived from references; the original app logo files and app UI are not being edited.
```
