# Echte Vorschau erneuern

Unter Windows mit .NET SDK 10 und PowerShell 7 aus dem Arbeitsverzeichnis `project/anti-extremismus-tool` (das Skript löst seine Pfade selbst auf und kann von überall aufgerufen werden):

```powershell
./tools/capture-preview.ps1
```

Das Werkzeug startet das Oberflächen-Testprojekt `tests/AntiExtremismusTool.UiTests` über dessen eigenen Einstieg mit `--screenshot-output`; die xUnit-Tests selbst nutzen diesen Einstieg nicht. Sie lädt die echte `MainWindow`-Ansicht, verwendet ausschließlich einen neutralen erfundenen Text und führt den tatsächlichen Analyse-Handler aus. Ein eigener temporärer Wissenspfad unter `build/anti-extremismus-tool/` im Repository-Stamm ersetzt persönliche Profile. Es werden weder Fenster gezeigt noch F7, Infobereich oder Anmeldestart eingerichtet.

Die WPF-Darstellung einschließlich des tatsächlichen Hintergrunds wird mit 1230 × 900 Bildpunkten bei 96 DPI zunächst als PNG unter `build/anti-extremismus-tool/preview-*` gerendert. Erst nach erfolgreicher vollständiger Aufnahme und PNG-Prüfung ersetzt der Helfer `docs/screenshots/kontextpruefung-beispiel.png`; das alte Bild wird direkt gelöscht. Dieses Bild ist die einzige versionierte Aufnahme des Bereichs und die Vorschau in `UEBERBLICK.md`; keine Prüfbildsammlungen oder Prüfberichte versionieren.

Das Bild belegt die Darstellung des synthetischen Prüffalls. Es ersetzt weder eine fachliche Katalogabnahme noch die Prüfung von produktivem UAC, Autostart, realem F7 oder sämtlichen DPI-Konfigurationen. Keine Bilder vom aktiven Desktop und keine persönlichen Chats oder Wissensdateien übernehmen.

Die Vorschaukachel der Stamm-README wird aus den Bereichsaufnahmen mit `node project/tools/render-previews.mjs anti-extremismus-tool` im Repository-Stamm erzeugt und unter `docs/screenshots/readme-vorschau.jpg` abgelegt.
