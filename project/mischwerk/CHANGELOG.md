# Änderungen

## Noch nicht veröffentlicht

- Die innere Ebene `project/` entfällt: Komponente `userapp/`, Originalmedien und Dokumentation liegen direkt in der Bereichswurzel `project/mischwerk`. Der Testplan liegt als `testplan.json` in der Bereichswurzel, die Prüfung läuft im Workflow `mischwerk-check.yml`.
- Verwaiste Dateien entfernt: Entwurfsquelle `assets/mychannel/willkommen-buttons-v1.svg`, das nirgends aufgerufene Skript `userapp/tests/node/relay-emulator.integration.cjs` und die wirkungslose Emulator-Variable `EMULATOR_SKIP_LOCAL_DELIVERY`.
- Die UserApp verwendet npm mit `package-lock.json` statt pnpm.
- Die Knuddels-API-Referenzen liegen zentral unter `project/extern/referenz` statt als Kopie im Bereich.
- Die App ist im gemeinsamen Emulator registriert; Bereichsdokumente und Überblick sind an den gemeinsamen Standard angeglichen.
- Tests auf das gemeinsame Testmodell umgestellt: `npm test` prüft Grundlagen und einen Grundtest im zentralen AppRunner, Funktionstests laufen nach Änderung, Edge und Rhino nur noch als knappe Abnahme vor dem Release. Skripte heißen `check:structure` und `check:dist`; `check:rhino`, `check:lengths`, `check:backend`, `test:browser`, `test:emulator` und `build:live` entfallen.
- Die OFL-Lizenztexte der ausgelieferten Schriften liegen unverändert unter `licenses/`; ein Grundlagentest sichert ab, dass die mitgelieferten Kopien unter `userapp/app/www/fonts/` bytegleich sind.

## Version 0.1.473 – 1. Dezember 2026

Tag `mischwerk/v0.1.473`, Release „MischWerk-UserApp 0.1.473“. Ausführlich in [RELEASE_NOTES.md](docs/RELEASE_NOTES.md).

- Erste Veröffentlichung im gemeinsamen Repository `PolaroidK/Knuddels`. Der Release verweist auf die geprüften Quellen; der persönliche Uploadstand wird gesondert gebaut und freigegeben.
