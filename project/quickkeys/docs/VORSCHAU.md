# Vorschau ohne Windows-Eingriffe erzeugen

Mit Windows x64, .NET 10 SDK und PowerShell 7 aus `project/quickkeys`
(die Skripte lösen ihre Pfade selbst auf; Zwischenstände liegen im
Repository-Stamm unter `build/quickkeys/`):

```powershell
./tools/capture-preview.ps1
./tools/capture-preview.ps1 -TypingHelper
```

Das Werkzeug rendert die tatsächliche WPF-Hauptansicht in 1200 × 900 Pixeln
bei 96 DPI. Es verwendet die synthetischen mitgelieferten Standardbausteine;
der Status kennzeichnet ausdrücklich, dass keine Hotkeys registriert sind.
Die Aufnahme zeigt kein Fenster und übernimmt weder Desktop noch Fokus.

`--capture-preview <neue PNG-Datei>`, `--capture-typing-preview <neue PNG-Datei>`
und `--self-test` werden vor der
Elevation und der Instanzkommunikation behandelt. `MainWindow.CreatePreview`
lädt ausschließlich den Ansichtsaufbau und die übergebenen Standarddaten.
Es erzeugt keine `DesktopSession`: keine Hotkeys, Tray-Symbole, Autostart-
Abfragen, Eingaben, Zwischenablage oder persönlichen Konfigurationsdateien.
Ein zusätzlicher Regressionstest rendert diesen Weg tatsächlich.
Der Selbsttest prüft auch den Tastaturhelfer-Reiter ohne Zwischenablagezugriff
oder Eingaben. Dessen Aufnahme liegt unter
`docs/screenshots/quickkeys-tastaturhelfer.png`.

Die neue Aufnahme ersetzt erst nach erfolgreicher PNG-Prüfung
`docs/screenshots/quickkeys-1.0.png`. Ersetztes Bild und eigene temporäre
Dateien werden direkt gelöscht. Nach sichtbaren
Änderungen Bild erneuern und auf Lesbarkeit und vollständige Bereiche prüfen.

Die Vorschau belegt diesen konkreten Ansichtsstand. Andere DPI-Stufen,
produktive Hotkeys, native Dialoge, Autostart-Aufgaben und das echte Zielprogramm
bleiben davon getrennte Abnahmen.

Die Vorschaukachel der Stamm-README wird aus den Bereichsaufnahmen mit `node project/tools/render-previews.mjs quickkeys` im Repository-Stamm erzeugt und unter `docs/screenshots/readme-vorschau.jpg` abgelegt.
