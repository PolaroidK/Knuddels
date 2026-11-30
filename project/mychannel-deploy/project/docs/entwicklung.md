# Entwicklung und Auslieferung

## Werkzeuge und sauberer Klon

Windows x64, .NET-10-SDK, Python 3.14 und Inno Setup 6. Inno Setup wird über
PATH oder seine üblichen Installationspfade gefunden. Es werden keine
Python-Pakete, NuGet-Drittbibliotheken oder Maintainer-Secrets benötigt; SDK
und Runtimepakete werden über die Paketquellen des SDK wiederhergestellt.

Der Bereich liegt im gemeinsamen Repository `PolaroidK/Knuddels` unter
`project/mychannel-deploy/`; Quellen, Tests, Werkzeuge und Fachanleitungen
unter `project/mychannel-deploy/project/`. Alle Befehle gelten aus dem
Repository-Stamm:

```powershell
dotnet restore project/mychannel-deploy/project/tests/MyChannelDeploy.Core.Tests.csproj
dotnet run --project project/mychannel-deploy/project/tests/MyChannelDeploy.Core.Tests.csproj -c Release
python -m unittest discover -s project/mychannel-deploy/project/tests -p "test_*.py"
python project/mychannel-deploy/project/tests/ftp_integration.py
python project/mychannel-deploy/project/tools/capture_preview.py
python project/mychannel-deploy/project/tools/build_exe.py
python project/mychannel-deploy/project/tools/build_exe.py --verify-release
```

Die Python-Tests prüfen Paketierung, Releasekandidaten und die Struktur der
Bereichswurzel (`test_structure.py`: UEBERBLICK.md samt Linkzielen, erlaubte
Einträge, Pflichtdateien, keine Ausgaben im Bereich). Der vollständige Build
führt die Core-Tests bereits aus. Der FTP-Test benötigt deren zuvor gebauten
Stand und verwendet ausschließlich einen eigenen Server auf 127.0.0.1 mit
synthetischen Konten. Die alten Diagnoseoptionen --ftp-smoke und --ftp-plan
sind keine gewöhnlichen Tests und benötigen einen gesonderten Auftrag. Die
normale App startet vorhandene aktive Zuordnungen; ein normaler Start ist keine
isolierte Prüfung.

## Ausgabeorte

Sämtliche temporären Ausgaben liegen im Repository-Stamm unter
`build/mychannel-deploy/`: `project/Directory.Build.props` leitet `bin/` und
`obj/` je Projekt dorthin (`build/mychannel-deploy/bin/<Projekt>/`,
`build/mychannel-deploy/obj/<Projekt>/`); Paketierung, Vorschauen und
Testfixtures liegen darunter (`package-*`, `previews/`, `test-fixtures/`,
`installer-probe/`). Innerhalb von `project/mychannel-deploy/` entstehen keine
`bin/`, `obj/`, `build/` oder `dist/`; nur Pythons `__pycache__/` bleibt als
werkzeugeigener Cache ignoriert.

## Vorschau und Paketierung

capture_preview.py rendert die echte WPF-Oberfläche mit synthetischen Daten
über RenderTargetBitmap: kein sichtbares Fenster, kein Tray, kein Lesen der
Produktkonfiguration und keine Verbindung. Das PNG ist 1040 × 760 Pixel groß.
Die Ausgabe liegt unter build/mychannel-deploy/previews/dashboard-beispiel.png.
Mit --update wird nach vollständiger Aufnahme und PNG-Prüfung das
Dokumentationsbild unter project/mychannel-deploy/project/docs/screenshots
ersetzt; das alte Bild geht in den Papierkorb.

Die Dialogvorschauen entstehen aus demselben isolierten WPF-Vertragstest:

```powershell
dotnet run --project project/mychannel-deploy/project/tests/MyChannelDeploy.Core.Tests.csproj -c Release -- --capture-ui-previews build/mychannel-deploy/previews/dialoge
```

Der Test verwendet eine eigene `Application` mit den tatsächlichen Ressourcen
aus `Theme.xaml` und ausschließlich synthetische Konten und Quellen. Der
Produktstart mit Tray, Instanzmutex und gespeicherter Konfiguration wird dabei
nicht ausgeführt. Die Fenster bleiben außerhalb des Desktops; PNGs entstehen
direkt aus ihren Visuals mit neutralen Beispielpfaden. Nach Sichtprüfung werden
`profile.png` und `zuordnung.png` als `profile-beispiel.png` und
`zuordnung-beispiel.png` unter `project/docs/screenshots/` des Bereichs übernommen.

Version 1.0 steht in project/mychannel-deploy/project/Directory.Build.props;
der Tag lautet mychannel-deploy/v1.0. AppId und Installationspfad bleiben
bestehen. Der Build erzeugt intern unter build/mychannel-deploy/package-* ein
selbständiges win-x64-Programm und verpackt es mit Inno Setup. Eine zusätzliche
.NET-Installation ist nicht erforderlich. Der Installer ist bisher nicht
Authenticode-signiert. Neue Pakete enthalten keine Konten. Die alten
Einbettungsoptionen und BundledProfileFile sind gesperrt.

build/mychannel-deploy/dist enthält Setup und internen release-manifest.json
mit Version, Quellhashes und Installer-SHA-256 (`--output-dir` wählt einen
anderen Ort). Ein vollständiges geprüftes Paar wird über einen Nachbarordner
mit Rücknahme bei Umbenennungsfehlern ausgetauscht. Fremde Dateien verhindern
den Austausch. Paketierungsordner und alte gewöhnliche Arbeitsdaten gehen
lokal in den Papierkorb. Nur eigene temporäre Daten isolierter
GitHub-gehosteter Runner sind davon ausgenommen. Kurzlebige Klartextkopien
beim privaten Rückschreiben werden ohne Papierkorb entfernt.

## CI und Auslieferung

Der Workflow `.github/workflows/mychannel-deploy-windows.yml` nutzt denselben
Buildweg und läuft bei Änderungen unter `project/mychannel-deploy/**`. Bei
vorhandenem passendem Versionstag `mychannel-deploy/v<Version>` am selben
Commit übergibt der Main-Build seinen tatsächlich installierten Installer mit
internem Nachweis als Actions-Artefakt mit retention-days: 1. Der Tag-Lauf
verlangt den vollständigen erfolgreichen Main-Lauf und dessen
Installationsnachweis zum identischen Commit und übernimmt genau diese
geprüften Bytes. Er erzeugt keinen zweiten Installer. Er prüft Quelle, Tag,
Version und Digest erneut und veröffentlicht allein MyChannel-Deploy-Setup.exe
im Release „MyChannel Deploy <Version>“. Bestehende Releases werden nicht
überschrieben. Es werden keine Repository-Secrets benötigt; der Release-Job
verwendet ausschließlich das Workflow-Token. Die Actions-Artefakte bereinigt
die gemeinsame Bereinigung des Repositorys je Bereich; Release-Downloads sind
davon getrennt.

Bei gesondert beauftragter persönlicher Auslieferung gilt
<Dokumente>/Releases/Windows/MyChannel Deploy, über die Windows-Known-Folder-
Zuordnung aufgelöst. Lokale Ausgabe, persönliche Ablage und tatsächlicher
GitHub-Download müssen bytegleich sein. Ein lokaler Prüfbuild ersetzt die
persönliche Ausgabe nicht ungefragt.

Die CI führt zusätzlich python project/mychannel-deploy/project/tests/installer_integration.py
aus. Der Aufruf ist auf isolierte GitHub-gehostete Runner begrenzt und prüft
Setup, installierte Laufzeit, Hintergrundstart, Update, Autostart und
Deinstallation mit Datenerhalt. Lokal ohne isolierten Runner bricht er vor der
Installation ab. Echte produktive FTP-Zugriffe bleiben davon getrennt.
