# Vorschau erneuern

Voraussetzungen: Windows x64, .NET 10 SDK und PowerShell 7. Im Arbeitsverzeichnis
`project/kcode-studio/project`:

```powershell
./tools/capture-preview.ps1
```

Das Werkzeug führt die vorhandenen Fach- und Oberflächenprüfungen aus und
rendert danach die tatsächliche WPF-Ansicht mit dem Ziel MyChannel-Thema und
synthetischem formatiertem Beispieltext. Es zeigt kein Fenster, übernimmt
nicht den aktiven Desktop und verwendet keine Zwischenablage oder persönlichen
Daten. Das echte Editor-, Vorschau- und Ausgabeverhalten stammt aus den
Anwendungskomponenten; eine Knuddels-Verbindung wird nicht aufgebaut.

Die Aufnahme ist 1080 × 800 Pixel bei 96 DPI groß und liegt unter
`docs/screenshots/kcode-studio-vorschau.png`; UEBERBLICK.md in der
Bereichswurzel zeigt sie als aktuelle Vorschau. Erst eine vollständig
erzeugte PNG ersetzt das vorherige Bild. Vorheriges Bild und temporäre Daten
entstehen unter `build/kcode-studio/` im Repository-Stamm und wandern lokal in
den Windows-Papierkorb. Normale Tests erzeugen kein dauerhaftes Vorschaubild.

Die Aufnahme belegt diesen konkreten Zustand. Sie ersetzt keine Abnahme
anderer DPI-Stufen, nativer Dialoge, Zwischenablage oder der Anzeige im
tatsächlichen Knuddels-Client. Nach sichtbaren Änderungen Aufnahme erneuern
und das Bild auf lesbare, vollständige Bereiche prüfen.
