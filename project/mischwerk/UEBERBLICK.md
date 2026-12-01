<p align="center">
  <picture>
    <source media="(max-width: 600px)" srcset="project/assets/mischwerk-header-schmal.png">
    <img src="project/assets/mischwerk-header.png" alt="MischWerk – Radio und Community bei Knuddels. Musik hören, Wünsche teilen, gemeinsam erleben." width="820">
  </picture>
</p>

# MischWerk · Radio & Community

<p align="center">
  <a href="https://github.com/PolaroidK/Knuddels/actions/workflows/mischwerk-ci.yml"><img src="https://github.com/PolaroidK/Knuddels/actions/workflows/mischwerk-ci.yml/badge.svg?branch=main" alt="Prüfung"></a>
  <img src="https://img.shields.io/badge/Plattform-Knuddels%20UserApp-e6c77b?labelColor=141414" alt="Plattform: Knuddels UserApp">
  <img src="https://img.shields.io/badge/Backend-ES5%20%C2%B7%20Rhino-e6c77b?labelColor=141414" alt="Backend: ES5 auf Rhino">
  <img src="https://img.shields.io/badge/Entwicklung-Node.js%2024-e6c77b?labelColor=141414" alt="Entwicklung: Node.js 24">
</p>

Radio-App für den Knuddels-MyChannel **MischWerk** mit Musikwünschen, Sendungsanzeige und Tagesplan. **Entwurf und Entwicklung der MischWerk-UserApp stammen von Yves ([YvesBerlin1990](https://github.com/YvesBerlin1990)); die Rechte liegen bei Radio MischWerk (YvesBerlin1990).** Dieser Bereich gehört zum gemeinsamen Repository [Knuddels](../../README.md).

## Vorschau

<p align="center"><img src="project/docs/screenshots/radio-harmonie-breit.png" alt="Breite Radioleiste im lokalen Testmodell" width="820"></p>

| Schmale Radioleiste | Wunschbox | Verwaltung |
| --- | --- | --- |
| <img src="project/docs/screenshots/radio-harmonie-schmal.png" alt="Radioleiste bei 320 Pixeln" width="200"> | <img src="project/docs/screenshots/wunschbox-nach-versand-320.png" alt="Wunschbox mit Versandquittung und Schaltfläche für einen weiteren Wunsch" width="200"> | <img src="project/docs/screenshots/verwaltung-verbindung-560.png" alt="Verbindungseinstellungen in der Verwaltung" width="300"> |

Die Vorschauen zeigen lokale Testmodelle mit Beispieldaten (Build 470). Den Aufnahmeweg beschreibt die [Vorschauanleitung](project/docs/VORSCHAU.md).

## Funktionen

- **Radioleiste:** Livestream von Radio MischWerk per Play-Taste, aktueller Titel und Interpret, Lautstärke und Stummschaltung.
- **Sendung:** Thema und Moderation einer bestätigten Live-Sendung aus dem MischWerk Live Studio; bei bestätigtem AutoDJ „MischWerk am Pult“.
- **Wunschbox:** Während einer freigegebenen Live-Sendung einen Musikwunsch bis 300 Zeichen senden; Platz und Status des eigenen Wunschs erscheinen in der Radioleiste.
- **Sendeplan:** Tagesansicht der geplanten Sendungen, drei Wochen navigierbar.
- **Lauftext:** Optionale Laufzeile mit Informationen von Radio MischWerk unter der Radioleiste.
- **Verwaltung:** `/mw admin` mit Anzeige, Bot-Texten und Verbindung für den Channelinhaber und eine ausdrücklich freigegebene Person.

## Voraussetzungen und Installation

Hörer benötigen keine eigene Installation: Die App läuft im Knuddels-MyChannel **MischWerk**. Für Betreiber beschreibt [Installation und Updates](project/docs/UPDATES.md) Paketbau, Upload und Aktivierung.

## Erste Schritte

Im Knuddels-MyChannel **MischWerk** öffnet sich die Radioleiste beim Betreten automatisch; das Radio startet erst nach einem Klick auf Play. `/mw` zeigt die verfügbaren Befehle. Weitere Schritte stehen in der [Bedienung](project/docs/BEDIENUNG.md). Die Website von Radio MischWerk ist unter [radio-mischwerk.web.app](https://radio-mischwerk.web.app/) erreichbar.

## Konfiguration und Daten

Sendung, Wunschregie und freigegebene Nicks liegen im MischWerk Live Studio (Firebase); die App gleicht sich darüber per signiertem Abgleich ab. Die Website von Radio MischWerk läuft ebenfalls über Firebase und wird im Bereich [Radio MischWerk](../android-radio/UEBERBLICK.md) gepflegt.

## Entwicklung

Version und Build führt das [App-Paket](project/userapp/package.json). Werkzeuge und Prüfungen beschreibt die [Entwicklungsanleitung](project/docs/ENTWICKLUNG.md). „Prüfung“ zeigt das Ergebnis des Workflows für `main` (Struktur-, Syntax- und API-Prüfung sowie Node-Suite); Browser-, Rhino- und Paketprüfungen laufen lokal.

### Komponenten

| Komponente | Ort | Einstieg |
| --- | --- | --- |
| Knuddels-App | [project/userapp/](project/userapp) | [Entwicklungsanleitung](project/docs/ENTWICKLUNG.md) |
| Originalmedien | [project/assets/](project/assets) | MyChannel-Hintergründe und Übergabemedien |
| Dokumentation | [project/docs/](project/docs) | Architektur, API-Nachweise, Bedienung und Betrieb |

### Lokal starten

Mit Git, Node.js 24 und pnpm 11.25.0 aus dem Repository-Stamm:

```powershell
pnpm --dir project/mischwerk/project/userapp install --frozen-lockfile
npm ci --ignore-scripts --prefix project/emulator/project/Emulator
pnpm --dir project/mischwerk/project/userapp run emulator
```

Der Emulator ist unter `127.0.0.1:3105` erreichbar und verwendet die gemeinsame Laufzeit dieses Monorepos.

## Hilfe und Mitwirken

[Bedienung](project/docs/BEDIENUNG.md) · [Installation und Updates](project/docs/UPDATES.md) · [Architektur](project/docs/ARCHITEKTUR.md) · [Schnittstellen](project/docs/API-NACHWEIS.md) · [Design](project/docs/DESIGN.md) · [Native Abnahme](project/docs/LIVE-ABNAHME.md) · [Projektregeln](../../agent-rules.json)

## Lizenz und Verantwortliche

© 2026 Radio MischWerk (YvesBerlin1990). Alle Rechte vorbehalten; das gilt auch für alle eigenen Bilder und Medien. Einzelheiten in der [LICENSE](LICENSE), fremde Bestandteile in den [Drittanbieterhinweisen](THIRD_PARTY_NOTICES.md).

| Person | Zuständigkeit |
| --- | --- |
| Yves ([YvesBerlin1990](https://github.com/YvesBerlin1990)) | Entwurf und Entwicklung der Knuddels-App; Channelinhaber |
| Alex ([PolaroidK](https://github.com/PolaroidK)) | Website, Android-App, Live Studio, Musikredaktion und Verwaltung |
