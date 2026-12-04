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

Die Anwendung liegt als Projekt `src/MyChannelDeploy/MyChannelDeploy.csproj`
mit dem Kern unter `src/MyChannelDeploy/Core/`, die Testprojekte unter
`tests/MyChannelDeploy.Tests/` und `tests/MyChannelDeploy.UiTests/`.

Sämtliche temporären Ausgaben liegen im Repository-Stamm unter
`build/mychannel-deploy/`: `Directory.Build.props` leitet `bin/` und
`obj/` je Projekt dorthin (`build/mychannel-deploy/bin/<Projekt>/`,
`build/mychannel-deploy/obj/<Projekt>/`); lokale MSI, Vorschauen und
Prüfstände liegen darunter (`package/`, `previews/`, `abnahme-*`,
`installer-probe/`, `installer-abnahme/`, `delivery/` im Release-Weg). Innerhalb von `project/mychannel-deploy/` entstehen keine
`bin/`, `obj/`, `build/` oder `dist/`; nur Pythons `__pycache__/` bleibt als
werkzeugeigener Cache ignoriert.

## Bauen

```powershell
dotnet build project/mychannel-deploy/installer/MyChannelDeploy.Installer.wixproj -c Release -p:Version=<Version> -o build/mychannel-deploy/package
```

Dieser eine Befehl erzeugt die vollständige MSI `MyChannel-Deploy-<Version>.msi`
(Name aus `<ReleaseAsset>`) unter `build/mychannel-deploy/package/`: Das Target `PublishApplication` veröffentlicht die Anwendung
als selbständige win-x64-Einzeldatei nach
`build/mychannel-deploy/obj/MyChannelDeploy.Installer/publish/`, `Package.wxs`
verpackt sie. Eine zusätzliche .NET-Installation ist nicht erforderlich. Die
MSI installiert für alle Benutzer (perMachine, Hersteller Solvex) nach
`C:\Program Files\Solvex\MyChannel Deploy`, legt Startmenü- und
Desktop-Verknüpfung an und setzt den Autostart-Wert `de.solvex.mychanneldeploy`
des installierenden Kontos; MajorUpgrade ersetzt ältere Versionen. Der
Installer ist bisher nicht Authenticode-signiert. Neue Pakete enthalten keine
Konten; `BundledProfileFile` weist der Build der Anwendung zurück (geprüft in
Stufe 4). Eigene Arbeitsdaten der Python-Werkzeuge werden über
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
| 4 | `Abnahme` | Die MSI entsteht kontenfrei aus unveränderten Quellen: genau `<ReleaseAsset>`, Version, Produktname und Hersteller in Anwendung und MSI, keine Profil- oder Zugangsdaten im Paket, abgewiesenes `BundledProfileFile`; danach die Installer-Abnahme des Bausteins windows-release (siehe CI) |

Stufe 3 wählt die Einheiten aus `testplan.json` gegen `TEST_BASIS`
beziehungsweise `origin/main`; `-Alle` führt alle aus. Der Python-Strukturtest
gehört zu Stufe 1 und läuft bei jedem Prüflauf: `tests/grundlagen/test_structure.py`
prüft die Bereichswurzel (UEBERBLICK.md samt Linkzielen, erlaubte Einträge,
Pflichtdateien, keine Ausgaben im Bereich, WiX-Vertrag). Stufe 4 baut lokal
die Installer, bricht aber vor der Installation ab; installiert wird nur auf
einem isolierten GitHub-Runner.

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

Der Workflow `.github/workflows/mychannel-deploy-windows.yml` prüft
Änderungen unter `project/mychannel-deploy/**`, an den Bausteinen
`dotnet-tests` und `testauswahl` sowie an der eigenen Workflow-Datei: Job
`check` mit dem Python-Strukturtest, den Stufen 1 bis 3 über
`Test-Stufen.ps1` (Stufe 3 gegen `TEST_BASIS` mit voller Historie), der
WPF-Vorschau ohne Benutzerprofil und dem unveränderten Quellstand des
Bereichs.

Der Release-Weg läuft nur per `workflow_dispatch` auf dem Tag
`mychannel-deploy/v<Version>` mit den Eingaben `tag` und `publish`; ein
Tag-Push startet keinen Lauf. Er prüft Tag, Versionsstelle und erste Zeile
der Release-Notes (Baustein release-stand), führt den Job `check` vollständig
aus und baut seine Auslieferung selbst: Stufe 4 über `Test-Stufen.ps1`
(Abnahme-Tests und Installer-Abnahme des Bausteins windows-release mit
Installation einer älteren Version, Update mit genau einem Uninstall-Eintrag
und Deinstallation), danach
`python project/mychannel-deploy/tests/installer_integration.py` mit genau der
MSI aus `build/mychannel-deploy/installer-abnahme/<Version>/` (installierte
WPF-Laufzeit, Hintergrundstart, Autostart, Entfernen des alten
Autostart-Werts und Deinstallation mit Datenerhalt). Beide Installationen sind
auf isolierte GitHub-gehostete Runner begrenzt. Nur mit `publish` legt der
Job `publish` den Release „MyChannel Deploy <Version>“ mit
`docs/RELEASE_NOTES.md` und allein `MyChannel-Deploy-<Version>.msi`
(`<ReleaseAsset>`) an; bestehende Releases werden nicht überschrieben.
Danach gleicht der Baustein release-abgleich das veröffentlichte Asset mit der
gebauten MSI ab. Artefakte aus anderen Läufen werden nicht übernommen; die
geprüfte MSI geht nur innerhalb des Laufs mit `retention-days: 1` an den
Veröffentlichungsjob. Es werden keine Repository-Secrets benötigt; nur der
Veröffentlichungsjob erhält `contents: write`. Echte produktive FTP-Zugriffe
bleiben davon getrennt.
