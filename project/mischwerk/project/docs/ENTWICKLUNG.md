# MischWerk – Entwicklung

MischWerk zeigt Radio, zentrale Sendungsdaten, eigene Musikwünsche, Lauftext und Sendeplan in Knuddels. Sendung und Wunschregie liegen im MischWerk Live Studio mit Firebase; die App verwendet den vorhandenen signierten Abgleich.

[Funktionen und Bilder](../../UEBERBLICK.md) · [Verbindliche Projektregeln](../../../../agent-rules.json) · [Architektur](ARCHITEKTUR.md) · [Design](DESIGN.md)

## Voraussetzungen

**Git**, **Node.js 24**, **pnpm 11.25.0**, Microsoft Edge für Browserprüfungen und **Java 11+** für Rhino. Der zentrale Emulator einschließlich Windows-Einrichtung verwendet Node.js 24.

## Einrichtung

Befehle aus `project/mischwerk/project/userapp/` ausführen; vom Repository-Stamm jeweils `pnpm --dir project/mischwerk/project/userapp …` verwenden. Die gemeinsame Laufzeit wird mit `npm ci --ignore-scripts --prefix project/emulator/project/Emulator` installiert. Bei gesperrten PowerShell-Skripten funktioniert `pnpm.cmd`.

| Befehl | Zweck |
| --- | --- |
| `pnpm install --frozen-lockfile` | Entwicklungsabhängigkeiten installieren |
| `pnpm run emulator` | Zentraler UserApp-Emulator auf `http://127.0.0.1:3105` |
| `pnpm run emulator:setup` | Prüfen, ob die gemeinsame Emulator-Laufzeit bereitsteht |
| `pnpm run preview` | Appvorschau auf `http://127.0.0.1:8765` |

### App im zentralen Emulator prüfen

Mit `pnpm run emulator` starten. `MISCHWERK_EMULATOR_PORT` wählt einen anderen Port, Strg+C beendet den lokalen Server. Es wird keine Windows-Aufgabe eingerichtet.

[Zentrale Dokumentation](../../../emulator/UEBERBLICK.md) · [Emulatorregeln](../../../../agent-rules.json)

## Aufbau

Alle folgenden Pfade liegen innerhalb von `project/`. Die Knuddels-App bildet das Modul `userapp/`; daneben liegen Originalmedien und Dokumentation.

| Ablage | Inhalt |
| --- | --- |
| [userapp/src/backend/](../userapp/src/backend) | Gepflegte ES5-/Rhino-Backendmodule |
| [userapp/app/server/](../userapp/app/server) und `userapp/app/main.js` | Erzeugte Backendlaufzeit und kurzer Einstieg |
| [userapp/app/www/](../userapp/app/www) | Gepflegte Browseroberfläche, lokale Schriften und Appmedien |
| [userapp/tools/build/](../userapp/tools/build) · [userapp/tools/checks/](../userapp/tools/checks) | Paketbau und Prüfwerkzeuge |
| [userapp/tools/lib/](../userapp/tools/lib) | Gemeinsame Hilfen, Inventar und Ladepläne |
| [Gemeinsamer Emulator](../../../emulator/UEBERBLICK.md) · [userapp/tools/preview/](../userapp/tools/preview) | Gemeinsame Emulator-Laufzeit und lokale Appvorschau |
| [userapp/tests/](../userapp/tests) | Node-, Browser- und Rhino-Prüfungen mit Fixtures und Support |
| [userapp/deployment/](../userapp/deployment) | Zielkonfiguration und fünf Auslieferungsmanifeste |
| [userapp/references/api/](../userapp/references/api) | Zwei offizielle Dokumentationsstubs |
| [assets/](../assets) | Originalmedien und MyChannel-Hintergründe |
| [docs/](.) | Architektur, Schnittstellen, Bedienung und Betrieb |
| [docs/screenshots/](screenshots) | App-Vorschaubilder |

## Bauen

| Befehl | Zweck |
| --- | --- |
| `pnpm run build:backend` | Backendlaufzeit aus den Quellen erzeugen |
| `pnpm run prepare:upload` | Geprüftes Paket im konfigurierten UPLOAD bauen |

`build:live` ist ein Alias für `prepare:upload`.

In der [Uploadanleitung](UPDATES.md#installation-und-upload) stehen der Einstieg zur Paketprüfung und der Installationsablauf. Standardziel, persönliches Direktziel und Freigabeverfahren beschreibt „Wartung und Bereitstellung“ in den [Projektregeln](../../../../agent-rules.json).

## Prüfen

| Befehl | Zweck |
| --- | --- |
| `pnpm run check:backend` | Quell-/Laufzeitgleichheit prüfen |
| `pnpm test` | Vollständige Node-Suite |
| `pnpm run test:browser` | Browser- und Emulatorprüfungen mit Edge |
| `pnpm run test:emulator` | MischWerk-Integration mit der tatsächlichen zentralen Laufzeit |
| `pnpm run check` | Struktur, Syntax, API-Signaturen und Inventar |
| `pnpm run check:rhino` | Rhino 1.7.7.2 und 1.9.1 |
| `pnpm run check:lengths` | Textgrenzen der Laufzeitdateien |
| `pnpm run check:upload` | Paket, Quellen und fünf Manifeste vergleichen |
| `pnpm run check:delivery --base-url URL/` | Gewählte öffentliche Auslieferung lesend per SHA-256 vergleichen |

Rhino-JARs einmalig mit `node tools/checks/rhino.cjs --download` beziehen. `MISCHWERK_JAVA` wählt Java; `MISCHWERK_PLAYWRIGHT` eine externe Playwright-Installation. `MISCHWERK_TEST_UPLOAD` richtet die unterstützten Prüfwerkzeuge auf das gebündelte Appverzeichnis.

Prüfergebnisse stehen im Abschlussbericht im Chat und in CI-Läufen. Offene native Abnahmen: [LIVE-Abnahme](LIVE-ABNAHME.md).

## Vorschau

Den Aufnahmeweg der Vorschaubilder beschreibt [VORSCHAU.md](VORSCHAU.md).

## Version und Release

Version und Build stehen im [App-Paket](../userapp/package.json). Der Tag `mischwerk/v<Version>` löst ausschließlich den Release dieses Bereichs aus und muss zur Version im App-Paket passen. Der Release verweist auf die geprüften Quellen; der persönliche Uploadstand wird gesondert gebaut und freigegeben.

## CI

`.github/workflows/mischwerk-ci.yml` führt unter Windows mit Node.js 24 und pnpm 11.25.0 die reproduzierbare Installation, die Struktur-, Syntax- und API-Prüfung sowie die Node-Suite einschließlich gemeinsamer Emulator-Integration aus. Browser-, Rhino- und Paketprüfungen laufen lokal.

## Anbindungen

Die App spricht das MischWerk Live Studio und die Website ausschließlich über die im Schnittstellendokument genannten Endpunkte an.

[Schnittstellen](API-NACHWEIS.md) · [Bedienung und Sendeplan](BEDIENUNG.md) · [Installation und Updates](UPDATES.md)

### STREAMPANEL einrichten

Die Konfiguration ist in [src/backend/config.js](../userapp/src/backend/config.js) unter `MischWerkConfig.streampanel` zu finden. `node tools/checks/streampanel.cjs` prüft die eingetragenen öffentlichen Quellen lesend.

[Quellen und Wiedergaberegeln](../../../../agent-rules.json) · [Schnittstellen](API-NACHWEIS.md)
