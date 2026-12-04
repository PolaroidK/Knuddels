# Entwicklung und Auslieferung

## Voraussetzungen

Windows 11 x64, .NET SDK 10 und PowerShell 7. Das WiX Toolset (`WixToolset.Sdk` 6.0.2) lädt das Installer-Projekt als NuGet-Paket; lokal installierte Installer-Werkzeuge sind nicht nötig. Der lokale Release-Build benötigt keine privaten Schlüssel, GitHub-Secrets oder Anmeldung.

## Einrichtung

Arbeitsverzeichnis für die `dotnet`-Befehle ist `project/anti-extremismus-tool` (dessen `global.json` legt das SDK fest), für die Teststufen der Repository-Stamm; die Skripte unter `tools/` lösen Bereichswurzel, Repository-Stamm und Ausgabeort selbst auf und können von überall aufgerufen werden. Persönliche ignorierte Konfigurationen werden weder benötigt noch mitgepackt.

## Aufbau

| Bestandteil | Verantwortung |
| --- | --- |
| `src/AntiExtremismusTool.Core` | Katalogmodell, Regelauswertung und lokaler Wissensspeicher |
| `src/AntiExtremismusTool/MainWindow.xaml.cs` | Fensterlebenszyklus, Tastatur und Desktop-Anbindung |
| `MainWindow.Analysis.cs`, `MainWindow.Knowledge.cs`, `MainWindow.Results.cs` im selben Ordner | Analyseablauf, eigene Wissensansichten und Ergebnisdarstellung |
| `DesktopIntegration.cs` im App-Modul | Infobereich und native Windows-Hotkeys |
| `AutostartTask.cs` im App-Modul | Anmeldestart-Aufgabe, ausschließlich vom MSI-Setup über `--configure-autostart` gesteuert |
| `installer/AntiExtremismusTool.Installer.wixproj`, `installer/Package.wxs` | WiX-Projekt: veröffentlicht die Anwendung und erzeugt die unsignierte MSI |
| `contracts/catalog.json` | Moderationskatalog, beim Build in die EXE eingebettet |
| `tools/BrandAssets` | Größenableitungen aus dem bestehenden Logo |
| `tools/ReleaseFiles.psm1` | Pfadauflösung des Bereichs, Produktdaten aus `Directory.Build.props` und direkte Bereinigung eigener Dateien für `tools/check-structure.ps1` und `tools/capture-preview.ps1` |
| `tests` | xUnit-Projekte `AntiExtremismusTool.Tests` (Core-Regressionen, Datenfehlerfälle) und `AntiExtremismusTool.UiTests` (echte WPF-Ansichten mit synthetischen Daten, Einstieg der Vorschauaufnahme) |

`contracts/catalog.json` bleibt die einzige gepflegte eingebettete Katalogquelle; ihre Grundlage und Grenzen beschreibt [KATALOG.md](KATALOG.md). Die bisherige Auswertungslogik unter `tests/` bleibt ausschließlich als Regressionsreferenz erhalten. Keine dieser Strukturänderungen erweitert fachliche oder rechtliche Einordnungen.

Sämtliche temporären Ausgaben liegen im Repository-Stamm unter `build/anti-extremismus-tool/` (dort ignoriert): `Directory.Build.props` leitet `bin/` und `obj/` aller Projekte nach `bin/<Projekt>/` und `obj/<Projekt>/`; das WiX-Projekt veröffentlicht die Anwendung nach `obj/AntiExtremismusTool.Installer/publish/` (interne Ein-Datei-EXE, keine portable Auslieferung); darunter liegen `package/` (lokale MSI), `installer-abnahme/` (Installer-Abnahme), `delivery/` (Auslieferung im Release-Weg), `abnahme-*`, `native-test-runtime-*`, `brand-assets-tests/`, `test-runs/`, `ui-component-tests/`, `screenshot-tests/` und `preview-*` (Prüfstände der Tests und Werkzeuge). Innerhalb des Bereichs entstehen keine Werkzeugausgaben; `bin`, `obj`, `build` oder `dist` im Bereich meldet die Strukturprüfung.

## Bauen

```powershell
dotnet build installer/AntiExtremismusTool.Installer.wixproj -c Release -p:Version=<Version> -o ../../build/anti-extremismus-tool/package
```

Dieser eine Befehl erzeugt die vollständige unsignierte MSI `AntiExtremismusTool-<Version>.msi` (Name aus `<ReleaseAsset>`): Das WiX-Projekt veröffentlicht die Anwendung als eigenständige Ein-Datei-EXE nach `build/anti-extremismus-tool/obj/AntiExtremismusTool.Installer/publish/` und verpackt sie. Produktname (`<Product>`), Hersteller (`<Company>`) und Version stammen aus `Directory.Build.props`. Die Prüfung der veröffentlichten EXE (Produktmetadaten, temporäre Hotkeyregistrierung, eingebettetes Icon) und der MSI-Identität übernimmt Stufe 4.

Releases-Ablage: Brieftaube ruft den veröffentlichten GitHub-Release nach `<Dokumente>\Releases\Windows\AntiExtremismusTool\` ab; lokale Builds bleiben unter `build/anti-extremismus-tool/`. Kein Werkzeug legt etwas unter `<Dokumente>\Releases` ab, und es gibt keine dauerhafte `dist/`-Kopie.

## Prüfen

Aus dem Repository-Stamm über den gemeinsamen Baustein `dotnet-tests`:

```powershell
pwsh project/tools/dotnet-tests/Test-Stufen.ps1 -Bereich anti-extremismus-tool -Stufe 1
pwsh project/tools/dotnet-tests/Test-Stufen.ps1 -Bereich anti-extremismus-tool -Stufe 2
pwsh project/tools/dotnet-tests/Test-Stufen.ps1 -Bereich anti-extremismus-tool -Stufe 3 [-Alle]
pwsh project/tools/dotnet-tests/Test-Stufen.ps1 -Bereich anti-extremismus-tool -Stufe 4
```

Geprüft wird mit den xUnit-Projekten `tests/AntiExtremismusTool.Tests` (Core) und `tests/AntiExtremismusTool.UiTests` (echte WPF-Ansichten); jeder Test trägt genau eine Kategorie.

| Stufe | Kategorie | Inhalt |
| --- | --- | --- |
| 1 | `Grundlagen` | Katalogbestand (148 Regeln, Herkunft, festgehaltener Kataloghash) und Bereichsstruktur über `tools/check-structure.ps1` |
| 2 | `Grundtest` | Chattext einordnen, eigene Regel speichern und nach erneutem Laden auswerten – im Core und im echten Hauptfenster |
| 3 | `Funktion:auswertung` | Vergleich aller Schlüsselwortfälle, Berichtskontexte und Satzvarianten mit der bisherigen Auswertungslogik (`LegacyEngine.cs`, nur Regressionsreferenz), Suchnormalisierung, Wortgrenzen, Trennung regulärer Meldungen, abgewiesene, abgebrochene und langsame Eingaben |
| 3 | `Funktion:wissensspeicher` | Wissensmigration, unbekannte Zusatzfelder, konkurrierende Änderungen, Sperren und fehlerhafte Dateien ohne Datenverlust |
| 3 | `Funktion:oberflaeche` | Darstellung der Einordnungen, Wissenseditor, Verwaltung mit Bestätigung und beschädigte Wissensdatei in der echten WPF-Ansicht; `assets/aet.png` und `assets/aet.ico` sind bytegleich mit der Ableitung durch `tools/BrandAssets` |
| 3 | `Funktion:autostart` | Auswahl des Anmeldestarts der MSI (`on`, `off`, `keep`) ohne echte Aufgaben |
| 4 | `Abnahme` | baut die MSI selbst und prüft die veröffentlichte EXE (Produktname, Hersteller, Version, `--native-selftest` für Hotkeyregistrierung und Icon) sowie Produktname, Hersteller, Version und Installationsordner `Solvex\<Product>` der MSI; danach die Installer-Abnahme (siehe unten) |

Stufe 3 wählt die Einheiten aus `testplan.json` gegen `TEST_BASIS` beziehungsweise `origin/main`; `-Alle` führt alle aus. Stufe 4 baut lokal die Installer, bricht aber vor der Installation ab; installiert wird nur auf einem isolierten GitHub-Runner. Die WPF-Tests verwenden die tatsächlichen Ansichten und Handler ohne sichtbares Fenster, Infobereich oder F7. Alle Tests finden ihren Prüfordner von der eigenen Ausgabe unter `build/anti-extremismus-tool/` aus (`test-runs/`, `ui-component-tests/`); eigene Testdaten werden nach dem Lauf direkt gelöscht, ein Papierkorb ist nicht erforderlich.

Die Strukturprüfung `tools/check-structure.ps1` kontrolliert Pflichtdateien, erlaubte Einträge der Bereichswurzel, keine README-, AGENTS-, Regel- oder `.github`-Dateien im Bereich, keine Werkzeugausgaben im Bereich, die maßgebliche Produktversion und alle relativen Linkziele der `UEBERBLICK.md`.

### Abnahme

Abgenommen wird der Release-Build am echten Ziel; das Ergebnis steht im Abschlussbericht, nicht im Repository.

- [ ] Installation der MSI mit UAC: genau ein Eintrag „AntiExtremismusTool“ unter „Installierte Apps“, Programm unter `C:\Program Files\Solvex\AntiExtremismusTool`; eine Installation unter `Solvex\Anti-Extremismus-Tool` (bis Version 1.1) oder ein früheres Inno-Setup ist vollständig entfernt.
- [ ] Update von der Vorversion: eigenes Wissen unter `%LOCALAPPDATA%\de.solvex.antiextremismustool` bleibt unverändert erhalten.
- [ ] Erster Start: Fenster, Infobereich und F7 funktionieren, ein Zweitstart aktiviert das laufende Programm; die Versionsangabe stimmt.
- [ ] Anmeldestart: `AUTOSTART=1` richtet die Aufgabe ein, `AUTOSTART=0` entfernt sie, ohne Angabe bleibt eine vorhandene Aufgabe erhalten.
- [ ] Ohne Netz: Einordnung und eigenes Wissen arbeiten vollständig lokal.
- [ ] Deinstallation entfernt Programm, Startmenüeintrag und Anmeldestart-Aufgabe; eigenes Wissen bleibt erhalten.

### Installer und Windows-Integration

Die MSI installiert immer für alle Benutzer (`perMachine`, UAC) nach `C:\Program Files\Solvex\<Product>`, also `C:\Program Files\Solvex\AntiExtremismusTool`, mit Hersteller Solvex, Startmenüverknüpfung `AntiExtremismusTool` und den Laufzeitlizenzen unter `Lizenzen\`. `MajorUpgrade` über den festen UpgradeCode `{D04497E2-4550-4164-8501-D60353567EDE}` ersetzt ältere Versionen mit genau einem Eintrag unter „Installierte Apps“; ein Downgrade wird abgewiesen. Bis Version 1.1 lag die Installation unter `C:\Program Files\Solvex\Anti-Extremismus-Tool`: Das Update entfernt die Vorversion dort vor dem Kopieren vollständig, legt die Startmenüverknüpfung neu an und übernimmt einen vorhandenen Anmeldestart (`keep`) auf den neuen Ordner.

Übergang vom früheren Inno-Setup (AppId `{B143052B-D171-46F8-9CBA-32ED47DD786E}`, ausgeliefert bis Version 1.0 unter `Program Files\AntiExtremismusTool`): Die MSI liest den Uninstall-Eintrag `<AppId>_is1` in HKLM (64 und 32 Bit) sowie in HKCU (Installation per `/CURRENTUSER`) und ruft das frühere Deinstallationsprogramm still auf (`RemoveOldSetup` als System, `RemoveOldUserSetup` im Konto). Sie wartet höchstens eine Minute, bis der Eintrag verschwunden ist, und legt erst danach die gleichnamige Startmenüverknüpfung an. Die Registry wird nur gelesen; eigenes Wissen bleibt erhalten.

Der optionale Anmeldestart ist die Aufgabe `de.solvex.antiextremismustool` des installierenden Kontos mit interaktiver Anmeldung ohne gespeichertes Kennwort und dem bisherigen Runlevel. Die MSI ruft dafür nach dem Kopieren die installierte EXE mit `--configure-autostart <on|off|keep> <SID>` auf (`AUTOSTART=1`, `AUTOSTART=0`, ohne Angabe `keep`). `keep` übernimmt eine vorhandene Aufgabe, auch `AntiExtremismusTool (AET)` des früheren Setups, auf den neuen Ordner und dasselbe Konto. Das geschieht vor dem Entfernen des früheren Setups, weil dessen Deinstallation die alte Aufgabe löscht. Die endgültige Deinstallation entfernt beide Aufgaben. Ein Fehler beim Anmeldestart bricht die Installation nicht ab. Desktop-Verknüpfung und Programmstart nach der Installation bietet die MSI nicht mehr an.

Die Installer-Abnahme `project/tools/windows-release/Test-WindowsInstaller.ps1 -Bereich anti-extremismus-tool` baut eine ältere Version 0.0.1 und die aktuelle Version, installiert, aktualisiert und deinstalliert aber nur auf einem isolierten GitHub-Runner. Lokal werden die Installer nur gebaut; ihr Inhalt lässt sich mit `msiexec /a <msi> /qn TARGETDIR=<Ordner unter build/anti-extremismus-tool/>` ohne Installation prüfen. Übergang vom Inno-Setup, Anmeldestart und UAC sind damit nicht automatisch abgenommen; sie gehören zur Abnahme am echten Ziel.

Für isolierte manuelle Bedienprüfungen unterstützt die interne EXE `--data-dir <eigener-Testordner> --no-tray --no-hotkey`. Dieser Modus übernimmt keine persönlichen Altdaten; er ist kein portables Auslieferungsprodukt.

## Vorschau

Der wiederholbare [Vorschauweg](VORSCHAU.md) nutzt nur erfundene Daten.

## Version und Release

Die Produktversion steht als `<Version>` in `Directory.Build.props` (zurzeit 1.1); der Tag lautet `anti-extremismus-tool/v<Version>`. Den Text des Releases enthält [RELEASE_NOTES.md](RELEASE_NOTES.md), den Verlauf [CHANGELOG.md](../CHANGELOG.md).

Commit, Push und Veröffentlichung erfolgen nur auf eigenen Auftrag. Ein lokaler erfolgreicher Build ist kein Nachweis aktueller GitHub-CI oder Bytegleichheit mit einem noch nicht veröffentlichten Stand. Releases entstehen nur auf GitHub; die lokale Releases-Ablage füllt ausschließlich Brieftaube aus dem veröffentlichten Release. Einen lokalen Neubau nicht als bytegleich zum Release ausgeben.

## CI

Der Workflow `.github/workflows/anti-extremismus-tool-windows.yml` prüft Änderungen unter `project/anti-extremismus-tool/**`, an den Bausteinen `dotnet-tests`, `testauswahl` und `windows-release` sowie an der eigenen Workflow-Datei: Job `check` mit den Stufen 1 bis 3 über `Test-Stufen.ps1` (Stufe 3 gegen `TEST_BASIS` mit voller Historie) und der Bestätigung, dass der Bereich unverändert bleibt.

Der Release-Weg läuft nur per `workflow_dispatch` auf dem Tag `anti-extremismus-tool/v<Version>` mit den Eingaben `tag` und `publish`; ein Tag-Push startet keinen Lauf. Er prüft Tag, Versionsstelle und erste Zeile der Release-Notes (Baustein release-stand), führt den Job `check` vollständig aus und baut seine Auslieferung selbst: Stufe 4 über `Test-Stufen.ps1` (Abnahme-Tests und Installer-Abnahme des Bausteins windows-release), danach genau die dort gebaute MSI aus `build/anti-extremismus-tool/installer-abnahme/<Version>/`. Nur mit `publish` legt der Job `publish` den Release **AntiExtremismusTool <Version>** mit `docs/RELEASE_NOTES.md` und allein dieser MSI an (ein bereits vorhandener Release bricht den Lauf ab und wird nicht überschrieben); anschließend gleicht der Baustein release-abgleich (`project/tools/release_assets.py`) das veröffentlichte Asset mit der gebauten MSI ab. Artefakte aus anderen Läufen werden nicht übernommen; die geprüfte MSI geht nur innerhalb des Laufs mit `retention-days: 1` an den Veröffentlichungsjob. Secrets sind nicht erforderlich; nur der Veröffentlichungsjob erhält `contents: write`.
