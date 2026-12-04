# Vorschau aufnehmen

Vom Repository-Stamm auf Windows mit dem SDK aus `project/verwaltung/global.json`:

```powershell
$env:VERWALTUNG_VORSCHAU = "$PWD/project/verwaltung/docs/screenshots"
dotnet test project/verwaltung/tests/MischWerk.Verwaltung.UiTests -c Release --filter "FullyQualifiedName~VorschauTests.Vorschau"
Remove-Item Env:VERWALTUNG_VORSCHAU
```

Der Oberflächentest „Vorschau rendert alle Ansichten der echten Anwendung mit synthetischen Daten“ rendert die tatsächlichen WPF-Ansichten einschließlich der eigenen Titelleiste mit `RenderTargetBitmap` bei 1280 × 800 in den Ordner aus `VERWALTUNG_VORSCHAU`: Übersicht, Berechtigungen, Profilzuordnung, Inhaberrechte, DJ-Zugänge, Wunschregie, Kontoerstellung und Anmeldung. Für eine reine Vorschau ohne Änderung der versionierten Bilder `VERWALTUNG_VORSCHAU` auf einen Ordner unter `build/verwaltung/` setzen, etwa `"$PWD/build/verwaltung/screenshots"`. Zulässig sind nur absolute Ziele in diesen beiden Ablagen; relative und alle anderen Ziele lehnt der Test ab. Ohne die Variable entstehen die Aufnahmen in einem eigenen Prüfordner unter `build/verwaltung/tests/`, werden auf ihre Größe geprüft und wieder gelöscht.

Die Anmeldung wird mit 460 Pixel Breite und ihrer tatsächlich benötigten Inhaltshöhe aufgenommen. Es wird kein aktiver Desktop aufgenommen. Ausschließlich die synthetischen `example.invalid`-Konten aus `tests/MischWerk.Verwaltung.Tests/FixtureBackend.cs` werden dargestellt. Der Test lädt dieselbe zentrale Stildatei wie die Anwendung. Die Oberflächentests berücksichtigen außerdem die kleinere Inhaltsgröße 1040 × 660 und prüfen, dass Speicheraktionen bei der Mindestfenstergröße 1040 × 700 innerhalb der Arbeitsfläche bleiben. Eine manuelle Tastatur-, Bildschirmleser- und Mehrmonitorabnahme ersetzt das nicht.

![Übersicht mit synthetischem Inhaberkonto](screenshots/verwaltung-uebersicht.png)

![Profilzuordnung zwischen Konto und Teamprofil mit synthetischen Daten](screenshots/verwaltung-profilzuordnung.png)

![DJ-Zugang mit synthetischem Konto](screenshots/verwaltung-dj-zugaenge.png)

![Knuddels-Zuordnung für die Wunschregie mit synthetischem Nick](screenshots/verwaltung-wunschregie.png)

![Konto anlegen ohne Arbeitsrechte](screenshots/verwaltung-konto-anlegen.png)

Die Vorschaukachel der Stamm-README wird aus den Bereichsaufnahmen mit `node project/tools/render-previews.mjs verwaltung` im Repository-Stamm erzeugt und unter `docs/screenshots/readme-vorschau.jpg` abgelegt.
