# Änderungen

## Version 1.3 – 4. Dezember 2026

- Der Release-Weg veröffentlicht die geprüfte MSI wie die übrigen Windows-Bereiche direkt mit `gh release create`; das bereichseigene Veröffentlichungsskript `tools/Publish-GitHubRelease.ps1` entfällt.
- Die MSI installiert die Lizenztexte aller mitgelieferten npm-Pakete in den Programmordner unter `Lizenzen\`. Bisher fehlten im Programmpaket Lizenztexte, die electron-builder beim Packen entfernt (etwa der im Readme stehende Text von cookie-signature). Quelle ist der neue Ordner `licenses/` mit den unveränderten Texten von Electron und allen produktiven npm-Paketen; `THIRD_PARTY_NOTICES.md` führt sie als Tabelle mit Version und Lizenz, ein Test sichert die Gleichheit mit den installierten Paketen ab.

## Version 1.2 – 4. Dezember 2026

- Einheitliche Solvex-Identität: Hersteller (`author`, Publisher im Installer, CompanyName der EXE) ist Solvex. Der Programmdatenordner folgt der Kennung `de.solvex.userappemulator` (`%LOCALAPPDATA%\de.solvex.userappemulator`); der bisherige Ordner `%LOCALAPPDATA%\KnuddelsEmulator` mit Registrierungen, Einstellungen, Profilen und App-Daten wird beim ersten Start übernommen, sofern der neue Ort leer ist, und erst nach erfolgreicher Übernahme entfernt. Der Prozess verwendet dieselbe AppUserModelID wie die Verknüpfungen. Die App-ID bleibt unverändert.
- Der Emulator wird als unsignierte MSI `K-UserAppEmulator-<Version>.msi` statt als NSIS-Setup ausgeliefert. Gebaut wird sie aus dem WiX-Projekt `installer/K-UserAppEmulator.Installer.wixproj`; die Versionsstelle ist `<Version>` in `Directory.Build.props`. Sie installiert für alle Benutzer fest nach `C:\Program Files\Solvex\K-UserAppEmulator`. Eine vorhandene Installation aus dem bisherigen Setup (`K-UserAppEmulator-Setup-<Version>.exe`, Uninstall-GUID `cbd4eef0-b369-5c3b-ae37-6ac22f50c2ad`) wird dabei still entfernt, sodass unter „Installierte Apps“ genau ein Eintrag bleibt. Registrierungen, Einstellungen und App-Daten bleiben erhalten. Die Installer-Abnahme läuft über den Baustein windows-release; `assets/installer.nsh` und `launcher/Test-Installation.ps1` entfallen.
- Das gepackte Programm startete nicht, weil es die AppUserModelID aus dem `build`-Abschnitt von `package.json` las, den electron-builder beim Packen entfernt. Die Kennung kommt jetzt aus `runtime/desktopDataLocation.js`.
- Der Bereich liegt ohne innere `project/`-Ebene direkt unter `project/emulator/`; die Laufzeit liegt unverändert im Komponentenordner `Emulator/` und wird weiter über `project/emulator/Emulator/server.js` genutzt. Buildstarter, Strukturprüfung und Tests sind auf die neue Lage umgestellt.
- Die Sicherheitsprüfung der Abhängigkeiten kennt keine Ausnahme mehr: Die Freigabe für GHSA-fc5q-39xc-vjpf ist entfallen, weil die Buildkette den Befund nicht mehr enthält. Ausgelieferter und vollständiger Abhängigkeitsbaum müssen frei von bekannten Funden sein.

## Version 1.1 – 2. Dezember 2026

Tag `emulator/v1.1`, Release „K-UserAppEmulator 1.1“ mit Windows-Setup (x64, unsigniert). Ausführlich in [RELEASE_NOTES.md](docs/RELEASE_NOTES.md).

- Die MischWerk-UserApp ist als App `mischwerk` (Port 3105) registriert und nutzt die gemeinsame Emulator-Laufzeit.
- Die Installationskennung lautet bewusst `de.solvex.userappemulator` statt `de.knuddels.userapp-emulator` (einheitliche Kennung `de.solvex.<name>`); Autor ist PolaroidK. Die Installer-GUID ist festgeschrieben, damit eine vorhandene Installation 1.0 weiter als Update erkannt wird.
- Die Buildabhängigkeit `cross-spawn` ist wegen einer Sicherheitslücke von 7.0.6 auf 7.1.2 aktualisiert.
- Abhängigkeiten wegen Sicherheitsmeldungen ohne Hauptversionssprung aktualisiert: `ws` 8.22.1 → 8.23.1 (ausgeliefert, GHSA-37g9-w4hg-h9qr), `electron-builder` 26.18.0 → 26.18.1 samt Buildkette, das `minimatch`-Override 11.0.1 → 11.0.10. `tar` wird per Override auf 8.0.5 gehoben, weil alle 7er-Versionen betroffen sind und electron-builder und node-gyp noch `^7` verlangen; Build und Installer sind damit geprüft.
- Bereichsdokumente, Überblick und CI-Auslöser sind an den gemeinsamen Standard angeglichen.
- Überholte Startskripte (`Start-Emulator.ps1`, `Install-Desktop-Shortcut.ps1`) und die wirkungslose `tsconfig.json` entfernt; der Start erfolgt mit `npm start`, die Desktopverknüpfung legt der Installer an.
- Entwicklungswerkzeuge und Tests löschen eigene temporäre Dateien direkt statt über den Windows-Papierkorb; `runtime/recycle.js` heißt jetzt `runtime/removePath.js`.

## Version 1.0 – 30. November 2026

Tag `emulator/v1.0`, Release „K-UserAppEmulator 1.0“ mit Windows-Setup (x64, unsigniert). Ausführlich in [RELEASE_NOTES.md](docs/RELEASE_NOTES.md).

- Erste Veröffentlichung im gemeinsamen Repository `PolaroidK/Knuddels`.
