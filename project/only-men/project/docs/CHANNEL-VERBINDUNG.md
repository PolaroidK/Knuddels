# Channel-Verbindung und `/confirm`

## Umsetzung und Ziel

Der Ablauf ist in OnlyMens dauerhaft geladener Headerbar umgesetzt. Eine geöffnete OnlyMen-Headerbar im zugehörigen Channel genügt, um regelmäßig `Client.executeSlashCommand('/confirm')` aufzurufen. Klicks, Tastatureingaben oder einzelne Spielzüge sind keine Voraussetzung. Auch beim Zuschauen und Warten bleibt der Ablauf aktiv.

Der einzige Timer liegt in einem gemeinsamen Clientbaustein der dauerhaft geladenen Headerbar und läuft beim Öffnen weiterer Ansichten weiter. Spiele, Lobbys und Menüs erhalten keine eigenen Timer.

## Ablauf und Sicherheitsbedingungen

- Beim Laden der Headerbar startet der Client den Ablauf. Für jeden späteren Durchlauf fragt er das Backend ungefähr alle 60 Sekunden an, ob der Nutzer noch im Channel ist und ob die anfragende Headerbar weiterhin die aktuelle eigene Header-Sitzung ist.
- Das Backend prüft die Anwesenheit mit `user.isOnlineInChannel()` und vergleicht die anfragende Sitzung mit `user.getAppContentSession(AppViewMode.Headerbar)`. Bei API-Wrappern, die Sitzungsobjekte nicht stabil identifizieren, werden zusätzlich `AppContent` und Öffnungszeit verglichen. Fremde, geschlossene oder ersetzte Ansichten erhalten keine Freigabe.
- Nur nach einer passenden positiven Backendantwort führt der Client `Client.executeSlashCommand('/confirm')` aus. Jede Antwort gehört zu einer kurzen Anfragekennung und wird höchstens einmal verarbeitet. Nach 15 Sekunden wird eine ausstehende Anfrage verworfen; ohne gültige Antwort erfolgt kein Befehl.
- Bei bestätigtem Channel-Verlassen oder ersetzter Header-Sitzung wird der Ablauf gestoppt. Beim Schließen der Headeransicht werden Timer und offene Anfrage entfernt. Wird die Ansicht wiederhergestellt, startet genau ein Timer.
- Der nächste Minutenaufruf wird erst nach dem tatsächlichen Befehlsversuch geplant. Antwortschwankungen dürfen keine Takte überspringen. Es gibt weder nachgeholte Aufrufserien noch doppelte Timer. Versand- und Plattformfehler werden abgefangen und unterbrechen die App nicht.
- Eventnamen sind OnlyMen-eigene Verträge. Die HOG-Beispiele `hog:channel:keepalive` und `hog:channel:presence` sind keine Knuddels-Plattformevents. Die Umsetzung verwendet OnlyMens vorhandene gemeinsame Transportverträge und passende OnlyMen-Ereignisnamen.
- Hintergrund-Tabs werden nicht absichtlich ausgeschlossen. Browser und mobile Betriebssysteme können Timer verzögern oder die WebView anhalten; eine minutengenaue Ausführung ist dadurch nicht garantiert.

Der Client verwendet die OnlyMen-eigenen Events `onlymen:channel:keepalive` und `onlymen:channel:presence`. Das Keepalive-Modul wird am Ende von `only-men-header.html` geladen; die Backendprüfung sitzt im Headerbar-Modul und wird über den bestehenden Eventrouter erreicht.

## Plattformgrenze

Die offizielle [Client-Dokumentation zu `executeSlashCommand`](https://developer.knuddels.de/docs/classes/Client.html#method_executeSlashCommand) beschreibt den Methodenaufruf. `/confirm` gehört laut der im Ausgangsbericht geprüften Whitelist nicht zu den aufgeführten Befehlen; seine spezielle Wirkung ist daher kein dokumentierter Knuddels-API-Vertrag. Alex bestätigt, dass der Workaround weiterhin funktioniert. Diese Bestätigung ersetzt keinen Plattformvertrag und muss für die Live-Wirkung nicht durch einen Emulator belegt werden.

Vor einer Implementierung sind zusätzlich die lokalen Frontend- und Backend-Referenzen unter `project/api/referenz/` im Repository-Stamm sowie der tatsächliche Header-Ladepfad zu prüfen. Für die Event- und Sessionbehandlung gilt die [Knuddels-Plattformreferenz](KNUDDELS-PLATTFORMREFERENZ.md).

## Referenz in Hall of Games

Als Referenz für diesen Ablauf dient die Implementierung des Bereichs Hall of Games im selben Repository (`project/hall-of-games`):

- [hog-channel-keepalive.js](../../../hall-of-games/project/src/client/app/hog-channel-keepalive.js) (Client-Timer)
- [HogGamesHeader.js](../../../hall-of-games/project/src/backend/ui/HogGamesHeader.js) (`keepAlive`) und [HogEventRouter.js](../../../hall-of-games/project/src/backend/core/HogEventRouter.js)
- [hog-channel-keepalive.test.js](../../../hall-of-games/project/tests/client/hog-channel-keepalive.test.js)
- [ENTWICKLUNG.md](../../../hall-of-games/project/docs/ENTWICKLUNG.md), Abschnitt „Channel-Verbindung“

Der Emulator kennt `/confirm` nicht als Chatbefehl; Emulatorläufe belegen den Aufrufweg und den Header-Lifecycle, nicht die Verhinderung eines echten Knuddels-Logouts. Die Live-Wirkung ist vom Betreiber bestätigt, aber nicht unabhängig in Knuddels geprüft. Für die OnlyMen-Vorgabe gilt ausdrücklich: Eine geöffnete, passende Headerbar genügt; eine Eingabebindung ist nicht erforderlich.

## Eigene OnlyMen-Abnahme im Starter-Stand

`npm run test:integration --prefix project` (in der Bereichswurzel `project/only-men`) prüft den ausgelieferten OnlyMen-Client gemeinsam mit dem tatsächlichen Backend im AppRunner der gemeinsamen Emulator-Laufzeit `project/emulator`. Zwei künstliche Konten, Header-/Overlay-Zuordnung, gleichwertige und veraltete Session-Wrapper, fremde Sitzungen, doppelte Initialisierung, Minutenaufruf ohne Eingabe, verspätete/fremde/doppelte Antworten, Channel-Verlassen und Wiederaufnahme sind abgedeckt. Eine kontrollierte Clientuhr ersetzt Wartezeit. Die Browserabnahme prüft zusätzlich die ausgelieferten Headeransichten. Dabei bleiben persönliche Daten geschützt; technische Ausgaben liegen im Repository-Stamm unter `build/only-men/`. Dies bestätigt weiterhin nur den Aufrufweg, keine echte Knuddels-Logoutwirkung.
