# Entwicklung und Auslieferung

## Voraussetzungen

Windows x64, .NET 10 SDK und PowerShell 7. Der Installer entsteht mit dem WiX-SDK `WixToolset.Sdk` aus NuGet; lokal zu installierende Installer-Werkzeuge sind nicht nötig.

Frische Klone benötigen keine persönlichen Konfigurationen, GitHub-Secrets oder
privaten Signierschlüssel. Eine private Windows-Codesignierung ist nicht
eingerichtet. Netzwerkzugriff wird nur für deklarierte NuGet-Pakete benötigt. Der
lokale Release benötigt keine GitHub-Anmeldung.

## Einrichtung

Arbeitsverzeichnis für .NET-Befehle ist `project/quickkeys`; die Skripte
unter `tools/` lösen ihre Pfade relativ zur eigenen Lage auf. Pfadangaben in
diesem Dokument beziehen sich auf die Bereichswurzel `project/quickkeys/`,
`build/quickkeys/` liegt im Repository-Stamm.

Quellstart mit SDK: `dotnet run --project KnuddelsHotkeys.csproj`. Der normale Start
kann UAC auslösen und ist kein automatisierter Prüfweg.

## Aufbau

| Bereich | Verantwortung |
| --- | --- |
| `src/knuddels_hotkeys/Core/` | Fachlogik, Standardwerte und Datenverträge |
| `src/knuddels_hotkeys/Services/` | Windows-Dienste und aktive DesktopSession |
| `src/knuddels_hotkeys/Interop/NativeMethods.cs` | Sämtliche P/Invoke-Deklarationen |
| `MainWindow.xaml`, `MainWindow.xaml.cs` | Ansicht und Sitzungs-/Sendekoordination |
| `MainWindow.Settings.cs`, `MainWindow.Snippets.cs` | Konfiguration und Bausteinverwaltung |
| `PreviewCapture.cs` | Passive tatsächliche WPF-Aufnahme und Selbsttest |
| `tests/` | xUnit-Tests `KnuddelsHotkeys.Tests` und Oberflächentests `KnuddelsHotkeys.UiTests` mit isolierten Daten |
| `testplan.json` | Zuordnung der Pfade zu den Funktionstest-Einheiten (Stufe 3) |
| `installer/` | MSI-Paketierung: `KnuddelsQuickKeys.Installer.wixproj`, `Package.wxs` und die Autostart-Einrichtung `Set-AutostartTask.ps1` |
| `tools/BrandAssets/` | Reproduzierbare Windows-Symbolgrößen aus der PNG-Logoquelle |
| `tools/check-structure.ps1` | Prüfung der Bereichswurzel, der Linkziele von UEBERBLICK.md und der Ausgabeorte |
| `build/quickkeys/bin/`, `build/quickkeys/obj/` (darin `KnuddelsQuickKeys.Installer/publish/`) | Temporäre SDK- und Paketierungsausgaben im Repository-Stamm |
| `build/quickkeys/package/`, `build/quickkeys/release-check/`, `build/quickkeys/installer-abnahme/` | Temporäre MSI, isolierte Prüfausgabe und Installer-Abnahme |
| `<Dokumente>/Releases/Windows/Knuddels QuickKeys/` | Releases-Ablage; füllt ausschließlich Brieftaube aus dem veröffentlichten GitHub-Release |

Weitere Architekturdetails stehen in [ARCHITEKTUR.md](ARCHITEKTUR.md),
Logoquelle und Symbolgrößen in [BRANDING.md](BRANDING.md).

## Bauen

```powershell
./tools/build.ps1
./tools/build.ps1 -TestOutputDir build/quickkeys/release-check
```

Der Build prüft die Bereichsstruktur und baut dann die MSI; die Tests laufen
getrennt über die Teststufen (siehe „Prüfen“):

```powershell
dotnet build installer/KnuddelsQuickKeys.Installer.wixproj -c Release -p:Version=<Version>
```

Dieser Befehl allein veröffentlicht die selbständige win-x64-Single-File-EXE samt
Lizenztexten der gebündelten Laufzeit (aus `licenses/`; das Ziel
`CopyRuntimeLicenseTexts` bricht ab, wenn sie nicht den Texten der tatsächlich
aufgelösten Runtime-Packs entsprechen, siehe
[Drittanbieterhinweise](../THIRD_PARTY_NOTICES.md)) und erzeugt die vollständige, unsignierte
MSI `KnuddelsQuickKeys-<Version>.msi` (`<ReleaseAsset>` in `Directory.Build.props`).
Warnungen bleiben Buildfehler.

Der Build legt genau die geprüfte `KnuddelsQuickKeys-<Version>.msi` unter
`build/quickkeys/release-check` ab; `-TestOutputDir` wählt ein anderes Ziel, das
ebenfalls unter `build/quickkeys/` liegen muss (relative Angaben gelten ab dem
Repository-Stamm). Kein Build legt etwas unter `<Dokumente>\Releases` ab.
Releases-Ablage: Brieftaube ruft den veröffentlichten GitHub-Release nach `<Dokumente>\Releases\Windows\Knuddels QuickKeys\` ab; lokale Builds bleiben unter `build/quickkeys/`.

Gewöhnliche lokale Prüfstände werden über `Remove-QuickKeysPath` direkt gelöscht;
ein Papierkorb ist nicht erforderlich. Produktive Sicherungsdateien sind keine Aufräumziele.

## Prüfen

Vom Repository-Stamm:

```text
pwsh project/tools/dotnet-tests/Test-Stufen.ps1 -Bereich quickkeys -Stufe 1
pwsh project/tools/dotnet-tests/Test-Stufen.ps1 -Bereich quickkeys -Stufe 2
pwsh project/tools/dotnet-tests/Test-Stufen.ps1 -Bereich quickkeys -Stufe 3 -Alle
pwsh project/tools/dotnet-tests/Test-Stufen.ps1 -Bereich quickkeys -Stufe 4
```

Geprüft wird mit den xUnit-Projekten `tests/KnuddelsHotkeys.Tests` und
`tests/KnuddelsHotkeys.UiTests` über den Baustein `dotnet-tests`. Stufe 1
(`Grundlagen`) prüft Speichern, Sicherung und Import der Konfiguration, die
Übernahme des bisherigen Datenordners, Instanzsperre und Weckkanal, Neustart und
den Plattformvertrag der Windows-Eingabe. Stufe 2 (`Grundtest`) speichert einen
geänderten QuickKey, liest ihn nach einem Neustart wieder ein und sendet ihn
vollständig; außerdem entsteht die passive WPF-Ansicht. Stufe 3 führt die
Einheiten aus `testplan.json` aus: `quickkeys` (Hotkeys, Merkhilfe,
Teamleiter-Menü, Bausteinkatalog und Sendewege), `tastaturhelfer`, `autostart`,
`installer` (WiX-Vertrag, Versionsstelle und Symbol) und `oberflaeche`; ohne
`-Alle` nur die seit `TEST_BASIS` beziehungsweise `origin/main` geänderten.
Stufe 4 hat keine eigenen Abnahme-Tests und führt die Installer-Abnahme aus.
`./tools/check-structure.ps1` prüft die Bereichsstruktur und läuft mit dem Build.

Normale Tests und Paketprüfung senden keine Eingaben und verändern weder
persönliche Konfiguration noch Registry, UAC, echte Hotkeys oder Windows-Aufgaben.

Die Testfälle des Tastaturhelfers prüfen exakte UTF-16-Ausgabe einschließlich
Emoji, KCode und Backslashes, unveränderliche Zwischenablage-Snapshots, verbotene
Steuerzeichen, Fokuswechsel, Abbruch, paralleles Auslösen, Lese-/Eingabefehler und
Konfigurationsrundlauf mit Altdaten und Hotkeykonflikten sowie die Beschränkung
auf Makrobefehle. Sämtliche Eingaben und Zwischenablagezugriffe sind dabei
simuliert; keine echten Konten, Hotkeys oder persönlichen Texte werden
verwendet. Beide echten WPF-Ansichten werden passiv gerendert; die Oberflächentests teilen
dazu eine nie gestartete Instanz der echten Anwendung auf einem eigenen WPF-Thread. Die lokale MSI
wird ohne Installation extrahiert und ihr Inhalt per SHA-256 geprüft; der
Selbsttest der enthaltenen EXE rendert auch den Reiter des Tastaturhelfers.

### Tatsächliche Paketprüfung ohne Installation

`tools/test-package.ps1` extrahiert die tatsächlich gebaute MSI administrativ
(`msiexec /a`) unter `build/quickkeys/`; dabei wird nichts installiert oder
registriert. App-EXE, `Set-AutostartTask.ps1` und die Lizenztexte der tatsächlich
gebündelten .NET-/WindowsDesktop-Laufzeit werden Datei für Datei gegen die
Paketierungseingaben (für die Lizenztexte `licenses/`) verglichen; weitere Dateien brechen ab. Produktname,
Hersteller Solvex und Version der EXE werden geprüft, die enthaltene EXE rendert
mit --self-test die passive WPF-Ansicht. Der Entpackungspfad der
Single-File-Laufzeit liegt ausschließlich unter dem eigenen Prüfverzeichnis.

### Installer-Abnahme

`project/tools/windows-release/Test-WindowsInstaller.ps1 -Bereich quickkeys`
(Baustein windows-release) baut die MSI für eine ältere Version und für die
aktuelle Version aus `Directory.Build.props`, installiert die ältere, aktualisiert
auf die aktuelle (genau ein Eintrag **Knuddels QuickKeys** in den installierten
Apps) und deinstalliert vollständig. Installiert wird ausschließlich auf einem
isolierten GitHub-Runner; lokal baut das Skript nur und bricht danach ab.
Autostart-, Zwischenablage-, Sende- und Knuddels-Abnahmen bleiben davon getrennt.

### Installationsvertrag

- MSI pro Maschine mit Administratorrechten, Hersteller Solvex, fester
  UpgradeCode `{867EA90E-30C1-437F-B220-6E05752DAF5A}` und MajorUpgrade; ein
  Downgrade wird abgewiesen.
- Ziel `C:\Program Files\Solvex\QuickKeys`; Verknüpfung **Knuddels QuickKeys**
  im gemeinsamen Startmenü, keine Desktop-Verknüpfung.
- Eine laufende Instanz (auch unter dem früheren EXE-Namen `KnuddelsHotkeys.exe`)
  wird vor dem Ersetzen beendet.
- Übergang vom früheren Inno-Setup (bis Version 1.0, AppId
  `{90358DB3-7C82-4B21-8E9F-36D8B0D8F96D}`, mit Administratorrechten unter
  `C:\Program Files\Knuddels QuickKeys`): Die MSI liest dessen Eintrag
  `…\Uninstall\{90358DB3-7C82-4B21-8E9F-36D8B0D8F96D}_is1` in HKLM, ruft das
  eigene Deinstallationsprogramm still auf und wartet höchstens eine Minute, bis
  der Eintrag verschwunden ist. Persönliche Daten bleiben erhalten.
- Autostart: Für das installierende Konto richtet `Set-AutostartTask.ps1` die
  erhöhte Anmeldeaufgabe `de.solvex.quickkeys` (Start mit `--tray`) ein. Bei einer
  neuen Installation ist sie deaktiviert, bei einem Update bleibt der Zustand
  erhalten; frühere Aufgaben und Run-Werte (`KnuddelsQuickKeys`, `KnuddelsHotkeys`)
  werden übernommen und entfernt. `msiexec /i KnuddelsQuickKeys-<Version>.msi AUTOSTART=1`
  schaltet ihn bei der Installation ein. Die endgültige Deinstallation entfernt
  Aufgabe und Run-Wert des Kontos unter allen drei Namen.
## Vorschau

Den sicheren Aufnahmeweg beschreibt [VORSCHAU.md](VORSCHAU.md).

## Version und Release

Versionsstelle ist `<Version>` in `Directory.Build.props`; AssemblyVersion,
FileVersion und InformationalVersion der EXE sowie die MSI-Version leiten sich
daraus ab. Aktuelle Version ist 1.1 (technische Windows-Dateiversion 1.1.0.0);
ihr Tag `quickkeys/v1.1` entsteht erst mit der Veröffentlichung, der zuletzt
veröffentlichte Stand ist `quickkeys/v1.0`. Hersteller ist Solvex, die
Programmkennung `de.solvex.quickkeys`.
Den Text des Releases enthält [RELEASE_NOTES.md](RELEASE_NOTES.md), den Verlauf
[CHANGELOG.md](../CHANGELOG.md).

Nach der Veröffentlichung gleicht der Baustein release-abgleich
(`project/tools/release_assets.py`) das tatsächliche Asset per SHA-256 mit der
geprüften MSI ab. Releases-Ablage: Brieftaube ruft den veröffentlichten GitHub-Release nach `<Dokumente>\Releases\Windows\Knuddels QuickKeys\` ab; lokale Builds bleiben unter `build/quickkeys/`. Ein lokaler Build
bestätigt keinen aktuellen GitHub-Release-Abgleich. Installation, echte
Knuddels-Eingabe und die Ursache der dort beobachteten Längenmeldung bleiben
gesonderte manuelle Nachweise.

## CI

`.github/workflows/quickkeys-windows.yml` im Repository-Stamm prüft Änderungen
unter `project/quickkeys/**` auf main und in Pull Requests mit demselben
Buildskript, isolierter Ausgabe unter `build/quickkeys/release-check` und der
Installer-Abnahme `Test-WindowsInstaller.ps1`. Für ein Release wird derselbe
Workflow manuell auf dem Tag `quickkeys/v<Produktversion>` mit demselben Tag als
Eingabe `tag` gestartet: Er baut und prüft erneut vollständig einschließlich
Installer-Abnahme. Nur mit `publish` prüft er danach Tag, Workflow-Commit und
Paketversion und veröffentlicht mit
`tools/publish-github-release.ps1` genau die MSI `KnuddelsQuickKeys-<Version>.msi`
als Release **Knuddels QuickKeys <Version>** im Repository `PolaroidK/Knuddels`;
ohne `publish` bleibt es ein Abnahmelauf. Ein bereits vorhandener Release zum Tag
bricht den Lauf ab und wird nicht überschrieben.
Die Workflows laden keine Actions-Artefakte hoch; die repositoryweite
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
