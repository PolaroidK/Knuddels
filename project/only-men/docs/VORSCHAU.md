# Vorschau aufnehmen und erneuern

Die versionierte Vorschau liegt unter
`docs/screenshots/onlymen-entdecken-beispieldaten.png`. Sie zeigt die
tatsächlich gebaute Entdecken-Oberfläche mit zwei sichtbaren synthetischen
Kontaktanzeigen. Alle drei Beteiligten, ihre Einwilligungen und Profile entstehen
ausschließlich im speicherinternen Testhelfer `tests/hilfen/plattform.js`; persönliche Konten,
FTP-Zugänge und lokale Emulator-Daten werden nicht verwendet.

## Aufnahme

In der Bereichswurzel `project/only-men` unter Windows mit Node.js 24 und installiertem Microsoft Edge:

```powershell
npm ci --ignore-scripts
npm run build
npm run capture:preview
```

`capture-preview.js` findet den aktuellen HTML-Einstieg anhand seiner berechneten
Cache-Kennung. Es startet einen nur an `127.0.0.1` gebundenen Dateiserver und einen
frischen unsichtbaren Edge-Kontext ohne gespeichertes Benutzerprofil. Externe
Browseranfragen werden blockiert. Die Aufnahme verwendet 760 × 780 Pixel bei
Skalierung 1, deutsche Sprache und die Zeitzone Europe/Berlin. Sie wartet auf beide
Anzeigen und die Schriften und prüft JavaScript-/HTTP-Fehler sowie horizontalen
Überlauf. Die separate Client-Suite prüft die echten Overlaygrößen und Mobilansichten.

Das Ergebnis entsteht zunächst im Repository-Stamm unter
`build/only-men/readme-preview/onlymen-entdecken-beispieldaten.png`. Server und Browser werden
auch bei Fehlern geschlossen. Die versionierte Vorschau bleibt unverändert.

## Geprüfte Aufnahme übernehmen

Zuerst das neue Bild öffnen und sichtbare Texte, Bilder, Beschnitt sowie das Fehlen
privater Daten prüfen. Erst nach einer erfolgreichen Aufnahme die alte Vorschau durch
die neue ersetzen; der bisherige Stand bleibt über die Git-Historie nachvollziehbar:

```powershell
$previewSource = (Resolve-Path -LiteralPath '../../build/only-men/readme-preview/onlymen-entdecken-beispieldaten.png').Path
$previewTarget = [IO.Path]::GetFullPath((Join-Path (Get-Location) 'docs/screenshots/onlymen-entdecken-beispieldaten.png'))
Copy-Item -LiteralPath $previewSource -Destination $previewTarget -Force
```

Danach `npm run check:structure` ausführen und das Bild gemeinsam
mit den betreffenden Quellen zur Versionskontrolle vormerken. Vorübergehende
Aufnahmeausgaben nach Abschluss direkt löschen. Der Workflow
`only-men-check.yml` erzeugt dieselbe Vorschau als Funktionsprüfung, überschreibt jedoch
keine Quellen und lädt keine Actions-Artefakte hoch. Die isolierte Aufnahme belegt keine Abnahme
im echten Knuddels-Client.

Die Vorschaukachel der Stamm-README wird aus den Bereichsaufnahmen mit `node project/tools/render-previews.mjs only-men` im Repository-Stamm erzeugt und unter `docs/screenshots/readme-vorschau.jpg` abgelegt.
