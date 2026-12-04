# Entwicklung und Auslieferung

## Voraussetzungen

Windows 11 x64, .NET SDK 10 und PowerShell 7. Das WiX Toolset (`WixToolset.Sdk` 6.0.2) lädt das Installer-Projekt als NuGet-Paket; lokal installierte Installer-Werkzeuge sind nicht nötig. Der lokale Release-Build benötigt keine privaten Schlüssel, GitHub-Secrets oder Anmeldung.

## Einrichtung

Arbeitsverzeichnis für die Befehle ist `project/anti-extremismus-tool`; die Skripte unter `tools/` lösen Bereichswurzel, Repository-Stamm und Ausgabeort selbst auf und können von überall aufgerufen werden. Persönliche ignorierte Konfigurationen werden weder benötigt noch mitgepackt.

## Aufbau

| Bestandteil | Verantwortung |
| --- | --- |
| `src/AntiExtremismusTool.Core` | Katalogmodell, Regelauswertung und lokaler Wissensspeicher |
| `src/AntiExtremismusTool/MainWindow.xaml.cs` | Fensterlebenszyklus, Tastatur und Desktop-Anbindung |
| `MainWindow.Analysis.cs`, `MainWindow.Knowledge.cs`, `MainWindow.Results.cs` im selben Ordner | Analyseablauf, eigene Wissensansichten und Ergebnisdarstellung |
| `DesktopIntegration.cs` im App-Modul | Infobereich und native Windows-Hotkeys |
| `AutostartTask.cs` im App-Modul | Anmeldestart-Aufgabe, ausschließlich vom MSI-Setup über `--configure-autostart` gesteuert |
| `installer/AntiExtremismusTool.Installer.wixproj`, `installer/Package.wxs` | WiX-Projekt: veröffentlicht die Anwendung und erzeugt die unsignierte MSI |
| `tools/BrandAssets` | Größenableitungen aus dem bestehenden Logo |
| `tools/ReleaseFiles.psm1` | Pfadauflösung des Bereichs, Produktdaten aus `Directory.Build.props`, MSI-Identitätsprüfung, direkte Bereinigung eigener Dateien und isolierte native Selbsttests |
| `tests` | Core-Regressionen, Datenfehlerfälle und echte WPF-Ansichten mit synthetischen Daten |

`data/catalog.json` bleibt die einzige gepflegte eingebettete Katalogquelle; ihre Grundlage und Grenzen beschreibt [KATALOG.md](KATALOG.md). Die bisherige Auswertungslogik unter `tests/` bleibt ausschließlich als Regressionsreferenz erhalten. Keine dieser Strukturänderungen erweitert fachliche oder rechtliche Einordnungen.

Sämtliche temporären Ausgaben liegen im Repository-Stamm unter `build/anti-extremismus-tool/` (dort ignoriert): `Directory.Build.props` leitet `bin/` und `obj/` aller Projekte nach `bin/<Projekt>/` und `obj/<Projekt>/`; das WiX-Projekt veröffentlicht die Anwendung nach `obj/AntiExtremismusTool.Installer/publish/` (interne Ein-Datei-EXE, keine portable Auslieferung); der Build nutzt `package/` (MSI-Ausgabe), `installer-abnahme/` (Installer-Abnahme), `native-test-runtime/`, `test-runs/`, `ui-component-tests/`, `screenshot-tests/` und `preview-*` (Prüfstände der Tests und Werkzeuge). Innerhalb des Bereichs entstehen keine Werkzeugausgaben; `bin`, `obj`, `build` oder `dist` im Bereich meldet die Strukturprüfung.

## Bauen

```powershell
./Build.ps1
```

Der vollständige Weg prüft zuerst die Bereichsstruktur (`tools/check-structure.ps1`), erzeugt die Markenassets, führt Core-Regressionen und die echten WPF-Komponententests aus, veröffentlicht intern eine eigenständige Windows-EXE und prüft deren Produktmetadaten, temporäre Hotkeyregistrierung und eingebettetes Icon. `dotnet build installer/AntiExtremismusTool.Installer.wixproj -c Release -p:Version=<Version>` erzeugt allein die vollständige unsignierte MSI `AntiExtremismusTool-<Version>.msi` (Name aus `<ReleaseAsset>`) unter `build/anti-extremismus-tool/package/` im Repository-Stamm; Produktname (`<Product>`), Hersteller (`<Company>`) und Version stammen aus `Directory.Build.props`. Danach wird die MSI-Identität geprüft; die Paketausgabe enthält anschließend genau diese MSI.

Releases-Ablage: Brieftaube ruft den veröffentlichten GitHub-Release nach `<Dokumente>\Releases\Windows\AntiExtremismusTool\` ab; lokale Builds bleiben unter `build/anti-extremismus-tool/`. Dieses Build-Skript legt nichts unter `<Dokumente>\Releases` ab, und es gibt keine dauerhafte `dist/`-Kopie. `-SkipTests` ist nur für eine erneute Verpackung eines unveränderten, bereits geprüften Stands vorgesehen und warnt ausdrücklich; die CI verwendet es nicht.

## Prüfen

```powershell
./tools/check-structure.ps1
dotnet run --project tests/AntiExtremismusTool.Tests/AntiExtremismusTool.Tests.csproj -c Release
dotnet run --project tests/AntiExtremismusTool.UiTests/AntiExtremismusTool.UiTests.csproj -c Release
```

Die Strukturprüfung kontrolliert Pflichtdateien, erlaubte Einträge der Bereichswurzel, keine README-, AGENTS-, Regel- oder `.github`-Dateien im Bereich, keine Werkzeugausgaben im Bereich, die maßgebliche Produktversion und alle relativen Linkziele der `UEBERBLICK.md`. Die Core-Suite schützt Katalog, Suchnormalisierung, Kontextsignale, Wissensmigration, unbekannte Zusatzfelder, konkurrierende Änderungen und fehlerhafte Dateien. Die WPF-Suite verwendet die tatsächlichen Ansichten und Handler ohne sichtbares Fenster, Infobereich oder F7. Beide Testprogramme finden ihren Prüfordner von der eigenen Ausgabe unter `build/anti-extremismus-tool/` aus; `dotnet test` gibt es in diesem Bereich nicht. Eigene Testdaten werden nach dem Lauf direkt gelöscht; ein Papierkorb ist nicht erforderlich.

### Installer und Windows-Integration

Die MSI installiert immer für alle Benutzer (`perMachine`, UAC) nach `C:\Program Files\Solvex\Anti-Extremismus-Tool` mit Hersteller Solvex, Startmenüverknüpfung `AntiExtremismusTool` und den Laufzeitlizenzen unter `Lizenzen\`. `MajorUpgrade` über den festen UpgradeCode `{D04497E2-4550-4164-8501-D60353567EDE}` ersetzt ältere Versionen mit genau einem Eintrag unter „Installierte Apps“; ein Downgrade wird abgewiesen.

Übergang vom früheren Inno-Setup (AppId `{B143052B-D171-46F8-9CBA-32ED47DD786E}`, ausgeliefert bis Version 1.0 unter `Program Files\AntiExtremismusTool`): Die MSI liest den Uninstall-Eintrag `<AppId>_is1` in HKLM (64 und 32 Bit) sowie in HKCU (Installation per `/CURRENTUSER`) und ruft das frühere Deinstallationsprogramm still auf (`RemoveOldSetup` als System, `RemoveOldUserSetup` im Konto). Sie wartet höchstens eine Minute, bis der Eintrag verschwunden ist, und legt erst danach die gleichnamige Startmenüverknüpfung an. Die Registry wird nur gelesen; eigenes Wissen bleibt erhalten.

Der optionale Anmeldestart ist die Aufgabe `de.solvex.antiextremismustool` des installierenden Kontos mit interaktiver Anmeldung ohne gespeichertes Kennwort und dem bisherigen Runlevel. Die MSI ruft dafür nach dem Kopieren die installierte EXE mit `--configure-autostart <on|off|keep> <SID>` auf (`AUTOSTART=1`, `AUTOSTART=0`, ohne Angabe `keep`). `keep` übernimmt eine vorhandene Aufgabe, auch `AntiExtremismusTool (AET)` des früheren Setups, auf den neuen Ordner und dasselbe Konto. Das geschieht vor dem Entfernen des früheren Setups, weil dessen Deinstallation die alte Aufgabe löscht. Die endgültige Deinstallation entfernt beide Aufgaben. Ein Fehler beim Anmeldestart bricht die Installation nicht ab. Desktop-Verknüpfung und Programmstart nach der Installation bietet die MSI nicht mehr an.

Die Installer-Abnahme `project/tools/windows-release/Test-WindowsInstaller.ps1 -Bereich anti-extremismus-tool` baut eine ältere Version 0.0.1 und die aktuelle Version, installiert, aktualisiert und deinstalliert aber nur auf einem isolierten GitHub-Runner. Lokal werden die Installer nur gebaut; ihr Inhalt lässt sich mit `msiexec /a <msi> /qn TARGETDIR=<Ordner unter build/anti-extremismus-tool/>` ohne Installation prüfen. Übergang vom Inno-Setup, Anmeldestart und UAC sind damit nicht automatisch abgenommen; sie gehören zur Abnahme am echten Ziel.

Für isolierte manuelle Bedienprüfungen unterstützt die interne EXE `--data-dir <eigener-Testordner> --no-tray --no-hotkey`. Dieser Modus übernimmt keine persönlichen Altdaten; er ist kein portables Auslieferungsprodukt.

## Vorschau

Der wiederholbare [Vorschauweg](VORSCHAU.md) nutzt nur erfundene Daten.

## Version und Release

Die Produktversion steht als `<Version>` in `Directory.Build.props` (zurzeit 1.1); der Tag lautet `anti-extremismus-tool/v<Version>`. Den Text des Releases enthält [RELEASE_NOTES.md](RELEASE_NOTES.md), den Verlauf [CHANGELOG.md](../CHANGELOG.md).

`./tools/publish-github-release.ps1 -Preview` zeigt Tag, Titel und MSI-Hash ohne GitHub-Zugriff.

Commit, Push und Veröffentlichung erfolgen nur auf eigenen Auftrag. Ein lokaler erfolgreicher Build ist kein Nachweis aktueller GitHub-CI oder Bytegleichheit mit einem noch nicht veröffentlichten Stand. Releases entstehen nur auf GitHub; die lokale Releases-Ablage füllt ausschließlich Brieftaube aus dem veröffentlichten Release. Einen lokalen Neubau nicht als bytegleich zum Release ausgeben.

## CI

Der Workflow `.github/workflows/anti-extremismus-tool-check.yml` prüft Änderungen unter `project/anti-extremismus-tool/**` und an der eigenen Workflow-Datei auf `main`, in Pull Requests und per `workflow_dispatch` mit demselben Buildskript und begrenzt `git diff --exit-code` auf den Bereich. Beim Tag `anti-extremismus-tool/v<Version>` baut `.github/workflows/anti-extremismus-tool-release.yml` denselben Weg erneut und veröffentlicht mit `tools/publish-github-release.ps1` ausschließlich den geprüften Installer im Release **AntiExtremismusTool <Version>** des Repositories `PolaroidK/Knuddels` (ein bereits vorhandener Release zum Tag bricht den Lauf ab und wird nicht überschrieben); anschließend gleicht der Baustein release-abgleich (`project/tools/release_assets.py`) das tatsächliche Release-Asset per SHA-256 mit dem geprüften Installer ab. Secrets sind nicht erforderlich; der Release-Workflow verwendet nur `GITHUB_TOKEN` mit `contents: write`. Die Workflows laden keine Actions-Artefakte hoch; die Artefaktbereinigung liegt zentral im Repository-Stamm.
