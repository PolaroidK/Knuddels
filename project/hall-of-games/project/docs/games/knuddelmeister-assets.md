# Knuddelmeister – PNG-Assets und Herkunft

Erstellt am 31.10.2026 mit dem eingebauten Bildwerkzeug `image_gen` für Brett und Katalogszene. Kein CLI-/API-Fallback. Originalvorlagen wurden weder verändert noch überschrieben. Das Motiv wurde vor Übernahme zweimal gezielt korrigiert, bis die sichtbare Fläche fünf Spalten und fünf Reihen zeigte. Die verworfenen Varianten liegen nicht im Projekt und werden nicht ausgeliefert.

| Asset | Projektpfad | Herkunft |
|---|---|---|
| Brett | `project/src/client/games/knuddelmeister/assets/meister-board-v1.png` | Neue 1254×1254-PNG; Materialreferenz Knuddelmerkmale, eigene 5×5-Geometrie und zwei feste Tempel |
| Katalog | `project/src/client/assets/game-art/knuddelmeister.png` | Eigene 4:3-Szene mit beiden Meistern, Schülern und fünf Bewegungskarten |
| Nicklisten-Icon | `project/src/client/assets/nicklist/knuddelmeister.png` | Proportionaler quadratischer Zuschnitt des freigegebenen Motivs, auf exakt 64×64 px exportiert |
| 16 Bewegungskarten | `project/src/client/games/knuddelmeister/assets/cards/` | Deterministische 640×400-PNGs aus dem einzigen fachlichen Katalog `MeisterCards.js` |
| Drei temporäre Brettmarker | `project/src/client/games/knuddelmeister/assets/*-marker.png` | Transparente 256×256-PNGs; Feldwahl und legale Ziele |
| Schüler und Meister | `project/src/client/assets/figures/full/knuddel-{turquoise,orange}{,-king}.png` | Passende, bereits vorhandene und unveränderte Originale; keine unnötigen Figurenkopien |

Die Karten sind echte PNG-Spielobjekte mit gedruckten Bewegungsmustern. Ihr Generator [renderMeisterCards.py](../../tools/renderMeisterCards.py) benötigt Python und Pillow nur zum erneuten Erzeugen der Assets. Der normale App-Build verwendet die fertigen PNGs und benötigt Python nicht. Der Generator liest die Regeldaten direkt aus dem Backend-Kartenkatalog; es gibt keine zweite Liste von Bewegungsmustern. Namen und interaktive Beschriftungen bleiben DOM-Text.

## Verwendete Bildprompts

### 1. Brett

Referenz: `project/src/client/games/knuddelmerkmale/assets/knuddelmerkmale-board-v2.png`, ausschließlich als Materialreferenz.

```text
Use case: stylized-concept. Asset type: production-ready square board PNG for Knuddelmeister, top-down orthographic board, no perspective. Reference image is MATERIAL REFERENCE ONLY: polished walnut surround, brushed warm gold inlays, deep navy blue softly textured leather inset squares. Generate a NEW board with EXACTLY FIVE COLUMNS AND FIVE ROWS: 25 equally sized square playing fields, precisely aligned regular grid. Entire square board centered, equal thin outer margins. Two permanent temple home squares: middle column of top row and middle column of bottom row each have a small elegant etched gold temple arch engraved into their leather (not standing up). All remaining 23 squares plain navy leather. Flat orthographic camera directly overhead so every field is geometrically square and same size. Premium tactile material, subtle consistent contact shadows in shallow recesses, beautifully finished fine gold edging, understated walnut wood. Uniform usable 5x5 grid spans approximately 88% of image centered with 6% border. No figures, no cards, no objects, no letters, numbers, logos, UI, watermark, arrows or highlights. The board fills the frame. Exact 5x5 geometry is essential. High resolution square raster.
```

### 2. Katalogszene

Referenzen: neues Brett; `figures/full/knuddel-turquoise.png`; `figures/full/knuddel-orange-king.png`; `game-art/knuddelmerkmale.png` ausschließlich für Lounge und Beleuchtung.

```text
Use case: stylized-concept. Asset type: premium Hall of Games catalogue card for tactical card-movement board game Knuddelmeister, horizontal 4:3 landscape PNG, no text. Image1 is actual 5x5 navy leather walnut gold board reference. Images2 and3 are STRICT character identity references, round compact cloud Knuddels with oval black eyes, short rounded paws, clean dark outline, preserve these proportions, no stretched or hollow shapes. Image4 is only a cinematic lighting/lounge style reference, NOT its 4x4 game board or hollow figures. Show a beautifully rendered close-up authentic Knuddelmeister position on exactly5x5 board: turquoise crowned master on center bottom home square with 3 small turquoise students nearby; orange crowned master near opposite home temple with 3 small orange students. One turquoise student has advanced toward middle, pieces completely within squares, same round proportions. Exactly two small movement cards in front of each side and one exchange card beside the board (five cards total), cards show small movement diagrams with gold square target patterns, no text. A warm elegant dark-navy HOG lounge softly blurred in background, board and pieces dominate foreground, cards large enough recognizable; camera at tasteful three-quarter angle making grid count readable. Tactile polished navy leather, walnut wood, finely brushed gold inlay, friendly dramatic mood, consistent warm left light. No extra characters, no dice, no logos, no letters, numbers, watermark, UI, ornamental frame or text. Concrete playable game scene.
```

### 3. Geometrie und Wechselkarte korrigieren

Referenzen: erstes Katalogergebnis und das korrekte Brett.

```text
Precise correction of image1, keep the beautiful lounge, colors, light, walnut gold navy materials and friendly turquoise/orange Knuddel identity exactly. The playing board geometry in image1 is WRONG: the far row appears to have3 elongated fields. Replace the entire board surface with the EXACT5x5 board from image2 seen in perspective. FIVE rows, FIVE columns, 25 individual square fields, every row five equally sized fields in perspective. Two temple fields centered in the opposite home rows. Do not merge any fields behind pieces. Place the existing orange master and3students and turquoise master and3students in plausible individual cells on this5x5 board, none overlapcellboundaries, round proportional figures. Keep5 movement cards aroundboard, but REPLACE the illustrated arrow exchange card with a genuine navy movement-pattern card: five-by-five small squares, pale ivory center starting square, two gold destination squares two rows forward and one rowbackward (Tiger). The other cards show genuine movementpatterns with center ivory and2-4gold destination squares. No painted Knuddels or arrows on the cards. Keep no text/numbers/logos. Polish the composition; board geometry must be exact 5x5.
```

### 4. Fehlende Feldkante gezielt ergänzen

Referenzen: zweites Katalogergebnis und das korrekte Brett. Dieses Ergebnis ist das übernommene Katalogmotiv.

```text
One very precise local edit to image1, preserve everything else pixel-faithfully. The far TOP ROW of the board is incorrect: its LEFTMOST field is elongated across two columns. Split that one elongated top-left field into TWO individual square fields, by adding the missing GOLD VERTICAL DIVIDER directly beneath the orange student, continuing the column divider that is already visible in all lower four rows. The top row must now have EXACTLY FIVE same-width cells just like each other row: columns 1,2,3,4,5. The orange student at top left sits entirely within cell1 (move it slightly left if needed); gold vertical boundary between cells1and2 must remain visibly identifiable. Do not change middle temple cell3, right cells4and5, or any lower rows. Check each row has five and the board total is25 squares. Make the lower home temple engraving just visible around/under turquoise master. All other composition, colors, Knuddel identity, lounge, five cards and illumination unchanged. No text.
```
