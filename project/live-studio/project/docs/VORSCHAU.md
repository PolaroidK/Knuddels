# Vorschau und Aufnahmen des Live Studios

Arbeitsverzeichnis ist die Bereichswurzel `project/live-studio`. Einrichtung und Prüfung beschreibt [ENTWICKLUNG.md](ENTWICKLUNG.md).

## Interaktive Vorschau

`npm --prefix project run preview` öffnet das bestehende Studio mit einem isolierten Profil, synthetischer Bibliothek und simuliertem Audio. Es startet keine Sendung und verändert keine persönlichen Daten. Der Uhrklick öffnet das echte separate Liveinfo-Fenster; ausschließlich dafür werden DWD-ICON-Prognosen über Open-Meteo und die thematisch passenden RSS-Feeds von Tagesschau beziehungsweise Deutschlandfunk abgerufen. Ein Installer ist hierfür nicht erforderlich.

Die Vorschau (`scripts/studio-preview.cjs`) ersetzt weder die echte Audioprüfung noch eine Firebase-Anmeldung.

## Aufnahmen erneuern

```powershell
npm --prefix project run screenshots
```

`scripts/studio-preview.cjs --screenshots` rendert die echte Oberfläche verborgen im Offscreen-Fenster mit synthetischem Musikbestand ohne öffentliche Sendung und schreibt die Aufnahme für README und Bereichsüberblick nach `build/live-studio/test-work/readme-candidate.png` im Repository-Stamm. Die Positionsansicht entsteht im Studio-Test als `studio-wish-positions-dark.png` beziehungsweise `-light.png` unter `build/live-studio/test-work/`. Geeignete Aufnahmen visuell prüfen und anschließend nach `project/docs/screenshots/` übernehmen; die bestehende Aufnahme vorher über den Papierkorb ersetzen. Keine Aufnahme des aktiven Nutzerdesktops und keine realen Konten oder Musikdateien verwenden.

## Kopfbanner und Symbol

Das Kopfbanner des Bereichsüberblicks (`project/assets/readme-header.png`) wird mit `pwsh -File project/scripts/New-ReadmeHeader.ps1` aus dem bestehenden Radio-Emblem erzeugt. Das versionierte Windows-Symbol `project/assets/radio.ico` entsteht zur Ressourcenpflege mit `python project/scripts/prepare-app-icon.py` (Pillow 12.3.0) aus demselben Emblem; reguläre Builds verwenden die versionierte Datei.
