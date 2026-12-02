# Knuddels Plattformreferenz für OnlyMen

OnlyMen nutzt die offiziellen Knuddels-Referenzen für Plattformzugriffe und die Weiterentwicklung der App. Die bestehende Projektarchitektur, Navigation und bestätigtes Nutzerverhalten bleiben maßgeblich.

Abgleich vom 28. Oktober 2026; die Befunde dieses Abgleichs sind im Bestand behoben (siehe Korrekturstand unten) und werden mit `npm run audit:platform --prefix project` wiederholbar geprüft.

## Quellen und gemeinsame Referenz-Submodule

| Quelle | Lokal | Zweck |
| --- | --- | --- |
| [Offizielles UserApps-Repository](https://github.com/knuddelsgmbh/UserApps) | [UserApps](../../../api/UserApps/README.md) | Beispiele und Vorlagen für JavaScript und TypeScript |
| [Offizielles Entwickler-Wiki](https://github.com/knuddelsgmbh/UserApps/wiki) | [Wiki-Einstieg](../../../api/UserApps.wiki/Home.md) | Plattformkonzepte, Grenzen und Betriebsabläufe |
| [Vollständige API-Dokumentation](https://developer.knuddels.de/docs/) | [Backend](../../../api/referenz/knuddels-userapp-backend-api.js) und [Frontend](../../../api/referenz/knuddels-webapp-frontend-api.js) | Konkrete Klassen und Methodensignaturen |

Hauptrepository und Wiki sind zwei eigenständige Git-Repositories und deshalb getrennte Submodule. Sie liegen genau einmal im Repository-Stamm unter `project/api/UserApps` und `project/api/UserApps.wiki` (von der Bereichswurzel `project/only-men` aus `../api/UserApps` und `../api/UserApps.wiki`) und werden von allen UserApp-Bereichen gemeinsam genutzt. Die Signaturreferenzen liegen daneben als einzige gemeinsame Quelle aller UserApps unter `project/api/referenz`, ohne Kopie im Bereich; der OnlyMen-Build übernimmt ausschließlich `project/src/`. Referenzcode wird nicht importiert, installiert oder als zusätzliche App ausgeliefert.

Git hält für jedes Submodul einen konkreten Commit fest. Ein vorhandener Checkout aktualisiert sich nicht automatisch bei Änderungen auf GitHub. Nach dem Klonen stellt dieser Befehl im Repository-Stamm die festgelegten Referenzstände her:

```powershell
git submodule update --init -- project/api
```

Eine Aktualisierung auf neuere offizielle Stände betrifft alle UserApp-Bereiche und ist ein eigener Auftrag im Stamm (`git submodule update --init --remote -- project/api`, anschließend `git diff --submodule=log -- project/api`). Danach Änderungen fachlich prüfen und diese Einordnung bei Bedarf anpassen. Commit, Push und Auslieferung benötigen weiterhin einen ausdrücklichen Auftrag.

## Serverlaufzeit und Lifecycle

Das Wiki nennt Rhino 1.9.1 mit teilweiser ES6-Unterstützung. OnlyMen verwendet weiterhin die vorhandene konservative JavaScript-Schreibweise. Moderne Node- oder Browserfunktionen sind damit nicht automatisch auf dem AppServer verfügbar. Serverdiagnosen verwenden `KnuddelsServer.getDefaultLogger()`, Timer die dokumentierten Plattformfunktionen. Ein Node-Syntaxcheck oder ein lokaler Emulator ersetzt keine Prüfung auf dem Knuddels-Dev-Server. Siehe [Projektstruktur](https://github.com/knuddelsgmbh/UserApps/wiki/Projektstruktur) und [Server-API](https://github.com/knuddelsgmbh/UserApps/wiki/Server-API).

Hooks und Chatbefehle werden am globalen `App` registriert; OnlyMen verdrahtet sie im Composition Root. Neustarts müssen persistierte Profile wiederherstellen und Anzeigen mit den tatsächlich anwesenden Nutzern abgleichen. Dauerhafte Änderungen zeitnah speichern, statt ausschließlich auf `onShutdown` zu vertrauen. Bei Accountlöschungen `onUserDeleted(userId, userPersistence)` sowie appweite Datenbezüge berücksichtigen. Das ist ein eigener Ablauf zusätzlich zur freiwilligen Profillöschung. Siehe [App-Lifecycle](https://github.com/knuddelsgmbh/UserApps/wiki/App-Lifecycle).

Bei widersprüchlichen Beispielen zuerst die API-Signatur klären: Das Wiki zeigt etwa `KnuddelsServer.require()`, während die lokale Backend-Referenz und OnlyMen den globalen Aufruf `require()` verwenden. Vorhandene Aufrufe nicht allein aufgrund eines Beispiels ersetzen.

## Ansichten und Ressourcen

Vor dem Anzeigen die Unterstützung mit `user.canShowAppViewMode()` prüfen. AppContent bleibt responsiv, HTML enthält das Viewport-Meta-Tag. Die Headerbar benötigt eine eigene Hintergrundfarbe auf `body`. Close-Listener entfernen nur die zugehörige gespeicherte Ansicht; private Daten werden nicht über gemeinsam verwendeten AppContent verteilt. Siehe [HTML-UI](https://github.com/knuddelsgmbh/UserApps/wiki/HTML-UI).

Für OnlyMen bleiben die 160 px hohe Headerbar mit ihren zwei Zeilen, die gemeinsame HTML-Datei für Desktop und Mobilgeräte sowie die getrennten Overlays mit 560 × 600 px verbindlich. Ansichten wechseln serverseitig über AppContent. Direkte HTML-Navigation und `window.location` können den Client-Bezug verlieren. Siehe [Best Practices](https://github.com/knuddelsgmbh/UserApps/wiki/Best-Practices).

Das Wiki empfiehlt `Client.includeJS()` und `Client.includeCSS()` gegen veraltete Ressourcen. OnlyMen löst das bereits zentral durch versionierte HTML-Dateinamen und Cache-Kennungen für statische Ressourcen. Diesen Mechanismus erhalten; eine Umstellung braucht einen konkreten Fehler und eine Prüfung der Ladereihenfolge.

Die eingebettete Oberfläche unterstützt keine nativen `prompt()`- oder `confirm()`-Dialoge und keine History-Navigation; `alert()` erzeugt keinen normalen Dialog. Bestätigungen als eigene UI gestalten. Für Ereignisse `Client.addEventListener()` verwenden; `document`-Listener auf `eventReceived` und die interne Methode `Client.onSendEventReceived()` vermeiden. Siehe [HTML-UI](https://github.com/knuddelsgmbh/UserApps/wiki/HTML-UI).

## Events und Nutzereingaben

Der Vertrag bleibt `Client.sendEvent(type, data)` → `App.onEventReceived(user, type, data, session)` → `session.sendEvent(type, data)`. `pageData` enthält nur serialisierbare Daten der jeweiligen Ansicht. Antworten auf Nutzeraktionen an die auslösende Session senden, öffentliche Aktualisierungen nur an Ansichten, die sie benötigen. Kleine Änderungen bündeln und unnötige Wiederholungen vermeiden. Siehe [Client-Server-Kommunikation](https://github.com/knuddelsgmbh/UserApps/wiki/Client-Server-Kommunikation).

Identität und Berechtigungen stammen aus dem serverseitigen Nutzerobjekt. Typen, Längen, Zielnutzer, Teilnahme und Cooldowns serverseitig prüfen. Anzeigenamen und Freitext im Browser mit `textContent` oder geeigneter HTML-Maskierung ausgeben; Chattexte passend für KCode maskieren. Keine Zugangsdaten oder vertraulichen Meldungen in öffentliche Datenprojektionen aufnehmen. Siehe [Best Practices](https://github.com/knuddelsgmbh/UserApps/wiki/Best-Practices).

Bei Nutzer-Lookups Existenz und Zugriffsrecht prüfen; für per ID geladene Nutzer `UserAccess.mayAccess()` beachten. Menschen und AppBots gezielt unterscheiden. Erweiterte KCode-Elemente funktionieren teilweise nur im PC-Client; öffentliche Momente müssen auf den unterstützten Clients verständlich bleiben. Auslieferbare Texte als UTF-8 ohne BOM speichern. Siehe [Benutzer und Nachrichten](https://github.com/knuddelsgmbh/UserApps/wiki/Benutzer-und-Nachrichten) und [KCode](https://github.com/knuddelsgmbh/UserApps/wiki/KCode).

## Persistenz und Plattformgrenzen

Persönliche Profile, Einstellungen und Cooldowns gehören in die UserPersistence, gemeinsame Channelzustände in die AppPersistence. Repository-Module kapseln diese Zugriffe. Bei Änderungen an gespeicherten Objekten erneut speichern; alte Einträge und ungültige Daten begrenzen. Neben der Größe einzelner Werte die Datenbankgröße über `getDatabaseFileSize()` und `getDatabaseFileSizeLimit()` berücksichtigen. Siehe [Datenspeicherung](https://github.com/knuddelsgmbh/UserApps/wiki/Datenspeicherung).

| Bereich | Dokumentierte Grenze |
| --- | --- |
| Eventdaten ohne Direct Connection | 10.000 Zeichen als JSON pro Event |
| Eventtyp bei `AppContent.sendEvent()` | Höchstens 100 Zeichen, kein `*` |
| Persistierter Wert pro Schlüssel | 102.400 Zeichen |
| Popup und Overlay | Je 50 bis 1.000 px Breite und Höhe |
| Headerbar | 20 bis 500 px Höhe, volle Breite |
| Öffentliche Nachrichten | Höchstens 30 in 15 Sekunden |

Quellen: [HTML-UI](https://github.com/knuddelsgmbh/UserApps/wiki/HTML-UI), [Datenspeicherung](https://github.com/knuddelsgmbh/UserApps/wiki/Datenspeicherung) und [Best Practices](https://github.com/knuddelsgmbh/UserApps/wiki/Best-Practices). Die zusätzliche OnlyMen-Grenze von 9.500 Zeichen pro ausgelieferter Textdatei ist davon unabhängig.

## Konfiguration und Betrieb

`app.config` bleibt unter `project/src/backend/`; der Build kopiert sie an die Wurzel von `dist/`. Installationsrechte, Entwicklerzuordnung und unterstützte Server bewusst festlegen. Für iOS nennt das Wiki eine gültige `appleDeveloperId` als Voraussetzung. Eine solche Kennung muss vom Betreiber stammen. Direct Connection nur bei nachgewiesenem Bedarf und mit Gerätetests aktivieren; größere Übertragungsgrenzen ersetzen keine gezielten Datenprojektionen. Siehe [Projektstruktur](https://github.com/knuddelsgmbh/UserApps/wiki/Projektstruktur), [FAQ](https://github.com/knuddelsgmbh/UserApps/wiki/FAQ) und [Client-Server-Kommunikation](https://github.com/knuddelsgmbh/UserApps/wiki/Client-Server-Kommunikation).

Neue Plattformabläufe zuerst auf `knuddelsDEV` testen. Dort sind insbesondere Channelbeitritt, Neustart, Ansichtswechsel, geschlossene Sessions und verschiedene Bildschirmgrößen zu prüfen. Für OnlyMen gehören Desktop, schmales Hochformat und mobiles Querformat dazu. Live-Uploads erfolgen ausschließlich aus `dist/` und nur auf ausdrücklichen Auftrag. Nach FTP-Uploads kann die Synchronisation verzögert sein. Siehe [Dev-Server](https://github.com/knuddelsgmbh/UserApps/wiki/Dev-Server) und [FAQ](https://github.com/knuddelsgmbh/UserApps/wiki/FAQ).

## Korrekturstand im OnlyMen-Bestand

Die acht Befunde des Quellenabgleichs vom 28. Oktober 2026 sind im Bestand behoben; die zugehörigen Gegenproben liegen in `project/tools/auditKnuddelsPlatform.js` und werden mit `npm run audit:platform --prefix project` sowie in der Browserprüfung `npm run test:client --prefix project` wiederholt:

- **Accountlöschung:** Ein eigener `onUserDeleted`-Ablauf bereinigt persönliche Daten und eindeutig zuordenbare appweite Bezüge.
- **Listen und Ansichten:** Anzeigen und Sperrwörter werden vollständig in begrenzten Paketen übertragen. Die Einwilligungsansicht erhält keine Anzeigen. Profilbestätigungen bleiben klein.
- **Meldungen und Sperrwörter:** Kleine Meldungsseiten mit sicherer Indexumschaltung verhindern den bisherigen Überlauf. Timer setzen die Aufbewahrungsfrist um. Gespeicherte Sperrwörter überstehen das Neuladen vollständig.
- **Profillöschung und Momente:** Eine Bestätigung innerhalb der Oberfläche ersetzt den deaktivierten Browserdialog. Öffentliche Momente erhalten zusätzlich eine gemeinsame Begrenzung.
- **Übertragung in Paketen:** Anzeigen- und Wortlisten kommen in Ereignispaketen mit höchstens 9.000 JSON-Zeichen an und werden im Client zusammengesetzt; Meldungen werden in kleinen Seiten gespeichert, ohne den bisherigen Bestand bei Speicherfehlern zu verlieren.
- **iOS:** In [app.config](../src/backend/app.config) ist keine `appleDeveloperId` eingetragen. Die Darstellung auf iOS ist damit nach der Wiki-Voraussetzung noch zu klären. Eine echte Knuddels-DEV-Installation, native Rhino-Ausführung und Gerätetests auf Desktop, Android und iOS sind nicht durchgeführt; die lokalen Browser- und Emulatorprüfungen ersetzen diese Plattformtests nicht.

## Themen für spätere Erweiterungen

[Globale Apps](https://github.com/knuddelsgmbh/UserApps/wiki/Globale-Apps), [Knuddel und Zahlungen](https://github.com/knuddelsgmbh/UserApps/wiki/Knuddel-und-Zahlungen), [Toplisten](https://github.com/knuddelsgmbh/UserApps/wiki/Toplisten) und [Quests](https://github.com/knuddelsgmbh/UserApps/wiki/Quests) betreffen zusätzliche Funktionen. Sie gehören erst bei einem entsprechenden Auftrag zum Funktionsumfang von OnlyMen. Gleiches gilt für die [Tutorials](https://github.com/knuddelsgmbh/UserApps/wiki/Tutorials) und deren Vorlagen; ihre Ordnerstrukturen ersetzen nicht die OnlyMen-Struktur.

Für spätere [externe Serverzugriffe](https://github.com/knuddelsgmbh/UserApps/wiki/Externe-Server) sind die Domainfreigabe und die konkreten `ExternalServerAccess`-Signaturen zu prüfen. Das Wiki nennt 10 kB je Request, 50 kB je Response, höchstens 50 gleichzeitige Requests sowie 100 Requests und 50 MB je zehn Minuten, jeweils einschließlich Headerdaten. Diese Grenzen vor einer Integration erneut prüfen. Quelle: [Best Practices](https://github.com/knuddelsgmbh/UserApps/wiki/Best-Practices).
