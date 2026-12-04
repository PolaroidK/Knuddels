# Vorschau und Grafiken

## Vorschau erneuern

Nach Einrichtung und Build im Arbeitsverzeichnis `project/browser-scripts` ausführen:

```powershell
npm run capture:preview
```

Der Aufruf führt dieselben vollständigen Browserprüfungen wie `test:acceptance` aus. Erst wenn alle erfolgreich sind, übernimmt er die in `UEBERBLICK.md` und Anleitung gezeigten Ansichten nach `docs/screenshots/`. Alle Testbilder und Ergebnisse liegen im Repository-Stamm unter `build/browser-scripts/browser-tests/`; der Lauf nennt den Pfad und löscht die vorherigen Dateien direkt. Microsoft Edge läuft headless mit einem neuen isolierten Profil bei 1280 × 900 Pixeln. Die vollständigen `dist/`-Scripts und die festgelegten lokalen jQuery-Bibliotheken laufen auf synthetischen Seiten; alle HTTP-Anfragen und Userscript-Transporte werden lokal beantwortet. Kein persönliches Browserprofil, echtes Konto oder externer Dienst wird verwendet. Der normale Browserprüflauf ändert die versionierten Bilder nicht. Die Strukturprüfung weist nicht eingebettete Bilder sowie Prüfberichte und Testprotokolle im Projektbestand ab.

Zusätzlich übernimmt derselbe erfolgreiche Aufnahmelauf `admincall-textstandard-schmal.png` nach `docs/screenshots/admincall-textstandard.png`. Diese Ansicht zeigt die Textpflege bei 390 × 900 Pixeln. Die hellen und dunklen Einstellungen sowie die Tastaturbedienung des Vorlageneditors werden im selben Browserlauf geprüft. Nach erfolgreicher gemeinsamer Auswertung wird außerdem `admincall-ae-auswertung.png` als echte Ansicht des bearbeitbaren Kommentarfelds mit synthetischen Daten übernommen. `admincall-verwarnung.png` zeigt zusätzlich die vollständige Bearbeitung mit bestätigtem kurzem Makrohinweis; derselbe erfolgreiche Aufnahmeweg übernimmt sie in den Screenshotordner. Nach allen bestandenen EMS-Prüfungen übernimmt er außerdem `ems-suchergebnisse.png` in denselben Screenshotordner.

Der erfolgreiche vollständige Aufnahmelauf übernimmt außerdem `foto-ki-pruefwert.png` nach `docs/screenshots/`. Die zugeschnittene echte Scriptansicht zeigt einen simulierten Wert von 0,04 % unter einer rein synthetischen Bild-Fixture. Es werden keine echten Fotos und keine externen KI-Abfragen für diese Aufnahme verwendet.

`admincall-protokollzeilen.png` zeigt übernommene Protokollzeilen mit künstlichen Angaben. Der externe Seitenkopf wird in den isolierten Aufnahmen durch eine dunkle künstliche Fläche vertreten.

## PNG-Header und Herkunft

`assets/browser-scripts-header.png` ist die mit dem eingebauten `image_gen` neu erzeugte Rastergrafik für den allgemeinen BrowserScripts-Auftritt. Auf ausdrücklichen Wunsch wurde der bisherige dunkle Header am 22. November 2026 durch die helle Illustration mit Browseroberfläche, Scriptklammern, Mauszeiger und violetten Bedienelementen ersetzt. Die PNG-Datei misst 2172 × 724 Pixel und wurde aus der generierten Originaldatei `exec-760f9012-a967-4cc5-a29e-2a9a2bd712ac.png` unverändert ins Projekt kopiert. Sie ist eine gestaltete Grafik, kein Screenshot einer laufenden Anwendung. Das vorherige Headerbild bleibt über die Git-Historie nachvollziehbar; die generierte Originaldatei bleibt am Speicherort des Bildwerkzeugs erhalten. Die ursprüngliche 94 × 94-Grafik `browser-scripts.png` bleibt als Quelle der vorhandenen eingebetteten ICO-Scripticons erhalten. Die Scripticons wurden nicht verändert.

Finaler Prompt des eingebauten Werkzeugs, ohne CLI-/API-Fallback:

```text
Use case: ads-marketing
Asset type: finished raster banner for the README of the software repository BrowserScripts.
Primary request: a sophisticated, purposeful header image for a collection of personal browser userscripts. The image should instantly communicate browser customization, automation, and tidy workflows.
Composition/framing: very wide 3:1 banner, 2400 by 800 pixels or higher at the same aspect ratio; generous safe margins; one balanced, cohesive visual hierarchy that still reads at 390 pixels wide.
Scene/subject: a refined abstract browser workspace with a small set of layered browser-window surfaces and script brackets, a precise cursor and a subtle connected workflow. Abstract interface rows and cards, not a literal screenshot, and no fake readable code.
Style/medium: premium editorial technology illustration, clean architectural shapes with subtle dimensional depth, beautiful soft studio lighting and restrained material texture. Calm and intentional, visually polished rather than busy.
Color treatment: use the repository's existing violet accent in a predominantly light, warm off-white and deep ink composition; excellent title contrast, restrained accent color.
Text (verbatim): "BrowserScripts". Render this exact title prominently in beautifully set modern sans-serif typography. No subtitle or other text.
Constraints: genuinely generated raster artwork; neutral across websites; no Knuddels motif, no company/browser logos, no personal data, no stock-photo watermark. Avoid generic glowing gears, neon trails, busy matrix code, lens flares and illegible microtext. The image must stand on its own as a polished README header.
```

## Forum-PNG: Herkunft und Einbettung

Das auf ausdrückliche Nutzerkorrektur gewünschte gerenderte Rasterbild liegt unter `assets/forum-icon.png`: 128 × 128 Pixel, RGBA mit echtem transparentem Hintergrund und 32.671 Byte. Die Grafik wurde mit dem eingebauten `image_gen`-Werkzeug erzeugt und anschließend mit hochwertiger bikubischer Skalierung und unverändertem Alphakanal für die 40-Pixel-Kopfzeile verkleinert. Sie wurde nicht aus einem SVG gerastert. Das Originalmotiv zeigt zwei gelbe/violette Knuddel-artige Figuren im Gespräch; es ist eine erzeugte Projektgrafik und kein behauptetes offizielles Markenasset.

Der Build prüft PNG-Kennung, Maße, RGBA-Format und die Obergrenze von 64 KiB, bevor eine bestehende Auslieferung ersetzt wird. Er bettet das vollständige Bild als `data:image/png;base64,...` ein. Es gibt keine zusätzliche Bilddatei in `dist/`, keinen Bildabruf und keine neue Scriptberechtigung. Buildtests sichern eingebettete Bytegleichheit und den Erhalt des alten Stands bei ungültigem Bild ab. Browsertests prüfen tatsächliche PNG-Dekodierung, Originalmaße und die Anordnung in Hell/Dunkel und schmalen/breiten Ansichten. Das versionierte PNG ist die führende Build-Eingabe; eine erneute Bildgenerierung ist für einen frischen Klon nicht erforderlich.

Finaler Bildgenerierungsprompt (eingebautes Werkzeug, Transparenz aktiviert):

```text
Use case: logo-brand. Asset type: final raster PNG icon for the compact header of the Knuddels Forum userscript, displayed at 36–40 CSS pixels on both white and deep charcoal backgrounds. Primary request: a beautifully and carefully rendered, elegant Knuddels forum emblem, with the warm recognisable personality of Knuddels, NOT a generic messenger icon. Subject: two friendly rounded Knuddel-style mascots, one warm golden yellow and one soft lilac violet, close together in a balanced compact composition suggesting a friendly forum conversation. Rounded oval bodies, tiny cheerful eyes, subtle smile, softly tufted silhouette; friendly and grown-up, refined rather than childish. Style: premium meticulously rendered 3D raster illustration, smooth softly shaded satin materials, beautiful controlled highlights and soft dimensional contours, crisp antialiased silhouette, thoughtful professional app-icon art direction. Composition: one single isolated emblem, centered, square aspect ratio; the two mascots form one coherent compact mark, fill 82–88 percent of the canvas and remain easily recognisable at very small sizes. Transparent background, genuine alpha, no tile, no frame, no scene. Colors: warm golden yellow and sophisticated lilac/violet, subtle darker contour for readability on light backgrounds and restrained highlights for readability on dark backgrounds. No text, no letters, no small k, no SVG/vector/outline appearance, no flat line icon, no speech-bubble-only symbol, no oversized hard shadow, no white matte, no watermark, no multiple variants or contact sheet.
```

Die Vorschaukachel der Stamm-README wird aus den Bereichsaufnahmen mit `node project/tools/render-previews.mjs browser-scripts` im Repository-Stamm erzeugt und unter `docs/screenshots/readme-vorschau.jpg` abgelegt.

![Vorschaukachel der Stamm-README](screenshots/readme-vorschau.jpg)
