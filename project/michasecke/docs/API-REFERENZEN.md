# API-Referenzen

### Offizielle Knuddels-Referenzquellen

Beispiele und Dokumentation von Knuddels werden online gelesen:

| Quelle | Online |
|---|---|
| Beispiele und Tutorials | [knuddelsgmbh/UserApps](https://github.com/knuddelsgmbh/UserApps) |
| Dokumentation | [UserApps-Wiki](https://github.com/knuddelsgmbh/UserApps/wiki) |
| API | [Offizielle Online-API](https://developer.knuddels.de/docs/) |

### Signaturreferenzen

Für konkrete Plattformsignaturen sind `project/extern/referenz/knuddels-userapp-backend-api.js`
und `project/extern/referenz/knuddels-webapp-frontend-api.js` im Repository-Stamm verbindlich.
Sie sind die einzige gemeinsame Quelle aller UserApps; der Bereich führt keine Kopie.
Der Build kopiert nur die App-Quellen aus `project/michasecke/src/` und die App-Konfiguration;
`project/extern/` wird nicht nach `dist/` übernommen.
