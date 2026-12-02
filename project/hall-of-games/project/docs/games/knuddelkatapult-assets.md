# Knuddelkatapult – Grafikassets und Herkunft

Alle Grafiken dieser Notiz wurden mit dem eingebauten Imagegen-Werkzeug erzeugt, geprüft und unverändert in das Spielpaket übernommen. Kein CLI-Fallback, kein externer Bilddienst. Der Gartenhintergrund und die Original-Knuddel wurden nicht verändert. Hintergrund und Katalogmotiv sind in der [Spielbeschreibung](knuddelkatapult.md#grafiken-und-herkunft) dokumentiert.

## Materialatlas, Schleuder und Glaskugel

Der Materialatlas enthält vier gleich große Bereiche: Holz, Schiefer, Glas und verankertes Mauerwerk. Der Renderer kachelt diese in Weltmaßen, richtet Holzmaserung entlang der Bauteile aus und erhält die vorhandenen Kollisionsmaße. Die Schleuder behält ihre Bildproportionen; ihre Gummibänder werden an den sichtbaren Lederwicklungen befestigt. Die Glaskugel ist eine transparente Überlagerung über der unveränderten Originalfigur. Einträge werden über die zentrale Paketkennung geladen. Es wird kein Canvas oder WebGL verwendet.

### Materialatlas

Datei: `project/src/client/games/knuddelkatapult/assets/material-atlas-v2.png`

```text
Use case: stylized-concept. Asset type: production 2x2 MATERIAL TEXTURE ATLAS PNG for a premium miniature 2D physics game in a blue-hour lantern garden. Square image, EXACT four equal square panels meeting at the exact center, no gaps, no gutters, no borders around panels, no text or labels, nothing outside the four panels. Each panel is a straight-on orthographic, flat front surface, no perspective and no extruded silhouette. Upper-left quadrant: exquisitely detailed warm honey oak and walnut wood, horizontal natural long fibers, small elegant knots, subtle weathering, tactile polished grain, warm amber lantern sheen, no assembled planks. Upper-right quadrant: blue-slate stone, physically convincing fine mineral grain, restrained cracks, softly varied cool gray-blue tones, no masonry joints. Lower-left quadrant: pale aquamarine clear glass SURFACE, genuinely partly transparent alpha, restrained diagonal pale specular streaks, fine subtle scratches, clear-looking, no opaque cyan fill, no external background. Lower-right quadrant: anchored masonry texture, staggered horizontal rows of refined gray-blue stone blocks, dark inset mortar, small bevels and warm upper-left highlights with cool blue shaded edges, no surrounding environment. Cohesive high-end rendered game material quality, beautifully tactile restrained realism that fits a richly painted magical garden background. Surfaces fill each exact quadrant completely, continuous tile-like texture at edges. No objects, characters, birds, foliage, UI, logos, letters, frames, fake checkerboards or watermark.
```

### Holzschleuder

Datei: `project/src/client/games/knuddelkatapult/assets/slingshot-v2.png`

```text
Use case: stylized-concept. Asset type: final transparent PNG sprite for premium 2D side-view physics puzzle Knuddelkatapult. One exquisitely crafted wooden Y-shaped slingshot, isolated on genuine transparency, portrait 3:4 composition. Match a magical miniature lantern garden at blue hour: warm amber lantern illumination from upper left, cool navy blue moonlit rim on right. Polished detailed game render, tactile carved walnut and honey oak, rounded bevels, realistic wood grain and knots, dark leather bindings around the two tips, restrained aged-brass rivets and collars, leather-wrapped lower grip. Absolutely straight-on orthographic camera, no tilt or perspective, both tips at same height. Outer silhouette fills 88% width and 94% height. Symmetrical tips centered at x=18% and x=82%, y=15% of image; bottom reaches y=97%; central trunk x=50%. Broad open U gap between tips. No rubber band, no elastic, no pouch, no projectile, no character. Richly modeled 3D form with restrained soft ambient occlusion within wood, crisp detail readable at 100 pixels tall. No cast shadow on floor, no ground, scenery, pedestal, text, logo or watermark. Entire object completely visible, no clipping, actual transparent alpha outside object.
```

### Glaskugel

Datei: `project/src/client/games/knuddelkatapult/assets/glass-bubble-v2.png`

```text
Use case: stylized-concept. Asset type: final transparent PNG overlay sprite of one empty CLEAR GLASS BUBBLE for a premium miniature physics game. One perfect circular thin-walled glass sphere, straight-on orthographic view, centered in a square image and filling exactly 94% of its width and height, equal x/y size. Genuine transparent alpha both outside the sphere and THROUGH its large clean empty center: the center must be nearly completely transparent so a game character underneath remains clearly visible. Polished tactile material in a blue-hour magical lantern garden, refined warm amber reflected lantern glint along upper left rim, cool pale aquamarine right edge, delicate double refraction edge and one soft white specular highlight at upper-left. Fine tiny surface imperfections only near rim, subtle volume, premium 3D rendered material, crisp and beautiful at 48 pixels across. Friendly and magical but restrained. No scene reflected in center, no background, floor, shadow, opaque fill, checkerboard, character, text, logo, UI or watermark. The circle must be perfectly round, no stretching, no cut-off.
```

## Materialkanten

| Material | Gespeicherte Datei im Repository |
|---|---|
| Holz | `project/src/client/games/knuddelkatapult/assets/block-wood-v3.png` |
| Stein | `project/src/client/games/knuddelkatapult/assets/block-stone-v3.png` |
| Glas | `project/src/client/games/knuddelkatapult/assets/block-glass-v3.png` |

Alle drei Dateien haben 1.254 × 1.254 Pixel und einen echten Alphakanal. `katapult-materials.js` projiziert die acht äußeren Randbereiche auf die vorhandenen rechteckigen Kollisionskörper. Die Kantenstärke bleibt in Weltmaßen konstant; Holzfasern folgen der Balkenrichtung. Der bestehende Materialatlas liefert weiterhin die gekachelten Vorderflächen und die Mauerfugen verankerter Steine. Transparente Renderabstände werden ausschließlich beim Anzeigen ausgespart; die Original-PNGs werden nicht nachbearbeitet.

### Gemeinsamer Gestaltungsauftrag

```text
Use case: stylized-concept.
Asset type: final transparent PNG game sprite for a premium side-view miniature physics puzzle.
One square solid material block, perfectly straight-on, front face parallel to the image, orthographic camera. Axis-aligned outer silhouette fills approximately 94% of a square canvas. Thick modeled chamfered edges remain INSIDE that silhouette. Keep corner and bevel details in the outer approximately 12%; central approximately 76% remains a continuous material face suitable for separately projecting edges and surfaces. Warm upper-left lantern light, cool blue right rim, polished tactile game render matching a blue-hour lantern garden. Genuine transparency outside the block. No floor, cast floor shadow, scenery, characters, UI, text, logos or watermark.
```

### Materialvorgaben

```text
WOOD: Honey oak with rich horizontal grain, small knots, warm worn highlights, clearly modeled chamfers, visible end grain at the ends, shaded lower and right edges. A solid timber block with a substantial readable edge.

STONE: Dense cool gray-blue granite, mineral grain, restrained natural cracks, chipped irregular bevels and fractured corner facets. Warm light on upper and left edges, deep cool shaded lower and right edges. A heavy solid stone block.

GLASS: Thick clear pale aquamarine glass slab, genuine transparent center, strongly readable beveled perimeter with double refraction, warm lantern glints and cool cyan edges. The scene underneath must remain visible through the center. No opaque cyan fill or checkerboard.
```

Die ausgesuchten Grafiken wurden auch in den tatsächlichen Levelkonstruktionen geprüft. Ihre Beleuchtung, Kanten und Materialstärke sind Teil der Darstellung; Kollisionsmaße und Spielregeln ändern sich dadurch nicht.
