# MischWerk – Architektur

## Aufbau

| Bereich | Einstieg |
| --- | --- |
| Backendquellen | [src/backend](../userapp/src/backend) |
| Laufzeit und Komposition | [app/main.js](../userapp/app/main.js), [server/app.js](../userapp/app/server/app.js), [core/composition.js](../userapp/app/server/core/composition.js) |
| Native Ansichten und Sitzungen | [ui/content.js](../userapp/src/backend/ui/content.js), [ui/sessions.js](../userapp/src/backend/ui/sessions.js), [ui/overlays.js](../userapp/src/backend/ui/overlays.js) |
| Firebase-Abgleich | [android/publisher.js](../userapp/src/backend/android/publisher.js), [android/native-transport.js](../userapp/src/backend/android/native-transport.js), [core/http-budget.js](../userapp/src/backend/core/http-budget.js) |
| Sendeplan | [schedule/public.js](../userapp/src/backend/schedule/public.js) |
| Wunschbestand | [android/native-state.js](../userapp/src/backend/android/native-state.js), [wishes/storage.js](../userapp/src/backend/wishes/storage.js) |

Das Backend-Buildwerkzeug erzeugt die Laufzeitkopien. Befehle und Auslieferungswerkzeuge stehen in der [Entwicklungsanleitung](ENTWICKLUNG.md).

## Frontend

| Aufgabe | Einstieg |
| --- | --- |
| HTML-Einstieg, Einbindung und Komposition | [index.html](../userapp/app/www/index.html), [frontend-files.cjs](../userapp/tools/lib/frontend-files.cjs), [ui/composition.js](../userapp/app/www/js/ui/composition.js) |
| Frontendzustand und native Fenster | [core/model.js](../userapp/app/www/js/core/model.js), [ui/overlays.js](../userapp/app/www/js/ui/overlays.js) |
| Radioanzeige, Audio und Rahmengröße | [radio/presentation.js](../userapp/app/www/js/radio/presentation.js), [radio/connection.js](../userapp/app/www/js/radio/connection.js), [radio/viewport.js](../userapp/app/www/js/radio/viewport.js) |
| Wunschbox und Verwaltung | [wishes/window.js](../userapp/app/www/js/wishes/window.js), [team/management.js](../userapp/app/www/js/team/management.js) |

Verbindliche Vorgaben stehen in den [Projektregeln](../../../../agent-rules.json), unter anderem zu nativen Ansichten und Entwürfen sowie zu Wünschen und Thema. [Design](DESIGN.md) · [Schnittstellen](API-NACHWEIS.md)
