# Knuddelnetz – Assets und Reproduktion

Stand: 03.11.2026. Vor der Erstellung wurden bestehende Spielbretter, Würfel, Figuren, Katalogmotive und Wertungsblätter geprüft. Keine vorhandene Vorlage enthielt die benötigten Straßen-/Schienenanschlüsse und zwölf Ausgänge. Die gemeinsame Würfelarena bleibt erhalten; nur ihre regelbestimmenden Symbolflächen sind neu.

## Spielmaterial

[renderNetzAssets.py](../../tools/renderNetzAssets.py) erzeugt mit Python/Pillow aus `NetzTiles.js` und `NetzGeometry.js` die spielbezogenen PNGs unter `project/src/client/games/knuddelnetz/assets/`. Die Materialdarstellung der Kacheln liegt getrennt in [netzTileRenderer.py](../../tools/netzTileRenderer.py).

- `netz-board-v1.png`: 1216×1216, vollständiges Tableau mit zwölf integrierten Ausgängen; kein überlagerter permanenter Ausgangsmarker.
- `tiles/route-0.png` bis `route-14.png`: jeweils 320×320, Straße, Schiene, Überführung, Bahnhöfe und Spezialstücke. Die Überführung zeichnet eine sichtbare Brücke, Bahnhöfe eine gemeinsame Anschlussfläche.
- `dice/route-white-1.png` bis `route-white-6.png` und entsprechende rote Flächen: 320×320 für den zentral registrierten Würfelsatz `netz`.
- `netz-score-sheet-v1.png`: 800×440 mit sechs gedruckten Wertungskategorien. Zahlen werden an denselben Datenkoordinaten ergänzt.
- Ziel-, Auswahl-, Fehler- und Offenende-Markierungen: transparente PNGs für vorübergehende Zustände.

Aufruf im Repository: `python project/tools/renderNetzAssets.py`. Der Generator liest den kanonischen Formenkatalog; Druckbild und Regelkanten verwenden dieselben Daten. Der Build kopiert die Assets und erzeugt die Client-Regelmodule ausschließlich über `project/config/game-packages.js`.

### Überarbeitete Spielsteine vom 03.11.2026

Auf Wunsch nach einer stärkeren Annäherung an das Katalogmotiv wurden sämtliche 15 Kacheln und zwölf Würfelflächen neu gerendert. Die vormals flachen, doppelt umrandeten Elfenbeinflächen erhalten jetzt eine glasierte Oberfläche, abgerundete Fasen, eine schmale Seitenwand und weiche Kontaktschatten. Straßen zeigen dunklen Asphalt mit warmweißen Markierungen, Schienen braune Holzschwellen und erhabene Metallprofile. Die Überführung hat ein gesondertes Brückendeck mit Messinggeländern und Höhenschattierung; Bahnhöfe verwenden ein kleines Stationsgebäude mit Metalldach und Fenstern.

Die feste Draufsicht und alle Anschlussmittelpunkte bleiben erhalten. Die Randausgänge des Brett-PNGs verwenden dieselbe neue Streckenbreite. Kacheln werden intern dreifach größer gerendert und auf die bestehenden 320×320 px verkleinert. Materialkörnung und Licht sind deterministisch; keine externen Texturen und kein Laufzeit-Renderer werden benötigt. Bereits verwendete Teile bleiben mit „Gesetzt“ und deaktiviertem Zustand besser lesbar. Katalogmotiv, Nicklisten-Icon und Spielregeln wurden dabei erhalten.

## Katalogmotiv und Nicklisten-Icon

Das Katalogmotiv `project/src/client/assets/game-art/knuddelnetz.png` wurde mit dem eingebauten Bildwerkzeug erzeugt, 1448×1086 (4:3). Bildreferenzen waren der originale türkisfarbene Knuddel und das bestehende Knuddelmeister-Katalogmotiv. Die Originaldateien wurden erhalten. Das Motiv zeigt ein Straßen-/Schienentableau, Symbolwürfel, den nächsten Legeschritt sowie türkise und rosa Knuddel. Es ist eine Kataloginszenierung; das regelgenaue interaktive Tableau verwendet die separat reproduzierten Spielgrafiken.

Das zugehörige `project/src/client/assets/nicklist/knuddelnetz.png` ist ein proportional verkleinerter quadratischer Ausschnitt derselben Szene, exakt 64×64. Es enthält keine Schrift und verwendet kein fremdes Spielmotiv. Beide wurden in ihrer tatsächlichen Emulatorgröße betrachtet.

Bildprompt zur Reproduktion der verwendeten Regie:

> Use case: stylized-concept. One premium Hall of Games catalogue illustration, horizontal 4:3, no text. Use the supplied original turquoise Knuddel for the cloud-shaped character anatomy and the supplied Knuddelmeister card for the navy-and-brass lounge style. Show a close-up of a crafted 7×7 navy route board with warm brass on walnut. Ivory tiles carry readable roads with dashed centre lanes and railways with ties; matching routes connect rim exits, and an overpass separates road and rail. Turquoise and pink Knuddels remain secondary to the decisive tile-placement scene. Four cream symbol dice show route drawings without pips, letters or numbers. Keep the next tile and believable hand placement prominent. No chess pieces, crowns, cards, generic abstract grid, logos, text or watermark. Preserve proportional Knuddel anatomy and crisp, tactile game materials.

Gemeinsame Marken-, Rahmen-, Ergebnis- und Hilfekomponenten werden direkt referenziert. Es wurden keine vorhandenen Figurenfamilien oder fremden Spielgrafiken überschrieben.
