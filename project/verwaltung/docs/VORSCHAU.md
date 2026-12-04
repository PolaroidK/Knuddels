# Vorschau aufnehmen

Befehle in der Bereichswurzel `project/verwaltung` ausführen.

```powershell
./scripts/Test-Repository.ps1 -Screenshots
./scripts/Test-Repository.ps1 -PreviewScreenshots
```

`./scripts/Test-Repository.ps1 -Screenshots` rendert die tatsächlichen WPF-Ansichten einschließlich der eigenen Titelleiste mit `RenderTargetBitmap` bei 1280 × 800 nach `docs/screenshots/`: Übersicht, Berechtigungen, Profilzuordnung, Inhaberrechte, DJ-Zugänge, Wunschregie, Kontoerstellung und Anmeldung. `-PreviewScreenshots` schreibt dieselben Aufnahmen als reine Vorschau nach `build/verwaltung/screenshots/` im Repository-Stamm, ohne die versionierten Bilder zu verändern. Das Skript übergibt jeweils einen aus seinem eigenen Ort gebildeten absoluten Pfad; das Prüfprogramm lehnt relative Ziele und alle Ziele außerhalb dieser beiden Ablagen ab.

Die Anmeldung wird mit 460 Pixel Breite und ihrer tatsächlich benötigten Inhaltshöhe aufgenommen. Es wird kein aktiver Desktop aufgenommen. Ausschließlich die synthetischen `example.invalid`-Konten aus `FixtureBackend.cs` werden dargestellt. Das Prüfprogramm lädt dieselbe zentrale Stildatei wie die Anwendung. Die Prüfungen berücksichtigen außerdem die kleinere Inhaltsgröße 1040 × 660 und prüfen, dass Speicheraktionen bei der Mindestfenstergröße 1040 × 700 innerhalb der Arbeitsfläche bleiben. Eine manuelle Tastatur-, Bildschirmleser- und Mehrmonitorabnahme ersetzt das nicht.

![Übersicht mit synthetischem Inhaberkonto](screenshots/verwaltung-uebersicht.png)

![Profilzuordnung zwischen Konto und Teamprofil mit synthetischen Daten](screenshots/verwaltung-profilzuordnung.png)

![DJ-Zugang mit synthetischem Konto](screenshots/verwaltung-dj-zugaenge.png)

![Knuddels-Zuordnung für die Wunschregie mit synthetischem Nick](screenshots/verwaltung-wunschregie.png)

![Konto anlegen ohne Arbeitsrechte](screenshots/verwaltung-konto-anlegen.png)

Die Vorschaukachel der Stamm-README wird aus den Bereichsaufnahmen mit `node project/tools/render-previews.mjs verwaltung` im Repository-Stamm erzeugt und unter `docs/screenshots/readme-vorschau.jpg` abgelegt.
