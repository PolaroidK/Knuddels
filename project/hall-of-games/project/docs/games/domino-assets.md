# Domino – Grafikquellen und Reproduktion

Stand 03.11.2026. Vor der Erstellung wurden die zentralen Figuren-, Brett-, Karten- und Katalogbestände geprüft. Ein vollständiger Doppel-Sechser-Satz und ein passender Dominotisch waren nicht vorhanden. Bestehende Vorlagen und fremde Spielpakete bleiben erhalten.

[domino-assets.sha256](domino-assets.sha256) erfasst die SHA-256-Werte aller 61 eigenen PNGs mit Pfaden relativ zu `project/src/client/`.

## Gerenderte Spielobjekte

`project/tools/renderDominoAssets.py` rendert mit Pillow ausschließlich projektspezifische PNGs. Steinkatalog und Pipkoordinaten werden aus `DominoTiles.js` und `domino-geometry.js` gelesen. Es gibt keine handgepflegte zweite Steinliste.

```powershell
python project/tools/renderDominoAssets.py
```

| Auslieferbarer Pfad unter `project/src/client/` | Format und Zweck |
| --- | --- |
| `games/domino/assets/tiles/stone-0.png` bis `stone-27.png` | 280×560 RGBA; alle 28 eindeutigen Steine von 0–0 bis 6–6 |
| `games/domino/assets/tiles/stone-0-h.png` bis `stone-27-h.png` | 560×280; exakt aus derselben Bildfläche abgeleitete Querorientierungen |
| `games/domino/assets/tiles/back.png`, `back-h.png` | Identische Materialfamilie, ohne verräterische Steinwerte |
| `games/domino/assets/domino-table.png` | 3072×2048; vollständig gerenderter Walnuss-/Messingrahmen und ruhiger Filz |

Die Steine zeigen eine polierte elfenbeinfarbene Fläche mit Fase, dunklen eingelegten Punkten, Mittelfuge und Messingstift. Zahl und Lage der Punkte stimmen mit den Regeln überein. Die transparente Außenkante und der Kontaktschatten gehören zur Materialdarstellung. Das geometrische Seitenverhältnis bleibt 1:2 beziehungsweise 2:1. Die Bildauflösungen decken mindestens das Doppelte der vorgesehenen Darstellungsgrößen ab, auch bei der größten Tischvergrößerung.

Quelle/Lizenz: eigene, reproduzierbare Projektgrafik; keine fremden Dominosteine, Schriftbilder oder Brettbilder übernommen. Allgemeine Knuddel-Avatare werden direkt aus `assets/figures/full/` referenziert; ihre bestehenden Rechte und Herkunft bleiben unverändert.

## Katalogmotiv und Nicklisten-Icon

`assets/game-art/domino.png` ist ein eigenes 1448×1086-PNG. `assets/nicklist/domino.png` ist ein mittiger quadratischer Ausschnitt desselben Motivs, verkleinert auf 64×64 px.

Das Motiv entstand mit dem integrierten OpenAI-Bildwerkzeug. Referenzen waren das vorhandene Knuddelnetz-Katalogmotiv, ein grüner Original-Knuddel aus `figures/full/` und das Knuddelmeister-Motiv. Auftrag: eine eigenständige Domino-Situation im HOG-Stil, navyfarbener Filz, Messing/Walnuss, unverzerrte grüne und lilafarbene Knuddel, plastische Elfenbeinsteine, lesbare korrekte Pipzahlen, keine Schrift oder Logos. Eine erste Fassung mit neun Punkten auf einer Hälfte wurde verworfen. Die überarbeitete und verwendete Fassung zeigt die gültige Folge 6–6, 6–3, 3–5, 5–2 und einen gehaltenen 2–4-Stein.

Quelle/Lizenz: projektspezifisch mit OpenAI erzeugt, unter den bestehenden Projekt- und Anbieterbedingungen; keine CC0- oder fremde Brettspielgrafik als solche ausgegeben. Die ausgelieferten Dateien werden direkt in Katalog und Nickliste geprüft.

| Datei | SHA-256 |
| --- | --- |
| `assets/game-art/domino.png` | `dd96c75fee82aa8aa55dd1d7b12a3559532e4484978fec8adfe64acea799e95f` |
| `assets/nicklist/domino.png` | `7e23ed87deff5b29b1c1e9c1bc65f56436fe3691789d4b696c4510d8392d1e81` |

## Gemeinsame Klänge

Es werden ausschließlich die bestehenden HOG-Dateien verwendet: `hog-game-start.wav`, `hog-turn-notification.wav`, `hog-piece-place.wav`, `hog-action-error.wav`, `hog-defeat.wav` und der zentrale Siegklang. Der gemeinsame Lifecyclevertrag führt zusätzlich seine bestehende Warnklang-Abhängigkeit; Domino plant ohne Zugzeitlimit keine Warnung. Quellen, CC0-Lizenzen und Hashes der unverändert referenzierten WAVs stehen in [audio-assets.md](../audio-assets.md). Das Paketmanifest deklariert diese Abhängigkeiten und die gemeinsam genutzten Module.
