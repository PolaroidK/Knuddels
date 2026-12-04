# API-Referenzen

### Offizielle Knuddels-Referenzquellen

Hauptrepository und Wiki sind genau einmal für alle Bereiche als Git-Submodule unter
`project/extern` im Repository-Stamm eingebunden und auf konkrete Commits festgelegt
(von der Bereichswurzel `project/michasecke` aus `../extern/UserApps`):

| Quelle | Lokaler Einstieg | Online |
|---|---|---|
| Beispiele und Tutorials | [UserApps](https://github.com/knuddelsgmbh/UserApps#readme) | [knuddelsgmbh/UserApps](https://github.com/knuddelsgmbh/UserApps) |
| Dokumentation | [Wiki-Startseite](https://github.com/knuddelsgmbh/UserApps/wiki) | [UserApps-Wiki](https://github.com/knuddelsgmbh/UserApps/wiki) |

Das Wiki verwendet das eigene Git-Repository `https://github.com/knuddelsgmbh/UserApps.wiki.git`.
Beide Submodule dienen ausschließlich als lokale Entwicklungsreferenzen. Der Build kopiert
nur die App-Quellen aus `project/michasecke/src/` und die App-Konfiguration;
`project/extern/` wird nicht nach `dist/` übernommen.

### Signaturreferenzen

Für konkrete Plattformsignaturen sind `project/extern/referenz/knuddels-userapp-backend-api.js`
und `project/extern/referenz/knuddels-webapp-frontend-api.js` im Repository-Stamm verbindlich.
Sie sind die einzige gemeinsame Quelle aller UserApps; der Bereich führt keine Kopie.
Die Submodule ergänzen sie um offizielle Beispiele und Dokumentation.

### Aktualisierung

Der festgelegte Stand wird im Repository-Stamm mit `git submodule update --init -- project/extern`
geladen. Ein bewusstes Aktualisieren der beiden Knuddels-Quellen ist eine zentrale Änderung
der Stamm-`.gitmodules`-Verweise und erfolgt gemeinsam für alle Bereiche:

```powershell
git submodule update --remote -- project/extern/UserApps project/extern/UserApps.wiki
```

Anschließend werden die Änderungen in allen abhängigen Bereichen geprüft und die
aktualisierten Commit-Verweise gemeinsam versioniert. Die CI lädt die festgelegten
Submodulstände beim Checkout.
