<picture>
  <source media="(max-width: 600px)" srcset="project/assets/mischwerk-header-schmal.png">
  <img src="project/assets/mischwerk-header.png" alt="MischWerk – Radio und Community bei Knuddels. Musik hören, Wünsche teilen, gemeinsam erleben." width="1600">
</picture>

# MischWerk · Radio & Community

[![Prüfung](https://github.com/PolaroidK/Knuddels/actions/workflows/mischwerk-ci.yml/badge.svg?branch=main)](https://github.com/PolaroidK/Knuddels/actions/workflows/mischwerk-ci.yml)
![Plattform: Knuddels UserApp](https://img.shields.io/badge/Plattform-Knuddels%20UserApp-e6c77b?labelColor=141414)
![Backend: ES5 auf Rhino](https://img.shields.io/badge/Backend-ES5%20%C2%B7%20Rhino-e6c77b?labelColor=141414)
![Entwicklung: Node.js 24](https://img.shields.io/badge/Entwicklung-Node.js%2024-e6c77b?labelColor=141414)

Radio-App für den Knuddels-MyChannel **MischWerk** mit Musikwünschen, Sendungsanzeige und Tagesplan. Version und Build führt das [App-Paket](project/userapp/package.json).

**Entwurf und Entwicklung der MischWerk-UserApp stammen von Yves ([YvesBerlin1990](https://github.com/YvesBerlin1990)).** Die Rechte liegen bei Radio MischWerk (YvesBerlin1990).

Dieser Bereich gehört zum gemeinsamen Repository [Knuddels](../../README.md).

„Prüfung“ zeigt das Ergebnis des Workflows für `main` (Struktur-, Syntax- und API-Prüfung sowie Node-Suite); Browser-, Rhino- und Paketprüfungen laufen lokal.

![Breite Radioleiste im lokalen Testmodell](project/docs/vorschau/radio-harmonie-breit.png)

| Schmale Radioleiste | Wunschbox | Verwaltung |
| --- | --- | --- |
| <img src="project/docs/vorschau/radio-harmonie-schmal.png" alt="Radioleiste bei 320 Pixeln" width="240"> | <img src="project/docs/vorschau/wunschbox-nach-versand-320.png" alt="Wunschbox mit Versandquittung und Schaltfläche für einen weiteren Wunsch" width="240"> | <img src="project/docs/vorschau/verwaltung-verbindung-560.png" alt="Verbindungseinstellungen in der Verwaltung" width="300"> |

Die Vorschauen zeigen lokale Testmodelle mit Beispieldaten (Build 470).

## Funktionen

- **Radioleiste:** Livestream von Radio MischWerk per Play-Taste, aktueller Titel und Interpret, Lautstärke und Stummschaltung.
- **Sendung:** Thema und Moderation einer bestätigten Live-Sendung aus dem MischWerk Live Studio; bei bestätigtem AutoDJ „MischWerk am Pult“.
- **Wunschbox:** Während einer freigegebenen Live-Sendung einen Musikwunsch bis 300 Zeichen senden; Platz und Status des eigenen Wunschs erscheinen in der Radioleiste.
- **Sendeplan:** Tagesansicht der geplanten Sendungen, drei Wochen navigierbar.
- **Lauftext:** Optionale Laufzeile mit Informationen von Radio MischWerk unter der Radioleiste.
- **Verwaltung:** `/mw admin` mit Anzeige, Bot-Texten und Verbindung für den Channelinhaber und eine ausdrücklich freigegebene Person.

## Zugang für Hörer

Im Knuddels-MyChannel **MischWerk** öffnet sich die Radioleiste beim Betreten automatisch; das Radio startet erst nach einem Klick auf Play. `/mw` zeigt die verfügbaren Befehle. Die Website von Radio MischWerk ist unter [radio-mischwerk.web.app](https://radio-mischwerk.web.app/) erreichbar.

## Komponenten

| Komponente | Ort | Einstieg |
| --- | --- | --- |
| Knuddels-App | [project/userapp/](project/userapp) | [Technische Übersicht](project/docs/ENTWICKLUNG.md) |
| Originalmedien | [project/assets/](project/assets) | MyChannel-Hintergründe und Übergabemedien |
| Dokumentation | [project/docs/](project/docs) | Architektur, API-Nachweise und Betrieb |

Sendung, Wunschregie und freigegebene Nicks liegen im MischWerk Live Studio (Firebase); die App gleicht sich darüber per signiertem Abgleich ab. Die Website von Radio MischWerk läuft ebenfalls über Firebase und ist nicht Teil dieses Repositorys.

## Lokal starten

Mit Git, Node.js 24 und pnpm 11.25.0 aus dem Repository-Stamm:

```powershell
pnpm --dir project/mischwerk/project/userapp install --frozen-lockfile
npm ci --ignore-scripts --prefix project/emulator/project/Emulator
pnpm --dir project/mischwerk/project/userapp run emulator
```

Der Emulator ist unter `127.0.0.1:3105` erreichbar und verwendet die gemeinsame Laufzeit dieses Monorepos. Für Werkzeuge und Prüfungen siehe die [technische Übersicht](project/docs/ENTWICKLUNG.md).

## Verantwortliche

| Person | Zuständigkeit |
| --- | --- |
| Yves ([YvesBerlin1990](https://github.com/YvesBerlin1990)) | Entwurf und Entwicklung der Knuddels-App; Channelinhaber |
| Alex ([PolaroidK](https://github.com/PolaroidK)) | Website, Android-App, Live Studio, Musikredaktion und Verwaltung |

## Lizenz

© 2026 Radio MischWerk (YvesBerlin1990). Alle Rechte vorbehalten; das gilt auch für alle eigenen Bilder und Medien. Einzelheiten in der [LICENSE](LICENSE), fremde Bestandteile in den [Drittanbieterhinweisen](THIRD_PARTY_NOTICES.md).

## Dokumentation

[Projektregeln](../../agent-rules.json) · [Installation und Betrieb](project/docs/betrieb/INBETRIEBNAHME.md) · [Native Abnahme](project/docs/betrieb/LIVE-ABNAHME.md) · [Drittanbieterhinweise](THIRD_PARTY_NOTICES.md)
