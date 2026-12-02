# Entwicklung und Auslieferung

## Voraussetzungen

Windows x64, .NET 10 SDK, PowerShell 7 und Inno Setup 6.

Ein frischer Klon benötigt nur diese Werkzeuge, keine persönlichen
Konfigurationen, GitHub-Secrets oder Signierschlüssel. Es ist keine private
Windows-Codesignierung eingerichtet. Der lokale Release-Befehl funktioniert
ohne GitHub-Anmeldung.

## Einrichtung

KCode Studio ist der Bereich `project/kcode-studio` des gemeinsamen Repositories
`PolaroidK/Knuddels`. Arbeitsverzeichnis für alle Befehle ist
`project/kcode-studio/project`; die Skripte lösen Bereichswurzel und
Repository-Stamm selbst auf und hängen nicht vom Aufrufverzeichnis ab.

Quellstart mit SDK, ohne Installation: `dotnet run --project project/KCodeStudio.csproj`.

## Aufbau

| Bereich | Inhalt |
| --- | --- |
| `Program.cs` | WPF-Einstieg |
| `MainWindow.cs` | Fensterzustand und Ablaufsteuerung |
| `MainWindow.Layout.cs`, `MainWindow.Menus.cs` | Ansichtsaufbau und kontextabhängige Menüs |
| `MainWindow.Formatting.cs`, `MainWindow.Import.cs` | Editorformatierung und Import in das Dokument |
| `MainWindow.Preview.cs`, `MainWindow.Export.cs` | Vorschau und PNG-Export |
| `TargetProfile.cs` | Bestätigte Zielprofile und Fähigkeiten |
| `KCodeSerializer.cs`, `KCodeSerializer.Import.cs` | KCode-Ausgabe, Formatzustand und Parser |
| `tests/` | Vorhandene Fachprüfungen |
| `assets/` | Bestehendes Logo und Windows-Icon |
| `KCode-Studio.iss` | Inno-Setup-Definition |
| `tools/` | Struktur-, Installer-, Dateiprüfungen, Vorschauaufnahme und Release-Skript |
| `build/kcode-studio/bin/`, `build/kcode-studio/obj/` | SDK-Ausgaben aller Projekte (Repository-Stamm) |
| `build/kcode-studio/installer-input-release/` | Interne EXE und Begleitdateien zur Paketierung |
| `build/kcode-studio/package/`, `build/kcode-studio/release-check/` | Temporäres Setup und isolierte Prüfausgabe |
| `build/kcode-studio/installation-test/`, `build/kcode-studio/release-file-tests/` | Isolierte Prüfstände der Installer- und Dateiprüfungen |
| `<Dokumente>/Releases/Windows/KCode Studio/` | Einzige fertige lokale Auslieferungsablage |

`Directory.Build.props` leitet `bin/` und `obj/` beider Projekte nach
`build/kcode-studio/` im Repository-Stamm um; im Bereich entstehen keine
Werkzeugausgaben. Das Hauptprojekt schließt die C#-Dateien des Prüfprojekts von
seiner eigenen Kompilierung aus.

## Bauen

```powershell
./build.ps1
./build.ps1 -SkipDesktopExport
./build.ps1 -TestOutputDir build/kcode-studio/release-check
```

Der reguläre Build ohne Parameter stellt ausschließlich `KCode-Studio-Setup.exe`
unter `<Dokumente>/Releases/Windows/KCode Studio` bereit. Windows Known Folders
ermittelt Dokumente einschließlich Umleitungen, ohne festen Benutzernamen.
Es gibt keinen dauerhaften `dist/`-Ordner und keine portable Auslieferung.

`-TestOutputDir` erlaubt ausschließlich Prüfziele unter `build/kcode-studio/`;
ein relativer Pfad wird gegen den Repository-Stamm aufgelöst. Der erhaltene
Schalter `-SkipDesktopExport` ist ein Alias für `build/kcode-studio/release-check`.
`-DesktopReleaseDirectory` bleibt für ein vom Nutzer ausdrücklich bestätigtes
abweichendes endgültiges Ziel erhalten; alte Einstellungen allein begründen
keine Ausnahme. Nur einen Ausgabeparameter angeben.

Der Installer erhält die selbständige `win-x64`-EXE mit enthaltener
.NET-Laufzeit, eine eigenständige kurze Offline-Anleitung
([INSTALLATION.txt](INSTALLATION.txt)) und die MIT-Lizenz sowie Lizenz- und
Drittherstellerhinweise der verwendeten Laufzeit. Die interne Publish-EXE bleibt
eine temporäre Datei unter `build/kcode-studio/`.

## Prüfen

```powershell
./tools/check-structure.ps1
dotnet run --project tests/KCodeStudio.Checks/KCodeStudio.Checks.csproj -c Release
```

Der Build führt zuerst die Bereichsstrukturprüfung (`tools/check-structure.ps1`)
und dann alle eingerichteten Prüfungen der Zielprofile, Menü-Matrix,
MyChannel-Größen, Formatierung, Links, Import, Vorschau, Zeilenumbrüche und
Zeichengrenzen aus. Das Prüfprogramm liegt in `tests/KCodeStudio.Checks`.
Es verarbeitet künstliche Texte und rendert eine Vorschau ohne ein Fenster
anzuzeigen. Es verwendet keine persönliche Zwischenablage und keine echten
Knuddels-Verbindungen.

Der Build installiert und deinstalliert den tatsächlich erzeugten Installer
unter `build/kcode-studio/installation-test` mit `/CURRENTUSER /KCODETEST=1`.
Eine vorhandene echte Installation oder laufende Anwendung verhindert diesen
Test. Im Prüfmodus werden weder Verknüpfungen noch ein sichtbares Programmfenster
angelegt. `--self-test` prüft aus der installierten EXE die mitgelieferte
WPF-Laufzeit ohne Zwischenablage oder persönliche Daten. Diese Prüfung ersetzt
keine produktive UAC-, Dialog-, DPI- oder Knuddels-Abnahme. Die normale
Installation bleibt unter Program Files mit Administratorrechten und
unveränderter AppId.

Vier Dateiprüfungen sichern vollständige Kopien einschließlich Umlautpfaden,
Erhalt fremder Dateien, defekte Quellen, unbekannte vorhandene Installer und
gesperrte Ziele ab. Erst danach wird das fertige Setup über eine vollständig
geprüfte temporäre Kopie atomar übernommen. Ersetzte eigene Installer und
lokale Prüfstände werden über `Remove-KCodePath` direkt gelöscht; ein
Papierkorb ist nicht erforderlich.

## Vorschau

Der wiederholbare Aufnahmeweg der tatsächlichen Oberfläche steht in
[VORSCHAU.md](VORSCHAU.md).

## Version und Release

Der aktuelle Stand trägt die Produktversion **1.0**; maßgeblich ist `<Version>`
in `KCodeStudio.csproj`. Produktname, Installer-AppId und EXE-Name bleiben
bestehen. Der Tag lautet `kcode-studio/v1.0`, der Release-Titel „KCode Studio 1.0“.
Den Text des Releases enthält [RELEASE_NOTES.md](RELEASE_NOTES.md), den Verlauf
[CHANGELOG.md](../../CHANGELOG.md).

Der Tag muss `kcode-studio/v` plus Produktversion lauten und auf genau den
geprüften Commit zeigen. Der Release-Job prüft diese Zuordnung lokal und über
die GitHub-API und lädt das veröffentlichte Setup zum SHA-256-Abgleich erneut
herunter. `tools/publish-github-release.ps1 -Preview` zeigt Tag, Titel und
Installer-Hash ohne GitHub-Zugriff. Bei einer beauftragten Veröffentlichung
wird dieselbe geprüfte Datei in die lokale Releases-Ablage übernommen und
erneut verglichen. Ein lokal erfolgreicher Build belegt keinen aktuellen
GitHub-Release-Abgleich.

## CI

Der GitHub-Workflow des Bereichs liegt im Repository-Stamm unter
`.github/workflows/kcode-studio-windows.yml`. Er baut bei Änderungen am Bereich
auf dem Hauptbranch und in Pull Requests mit demselben Skript in das isolierte
Prüfziel und prüft den unveränderten Quellstand des Bereichs. Für einen Tag
`kcode-studio/v<Version>` baut der Release-Job denselben Stand erneut und
veröffentlicht mit `tools/publish-github-release.ps1` ausschließlich das Setup im
privaten GitHub-Release `KCode Studio <Version>`. Zusätzliche Manifest- und
Prüfsummendateien werden nicht erzeugt; Actions-Artefakte werden nicht
hochgeladen.

Die Bereinigung von Actions-Artefakten erfolgt zentral für alle Bereiche über
`project/tools/cleanup-artifacts.cjs` im Repository-Stamm; dieser Bereich lädt
selbst keine Artefakte hoch.

## KCode-Verträge

Die [Support-Matrix](KCODE-UNTERSTUETZUNG.md) bleibt verbindlich für Zielprofile
sowie Import- und Ausgaberegeln. Die vollständige aktuelle Bedienung steht in
[BEDIENUNG.md](BEDIENUNG.md).
