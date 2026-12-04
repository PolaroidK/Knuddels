# Vorschau erneuern

Voraussetzungen wie in [ENTWICKLUNG.md](ENTWICKLUNG.md). Aus dem Repository-Stamm:

```powershell
python project/mychannel-deploy/tools/capture_preview.py
python project/mychannel-deploy/tools/capture_preview.py --update
```

capture_preview.py rendert die echte WPF-Oberfläche mit synthetischen Daten
über RenderTargetBitmap: kein sichtbares Fenster, kein Tray, kein Lesen der
Produktkonfiguration und keine Verbindung. Das PNG ist 1040 × 760 Pixel groß.
Die Ausgabe liegt unter build/mychannel-deploy/previews/dashboard-beispiel.png.
Mit --update wird nach vollständiger Aufnahme und PNG-Prüfung das
Dokumentationsbild unter project/mychannel-deploy/docs/screenshots
ersetzt; das alte Bild wird direkt gelöscht.

## Dialogvorschauen

Die Dialogvorschauen entstehen aus demselben isolierten WPF-Vertragstest:

```powershell
dotnet run --project project/mychannel-deploy/tests/MyChannelDeploy.UiTests/MyChannelDeploy.UiTests.csproj -c Release -- --capture-ui-previews build/mychannel-deploy/previews/dialoge
```

Der Test verwendet eine eigene `Application` mit den tatsächlichen Ressourcen
aus `Theme.xaml` und ausschließlich synthetische Konten und Quellen. Der
Produktstart mit Tray, Instanzmutex und gespeicherter Konfiguration wird dabei
nicht ausgeführt. Die Fenster bleiben außerhalb des Desktops; PNGs entstehen
direkt aus ihren Visuals mit neutralen Beispielpfaden. Nach Sichtprüfung werden
`profile.png` und `zuordnung.png` als `profile-beispiel.png` und
`zuordnung-beispiel.png` unter `docs/screenshots/` des Bereichs übernommen.

Die Vorschaukachel der Stamm-README wird aus den Bereichsaufnahmen mit `node project/tools/render-previews.mjs mychannel-deploy` im Repository-Stamm erzeugt und unter `docs/screenshots/readme-vorschau.jpg` abgelegt.
