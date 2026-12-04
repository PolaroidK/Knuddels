# Entwicklung und Auslieferung

## Voraussetzungen

Windows x64, .NET 10 SDK und PowerShell 7. Das WiX-Toolset
(`WixToolset.Sdk` 6.0.2) für die MSI kommt beim Build über NuGet; ein lokal
installierter Installer-Compiler ist nicht nötig.

Ein frischer Klon benötigt nur diese Werkzeuge, keine persönlichen
Konfigurationen, GitHub-Secrets oder Signierschlüssel. Es ist keine private
Windows-Codesignierung eingerichtet; EXE und MSI sind unsigniert. Lokaler Build
und Teststufen funktionieren ohne GitHub-Anmeldung.

## Einrichtung

KCode Studio ist der Bereich `project/kcode-studio` des gemeinsamen Repositories
`PolaroidK/Knuddels`. Arbeitsverzeichnis für alle Befehle ist
`project/kcode-studio`, für die Teststufen der Repository-Stamm; das Werkzeug
unter `tools/` löst Bereichswurzel und Repository-Stamm selbst auf und hängt
nicht vom Aufrufverzeichnis ab. Die Projektmappe `KCodeStudio.slnx` fasst
Anwendung und Testprojekte zusammen.

Quellstart mit SDK, ohne Installation: `dotnet run --project src/KCodeStudio/KCodeStudio.csproj`.

## Aufbau

| Bereich | Inhalt |
| --- | --- |
| `src/KCodeStudio/KCodeStudio.csproj` | WPF-Projekt der Anwendung (EXE `KCode-Studio.exe`) |
| `src/KCodeStudio/Program.cs` | WPF-Einstieg und `--self-test` |
| `src/KCodeStudio/MainWindow.cs` | Fensterzustand und Ablaufsteuerung |
| `src/KCodeStudio/MainWindow.Layout.cs`, `MainWindow.Menus.cs` | Ansichtsaufbau und kontextabhängige Menüs |
| `src/KCodeStudio/MainWindow.Formatting.cs`, `MainWindow.Import.cs` | Editorformatierung und Import in das Dokument |
| `src/KCodeStudio/MainWindow.Preview.cs`, `MainWindow.Export.cs` | Vorschau und PNG-Export |
| `src/KCodeStudio/TargetProfile.cs` | Bestätigte Zielprofile und Fähigkeiten |
| `src/KCodeStudio/KCodeSerializer.cs`, `KCodeSerializer.Import.cs` | KCode-Ausgabe, Formatzustand und Parser |
| `KCodeStudio.slnx` | Projektmappe aus Anwendung und Testprojekten |
| `Directory.Build.props` | Versionsstelle `<Version>`, Hersteller, `<Product>`, `<ReleaseAsset>` und Ausgabeorte |
| `tests/` | xUnit-Tests `KCodeStudio.Tests` (mit den Abnahme-Tests der MSI) und Oberflächentests `KCodeStudio.UiTests` |
| `testplan.json` | Zuordnung der Pfade zu den Funktionstest-Einheiten (Stufe 3) |
| `assets/` | Bestehendes Logo und Windows-Icon |
| `installer/` | WiX-Projekt der MSI (`KCodeStudio.Installer.wixproj`, `Package.wxs`) und Offline-Kurzanleitung `INSTALLATION.txt` |
| `tools/` | Vorschauaufnahme `capture-preview.ps1` |
| `build/kcode-studio/bin/`, `build/kcode-studio/obj/` | SDK- und WiX-Ausgaben aller Projekte (Repository-Stamm), darunter die interne Publish-EXE unter `obj/KCodeStudio.Installer/publish/` |
| `build/kcode-studio/package/` | MSI eines lokalen Builds |
| `build/kcode-studio/abnahme-<Kennung>/` | Isolierter Prüfstand der Abnahme-Tests, danach gelöscht |
| `build/kcode-studio/installer-abnahme/<Version>/` | MSI-Builds der Installer-Abnahme (Baustein windows-release); daraus stammt die veröffentlichte MSI |

Releases-Ablage: Brieftaube ruft den veröffentlichten GitHub-Release nach
`<Dokumente>\Releases\Windows\KCode Studio\` ab; lokale Builds bleiben unter
`build/kcode-studio/`. Kein Skript dieses Bereichs legt etwas unter
`<Dokumente>\Releases` ab.

`Directory.Build.props` leitet `bin/` und `obj/` aller Projekte nach
`build/kcode-studio/` im Repository-Stamm um; im Bereich entstehen keine
Werkzeugausgaben; Testergebnisse liegen unter `build/kcode-studio/test-results/`.

## Bauen

Die MSI baut allein das WiX-Projekt (Baustein windows-release):

```powershell
dotnet build installer/KCodeStudio.Installer.wixproj -c Release --no-incremental -p:Version=1.1 -o ../../build/kcode-studio/package
```

Es veröffentlicht die Anwendung selbst als eigenständige `win-x64`-Ein-Datei-EXE
mit enthaltener .NET- und WPF-Laufzeit und verpackt sie mit der
Offline-Kurzanleitung ([INSTALLATION.txt](../installer/INSTALLATION.txt)) als
`README.txt`, der MIT-Lizenz als `LICENSE.txt` sowie den Lizenz- und
Drittherstellerhinweisen der gebündelten Laufzeit (`dotnet-LICENSE.TXT`,
`dotnet-THIRD-PARTY-NOTICES.TXT`, `windowsdesktop-LICENSE.txt`; das Ziel
`CopyRuntimeLicenses` in `src/KCodeStudio/KCodeStudio.csproj` kopiert sie aus `licenses/` neben
die EXE und bricht ab, wenn `licenses/` nicht den Texten der tatsächlich
aufgelösten Runtime-Packs entspricht; siehe
[Drittanbieterhinweise](../THIRD_PARTY_NOTICES.md)). `-p:Version=<Version>` setzt nur die
Paketversion; die Anwendung behält ihre Version aus `Directory.Build.props`.

Es gibt kein bereichseigenes Buildskript, keinen dauerhaften `dist/`-Ordner und
keine portable Auslieferung. Releases werden nur auf GitHub gebaut und
veröffentlicht.

## Prüfen

Vom Repository-Stamm:

```text
pwsh project/tools/dotnet-tests/Test-Stufen.ps1 -Bereich kcode-studio -Stufe 1
pwsh project/tools/dotnet-tests/Test-Stufen.ps1 -Bereich kcode-studio -Stufe 2
pwsh project/tools/dotnet-tests/Test-Stufen.ps1 -Bereich kcode-studio -Stufe 3 -Alle
pwsh project/tools/dotnet-tests/Test-Stufen.ps1 -Bereich kcode-studio -Stufe 4
```

Geprüft wird mit den xUnit-Projekten `tests/KCodeStudio.Tests` (KCode-Ausgabe)
und `tests/KCodeStudio.UiTests` (echtes, nie angezeigtes Hauptfenster) über den
Baustein `dotnet-tests`. Stufe 1 (`Grundlagen`) prüft die Zeilenenden aller
Zielprofile und die Zeichengrenzen der MyChannel-Ziele, Stufe 2 (`Grundtest`)
den Import formatierten KCodes im Editor und das Rendern von Editor, Ausgabe
und Vorschau. Stufe 3 führt die Einheiten aus `testplan.json` aus:
`serialisierung` (Channelverweise, Formate, Erkennung formatierten KCodes) und
`oberflaeche` (Menü-Matrix, MyChannel-Größen, Formatierungskorrekturen,
Bausteine, Links, Ausrichtung, Einfügen, Zielwechsel, Vorschau und Regenbogen);
ohne `-Alle` nur die seit `TEST_BASIS` beziehungsweise `origin/main`
geänderten. Alle Tests der Stufen 1 bis 3 verarbeiten künstliche Texte auf einem
eigenen WPF-Thread, zeigen kein Fenster an und verwenden weder die persönliche
Zwischenablage noch echte Knuddels-Verbindungen.

Stufe 4 führt zuerst den Abnahme-Test (`Abnahme`) aus: Er baut die MSI selbst
und prüft sie, ohne etwas zu installieren: UpgradeCode, Produktname, Hersteller
Solvex, Version, Installation für alle Benutzer, MajorUpgrade, genau eine
Startmenüverknüpfung und das Entfernen des früheren Inno-Setups. Eine
administrative Abbildung (`msiexec /a`) unter `build/kcode-studio/abnahme-<Kennung>/`
belegt die vollständige Dateiliste unter `Programme\Solvex\KCode Studio` samt
bytegleicher Kurzanleitung, MIT-Lizenz und Laufzeitlizenzen; `--self-test` prüft
aus der entpackten EXE die mitgelieferte WPF-Laufzeit ohne Fenster,
Zwischenablage oder persönliche Daten. Allein ausführen:
`dotnet test tests/KCodeStudio.Tests -c Release --filter Category=Abnahme`.

Danach führt Stufe 4 die Installer-Abnahme des Bausteins windows-release aus
(`pwsh project/tools/windows-release/Test-WindowsInstaller.ps1 -Bereich kcode-studio`).
Sie baut die MSI in einer älteren Version und in der aktuellen Version unter
`build/kcode-studio/installer-abnahme/<Version>/`; lokal bricht sie danach ab,
installiert wird nur auf einem isolierten GitHub-Runner.
Diese Prüfungen ersetzen keine produktive UAC-, Dialog-, DPI- oder
Knuddels-Abnahme.

Die MSI installiert für alle Benutzer mit Administratorrechten unter
`Program Files\Solvex\KCode Studio` (Hersteller Solvex, UpgradeCode
`F07EDAD1-FC94-47D1-B037-9E3AE85AFDA8`). Eine Installation des früheren
Inno-Setups (AppId `{F11345C7-B0C6-431A-8D20-0DECD0594C78}`, bis Version 1.0
unter `Program Files\KCode Studio`) sucht sie unter `<AppId>_is1` in HKLM
(64 und 32 Bit) und HKCU und entfernt sie vor dem Kopieren still mit deren
eigenem Deinstallationsprogramm (`RemoveOldSetup`, für HKCU `RemoveOldUserSetup`
im Konto des Installierenden). KCode Studio speichert keine Nutzerdaten; die
Registry wird nur gelesen.

Struktur, Dokumentnamen und Verweise des Bereichs prüft die Stammprüfung des
Repositorys. Lokale Prüfstände unter `build/kcode-studio/` löschen Tests und
Werkzeug direkt; ein Papierkorb ist nicht erforderlich.

## Vorschau

Der wiederholbare Aufnahmeweg der tatsächlichen Oberfläche steht in
[VORSCHAU.md](VORSCHAU.md).

## Version und Release

Der aktuelle Stand trägt die Produktversion **1.1**; maßgeblich ist `<Version>`
in `Directory.Build.props`, daraus leitet das SDK AssemblyVersion und
FileVersion ab. Produktname und EXE-Name bleiben bestehen. Hersteller ist
Solvex (`Company` und `Manufacturer` der MSI); die Kennung im Kennungsraum lautet
`de.solvex.kcodestudio`. Der Tag lautet `kcode-studio/v1.1`, der Release-Titel
„KCode Studio 1.1“, das einzige Asset `KCode-Studio-1.1.msi` (`<ReleaseAsset>`).
Den Text des Releases enthält [RELEASE_NOTES.md](RELEASE_NOTES.md), den Verlauf
[CHANGELOG.md](../CHANGELOG.md).

Der Tag muss `kcode-studio/v` plus Produktversion lauten. Der Release-Job prüft
am Tag mit dem Baustein release-stand (`project/tools/release_state.py --release`)
Versionsstelle und erste Zeile der Release-Notes, veröffentlicht mit
`gh release create --verify-tag` und gleicht danach mit dem Baustein
release-abgleich (`project/tools/release_assets.py`) das veröffentlichte Asset
per SHA-256 mit der abgenommenen MSI ab. Nach der Veröffentlichung legt Brieftaube die
MSI aus dem GitHub-Release unter `<Dokumente>\Releases\Windows\KCode Studio\`
ab. Ein lokal erfolgreicher Build belegt keinen aktuellen
GitHub-Release-Abgleich.

## CI

Der GitHub-Workflow des Bereichs ist `.github/workflows/kcode-studio-windows.yml`
im Repository-Stamm. Bei Änderungen am Bereich auf dem Hauptbranch und in Pull
Requests führt der Job „Teststufen 1 bis 3“ die Stufen 1 und 2 und die nach
`TEST_BASIS` ausgewählten Funktionstests aus und prüft danach, dass im Bereich
keine Werkzeugausgaben entstanden sind und der Quellstand unverändert ist.
Zum Veröffentlichen wird der Workflow manuell auf dem Tag
`kcode-studio/v<Version>` mit demselben Tag als Eingabe `tag` und mit `publish`
gestartet; ohne `publish` bleibt es ein Abnahmelauf. Nur wenn der Prüfweg grün
ist, prüft der Job „Stufe 4 und GitHub-Release“ den Tag (Baustein release-stand),
führt Stufe 4 aus (Abnahme-Test und Installer-Abnahme mit Installation, Update
und Deinstallation) und veröffentlicht genau die dabei gebaute und abgenommene
MSI aus `build/kcode-studio/installer-abnahme/<Version>/` im privaten
GitHub-Release `KCode Studio <Version>`; ein bereits vorhandener Release zum
Tag bricht den Lauf ab und wird nicht überschrieben. Zusätzliche Manifest- und
Prüfsummendateien werden nicht erzeugt; Actions-Artefakte werden nicht
hochgeladen.

Die Bereinigung von Actions-Artefakten erfolgt zentral für alle Bereiche über
`project/tools/cleanup-artifacts.cjs` im Repository-Stamm; dieser Bereich lädt
selbst keine Artefakte hoch.

## KCode-Verträge

Die [Support-Matrix](KCODE-UNTERSTUETZUNG.md) bleibt verbindlich für Zielprofile
sowie Import- und Ausgaberegeln. Die vollständige aktuelle Bedienung steht in
[BEDIENUNG.md](BEDIENUNG.md).
