# Entwicklung und Auslieferung

## Voraussetzungen

Windows x64, .NET-10-SDK und Python 3.14. Der Installer entsteht mit dem
WiX-Toolset als MSBuild-SDK `WixToolset.Sdk/6.0.2` aus NuGet; lokal
installierte Installer-Werkzeuge werden nicht benötigt. Es werden keine
Python-Pakete, NuGet-Drittbibliotheken in der Anwendung oder Maintainer-Secrets
benötigt; SDK, WiX und Runtimepakete werden über die Paketquellen des SDK
wiederhergestellt.

## Einrichtung

Der Bereich liegt im gemeinsamen Repository `PolaroidK/Knuddels` unter
`project/mychannel-deploy/`; Quellen, Tests, Werkzeuge und Fachanleitungen
liegen direkt in der Bereichswurzel. Alle Befehle gelten aus dem
Repository-Stamm:

```powershell
dotnet restore project/mychannel-deploy/tests/MyChannelDeploy.Tests/MyChannelDeploy.Tests.csproj
dotnet restore project/mychannel-deploy/tests/MyChannelDeploy.UiTests/MyChannelDeploy.UiTests.csproj
```

Die normale App startet vorhandene aktive Zuordnungen; ein normaler Start ist
keine isolierte Prüfung.

## Aufbau

Komponenten und Freigabevertrag beschreibt [ARCHITEKTUR.md](ARCHITEKTUR.md).

Sämtliche temporären Ausgaben liegen im Repository-Stamm unter
`build/mychannel-deploy/`: `Directory.Build.props` leitet `bin/` und
`obj/` je Projekt dorthin (`build/mychannel-deploy/bin/<Projekt>/`,
`build/mychannel-deploy/obj/<Projekt>/`); Paketierung, Vorschauen und
Testfixtures liegen darunter (`package-*`, `previews/`, `test-fixtures/`,
`installer-probe/`, `installer-abnahme/`). Innerhalb von `project/mychannel-deploy/` entstehen keine
`bin/`, `obj/`, `build/` oder `dist/`; nur Pythons `__pycache__/` bleibt als
werkzeugeigener Cache ignoriert.

## Bauen

```powershell
python project/mychannel-deploy/tools/build_exe.py
python project/mychannel-deploy/tools/build_exe.py --verify-release
```

Der vollständige Build führt die xUnit-Tests der Stufen 1 bis 3 beider
Testprojekte aus (`dotnet test`) und baut danach das
WiX-Projekt `installer/MyChannelDeploy.Installer.wixproj`. Allein

```powershell
dotnet build project/mychannel-deploy/installer/MyChannelDeploy.Installer.wixproj -c Release -p:Version=<Version>
```

erzeugt die vollständige MSI `MyChannel-Deploy-<Version>.msi` (Name aus
`<ReleaseAsset>`): Das Target `PublishApplication` veröffentlicht die Anwendung
als selbständige win-x64-Einzeldatei nach
`build/mychannel-deploy/obj/MyChannelDeploy.Installer/publish/`, `Package.wxs`
verpackt sie. Eine zusätzliche .NET-Installation ist nicht erforderlich. Die
MSI installiert für alle Benutzer (perMachine, Hersteller Solvex) nach
`C:\Program Files\Solvex\MyChannel Deploy`, legt Startmenü- und
Desktop-Verknüpfung an und setzt den Autostart-Wert `de.solvex.mychanneldeploy`
des installierenden Kontos; MajorUpgrade ersetzt ältere Versionen. Der
Installer ist bisher nicht Authenticode-signiert. Neue Pakete enthalten keine
Konten. Die alten Einbettungsoptionen und BundledProfileFile sind gesperrt.

build/mychannel-deploy/dist enthält die MSI und den internen release-manifest.json
mit Version, Dateiname, Quellhashes und Installer-SHA-256 (`--output-dir` wählt
einen anderen Ort). Ein vollständiges geprüftes Paar wird über einen Nachbarordner
mit Rücknahme bei Umbenennungsfehlern ausgetauscht. Fremde Dateien verhindern
den Austausch. Paketierungsordner und alte eigene Arbeitsdaten werden über
tools/remove_path.py direkt gelöscht; ein Papierkorb ist nicht
erforderlich. Kurzlebige Klartextkopien beim privaten Rückschreiben werden
ebenfalls ohne Papierkorb entfernt.

## Prüfen

Aus dem Repository-Stamm; .NET über den gemeinsamen Baustein `dotnet-tests`,
Python mit `unittest`:

```powershell
pwsh project/tools/dotnet-tests/Test-Stufen.ps1 -Bereich mychannel-deploy -Stufe 1
pwsh project/tools/dotnet-tests/Test-Stufen.ps1 -Bereich mychannel-deploy -Stufe 2
pwsh project/tools/dotnet-tests/Test-Stufen.ps1 -Bereich mychannel-deploy -Stufe 3 [-Alle]
pwsh project/tools/dotnet-tests/Test-Stufen.ps1 -Bereich mychannel-deploy -Stufe 4
python -B -m unittest discover -s project/mychannel-deploy/tests/grundlagen -t project/mychannel-deploy
python -B -m unittest discover -s project/mychannel-deploy/tools -p "test_*.py"
python -B -m unittest discover -s project/mychannel-deploy/tools/ci -p "test_*.py"
```

Die xUnit-Projekte `tests/MyChannelDeploy.Tests` (Core, Freigabe, Import) und
`tests/MyChannelDeploy.UiTests` (echte WPF-Fenster) kennzeichnen jeden Test mit
genau einer Kategorie:

| Stufe | Kategorie | Inhalt |
| --- | --- | --- |
| 1 | `Grundlagen` | DPAPI-geschützte FTP-Profile und einmalige Übernahme des bisherigen Datenordners unter die Solvex-Kennung |
| 2 | `Grundtest` | Eine geprüfte Freigabe wird über echte FTP-Anfragen an einen isolierten Server auf 127.0.0.1 mit synthetischem Konto bytegleich übertragen, samt Löschabgleich und ohne Freigabedatei auf dem Server |
| 3 | `Funktion:abgleich` | Serverabgleich, SHA-256 bei gleicher oder unbekannter Größe, Uploadplanung, Pfadgrenzen, stabile dist-Überwachung und deutsche FTP-Fehlermeldungen |
| 3 | `Funktion:daten` | Zuordnungen, Verlauf und Profile alter Pakete |
| 3 | `Funktion:freigabe` | Freigabevertrag (Inventar, Versionen, Verknüpfungen) sowie Wiederholung und Deduplizierung nach Neustart |
| 3 | `Funktion:import` | Import und gezieltes Rückschreiben in die private `ftp.md` mit erhaltenen Bytes, Sperren und Konflikten |
| 3 | `Funktion:oberflaeche` | Import-, Profil-, Zuordnungs- und Hauptfenster mit gemeinsamem Rahmen, unbeschnittenen Kopfzeilen und bedienbarer Oberfläche bei langsamen Vorgängen |
| 4 | `Abnahme` | keine eigenen Tests; Stufe 4 führt die Installer-Abnahme aus (siehe CI) |

Stufe 3 wählt die Einheiten aus `testplan.json` gegen `TEST_BASIS`
beziehungsweise `origin/main`; `-Alle` führt alle aus. Die Python-Tests gehören
zu Stufe 1 und laufen bei jedem Prüflauf: `tests/grundlagen/test_structure.py`
prüft die Bereichswurzel (UEBERBLICK.md samt Linkzielen, erlaubte Einträge,
Pflichtdateien, keine Ausgaben im Bereich, WiX-Vertrag),
`tools/test_build_exe.py` die kontenfreie Paketierung und
`tools/ci/test_verified_candidate.py` den Releasekandidaten.

Beide Testprojekte haben einen eigenen Einstieg, den die Tests nicht nutzen:
`MyChannelDeploy.UiTests` nimmt mit `--capture-ui-previews` die Dialogvorschau
auf ([VORSCHAU.md](VORSCHAU.md)); `MyChannelDeploy.Tests` bietet die lesenden
Diagnosen `--inspect-import` und `--verify-ready`. Die alten Diagnoseoptionen
--ftp-smoke und --ftp-plan sind keine gewöhnlichen Tests und benötigen einen
gesonderten Auftrag.

### Abnahme

Abgenommen wird der Release-Build am echten Ziel; das Ergebnis steht im
Abschlussbericht, nicht im Repository.

- [ ] Installation der MSI: genau ein Eintrag „MyChannel Deploy“ unter „Installierte Apps“, Programm unter `C:\Program Files\Solvex\MyChannel Deploy`; ein früheres Inno-Setup ist still entfernt.
- [ ] Update von der Vorversion: Profile, Zuordnungen, Importe und Erfolgsbelege unter `%LOCALAPPDATA%\de.solvex.mychanneldeploy` bleiben lesbar.
- [ ] Erster Start: Fenster mit gemeinsamem Rahmen, Versionsangabe und Infobereich; der Autostart-Wert startet im Hintergrund.
- [ ] Eine beauftragte Freigabe einer UserApp wird genau einmal auf das zugeordnete FTP-Ziel übertragen.
- [ ] Ohne Netz: Fehlermeldung auf Deutsch, keine Teilfreigabe und kein Erfolgsbeleg.
- [ ] Deinstallation entfernt Programm, Verknüpfungen und Autostart-Wert; Benutzerdaten bleiben erhalten.

## Vorschau

Den Aufnahmeweg beschreibt [VORSCHAU.md](VORSCHAU.md).

## Version und Release

Version 1.2 steht in project/mychannel-deploy/Directory.Build.props;
der Tag lautet mychannel-deploy/v1.2. Die MSI-Produktfamilie bestimmt der
UpgradeCode `{DBCA380C-18CF-409F-B3F0-DA7AD09D635F}`; er bleibt für alle
Versionen gleich. Installiert wird nach `Program Files\Solvex\MyChannel Deploy`.
Das frühere Inno-Setup (bis Version 1.1, AppId
`{D7B23B42-0C98-47CD-8A2A-DAC3072F53A1}`, stets für alle Benutzer, bis 1.1 unter
`Program Files\MyChannel Deploy`) findet die MSI unter
`HKLM\Software\Microsoft\Windows\CurrentVersion\Uninstall\<AppId>_is1` und
entfernt es vor dem Kopieren still mit seinem eigenen Deinstallationsprogramm
(`/VERYSILENT /SUPPRESSMSGBOXES /NORESTART`); sie wartet höchstens eine Minute,
bis dessen Eintrag verschwunden ist. Benutzerdaten unter `%LOCALAPPDATA%`
bleiben unberührt. Den Text des Releases enthält [RELEASE_NOTES.md](RELEASE_NOTES.md),
den Verlauf [CHANGELOG.md](../CHANGELOG.md).

Releases werden nur auf GitHub gebaut und veröffentlicht. Brieftaube
(`de.solvex.brieftaube`) ruft den veröffentlichten GitHub-Release nach
`<Dokumente>\Releases\Windows\MyChannel Deploy\` ab; kein Werkzeug dieses
Bereichs legt dort ab. Lokale Builds bleiben unter `build/mychannel-deploy/`
und ersetzen keine Veröffentlichung.

## CI

Der Workflow `.github/workflows/mychannel-deploy-windows.yml` nutzt denselben
Buildweg und läuft bei Änderungen unter `project/mychannel-deploy/**`. Bei
vorhandenem passendem Versionstag `mychannel-deploy/v<Version>` am selben
Commit übergibt der Main-Build (Job `verify`) seine tatsächlich installierte MSI mit
internem Nachweis als Actions-Artefakt mit retention-days: 1. Der Tag-Lauf
(Job `release` desselben Workflows) verlangt den vollständigen erfolgreichen
Main-Lauf und dessen Installationsnachweis zum identischen Commit und übernimmt
genau diese geprüften Bytes. Er erzeugt keinen zweiten Installer. Er prüft
Quelle, Tag, Version und Digest erneut und veröffentlicht allein
`MyChannel-Deploy-<Version>.msi` (`<ReleaseAsset>`) im Release
„MyChannel Deploy <Version>“. Bestehende Releases werden nicht
überschrieben. Es werden keine Repository-Secrets benötigt; der Release-Job
verwendet ausschließlich das Workflow-Token. Die Actions-Artefakte bereinigt
die gemeinsame Bereinigung des Repositorys je Bereich; Release-Downloads sind
davon getrennt.

Die CI führt zusätzlich die Installer-Abnahme des Bausteins windows-release
(`pwsh project/tools/windows-release/Test-WindowsInstaller.ps1 -Bereich mychannel-deploy`:
Installation einer älteren Version, Update mit genau einem Uninstall-Eintrag,
Deinstallation) und danach python project/mychannel-deploy/tests/installer_integration.py
aus (installierte MSI, WPF-Laufzeit, Hintergrundstart, Autostart, Entfernen des
alten Autostart-Werts und Deinstallation mit Datenerhalt). Beide Aufrufe sind auf
isolierte GitHub-gehostete Runner begrenzt; lokal bauen sie höchstens und
brechen vor der Installation ab. Echte produktive FTP-Zugriffe bleiben davon getrennt.
