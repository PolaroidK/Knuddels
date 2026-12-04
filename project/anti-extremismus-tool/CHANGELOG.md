# Änderungen

## Version 1.2 – 4. Dezember 2026

- Die MSI installiert jetzt nach `C:\Program Files\Solvex\AntiExtremismusTool` (Produktname) statt nach `C:\Program Files\Solvex\Anti-Extremismus-Tool`. Das Update entfernt die bisherige Installation dort vollständig, legt die Startmenüverknüpfung neu an und übernimmt einen vorhandenen Anmeldestart auf den neuen Ordner; der UpgradeCode und eigenes Wissen bleiben unverändert.
- Die mitinstallierten Laufzeitlizenzen unter `Lizenzen\` entsprechen jetzt der tatsächlich gebündelten .NET-Laufzeit 10.0.14 (bisher ältere Texte der .NET-Bibliothekslizenz); neu ist der Lizenztext der Windows-Desktop-Laufzeit. Der Publish prüft die Gleichheit mit den Runtime-Packs. Neu: `THIRD_PARTY_NOTICES.md`.

## Version 1.1 – 4. Dezember 2026

- Hersteller ist Solvex (Programm- und Installer-Metadaten). Die technische Kennung lautet `de.solvex.antiextremismustool`: Instanzsperre, Aktivierungssignal, Anmeldestart-Aufgabe und Datenordner `%LOCALAPPDATA%\de.solvex.antiextremismustool`. Der Anzeigename im Programm bleibt „AntiExtremismusTool (AET)“; Produktname der Installation ist `AntiExtremismusTool`, der Installationsordner heißt bewusst `Anti-Extremismus-Tool`.
- Der Installer ist jetzt eine unsignierte MSI `AntiExtremismusTool-<Version>.msi` aus dem WiX-Projekt `installer/AntiExtremismusTool.Installer.wixproj` statt der Inno-Setup-EXE. Sie installiert für alle Benutzer nach `C:\Program Files\Solvex\Anti-Extremismus-Tool` (bisher `C:\Program Files\AntiExtremismusTool`) und erscheint unter „Installierte Apps“ als **AntiExtremismusTool**. Eine Installation des früheren Setups (für alle Benutzer oder nur für das Konto) entfernt sie vorher still über deren Uninstall-Eintrag; eigene Regeln bleiben erhalten.
- Anmeldestart: `msiexec /i AntiExtremismusTool-<Version>.msi AUTOSTART=1` richtet ihn ein, `AUTOSTART=0` entfernt ihn; ohne Angabe übernimmt die MSI einen vorhandenen Anmeldestart, auch die Aufgabe `AntiExtremismusTool (AET)` des früheren Setups, auf den neuen Ordner. Desktop-Verknüpfung und Programmstart nach der Installation entfallen.
- Beim ersten Start wird eigenes Wissen aus `%LOCALAPPDATA%\AntiExtremismusTool` (oder älteren Ordnern) bytegleich übernommen; erst danach werden die alte Datei und der leere frühere Ordner entfernt.
- Die innere `project/`-Ebene ist aufgelöst; Quellen, Tests, Katalog, Installer, Werkzeuge und Anleitungen liegen direkt in der Bereichswurzel. Die Sicherheitsgrenzen stehen in der gemeinsamen `SECURITY.md` im Repository-Stamm. Prüf- und Releaseweg laufen über `anti-extremismus-tool-check.yml` und `anti-extremismus-tool-release.yml`.
- Entwicklungswerkzeuge und Tests löschen eigene Zwischenstände, Testdaten, ersetzte Vorschaubilder und Installer direkt über `Remove-AetPath` beziehungsweise `TestCleanup.Delete` statt über den Windows-Papierkorb; Pfadgrenzen und Verknüpfungsschutz bleiben erhalten.
- Kein Build-Skript legt mehr etwas unter `<Dokumente>\Releases` ab: Releases entstehen nur auf GitHub, Brieftaube ruft sie in die Releases-Ablage ab. Lokale Builds bleiben unter `build/anti-extremismus-tool/`; `Build.ps1` kennt dafür nur noch `-SkipTests`.

## Version 1.0 – 30. November 2026

Erste Veröffentlichung von AntiExtremismusTool (AET) als native C#-/WPF-Anwendung.

- Lokale Einordnung nach dem eingebetteten Katalog, mit Fachbegriffen, Begründungen und Kontextsignalen.
- Eigenes bestätigtes Wissen ergänzen und nach Bestätigung entfernen.
- F7, Infobereich, Zweitstart und optionaler Windows-Anmeldestart.
- Eigenes Logo und durchgängig daraus abgeleitete Gestaltung.
- Feste Windows-Installation mit enthaltener Laufzeit und Deinstallation.
