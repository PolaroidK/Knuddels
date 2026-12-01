# Entwicklung und Auslieferung

## Voraussetzungen

Windows 11 x64, .NET SDK 10, PowerShell 7 und Inno Setup 6. Der lokale Release-Build benötigt keine privaten Schlüssel, GitHub-Secrets oder Anmeldung.

## Einrichtung

Arbeitsverzeichnis für die Befehle ist `project/anti-extremismus-tool/project` (die innere `project/`-Ebene aus dem früheren Einzel-Repository); die Skripte unter `tools/` lösen Bereichswurzel, Repository-Stamm und Ausgabeort selbst auf und können von überall aufgerufen werden. Persönliche ignorierte Konfigurationen werden weder benötigt noch mitgepackt.

## Aufbau

| Bestandteil | Verantwortung |
| --- | --- |
| `src/AntiExtremismusTool.Core` | Katalogmodell, Regelauswertung und lokaler Wissensspeicher |
| `src/AntiExtremismusTool/MainWindow.xaml.cs` | Fensterlebenszyklus, Tastatur und Desktop-Anbindung |
| `MainWindow.Analysis.cs`, `MainWindow.Knowledge.cs`, `MainWindow.Results.cs` im selben Ordner | Analyseablauf, eigene Wissensansichten und Ergebnisdarstellung |
| `DesktopIntegration.cs` im App-Modul | Infobereich und native Windows-Hotkeys |
| `tools/BrandAssets` | Größenableitungen aus dem bestehenden Logo |
| `tools/ReleaseFiles.psm1` | Pfadauflösung des Bereichs, geprüfte Dateiübernahme, Papierkorb und isolierte native Selbsttests |
| `tests` | Core-Regressionen, Datenfehlerfälle und echte WPF-Ansichten mit synthetischen Daten |

`data/catalog.json` bleibt die einzige gepflegte eingebettete Katalogquelle; ihre Grundlage und Grenzen beschreibt [KATALOG.md](KATALOG.md). Die bisherige Auswertungslogik unter `tests/` bleibt ausschließlich als Regressionsreferenz erhalten. Keine dieser Strukturänderungen erweitert fachliche oder rechtliche Einordnungen.

Sämtliche temporären Ausgaben liegen im Repository-Stamm unter `build/anti-extremismus-tool/` (dort ignoriert): `project/Directory.Build.props` leitet `bin/` und `obj/` aller Projekte nach `bin/<Projekt>/` und `obj/<Projekt>/`; der Build nutzt `installer-input/` (interne Publish-EXE, keine portable Auslieferung), `package/` (Inno-Setup-Ausgabe), `release-check/` (isoliertes Prüfziel), `installation-test/`, `native-test-runtime/`, `installed-test-runtime/`, `release-file-tests/`, `test-runs/`, `ui-component-tests/`, `screenshot-tests/` und `preview-*` (Prüfstände der Tests und Werkzeuge). Innerhalb des Bereichs entstehen keine Werkzeugausgaben; `bin`, `obj`, `build` oder `dist` im Bereich meldet die Strukturprüfung.

## Bauen

```powershell
./Build.ps1
```

Der vollständige Weg prüft zuerst die Bereichsstruktur (`tools/check-structure.ps1`), erzeugt die Markenassets, führt Core-Regressionen und die echten WPF-Komponententests aus, veröffentlicht intern eine eigenständige Windows-EXE und prüft deren Produktmetadaten, temporäre Hotkeyregistrierung und eingebettetes Icon. Inno Setup erstellt den Installer unter `build/anti-extremismus-tool/package/` im Repository-Stamm. Danach werden eine isolierte Installation samt Deinstallation und die Fehlerfälle der Dateibereitstellung geprüft. Erst nach Erfolg wird ausschließlich `AntiExtremismusTool-Setup-1.0.exe` unter `<Dokumente>\Releases\Windows\AntiExtremismusTool` bereitgestellt. Windows liefert die Dokumente-Ablage über Known Folders einschließlich Umleitungen.

Es gibt keine zweite dauerhafte `dist/`-Kopie. Die Übernahme prüft Produktidentität, Version und SHA-256, bereitet eine vollständige Kopie auf dem Ziellaufwerk vor und ersetzt den bisherigen Installer erst anschließend. Ersetzte eigene Dateien werden in den Windows-Papierkorb verschoben. Andere Dateien bleiben erhalten; eine unbekannte Installeridentität blockiert die Übernahme.

Ein frischer Klon und die CI prüfen den vollständigen Weg ohne bestehende Auslieferungen:

```powershell
./Build.ps1 -TestOutputDir build/anti-extremismus-tool/release-check
```

`-TestOutputDir` ist ausschließlich ein isoliertes temporäres Ziel; relative Angaben gelten ab dem Repository-Stamm und müssen unter `build/anti-extremismus-tool/` liegen. Der ältere Schalter `-SkipDesktopExport` bleibt als Alias für `build/anti-extremismus-tool/release-check` unterstützt. Beide Varianten erzeugen denselben Installer über denselben Buildweg. `-SkipTests` ist nur für eine erneute Verpackung eines unveränderten, bereits geprüften Stands vorgesehen und warnt ausdrücklich; die CI verwendet es nicht.

## Prüfen

```powershell
./tools/check-structure.ps1
dotnet run --project tests/AntiExtremismusTool.Tests/AntiExtremismusTool.Tests.csproj -c Release
dotnet run --project tests/AntiExtremismusTool.UiTests/AntiExtremismusTool.UiTests.csproj -c Release
```

Die Strukturprüfung kontrolliert Pflichtdateien, erlaubte Einträge der Bereichswurzel, keine README-, AGENTS-, Regel- oder `.github`-Dateien im Bereich, keine Werkzeugausgaben im Bereich, die maßgebliche Produktversion und alle relativen Linkziele der `UEBERBLICK.md`. Die Core-Suite schützt Katalog, Suchnormalisierung, Kontextsignale, Wissensmigration, unbekannte Zusatzfelder, konkurrierende Änderungen und fehlerhafte Dateien. Die WPF-Suite verwendet die tatsächlichen Ansichten und Handler ohne sichtbares Fenster, Infobereich oder F7. Beide Testprogramme finden ihren Prüfordner von der eigenen Ausgabe unter `build/anti-extremismus-tool/` aus; `dotnet test` gibt es in diesem Bereich nicht. Eigene gewöhnliche Testdaten kommen lokal in den Papierkorb; nur selbst erzeugte Dateien eines wegwerfbaren GitHub-gehosteten Runners dürfen dessen Lebenszyklus folgen.

### Installer und Windows-Integration

Die Standardinstallation bleibt unter Program Files und benötigt UAC. Produktkennung, Deinstallation und bestehender Anmeldestartvertrag bleiben erhalten. Der optionale Anmeldestart wird nur im bewusst gestarteten Setup eingerichtet, verwendet eine interaktive Anmeldung ohne gespeichertes Kennwort und den bisherigen Runlevel. Fachlich bestätigte eigene Regeln bleiben bei Deinstallation erhalten.

Der Installer-Test nutzt dieselbe Setup-EXE ausschließlich unter `build/anti-extremismus-tool/installation-test` mit `/CURRENTUSER /AETTEST=1`, ohne persönliche Aufgaben oder Verknüpfungen anzufassen. Eine vorhandene echte Installation blockiert den Test; er bleibt dann offen. Aufgabenstände werden vor und nach dem Lauf verglichen. Geprüft werden Version, Windows-Eintrag, Laufzeitlizenz, installierter nativer Selbsttest und Deinstallation. Die testweise Laufzeitentpackung bleibt unter `build/anti-extremismus-tool/`. Eine produktive UAC- oder Anmeldestart-Abnahme ist damit nicht behauptet.

Ein einzelner Installer kann bei Bedarf gezielt geprüft werden:

```powershell
./tools/test-installer.ps1 -SetupPath ../../../build/anti-extremismus-tool/package/AntiExtremismusTool-Setup-1.0.exe
```

Für isolierte manuelle Bedienprüfungen unterstützt die interne EXE `--data-dir <eigener-Testordner> --no-tray --no-hotkey`. Dieser Modus übernimmt keine persönlichen Altdaten; er ist kein portables Auslieferungsprodukt.

## Vorschau

Der wiederholbare [Vorschauweg](VORSCHAU.md) nutzt nur erfundene Daten.

## Version und Release

Die Produktversion 1.0 steht in `project/Directory.Build.props`; der Tag lautet `anti-extremismus-tool/v1.0`. Den Text des Releases enthält [RELEASE_NOTES.md](RELEASE_NOTES.md), den Verlauf [CHANGELOG.md](../../CHANGELOG.md).

`./tools/publish-github-release.ps1 -Preview` zeigt Tag, Titel und Installer-Hash ohne GitHub-Zugriff.

Commit, Push und Veröffentlichung erfolgen nur auf eigenen Auftrag. Ein lokaler erfolgreicher Build ist kein Nachweis aktueller GitHub-CI oder Bytegleichheit mit einem noch nicht veröffentlichten Stand. Nach einer beauftragten Veröffentlichung die tatsächliche GitHub-Setup-EXE herunterladen und über `Publish-AetInstaller` aus `ReleaseFiles.psm1` in die verbindliche lokale Releases-Ablage übernehmen; nicht einen getrennten Neubau als bytegleich ausgeben.

## CI

Der Workflow `.github/workflows/anti-extremismus-tool-windows.yml` prüft Änderungen unter `project/anti-extremismus-tool/**` und an der eigenen Workflow-Datei auf `main`, in Pull Requests und per `workflow_dispatch` mit demselben Buildskript und begrenzt `git diff --exit-code` auf den Bereich. Beim Tag `anti-extremismus-tool/v<Version>` baut der Release-Job denselben Weg erneut und veröffentlicht mit `tools/publish-github-release.ps1` ausschließlich den geprüften Installer im Release **AntiExtremismusTool <Version>** des Repositories `PolaroidK/Knuddels`; anschließend lädt er das tatsächliche Release-Asset erneut zum SHA-256-Abgleich herunter. Secrets sind nicht erforderlich; der Release-Job verwendet nur `GITHUB_TOKEN` mit `contents: write`. Der Workflow lädt keine Actions-Artefakte hoch; die Artefaktbereinigung liegt zentral im Repository-Stamm.
