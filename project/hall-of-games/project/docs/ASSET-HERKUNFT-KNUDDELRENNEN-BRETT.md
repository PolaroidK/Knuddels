# Knuddelrennen – Brettvariante V2

Erstellt am 27.10.2026 mit dem eingebauten Bildwerkzeug (imagegen). Die vorhandenen Brett- und Muldenoriginale sowie Rennfiguren bleiben unverändert erhalten. Die neue Variante wird vom Rennen-Manifest geladen.

- Ziel: `project/src/client/assets/boards/knuddelrennen-raceboard-v2.png`
- Format: PNG, 1672 × 941 Pixel, RGB, ohne Transparenz.
- Bahnlängen 2 bis 12: **2, 4, 6, 8, 10, 12, 10, 8, 6, 4, 2** Mulden.
- Alle 72 Mulden wurden am fertigen Bild vermessen und durch den Pixeltest gegen die tatsächlich verwendeten Koordinaten geprüft.
- Figuren werden ausschließlich als dynamische Originalassets darüber bewegt. Mulden und Bahnnummern sind Bestandteil einer einzigen Brettgrafik.

## Ausgangsprompt

```text
Use case: precise-object-edit. Asset type: production raster board PNG for the existing Hall of Games Knuddelrennen game. Image 1 is the edit target and exact material/composition reference. Create a non-destructive derivative of this same premium navy marble and polished gold eleven-lane racing board, in the same wide 16:9 framing and near top-down perspective. Keep ALL 11 lanes, gold rails, round gold starting discs, black/white finish flags and surrounding dark velvet. No figures, dice or interface. Integrate PERMANENT numbered starting discs and concave progress wells into the board material as one rendered image, instead of pasted separate white cushions. The recessed wells must be dark navy with restrained gold inset rims, consistent lighting and material, clearly visible at small size. Precisely 11 lanes, labelled on their left gold starting discs from top to bottom: 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12. Legible dark engraved numerals, each exactly once. Progress-well counts per respective row MUST be 2,4,6,8,10,12,10,8,6,4,2 (72 wells total), excluding starting discs. Wells in each lane evenly spaced between horizontal 26% and 78% of the whole image, with the first at 26% and the final goal well at 78%. Lane center y percentages top to bottom approximately 9.67,16.90,23.70,30.92,38.15,45.38,53.88,60.68,68.34,76.41,87.04. Follow the actual lane perspective. The last well of every row visibly belongs to its finish area and flag. Keep the same eleven-lane geometry, realistic gold/navy material and elegant reference style. Do NOT add a title, extra words, rows, duplicate numerals, extra circles, icons, characters, logos, UI, watermark, arrows or selection markings. Everything permanent is baked into one coherent board PNG. Preserve the full uncropped board edges and output a wide 16:9 image.
```

## Erste Korrektur

```text
Edit target: the supplied Knuddelrennen board image. Keep the canvas, exact original board, camera, 11 lanes, starting-disc numerals 2 through 12, flags, blue stone texture, gold rails and lighting unchanged. Correct ONLY the progress-well arrangements. The existing image has incorrect counts on several rows. Remove/redraw wells as necessary so each labelled row has EXACTLY this count, excluding its numbered starting disc: row labelled 2 = TWO wells, row 3 = FOUR wells, row 4 = SIX wells, row 5 = EIGHT wells, row 6 = TEN wells, row 7 = TWELVE wells, row 8 = TEN wells, row 9 = EIGHT wells, row 10 = SIX wells, row 11 = FOUR wells, row 12 = TWO wells. This is symmetric 2 / 4 / 6 / 8 / 10 / 12 / 10 / 8 / 6 / 4 / 2. In the input row 2 currently has THREE (remove its middle well), row 3 has FIVE (remove one), row 5 has SEVEN (add one), row 6 has NINE (add one), row 8 has EIGHT (add two), row 9 has SIX (add two), row 10 has FIVE (add one), row 11 has THREE (add one). Rows 4, 7 and 12 already have the required counts; preserve their counts. Lay out each row's required wells with balanced spacing and a common final goal column matching perspective. Do NOT add an extra goal well beyond the specified count. The final goal well is included in the count. A numbered starting disc is not a progress well. No extra decorative circles anywhere in the lanes. Maintain integrated dark navy concave bowls with gold rims, no white cushions, and keep every other part of this board unchanged. Count every row carefully before finalizing. Preserve the exact wide aspect ratio.
```

## Abschließende Korrektur

```text
Perform ONLY these FOUR precise small edits to the supplied 1672×941 board, preserving all other pixels, eleven lanes, numerals, flags, material and existing wells: (1) Row labelled 3 currently has five bowls. Remove the central bowl near pixel (870,160), restoring matching blue stone there. Four bowls must remain. (2) Row labelled 11 currently has five bowls. Remove the central bowl near pixel (873,726), restoring matching blue stone there. Four bowls must remain. (3) Row labelled 5 currently has seven bowls. Add exactly ONE matching navy concave gold-rim bowl centered near pixel (375,296), in the empty space between the starting disc and the current first bowl. Eight bowls must result. (4) Row labelled 9 currently has seven bowls. Add exactly ONE matching bowl centered near pixel (375,576), in the empty space between its starting disc and its current first bowl. Eight bowls must result. Do not move or add anything else. Do not redraw the entire board. All remaining rows already have correct counts and MUST stay unchanged. No extra decorative circles. Do not change numerals or crop the image.
```

Die ersten beiden Varianten hatten falsche Muldenzahlen und wurden nicht ins Projekt übernommen. Verwendet wurde ausschließlich die abschließende geprüfte Variante. Das Erzeugen der Rastergrafik erfolgte über imagegen; die nachfolgende Pixelprüfung liest das Bild nur und verändert es nicht.
