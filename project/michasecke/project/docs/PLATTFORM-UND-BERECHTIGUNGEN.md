# Plattformvertrag und Berechtigungen

## Knuddels-Plattformvertrag

Die verbindlichen API-Referenzen liegen als einzige gemeinsame Quelle aller UserApps im Repository-Stamm unter:

- `project/api/referenz/knuddels-userapp-backend-api.js`
- `project/api/referenz/knuddels-webapp-frontend-api.js`

Aktualisierungen erfolgen bewusst aus der vom Betreiber gepflegten Kopiervorlage beziehungsweise nach Abgleich mit der offiziellen Knuddels-Entwicklerdokumentation; die offiziellen Beispiele und das Wiki liegen als Submodule unter `project/api` im Repository-Stamm. Die Referenzen werden nicht als Laufzeitmodule geladen und weder nach `dist/` noch per FTP veröffentlicht.

Die App erzeugt ihren Inhalt mit `AppContent.headerbarContent(...)` und startet im Modus `AppViewMode.Headerbar`. Plattformzugriffe, Eventnamen, Signaturen und Rückgabewerte werden gegen die jeweils passende gemeinsame API-Datei geprüft.

## Channelbindung und Berechtigungen

Der normale Betrieb ist auf den Channel `michasecke` beschränkt. Der tatsächliche Instanz-Channel wird über die Knuddels-API gelesen und mit der zentralen Freigabeliste in `project/michasecke/project/src/backend/config.js` verglichen. Ähnlich benannte Channels oder Namenszusätze werden nicht akzeptiert.

In nicht freigegebenen Channels bleiben Profilhighlights, Timer, Chatbefehle, AppContent, Clientevents und Persistenzschreibvorgänge gesperrt. Dort steht Entwicklern ausschließlich der nicht schreibende Statusbefehl `/apps devCmd:<appKey>:status` zur Verfügung.

Der Verwaltungsbereich ist für Channelowner, Knuddels-App-Manager, App-Developer und die in `project/michasecke/project/src/backend/config.js` festgelegte Channelverwaltung geschützt. Jede schreibende Serveraktion prüft ihre Berechtigung erneut. Cooldowns und Längenlimits schützen Interaktionen, Gästebuch und Playlist zusätzlich vor Spam.
