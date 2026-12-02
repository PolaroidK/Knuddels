# Entwicklung und Auslieferung

## Voraussetzungen

Windows x64, .NET 10 SDK, PowerShell 7 und Inno Setup ab 6.5.2.

Frische Klone benötigen keine persönlichen Konfigurationen, GitHub-Secrets oder
privaten Signierschlüssel. Eine private Windows-Codesignierung ist nicht
eingerichtet. Netzwerkzugriff wird für deklarierte NuGet-Pakete und den unten
genannten, festgelegten Paketprüfer benötigt. Der lokale Release benötigt keine
GitHub-Anmeldung.

## Einrichtung

Arbeitsverzeichnis für .NET-Befehle ist `project/quickkeys/project`; die Skripte
unter `tools/` lösen ihre Pfade relativ zur eigenen Lage auf. Pfadangaben in
diesem Dokument beziehen sich auf die Bereichswurzel `project/quickkeys/`,
`build/quickkeys/` liegt im Repository-Stamm.

Quellstart mit SDK: `dotnet run --project project/KnuddelsHotkeys.csproj`. Der normale Start
kann UAC auslösen und ist kein automatisierter Prüfweg.

## Aufbau

| Bereich | Verantwortung |
| --- | --- |
| `project/src/knuddels_hotkeys/Core/` | Fachlogik, Standardwerte und Datenverträge |
| `project/src/knuddels_hotkeys/Services/` | Windows-Dienste und aktive DesktopSession |
| `project/src/knuddels_hotkeys/Interop/NativeMethods.cs` | Sämtliche P/Invoke-Deklarationen |
| `MainWindow.xaml`, `MainWindow.xaml.cs` | Ansicht und Sitzungs-/Sendekoordination |
| `MainWindow.Settings.cs`, `MainWindow.Snippets.cs` | Konfiguration und Bausteinverwaltung |
| `PreviewCapture.cs` | Passive tatsächliche WPF-Aufnahme und Selbsttest |
| `project/tests/` | MSTest-Regressionstests mit isolierten Daten |
| `project/installer/` | Inno-Setup-Paketierung |
| `project/tools/BrandAssets/` | Reproduzierbare Windows-Symbolgrößen aus der PNG-Logoquelle |
| `project/tools/check-structure.ps1` | Prüfung der Bereichswurzel, der Linkziele von UEBERBLICK.md und der Ausgabeorte |
| `build/quickkeys/bin/`, `build/quickkeys/obj/`, `build/quickkeys/installer-input-release/` | Temporäre SDK- und Paketierungsausgaben im Repository-Stamm |
| `build/quickkeys/package/`, `build/quickkeys/release-check/` | Temporäres Setup und isolierte Prüfausgabe |
| `<Dokumente>/Releases/Windows/Knuddels QuickKeys/` | Einzige fertige lokale Auslieferungsablage |

Weitere Architekturdetails stehen in [ARCHITEKTUR.md](ARCHITEKTUR.md),
Logoquelle und Symbolgrößen in [BRANDING.md](BRANDING.md).

## Bauen

```powershell
./tools/build.ps1
./tools/build.ps1 -TestOutputDir build/quickkeys/release-check
```

Der Build führt die Fach-, Fehlerpfad-, Ressourcen- und passiven WPF-Tests aus,
veröffentlicht eine selbständige win-x64-Single-File-EXE und baut daraus den
Installer. Warnungen bleiben Buildfehler.

Der Standardbefehl stellt ausschließlich `KnuddelsQuickKeys-Setup.exe` bereit.
Windows Known Folders ermittelt den tatsächlichen Dokumente-Ordner einschließlich
Umleitungen. Kein fester Benutzername und kein dauerhafter dist-Ordner.
`-TestOutputDir` erlaubt ausschließlich Ziele unter `build/quickkeys/` im
Repository-Stamm; relative Angaben gelten ab dem Repository-Stamm. Der erhaltene
Schalter `-SkipDesktopExport` ist ein Alias für `build/quickkeys/release-check`.
`-DesktopReleaseDirectory` bleibt für ein ausdrücklich vom Nutzer bestätigtes
abweichendes endgültiges Ziel erhalten; ältere Einstellungen allein begründen
keine Ausnahme. Nur einen Ausgabeparameter verwenden.

`-SkipTests` ist ausschließlich für lokale Zwischenbuilds mit isoliertem
Prüfziel zulässig. Diese Ergebnisse gelten nicht als geprüfte Auslieferungen.
CI überspringt keine Tests. Der tatsächlich erzeugte und vollständig geprüfte
Installer wird über eine SHA-256-geprüfte Kopie atomar bereitgestellt. Fremde
Dateien bleiben erhalten. Vier Dateiprüfungen sichern Umlautpfade, vollständige
Kopien, defekte Quellen, unbekannte vorhandene Installer und gesperrte Ziele ab.
Gewöhnliche lokale Prüfstände und ersetzte eigene Dateien werden über
`Remove-QuickKeysPath` direkt gelöscht; ein Papierkorb ist nicht erforderlich. Produktive Sicherungsdateien sind keine Aufräumziele.

## Prüfen

```powershell
./tools/check-structure.ps1
dotnet test tests/KnuddelsHotkeys.Tests/KnuddelsHotkeys.Tests.csproj -c Release
```

Normale Tests und Paketprüfung senden keine Eingaben und verändern weder
persönliche Konfiguration noch Registry, UAC, echte Hotkeys oder Windows-Aufgaben.

Die Testfälle des Tastaturhelfers prüfen exakte UTF-16-Ausgabe einschließlich
Emoji, KCode und Backslashes, unveränderliche Zwischenablage-Snapshots, verbotene
Steuerzeichen, Fokuswechsel, Abbruch, paralleles Auslösen, Lese-/Eingabefehler und
Konfigurationsrundlauf mit Altdaten und Hotkeykonflikten sowie die Beschränkung
auf Makrobefehle. Sämtliche Eingaben und Zwischenablagezugriffe sind dabei
simuliert; keine echten Konten, Hotkeys oder persönlichen Texte werden
verwendet. Beide echten WPF-Ansichten werden passiv gerendert. Das lokale Setup
wird unabhängig entpackt und sein Inhalt byteweise beziehungsweise per SHA-256
geprüft; sein Selbsttest rendert auch den Reiter des Tastaturhelfers.

### Tatsächliche Paketprüfung ohne Installation

`test-package.ps1` lädt ausschließlich den CLI-Unpacker aus dem
[Hersteller-Release ui_2_2_14](https://github.com/jrathlev/InnoUnpacker-Windows-GUI/releases/tag/ui_2_2_14).
Download: innounp-2.zip; erwartete SHA-256:
`078ddb005aa17e669f0b5545980bff92200f7401418174172dca0d75f9e5d8f0`
(entspricht dem von GitHub veröffentlichten Asset-Digest).
Das Werkzeug bleibt unter `build/quickkeys/`, seine Auslieferung mit QuickKeys ist nicht vorgesehen.
Die Archivpfade werden vor dem Entpacken geprüft; abweichende Prüfsummen brechen ab.

Das tatsächliche Setup wird unabhängig entpackt. App-EXE, Icon und die Lizenztexte
der tatsächlich gebündelten .NET-/WindowsDesktop-Laufzeit werden Datei für Datei
gegen die Paketierungseingaben verglichen; die temporäre Autostart-Hilfsdatei
wird ebenfalls bytegleich geprüft, jedoch nie ausgeführt. Die im Setup enthaltene
EXE rendert mit --self-test die passive WPF-Ansicht. Der Entpackungspfad der
Single-File-Laufzeit liegt ausschließlich unter dem eigenen Prüfverzeichnis.

Das Setup selbst wird auf dem Arbeitsrechner nicht gestartet. Diese Abnahme
belegt Paketinhalt und passive Laufzeit, keine tatsächliche Installation,
Deinstallation, UAC-, Autostart-, Zwischenablage-, Sende- oder Knuddels-Abnahme.
Der produktive Setup-Vertrag mit Program Files, Administratorrechten, persönlichen
Verknüpfungen, deaktivierter Anmeldeaufgabe bei Neuinstallation und unveränderter
Installer-AppId bleibt erhalten. Für eine vollständige Installationsabnahme ist
eine ausdrücklich geeignete isolierte Windows-Umgebung erforderlich.

## Vorschau

Den sicheren Aufnahmeweg beschreibt [VORSCHAU.md](VORSCHAU.md).

## Version und Release

Version 1.0 und Tag `quickkeys/v1.0` gehören zusammen; technische
Windows-Dateiversion ist 1.0.0.0. Die Upgrade-Identitäten bleiben unverändert.
Den Text des Releases enthält [RELEASE_NOTES.md](RELEASE_NOTES.md), den Verlauf
[CHANGELOG.md](../../CHANGELOG.md).

Der tatsächliche Download wird nach der Veröffentlichung erneut geholt und
bytegleich geprüft. Bei beauftragter Veröffentlichung wird dieselbe Datei in
die lokale Releases-Ablage übernommen und erneut verglichen. Ein lokaler Build
bestätigt keinen aktuellen GitHub-Release-Abgleich. Installation, echte
Knuddels-Eingabe und die Ursache der dort beobachteten Längenmeldung bleiben
gesonderte manuelle Nachweise.

## CI

`.github/workflows/quickkeys-windows.yml` im Repository-Stamm prüft Änderungen
unter `project/quickkeys/**` auf main und in Pull Requests mit demselben
Buildskript und isolierter Ausgabe unter `build/quickkeys/release-check`. Ein
Tag `quickkeys/v<Produktversion>` startet ausschließlich den Release-Job dieses
Bereichs: Er baut und prüft erneut vollständig, prüft Tag, Workflow-Commit und
Paketversion und veröffentlicht mit `tools/publish-github-release.ps1` genau
die Setup-EXE als Release **Knuddels QuickKeys <Version>** im Repository
`PolaroidK/Knuddels`.

Der Workflow lädt keine Actions-Artefakte hoch; die repositoryweite
Artefaktbereinigung liegt zentral unter `project/tools/cleanup-artifacts.cjs`
im Repository-Stamm.

## Tastaturhelfer

Der eigene Hotkey ist standardmäßig Alt+Einfg. `ClipboardTypingService` liest
einmalig über die vorhandene Zwischenablageschnittstelle, validiert die gesamte
Nutzlast vor dem ersten Tastenereignis und tippt asynchron mit eigener Verzögerung.
Akzeptiert werden ausschließlich `/macro …`-Befehle mit gültigem Makronamen;
normale Texte sowie `/m`, `/comment` und andere Chatbefehle werden abgewiesen.
Er sendet ausschließlich Unicode-Text; die vorhandene Modifierfreigabe ergänzt
nur die erforderlichen neutralen Tasten-/Loslassereignisse. Es gibt weder Strg+V
noch Enter oder automatische Textkorrekturen. Kopierte Texte bleiben außerhalb
von Konfiguration und Protokollen. Weitere technische Zuständigkeiten stehen
in [ARCHITEKTUR.md](ARCHITEKTUR.md).

Die Windows-Verträge richten sich nach
[SendInput](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-sendinput),
[KEYBDINPUT](https://learn.microsoft.com/en-us/windows/win32/api/winuser/ns-winuser-keybdinput)
und [GetGUIThreadInfo](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getguithreadinfo).
`SendInput` bestätigt die Übernahme in den Windows-Eingabestrom, nicht die
vollständige Darstellung oder Annahme durch Knuddels. Der Fokusvergleich erkennt
native Fokusfenster; mehrere intern gezeichnete Eingabefelder derselben Anwendung
können denselben nativen Fokus verwenden.
