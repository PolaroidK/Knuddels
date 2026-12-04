<p align="center">
  <picture>
    <source media="(max-width: 600px)" srcset="assets/mischwerk-header-schmal.png">
    <img src="assets/mischwerk-header.png" alt="MischWerk – Radio und Community bei Knuddels. Musik hören, Wünsche teilen, gemeinsam erleben." width="820">
  </picture>
</p>

# MischWerk · Radio & Community
[![MischWerk prüfen](https://github.com/PolaroidK/Knuddels/actions/workflows/mischwerk-check.yml/badge.svg?branch=main)](https://github.com/PolaroidK/Knuddels/actions/workflows/mischwerk-check.yml)

<p align="center">
  <img src="https://img.shields.io/badge/Plattform-Knuddels%20UserApp-e6c77b?labelColor=141414" alt="Plattform: Knuddels UserApp">
  <img src="https://img.shields.io/badge/Backend-ES5%20%C2%B7%20Rhino-e6c77b?labelColor=141414" alt="Backend: ES5 auf Rhino">
  <img src="https://img.shields.io/badge/Entwicklung-Node.js%2024-e6c77b?labelColor=141414" alt="Entwicklung: Node.js 24">
</p>

Radio-App für den Knuddels-MyChannel **MischWerk** mit Musikwünschen, Sendungsanzeige und Tagesplan. **Entwurf und Entwicklung der MischWerk-UserApp stammen von Yves ([YvesBerlin1990](https://github.com/YvesBerlin1990)); die Rechte liegen bei Radio MischWerk (YvesBerlin1990).** Dieser Bereich gehört zum gemeinsamen Repository [Knuddels](../../README.md).

## Vorschau

<p align="center"><img src="docs/screenshots/radio-harmonie-breit.png" alt="Breite Radioleiste im lokalen Testmodell" width="820"></p>

| Schmale Radioleiste | Wunschbox | Verwaltung |
| --- | --- | --- |
| <img src="docs/screenshots/radio-harmonie-schmal.png" alt="Radioleiste bei 320 Pixeln" width="200"> | <img src="docs/screenshots/wunschbox-nach-versand-320.png" alt="Wunschbox mit Versandquittung und Schaltfläche für einen weiteren Wunsch" width="200"> | <img src="docs/screenshots/verwaltung-verbindung-560.png" alt="Verbindungseinstellungen in der Verwaltung" width="300"> |

Die Vorschauen zeigen lokale Testmodelle mit Beispieldaten (Build 470). Den Aufnahmeweg beschreibt die [Vorschauanleitung](docs/VORSCHAU.md).

## Funktionen

- **Radioleiste:** Livestream von Radio MischWerk per Play-Taste, aktueller Titel und Interpret, Lautstärke und Stummschaltung.
- **Sendung:** Thema und Moderation einer bestätigten Live-Sendung aus dem MischWerk Live Studio; bei bestätigtem AutoDJ „MischWerk am Pult“.
- **Wunschbox:** Während einer freigegebenen Live-Sendung einen Musikwunsch bis 300 Zeichen senden; Platz und Status des eigenen Wunschs erscheinen in der Radioleiste.
- **Sendeplan:** Tagesansicht der geplanten Sendungen, drei Wochen navigierbar.
- **Lauftext:** Optionale Laufzeile mit Informationen von Radio MischWerk unter der Radioleiste.
- **Verwaltung:** `/mw admin` mit Anzeige, Bot-Texten und Verbindung für den Channelinhaber und eine ausdrücklich freigegebene Person.

## Voraussetzungen und Installation

Hörer benötigen keine eigene Installation: Die App läuft im Knuddels-MyChannel **MischWerk**. Für Betreiber beschreibt [Installation und Updates](docs/UPDATES.md) Paketbau, Upload und Aktivierung.

## Erste Schritte

Im Knuddels-MyChannel **MischWerk** öffnet sich die Radioleiste beim Betreten automatisch; das Radio startet erst nach einem Klick auf Play. `/mw` zeigt die verfügbaren Befehle. Weitere Schritte stehen in der [Bedienung](docs/BEDIENUNG.md). Die Website von Radio MischWerk ist unter [radio-mischwerk.web.app](https://radio-mischwerk.web.app/) erreichbar.

## Konfiguration und Daten

Sendung, Wunschregie und freigegebene Nicks liegen im MischWerk Live Studio (Firebase); die App gleicht sich darüber per signiertem Abgleich ab. Die Website von Radio MischWerk läuft ebenfalls über Firebase und wird im Bereich [Radio MischWerk](../android-radio/UEBERBLICK.md) gepflegt.

## Entwicklung

Version und Build führt das [App-Paket](userapp/package.json). Werkzeuge und Prüfungen beschreibt die [Entwicklungsanleitung](docs/ENTWICKLUNG.md). „MischWerk prüfen“ zeigt das Ergebnis des Workflows für `main` (Struktur-, Syntax- und API-Prüfung sowie Node-Suite); Browser-, Rhino- und Paketprüfungen laufen lokal.

### Komponenten

| Komponente | Ort | Einstieg |
| --- | --- | --- |
| Knuddels-App | [userapp/](userapp) | [Entwicklungsanleitung](docs/ENTWICKLUNG.md) |
| Originalmedien | [assets/](assets) | MyChannel-Hintergründe und Übergabemedien |
| Dokumentation | [docs/](docs) | Architektur, API-Nachweise, Bedienung und Betrieb |

### Lokal starten

Mit Git und Node.js 24 aus dem Repository-Stamm:

```powershell
npm ci --ignore-scripts --prefix project/mischwerk/userapp
npm ci --ignore-scripts --prefix project/emulator/Emulator
npm run emulator --prefix project/mischwerk/userapp
```

Der Emulator ist unter `127.0.0.1:3105` erreichbar und verwendet die gemeinsame Laufzeit dieses Monorepos.

## Hilfe und Mitwirken

[Bedienung](docs/BEDIENUNG.md) · [Installation und Updates](docs/UPDATES.md) · [Architektur](docs/ARCHITEKTUR.md) · [Schnittstellen](docs/API-NACHWEIS.md) · [Design](docs/DESIGN.md) · [Native Abnahme](docs/ENTWICKLUNG.md#abnahme) · [Projektregeln](../../agent-rules.json)

## Lizenz und Verantwortliche

© 2026 Radio MischWerk (YvesBerlin1990). Alle Rechte vorbehalten; das gilt auch für alle eigenen Bilder und Medien. Einzelheiten in der [LICENSE](LICENSE), fremde Bestandteile in den [Drittanbieterhinweisen](THIRD_PARTY_NOTICES.md).

| Person | Zuständigkeit |
| --- | --- |
| Yves ([YvesBerlin1990](https://github.com/YvesBerlin1990)) | Entwurf und Entwicklung der Knuddels-App; Channelinhaber |
| Alex ([PolaroidK](https://github.com/PolaroidK)) | Website, Android-App, Live Studio, Musikredaktion und Verwaltung |
