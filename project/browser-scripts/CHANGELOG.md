# Änderungen

## Noch nicht veröffentlicht

- Der Bereich liegt ohne innere `project/`-Ebene direkt unter `project/browser-scripts/`; der Build liegt als Werkzeug unter `tools/build.mjs` (`npm run build` und `npm run check:dist` bleiben unverändert). Die Paketversion lautet wie die Scriptversionen `1.1`. Die Scripts selbst sind unverändert.

## Version 1.1 – 2. Dezember 2026

Tag `browser-scripts/v1.1`, Release „BrowserScripts 1.1“. Ausführlich in [RELEASE_NOTES.md](docs/RELEASE_NOTES.md).

- Alle vier Scripts tragen Version 1.1.
- Der `@namespace` aller vier Scripts lautet bewusst `de.solvex.browserscripts` statt der früheren GitHub-Adresse (einheitliche Kennung `de.solvex.<name>`). Scriptmanager ordnen Scripts über Name und Namespace zu und behandeln die neue Fassung deshalb als eigenes Script; die alte Installation ist danach zu entfernen.
- Bereichsdokumente, Überblick, Strukturprüfung und CI-Auslöser sind an den gemeinsamen Standard angeglichen.
- Die eingebettete Versionsübersicht in Admincall (`project/src/changelog.html` mit `admincall/changelog.mjs`) entfällt; Änderungen stehen nur noch in dieser Datei. Der Admincall-Fußbereich nennt weiterhin die installierte Version.
- Build und Browserprüfung löschen eigene temporäre Ausgaben unter `build/browser-scripts/` direkt statt über den Papierkorb; `project/tools/recycle-build.mjs` heißt jetzt `remove-build.mjs`.

## Version 1.0 – 30. November 2026

Tag `browser-scripts/v1.0`, Release „BrowserScripts 1.0“. Ausführlich in [RELEASE_NOTES.md](docs/RELEASE_NOTES.md).

- Extended Admincall, Extended EMS, Extended Photo Administration und Extended Forum in einem gemeinsamen, unabhängig installierbaren Stand.
- Erste Veröffentlichung im gemeinsamen Repository `PolaroidK/Knuddels`.
