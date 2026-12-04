# MischWerk – Entwicklung

MischWerk zeigt Radio, zentrale Sendungsdaten, eigene Musikwünsche, Lauftext und Sendeplan in Knuddels. Sendung und Wunschregie liegen im MischWerk Live Studio mit Firebase; die App verwendet den vorhandenen signierten Abgleich.

[Funktionen und Bilder](../UEBERBLICK.md) · [Verbindliche Projektregeln](../../../agent-rules.json) · [Architektur](ARCHITEKTUR.md) · [Design](DESIGN.md)

## Voraussetzungen

**Git**, **Node.js 24**, **npm**, Microsoft Edge für Browserprüfungen und **Java 11+** für Rhino. Der zentrale Emulator einschließlich Windows-Einrichtung verwendet Node.js 24.

## Einrichtung

Befehle aus `project/mischwerk/userapp/` ausführen; vom Repository-Stamm jeweils `npm … --prefix project/mischwerk/userapp` verwenden. Die gemeinsame Laufzeit wird mit `npm ci --ignore-scripts --prefix project/emulator/Emulator` installiert. Bei gesperrten PowerShell-Skripten funktioniert `npm.cmd`.

| Befehl | Zweck |
| --- | --- |
| `npm ci --ignore-scripts` | Entwicklungsabhängigkeiten installieren |
| `npm run emulator` | Zentraler UserApp-Emulator auf `http://127.0.0.1:3105` |
| `npm run emulator:setup` | Prüfen, ob die gemeinsame Emulator-Laufzeit bereitsteht |
| `npm run preview` | Appvorschau auf `http://127.0.0.1:8765` |

### App im zentralen Emulator prüfen

Mit `npm run emulator` starten. `MISCHWERK_EMULATOR_PORT` wählt einen anderen Port, Strg+C beendet den lokalen Server. Es wird keine Windows-Aufgabe eingerichtet.

[Zentrale Dokumentation](../../emulator/UEBERBLICK.md) · [Emulatorregeln](../../../agent-rules.json)

## Aufbau

Alle folgenden Pfade liegen innerhalb der Bereichswurzel `project/mischwerk/`. Die Knuddels-App bildet die Komponente `userapp/`; daneben liegen Originalmedien, Dokumentation und der Testplan.

| Ablage | Inhalt |
| --- | --- |
| [userapp/src/backend/](../userapp/src/backend) | Gepflegte ES5-/Rhino-Backendmodule |
| [userapp/app/server/](../userapp/app/server) und `userapp/app/main.js` | Erzeugte Backendlaufzeit und kurzer Einstieg |
| [userapp/app/www/](../userapp/app/www) | Gepflegte Browseroberfläche, lokale Schriften und Appmedien |
| [userapp/tools/build/](../userapp/tools/build) · [userapp/tools/checks/](../userapp/tools/checks) | Paketbau und Prüfwerkzeuge |
| [userapp/tools/lib/](../userapp/tools/lib) | Gemeinsame Hilfen, Inventar und Ladepläne |
| [Gemeinsamer Emulator](../../emulator/UEBERBLICK.md) · [userapp/tools/preview/](../userapp/tools/preview) | Gemeinsame Emulator-Laufzeit und lokale Appvorschau |
| [userapp/tests/](../userapp/tests) | Tests nach dem gemeinsamen Testmodell mit Hilfen |
| [testplan.json](../testplan.json) | Zuordnung der Funktionstest-Einheiten zu ihren Pfaden (relativ zur Bereichswurzel) |
| [userapp/deployment/](../userapp/deployment) | Zielkonfiguration und fünf Auslieferungsmanifeste |
| [Gemeinsame Signaturreferenzen](../../extern/referenz) | Zwei Dokumentationsstubs aller UserApps unter `project/extern/referenz` im Repository-Stamm |
| [assets/](../assets) | Originalmedien und MyChannel-Hintergründe |
| [docs/](.) | Architektur, Schnittstellen, Bedienung und Betrieb |
| [docs/screenshots/](screenshots) | App-Vorschaubilder |

## Bauen

| Befehl | Zweck |
| --- | --- |
| `npm run build:backend` | Backendlaufzeit aus den Quellen erzeugen |
| `npm run prepare:upload` | Geprüftes Paket im konfigurierten UPLOAD bauen |

In der [Uploadanleitung](UPDATES.md#installation-und-upload) stehen der Einstieg zur Paketprüfung und der Installationsablauf. Standardziel, persönliches Direktziel und Freigabeverfahren beschreibt „Wartung und Bereitstellung“ in den [Projektregeln](../../../agent-rules.json).

## Prüfen

Die Tests folgen dem gemeinsamen Testmodell; Stufen, Ordner, Testplan und Befehle beschreibt [Teststufen der npm-Bereiche](../../docs/ENTWICKLUNG.md#teststufen-der-npm-bereiche). `npm test` prüft Grundlagen (Laufzeitbestand, 9.500-Zeichen-Grenze, `/update`) und den Grundtest im zentralen AppRunner, `npm run test:changed` die betroffenen Funktionstests, `npm run test:acceptance` Edge und beide Rhino-Engines (Java 11+, `MISCHWERK_JAVA`).

| Befehl | Zweck |
| --- | --- |
| `npm run check:structure` | Struktur, Syntax, API-Signaturen, Inventar und Textgrenzen |
| `npm run check:dist` | Servermodule gegen frischen Build vergleichen |
| `npm run check:upload` | Paket, Quellen und fünf Manifeste vergleichen |
| `npm run check:delivery -- --base-url URL/` | Gewählte öffentliche Auslieferung lesend per SHA-256 vergleichen |

`MISCHWERK_TEST_UPLOAD` richtet die unterstützten Prüfwerkzeuge auf das gebündelte Appverzeichnis.

Prüfergebnisse stehen im Abschlussbericht im Chat und in CI-Läufen.

### Abnahme

Nur in Knuddels selbst beziehungsweise im produktiven Betrieb abnehmbar, noch offen:

- Sendungsanzeige, Wunschannahme, eigener Wunschstatus und Studio-Übergabe zusammen mit hörbarem Intro und echter Audioausgabe. Produktive Synchronisation und tatsächliche Plattformlimits nach Installation beobachten.
- Headerbar, Overlays, Größenannahme, langsame Ressourcen, Textdarstellung und Klickziele in K3 und STAPP, einschließlich der tatsächlich gewährten Hosthöhe für die X-Mas-Radioleiste.
- Smiley-Import in Bot-Texten sowie Darstellung, Erkennbarkeit und Entfernung der Nicklistensymbole.
- Themenbuttons samt Ausrichtung, nachfolgender Chatformatierung und Klickwirkung; fehlende private Button-Nachricht und öffentliche Begrüßung.
- Darstellung der wählbaren Lauftextschriften.
- Gezielte Bereinigung der lokalen Legacy-Wunschoriginale nach einem ausdrücklich beauftragten Cutover.

## Vorschau

Den Aufnahmeweg der Vorschaubilder beschreibt [VORSCHAU.md](VORSCHAU.md).

## Version und Release

Version und Build stehen im [App-Paket](../userapp/package.json). Der Release-Weg `.github/workflows/mischwerk-release.yml` startet nur manuell per `workflow_dispatch` auf dem Tag `mischwerk/v<Version>` mit den Eingaben `tag` und `publish`; der Tag muss zur Version im App-Paket und zur ersten Zeile der Release-Notes passen. Er führt den Prüfweg per `workflow_call` vollständig aus, danach die Abnahme, und legt nur mit `publish` den GitHub-Release ohne Dateianhänge an; ein vorhandener Release bleibt unverändert. Der Release verweist auf die geprüften Quellen; der persönliche Uploadstand wird gesondert gebaut und freigegeben.

## CI

`.github/workflows/mischwerk-check.yml` läuft bei Pushes auf allen Branches, bei Pull Requests, bei Aufrufen per `workflow_call` aus dem Release-Weg sowie manuell und führt unter Windows mit Node.js 24 die reproduzierbare Installation mit npm, die Abhängigkeitsprüfung, `check:structure`, `check:dist`, `npm test` und die Funktionstests der geänderten Einheiten aus. Die Abnahme in Edge und Rhino läuft nur im Release-Weg `.github/workflows/mischwerk-release.yml`; Paketprüfungen laufen lokal.

## Anbindungen

Die App spricht das MischWerk Live Studio und die Website ausschließlich über die im Schnittstellendokument genannten Endpunkte an.

[Schnittstellen](API-NACHWEIS.md) · [Bedienung und Sendeplan](BEDIENUNG.md) · [Installation und Updates](UPDATES.md)

### STREAMPANEL einrichten

Die Konfiguration ist in [src/backend/config.js](../userapp/src/backend/config.js) unter `MischWerkConfig.streampanel` zu finden. `node tools/checks/streampanel.cjs` prüft die eingetragenen öffentlichen Quellen lesend.

[Quellen und Wiedergaberegeln](../../../agent-rules.json) · [Schnittstellen](API-NACHWEIS.md)
