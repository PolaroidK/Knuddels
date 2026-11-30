# Knuddelkatapult – Materialkanten

Stand: 31. Oktober 2026. Drei transparente PNGs wurden mit dem eingebauten Imagegen-Werkzeug erzeugt, geprüft und unverändert in das Spielpaket kopiert. Die Motivvorgaben sind unten inhaltlich festgehalten. Kein CLI-Fallback. Die Originalfiguren und der Gartenhintergrund bleiben erhalten.

| Material | Gespeicherte Datei im Repository |
|---|---|
| Holz | `project/src/client/games/knuddelkatapult/assets/block-wood-v3.png` |
| Stein | `project/src/client/games/knuddelkatapult/assets/block-stone-v3.png` |
| Glas | `project/src/client/games/knuddelkatapult/assets/block-glass-v3.png` |

Alle drei Dateien haben 1.254 × 1.254 Pixel und einen echten Alphakanal. `katapult-materials.js` projiziert die acht äußeren Randbereiche auf die vorhandenen rechteckigen Kollisionskörper. Die Kantenstärke bleibt in Weltmaßen konstant; Holzfasern folgen der Balkenrichtung. Der bestehende Materialatlas liefert weiterhin die gekachelten Vorderflächen und die Mauerfugen verankerter Steine. Die neue Rasterkante ersetzt die vorherigen CSS-Innenverläufe. Transparente Renderabstände werden ausschließlich beim Anzeigen ausgespart; die Original-PNGs werden nicht nachbearbeitet.

## Gemeinsamer Gestaltungsauftrag

```text
Use case: stylized-concept.
Asset type: final transparent PNG game sprite for a premium side-view miniature physics puzzle.
One square solid material block, perfectly straight-on, front face parallel to the image, orthographic camera. Axis-aligned outer silhouette fills approximately 94% of a square canvas. Thick modeled chamfered edges remain INSIDE that silhouette. Keep corner and bevel details in the outer approximately 12%; central approximately 76% remains a continuous material face suitable for separately projecting edges and surfaces. Warm upper-left lantern light, cool blue right rim, polished tactile game render matching a blue-hour lantern garden. Genuine transparency outside the block. No floor, cast floor shadow, scenery, characters, UI, text, logos or watermark.
```

## Materialvorgaben

```text
WOOD: Honey oak with rich horizontal grain, small knots, warm worn highlights, clearly modeled chamfers, visible end grain at the ends, shaded lower and right edges. A solid timber block with a substantial readable edge.

STONE: Dense cool gray-blue granite, mineral grain, restrained natural cracks, chipped irregular bevels and fractured corner facets. Warm light on upper and left edges, deep cool shaded lower and right edges. A heavy solid stone block.

GLASS: Thick clear pale aquamarine glass slab, genuine transparent center, strongly readable beveled perimeter with double refraction, warm lantern glints and cool cyan edges. The scene underneath must remain visible through the center. No opaque cyan fill or checkerboard.
```

Die ausgesuchten Grafiken wurden auch in den tatsächlichen Levelkonstruktionen geprüft. Ihre Beleuchtung, Kanten und Materialstärke sind Teil der Darstellung; Kollisionsmaße und Spielregeln ändern sich dadurch nicht.
