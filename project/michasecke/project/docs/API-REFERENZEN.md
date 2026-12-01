# API-Referenzen

### Offizielle Knuddels-Referenzquellen

Hauptrepository und Wiki sind genau einmal für alle Bereiche als Git-Submodule unter
`project/api` im Repository-Stamm eingebunden und auf konkrete Commits festgelegt
(von der Bereichswurzel `project/michasecke` aus `../api/UserApps`):

| Quelle | Lokaler Einstieg | Online |
|---|---|---|
| Beispiele und Tutorials | [UserApps](../../../api/UserApps/README.md) | [knuddelsgmbh/UserApps](https://github.com/knuddelsgmbh/UserApps) |
| Dokumentation | [Wiki-Startseite](../../../api/UserApps.wiki/Home.md) | [UserApps-Wiki](https://github.com/knuddelsgmbh/UserApps/wiki) |

Das Wiki verwendet das eigene Git-Repository `https://github.com/knuddelsgmbh/UserApps.wiki.git`.
Beide Submodule dienen ausschließlich als lokale Entwicklungsreferenzen. Der Build kopiert
nur die App-Quellen aus `project/michasecke/project/src/` und die App-Konfiguration;
weder `project/michasecke/project/API/` noch `project/api/` werden nach `dist/` übernommen.

Für konkrete Plattformsignaturen bleiben `project/michasecke/project/API/knuddels-userapp-backend-api.js`
und `project/michasecke/project/API/knuddels-webapp-frontend-api.js` die verbindlichen lokalen
Referenzen des Bereichs. Die Submodule ergänzen sie um offizielle Beispiele und Dokumentation.

Der festgelegte Stand wird im Repository-Stamm mit `git submodule update --init -- project/api`
geladen. Ein bewusstes Aktualisieren der beiden Knuddels-Quellen ist eine zentrale Änderung
der Stamm-`.gitmodules`-Verweise und erfolgt gemeinsam für alle Bereiche:

```powershell
git submodule update --remote -- project/api/UserApps project/api/UserApps.wiki
```

Anschließend werden die Änderungen in allen abhängigen Bereichen geprüft und die
aktualisierten Commit-Verweise gemeinsam versioniert. Die CI lädt die festgelegten
Submodulstände beim Checkout.
