# Änderungen

## Noch nicht veröffentlicht

- Die MischWerk-UserApp ist als App `mischwerk` (Port 3105) registriert und nutzt die gemeinsame Emulator-Laufzeit.
- Die Installationskennung lautet bewusst `de.solvex.userappemulator` statt `de.knuddels.userapp-emulator` (einheitliche Kennung `de.solvex.<name>`); Autor ist PolaroidK. Die Installer-GUID ist festgeschrieben, damit eine vorhandene Installation 1.0 weiter als Update erkannt wird.
- Eine Buildabhängigkeit ist wegen einer Sicherheitslücke aktualisiert.
- Bereichsdokumente, Überblick und CI-Auslöser sind an den gemeinsamen Standard angeglichen.
- Überholte Startskripte (`Start-Emulator.ps1`, `Install-Desktop-Shortcut.ps1`) und die wirkungslose `tsconfig.json` entfernt; der Start erfolgt mit `npm start`, die Desktopverknüpfung legt der Installer an.
- Entwicklungswerkzeuge und Tests löschen eigene temporäre Dateien direkt statt über den Windows-Papierkorb; `runtime/recycle.js` heißt jetzt `runtime/removePath.js`.

## Version 1.0 – 30. November 2026

Tag `emulator/v1.0`, Release „K-UserAppEmulator 1.0“ mit Windows-Setup (x64, unsigniert). Ausführlich in [RELEASE_NOTES.md](project/docs/RELEASE_NOTES.md).

- Erste Veröffentlichung im gemeinsamen Repository `PolaroidK/Knuddels`.
