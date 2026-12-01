# Logo und Symbolgrößen

Die verbindliche Logoquelle ist das echte Rasterbild
`project/src/knuddels_hotkeys/assets/app-quickkeys-wpf.png` mit Alphakanal.
Es gibt keine SVG-Quelle. Das neue Q-Tastensymbol mit Ausgabe-Pfeil wurde
mit der integrierten Bildgenerierung erstellt und anschließend auf die
bereits vorhandene Indigo-/Blaupalette der Anwendung abgestimmt.
Die ursprünglichen Farben in App.xaml bleiben unverändert.

| Verwendung | Darstellung |
| --- | --- |
| Hauptfenster | PNG, 72 × 72 DIP, ohne zusätzlichen Rahmen und ohne Ausschnitt |
| Merkhilfe | PNG, 22 × 22 DIP |
| Teamleiter-Menü | PNG, 24 × 24 DIP |
| UEBERBLICK.md | PNG, 160 Pixel Breite |
| Setup-Assistent | PNG im Kopf; unverzerrte Einpassung derselben Quelle ins Hochformat für die Seitenfläche |
| Fenster, Desktop, Tray und Installer | Gemeinsames Windows-ICO mit passenden Größen |

Der Build erzeugt das ICO reproduzierbar aus der PNG-Quelle (aus `project/quickkeys/project`):

```powershell
dotnet run --project tools/BrandAssets/BrandAssets.csproj -c Release -- src/knuddels_hotkeys/assets/app-quickkeys-wpf.png src/knuddels_hotkeys/assets/app-quickkeys-wpf.ico
```

Es enthält 32-Bit-Bildrahmen in 16, 20, 24, 32, 40, 48, 64, 128 und 256 Pixeln.
Das Tray wählt die zur Windows-Skalierung passende kleine Symbolgröße.
Die Formatumwandlung verändert die PNG-Quelle nicht. Nach einem Logowechsel
ICO und [echte Vorschau](VORSCHAU.md) gemeinsam erneuern und prüfen.

Die technische Hochformat-Einpassung für den Installer wird ausschließlich im
Repository-Stamm unter `build/quickkeys/branding/setup-wizard.png` erzeugt und
nicht als zweite Logoquelle gepflegt.

## Verwendete Bild-Prompts

Werkzeug: integrierte Bildgenerierung, kein API-/CLI-Fallback. Motivauftrag:

> Create a production-ready raster PNG application logo for Knuddels QuickKeys,
> a global keyboard-shortcut and reusable text-snippet utility. One single
> rounded keyboard keycap containing a highly legible stylized Q with an
> integrated output arrow. Crisp substantial shapes, restrained dimensional
> shading, recognizable at 16/24/32 pixels. One square transparent PNG,
> no wordmark, no SVG, no mockup, no lightning bolt or extra objects.

Die maßgebliche Farbanpassung lautete:

> Preserve the Q monogram, integrated output arrow, single rounded keycap
> silhouette, composition and transparent alpha. Replace all teal and gold
> with the existing app palette: #0F131C, #181E2A, #5875DC, #7894FF,
> #9DB1FF and #F4F7FC. The output arrow is pale periwinkle blue, never yellow.
> No green, amber, gold or orange. Artwork occupies 88–92 percent of the canvas.

Abschließend wurden mit derselben Bildgenerierung die transparenten Außenränder
bereinigt, ohne Motiv und Farbpalette neu zu gestalten.
