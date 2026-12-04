# Änderungen

## Version 1.2 – 4. Dezember 2026

- Neuer Installationsordner `C:\Program Files\Solvex\Knuddels QuickKeys` (bisher `C:\Program Files\Solvex\QuickKeys`). Ein Update entfernt die bisherige Installation samt Ordner vollständig, bevor es am neuen Ort installiert; Startmenü-Verknüpfung und Anmeldeaufgabe zeigen danach auf die neue EXE, der Autostart-Zustand bleibt erhalten. UpgradeCode, Einstellungen und Textbausteine bleiben unverändert.
- Die Anwendung liegt jetzt unter `src/KnuddelsHotkeys/` samt Projektdatei; die Projektmappe heißt `KnuddelsQuickKeys.slnx`, der Quellstart lautet `dotnet run --project src/KnuddelsHotkeys/KnuddelsHotkeys.csproj`.
- Der Release-Weg nutzt die gemeinsamen Bausteine: Stufe 4 der Teststufen baut die MSI, prüft sie im neuen Abnahme-Test ohne Installation (Identität, MajorUpgrade, bytegleicher Paketinhalt, Selbsttest) und führt die Installer-Abnahme aus; veröffentlicht wird genau diese MSI per `gh release create`, danach gleicht der Baustein release-abgleich sie ab. `tools/build.ps1`, `tools/test-package.ps1`, `tools/publish-github-release.ps1`, `tools/check-structure.ps1` und `tools/ReleaseFiles.psm1` entfallen; die Neuerzeugung des Symbols aus der PNG-Quelle prüft ein Funktionstest, die Bereichsstruktur die Stammprüfung.
- Die mitinstallierten Lizenztexte der .NET- und Windows-Desktop-Laufzeit 10.0.14 stammen aus `licenses/` statt direkt aus den NuGet-Paketen; der Publish prüft, dass sie den gebündelten Runtime-Packs entsprechen. Neu: `THIRD_PARTY_NOTICES.md`.

## Version 1.1 – 4. Dezember 2026

- Knuddels QuickKeys führt die Solvex-Identität: Hersteller in EXE und Installer ist „Solvex“, die Programmkennung `de.solvex.quickkeys` gilt für Datenordner (`%LOCALAPPDATA%\de.solvex.quickkeys`), Instanzsperre, Weckkanal, Autostart-Wert und Anmeldeaufgabe. Updates von Version 1.0 und die Deinstallation funktionieren weiter.
- Der Installer ist jetzt eine unsignierte MSI `KnuddelsQuickKeys-<Version>.msi` aus dem WiX-Projekt `installer/KnuddelsQuickKeys.Installer.wixproj` (WixToolset.Sdk aus NuGet) statt `KnuddelsQuickKeys-Setup.exe` aus Inno Setup; `dotnet build` des WiX-Projekts erzeugt sie allein. Sie installiert pro Maschine nach `C:\Program Files\Solvex\QuickKeys` (bisher `C:\Program Files\Knuddels QuickKeys`), Hersteller Solvex, Verknüpfung im gemeinsamen Startmenü (keine Desktop-Verknüpfung), Aktualisierung per MajorUpgrade.
- Übergang: Die MSI entfernt ein installiertes früheres Inno-Setup (AppId `{90358DB3-7C82-4B21-8E9F-36D8B0D8F96D}`) still über dessen Deinstallationsprogramm und beendet eine laufende Instanz vor dem Ersetzen. Einstellungen und Textbausteine bleiben erhalten.
- Die erhöhte Anmeldeaufgabe wird wie bisher für das installierende Konto eingerichtet (neu deaktiviert, bei Update unverändert, mit `AUTOSTART=1` eingeschaltet) und auf den neuen Ort gesetzt; die endgültige Deinstallation entfernt sie jetzt samt Run-Wert.
- Versionsstelle ist `<Version>` in `Directory.Build.props` (mit `<Company>`, `<Product>` und `<ReleaseAsset>`); Assembly-, Datei- und Produktversion der EXE leiten sich daraus ab. Der Workflow prüft Installation, Update und Deinstallation der MSI mit der Installer-Abnahme `Test-WindowsInstaller.ps1`; die Paketprüfung extrahiert die MSI ohne Installation statt des Inno-Unpackers.
- `tools/build.ps1` legt nichts mehr unter `<Dokumente>\Releases` ab; die geprüfte MSI bleibt unter `build/quickkeys/release-check`. Releases-Ablage: Brieftaube ruft den veröffentlichten GitHub-Release nach `<Dokumente>\Releases\Windows\Knuddels QuickKeys\` ab. Die Ablagefunktion `Publish-QuickKeysInstaller`, `test-release-files.ps1` und die Schalter `-SkipDesktopExport` und `-DesktopReleaseDirectory` entfallen.
- Beim ersten Start übernimmt die App den bisherigen Ordner `%LOCALAPPDATA%\KnuddelsHotkeys` vollständig, wenn der neue Ordner noch leer ist, und entfernt ihn erst nach erfolgreicher Übernahme; ein alter Run-Wert `KnuddelsQuickKeys` oder `KnuddelsHotkeys` wird durch `de.solvex.quickkeys` ersetzt. Der Installer ersetzt die bisherigen Anmeldeaufgaben unter Beibehaltung des Aktivierungszustands.
- Eine noch laufende ältere Version und die neue Version starten nie gleichzeitig: die neue Version hält zusätzlich die bisherige Instanzsperre und nimmt Weckrufe auf beiden Kanälen an.
- Die innere `project/`-Ebene ist aufgelöst; Quellen, Tests, Installer, Werkzeuge und Anleitungen liegen direkt in der Bereichswurzel. Prüf- und Releaseweg laufen über `quickkeys-check.yml` und `quickkeys-release.yml`.
- Die Startdatei in der Bereichswurzel ist entfernt; der Quellstart steht als Befehl `dotnet run --project KnuddelsHotkeys.csproj` in `docs/ENTWICKLUNG.md`.
- Die `.gitignore` des Bereichs enthält nur noch die persönlichen Textbausteine; vom Stamm abgedeckte und überholte Einträge (Python-Caches, `app.ico`, `*.manifest`) sind entfernt.
- Entwicklungswerkzeuge und Tests löschen eigene Zwischenstände, Prüfordner und ersetzte Installer direkt über `Remove-QuickKeysPath` statt über den Windows-Papierkorb; Pfadgrenzen und Verknüpfungsschutz bleiben erhalten.

## Version 1.0 – 30. November 2026 – Umzug in das gemeinsame Knuddels-Repository

- Knuddels QuickKeys liegt jetzt als Bereich `project/quickkeys` im privaten
  Repository `PolaroidK/Knuddels`; Produktversion, Installer-Identität und
  persönliche Konfiguration bleiben unverändert bei 1.0.
- Temporäre SDK-, Test- und Paketierungsausgaben liegen im Repository-Stamm
  unter `build/quickkeys/`; die Skripte lösen ihre Pfade relativ zur eigenen
  Lage auf.
- Versionstag `quickkeys/v1.0`, Release-Titel „Knuddels QuickKeys 1.0“ und
  Workflow `quickkeys-windows.yml`; die Artefaktbereinigung ist zentral im
  Repository gelöst.
- Die Strukturprüfung prüft die Bereichswurzel und die Linkziele von
  `UEBERBLICK.md` statt der gemeinsamen Stammdateien.

## Version 1.0 – 19. November 2026 – Makrotaste

- Eigene Makrotaste für kopierte `/macro …`-Befehle integriert:
  Standard Alt+Einfg, frei wählbarer Hotkey, separates Tipp-Tempo und eigener Reiter.
- Einzeilige Unicode-Ausgabe ohne Strg+V, automatische Textänderung oder Enter.
  Escape, erkannter Fokus-/Fensterwechsel, Pause und Beenden brechen ab.
- Helfer-Belegung kompatibel in Sicherung und Import aufgenommen; vorhandene
  Belegungen bleiben bei Konflikten erhalten. Kopierte Texte werden nicht gespeichert.
- Fehler bei unvollständiger nativer Tastatureingabe werden gemeldet.
- Gemeinsamen Ablauf mit BrowserScripts in der Oberfläche und den Anleitungen
  kenntlich gemacht; die normale Textbausteinfunktion bleibt unabhängig.

## Version 1.0 – 15. November 2026 – Starter-Release

- Bestehenden C#/WPF-Funktionsstand mit globalen QuickKeys, Textbausteinen,
  Merkhilfe, Teamleiter-Menü, Tray, Sicherungen, Unicode-Ausgabe und
  Fokuswechselschutz als einheitlichen Starter 1.0 zusammengeführt.

- Neues PNG-Logo in der bestehenden Indigo-/Blaupalette eingeführt und in
  Oberfläche, Fenstern, Merkhilfe, Teamleiter-Menü, Tray, Setup und Überblick
  konsistent eingebunden. Windows-Symbolgrößen werden aus derselben PNG erzeugt.

- Releaseablage über Windows Known Folders eingerichtet; dauerhafte dist-Kopie
  durch geprüfte atomare Bereitstellung ersetzt.
- Passive echte WPF-Aufnahme und Paket-Selbsttest ohne Eingaben, persönliche
  Konfiguration, Hotkeyregistrierung, UAC oder Windows-Aufgaben ergänzt.
- Fensterzuständigkeiten und aktive Windows-Sitzung getrennt; bestehende
  Sende-, Konfigurations-, Autostart- und Instanzverträge erhalten.
- CI-Artefakte auf einen Tag begrenzt und automatische Bereinigung ergänzt.

- Persönliche Konfiguration und Windows-Upgrade-Identitäten erhalten.
  Ausschließlich KnuddelsQuickKeys-Setup.exe ausliefern; erforderliche
  Laufzeit-Lizenztexte bleiben im installierten Programm.

Die frühere Python-Implementierung ist vollständig ersetzt. Ihre überholten
Build- und Bedienungsanweisungen werden nicht parallel gepflegt; aktuelle
Anweisungen stehen in UEBERBLICK.md und project/docs/BEDIENUNG.md. Die bestehende
Konfigurationskompatibilität bleibt im C#-Code und seinen Regressionstests erhalten.
