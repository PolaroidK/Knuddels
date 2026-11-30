> Aktuelle Paketpfade: Der Bereich liegt unter `project/hall-of-games/` im Repository `PolaroidK/Knuddels`; App-Befehle vom Repository-Stamm mit `--prefix project/hall-of-games/project`, temporäre Ausgaben unter `build/hall-of-games/`. Die gemeinsame Emulator-Laufzeit liegt unter `project/emulator/project/Emulator/`, die API-Referenzen unter `project/api/`. Die aktuelle [Build- und Testanleitung](BUILD.md) ergänzt diese Entwicklungsreferenz.

# Entwicklungsnotizen

## Aktueller Funktionsstand

Beim Betreten des Channels erscheint ein HOG-Reiter „Alle Spiele“. Die Spieleübersicht bietet die Ansichten **Alle Spiele** und **Favoriten**. Mehrspielerspiele nutzen eigene Lobbys für offene Partien, private Einladungen, Statistiken und Sieg-Ranglisten.

8-Ball unterstützt Partien gegen einen anderen Spieler oder den Computer. Optional sind Zeitlimit, private Einladung und die Variante „Acht gegenüber letztem Loch“. Nach Fouls kann die Weiße innerhalb der gültigen Tischfläche frei platziert werden. Der Tisch zeigt verbleibende Kugeln und gegebenenfalls das Zielloch an.

## Gestaltung

Alle sichtbaren HOG-Ansichten laden `project/src/client/app/channel-theme.js`. Die Komponente übernimmt die Channelfarben vom Backend und leitet daraus die Designvariablen ab. Spielpakete referenzieren sie über `../../app/channel-theme.js`; eigene Kopien oder abweichende Farbableitungen sind nicht zulässig.

Kopfbereich und Lobbys verwenden PNG-Masken mit `currentColor`; allgemeine Symbole liegen unter `project/src/client/assets/icons/`. Die verbindlichen Produkt-, Darstellungs- und Verhaltensentscheidungen stehen in [designentscheidungen.md](designentscheidungen.md).

## Spielbezogene 3D-Darstellung

- Schach besitzt eine eigene echte 3D-Szene und Kamerasteuerung unter
  `project/src/client/games/schach/client/`. Die frühere Vormerkung einer
  allgemeinen DOM-/CSS-3D-Kamera ist überholt. Renderer und automatisch
  erzeugtes Vendor-Bundle folgen der ausdrücklich erlaubten 3D-Ausnahme in
  agent-rules.json, Abschnitt 4.3; daraus entsteht keine allgemeine Canvas-Freigabe.

## Beitrag zu einem neuen Spiel

Neue Spiele erhalten jeweils ein eigenes Paket unter `project/src/backend/games/<spiel-id>/` und `project/src/client/games/<spiel-id>/`. Die Registrierung erfolgt über die zentrale Kompositionsschicht. Ergänze passende Tests und führe anschließend vom Repository-Stamm `npm test --prefix project/hall-of-games/project`, `npm run build --prefix project/hall-of-games/project` und `npm run check:dist --prefix project/hall-of-games/project` aus.

Offene Arbeitsaufträge stehen in der [erneuerten Prompt-Sammlung](game-prompts/00_START_HIER.md). Neue Katalogspiele benötigen außerdem den gemeinsamen [News-/Newsletter-Eintrag](player-news.md); fehlende Angaben stoppen den Build.

## Entwicklungsreferenzen

Die offiziellen Knuddels-Quellen sind genau einmal als Git-Submodule im Repository-Stamm unter `project/api/` eingebunden. Beide stehen nach der Initialisierung lokal zum Nachschlagen bereit:

| Referenz | Lokaler Einstieg | Offizielle Quelle |
| --- | --- | --- |
| UserApps-Hauptrepository mit Beispielen | [UserApps](../../../api/UserApps) | [knuddelsgmbh/UserApps](https://github.com/knuddelsgmbh/UserApps) |
| Entwickler-Wiki mit Plattformhinweisen und Best Practices | [Wiki-Startseite](../../../api/UserApps.wiki/Home.md) | [UserApps-Wiki](https://github.com/knuddelsgmbh/UserApps/wiki) |

Das Wiki hat ein eigenes Git-Repository (`https://github.com/knuddelsgmbh/UserApps.wiki.git`); ein Checkout des Hauptrepositorys enthält die Wiki-Seiten nicht. Zum Laden der im Repository festgehaltenen Stände im Repository-Stamm ausführen:

```bash
git submodule update --init -- project/api
```

Neue Upstream-Stände der Referenzen werden zentral für alle Bereiche übernommen (`git submodule update --remote -- project/api`, Prüfung mit `git diff --submodule=log -- project/api`); das Aktualisieren der Referenzen ändert keine App-Quellen und ersetzt keinen API-Abgleich.

Die bereichseigenen Arbeitskopien `project/API/knuddels-userapp-backend-api.js` und `project/API/knuddels-webapp-frontend-api.js` (unterhalb der Bereichswurzel) bleiben als Suchhilfe erhalten. Maßgeblich für konkrete Signaturen, Rückgaben und Grenzen ist weiterhin die aktuelle [offizielle Online-API](https://developer.knuddels.de/docs/). Für betroffene Entwicklungsaufgaben zusätzlich die passenden Wiki-Kapitel und [Best Practices](../../../api/UserApps.wiki/Best-Practices.md) lesen; Beispiele vor der Übernahme gegen Online-API und HOG-Verträge prüfen.

`project/API/` und `project/api/` dienen ausschließlich der Entwicklung. Referenzen und Beispiele weder zur Laufzeit importieren noch ausführen oder ausliefern. Der Build übernimmt App-Quellen aus `project/src/backend/` und `project/src/client/`; die Referenzen gehören nicht dazu. Die bestehende FTP-Inhaltsprüfung lehnt außerdem `API/`- und Git-Verzeichnisse in `dist/` ab.

## Lokale Prüfungen

Der Workflow `.github/workflows/hall-of-games-ci.yml` verwendet Node.js 24. Die Buildprüfungen benötigen Git, die mit `npm ci` installierten Entwicklungsabhängigkeiten und die gemeinsame Emulator-Laufzeit. Alle Befehle vom Repository-Stamm:

```bash
npm ci --ignore-scripts --prefix project/hall-of-games/project          # Abhängigkeiten aus package-lock.json installieren
npm ci --ignore-scripts --prefix project/emulator/project/Emulator      # gemeinsame Emulator-Laufzeit (AppRunner-Integration)
npm run test:build --prefix project/hall-of-games/project               # isolierte Build-, Konfigurations-, Cache- und Checkoutprüfungen
npm run test:list --prefix project/hall-of-games/project                # automatisch ausgewählte reguläre Testdateien auflisten
npm test --prefix project/hall-of-games/project                         # schnelle Tests
npm run test:acceptance --prefix project/hall-of-games/project          # langsame 8-Ball-Akzeptanzserie
npm run build --prefix project/hall-of-games/project                    # baut dist/; bei Fehler bleibt dist/ unverändert
npm run check:dist --prefix project/hall-of-games/project               # vergleicht dist/ mit einem frischen Build
```

### Buildkonfiguration und CI

`npm run build --prefix project/hall-of-games/project` und `npm run check:dist --prefix project/hall-of-games/project` benötigen denselben gültigen Empfänger wie der zu prüfende FTP-Kandidat. Dafür sind die Felder `workerUrl` (HTTPS-Adresse unter `workers.dev`) und `submitToken` (32–128 Zeichen aus Buchstaben, Ziffern, `_` und `-`) erforderlich. Vorhandene zusätzliche Poller-Felder werden nicht ausgeliefert. Keine Schlüsselwerte in Befehle, Logs, Dokumentation oder getrackte Dateien kopieren.

Für einen frischen Checkout zunächst `npm ci --ignore-scripts --prefix project/hall-of-games/project` ausführen. Ein rein lokaler Prüfbuild ohne private Zugangsdaten ist mit `project/config/bug-receiver.example.json` nach [BUILD.md](BUILD.md#frischer-klon-und-eigener-lokaler-prüfbuild) möglich. Diese synthetische Konfiguration niemals produktiv hochladen. Für eine offizielle bytegleiche Auslieferung eine vorhandene, echte Empfängerkonfiguration über **einen** dieser Wege bereitstellen:

| Weg | Einrichtung |
| --- | --- |
| Lokale Standarddatei | Die echte Konfiguration unter `.local/bug-receiver.json` in der Bereichswurzel `project/hall-of-games/` ablegen. `.local/` ist ignoriert. |
| Frei gewählte Datei | `HOG_BUG_RECEIVER_CONFIG` auf ihren Pfad setzen. Relative Pfade gelten ab der Bereichswurzel `project/hall-of-games/`, absolute Pfade und Leerzeichen sind erlaubt. |
| Geschützte Umgebung | `HOG_BUG_RECEIVER_JSON` über einen Secret-Speicher als vollständiges JSON bereitstellen. Nicht zusätzlich `HOG_BUG_RECEIVER_CONFIG` setzen. |

Beispiel für eine bereits vorhandene Datei, ohne Schlüsselwerte in der Konsole:

```powershell
$env:HOG_BUG_RECEIVER_CONFIG = '.local/bug-receiver.json'
npm run build --prefix project/hall-of-games/project
npm run check:dist --prefix project/hall-of-games/project
Remove-Item Env:HOG_BUG_RECEIVER_CONFIG
```

Unter Linux entsprechend `export HOG_BUG_RECEIVER_CONFIG='.local/bug-receiver.json'`, anschließend dieselben npm-Befehle ausführen und die Variable danach mit `unset HOG_BUG_RECEIVER_CONFIG` entfernen. Außerhalb von CI bleibt die bisherige Datei unter `%USERPROFILE%/Desktop/Hall of Games Bug-Meldungen/Verbindung/poller-config.json` als letzter Übergangsweg erhalten. Eine fehlerhafte explizite oder lokale Konfiguration wird abgelehnt; der Build weicht dann nicht auf einen anderen Empfänger aus.

Die GitHub-CI verwendet die synthetische Beispielkonfiguration. Der produktive Empfänger gehört ausschließlich in die geschützte lokale Buildkonfiguration und wird nicht versioniert.

Der Vergleich bleibt für **alle** Dateien bytegenau, einschließlich des injizierten Empfängerschlüssels des temporären Kandidaten. Ein abweichender Schlüssel muss deshalb zu `dist/ weicht vom frischen Build ab` führen. Bei einer beabsichtigten Rotation müssen die geschützte lokale Konfiguration aktualisiert und der produktive Kandidat mit der neuen Konfiguration neu gebaut werden. Der Build übernimmt den Schlüssel ausschließlich als `HOG_BUG_RECEIVER_DEFAULT` in `dist/server/core/HogBugReportDelivery.js`.

Beide Befehle prüfen den vorbereiteten vollständigen FTP-Inhalt auf Entwicklungsdateien, die Textgrößengrenze einschließlich injiziertem Header sowie die erlaubte Schlüsselstelle. Nach erfolgreicher Prüfung erzeugen sie `build/hall-of-games/ftp-manifest.txt` mit relativen, sortierten FTP-Pfaden. Das Manifest enthält keine Schlüssel und gehört nicht zum Upload. Der produktive Build synchronisiert den vollständig vorbereiteten Stand über den vorhandenen abgesicherten Prozess; fehlende oder ungültige Konfiguration und abgelehnte Inhalte lassen den bisherigen `dist/`-Stand unverändert. `check:dist` schreibt nie nach `dist/`.

`npm run test:build --prefix project/hall-of-games/project` erzeugt synthetische Konfiguration ausschließlich in temporären Testprojekten unter `build/hall-of-games/` und ersetzt damit niemals das produktive `dist/`. Die Prüfungen decken fehlende/kaputte Konfiguration, geheime Inhalte in Fehlermeldungen, exakten Dist-Vergleich, Manifest, verbotene Inhalte, Größenprüfung nach Injektion und Git-Checkouts mit `core.autocrlf=true/false` ab. Die Checkoutregeln für App-Quellen und Dist-Texte stehen in `.gitattributes`; binäre Assets werden nicht konvertiert. Das verwendet den dokumentierten [Git-Vertrag für `text=auto` und `eol=lf`](https://git-scm.com/docs/gitattributes#_eol).

Der Build normalisiert CRLF in Textquellen vor Cache-Berechnung und Auslieferung auf LF; vorhandene Quelldateien im Arbeitsbaum werden dabei nicht umgeschrieben. Ein bisher aus gemischten Zeilenenden berechneter FTP-Stand muss einmal regulär neu gebaut werden. Dieser Übergang kann Cache-Kennungen und versionierte HTML-Dateinamen ändern, ohne Spielregeln oder Assets zu verändern. Geschützte Spielpfade bleiben dabei an die Freigaben in den Bereichsregeln (`agent-rules.json`) gebunden.

## Technische Struktur

- `dist/` – vollständiger FTP-Uploadstand
- `project/src/backend/` – Backend-Quellen
- `project/src/client/` – WebApp-Quellen
- `project/src/backend/games/<spiel-id>/` und `project/src/client/games/<spiel-id>/` – Spielpakete
- `project/tests/`, `project/tools/`, `project/API/` – Tests, Werkzeuge und bereichseigene API-Arbeitskopien (Submodule unter `project/api/` im Repository-Stamm)
- `build/hall-of-games/` im Repository-Stamm – temporäre Kandidaten, Manifest, Testprojekte und Emulator-Testdaten

## Zurückgestellte iOS-Freigabe

Der Betreiber besitzt keine Apple-Entwicklerkennung und hat deren Einrichtung ausdrücklich zurückgestellt. Quell- und Dist-`app.config` enthalten keine `appleDeveloperId`; die echte iOS-Freigabe bleibt offen und wird nicht behauptet. Der App-Einstieg prüft `canShowAppViewMode(Headerbar)` und `canSendAppContent`; bei Verweigerung erfolgt eine kontrollierte private Rückmeldung, keine Popup- oder Direktnavigations-Migration. Eine spätere Wiederaufnahme benötigt eine rechtmäßig für HOG vorgesehene Kennung, einen bestätigten Freigabeweg und eine Prüfung auf echten iOS-Geräten.

## Betrieb

### Channel-Verbindung

`app/hog-channel-keepalive.js` wird genau einmal in `games-hub.html` nach `channel-theme.js` geladen. Der dauerhafte Spielekopf deckt damit alle Spiele, Lobbys, Menüs und Wartephasen im Channel ab. Einzelne Spiele erhalten keine eigenen Timer und keine geänderten Spielregeln. Auch ohne Eingaben und bei einem Hintergrund-Tab fragt der Header beim Start und danach alle 60 Sekunden die Channel-Anwesenheit ab. Browser können Hintergrund-Timer verzögern oder vollständig anhalten.

Der bestehende `HogClientTransport` sendet `hog:channel:keepalive` mit einer kurzen Anfragekennung. `HogGamesHeader.keepAlive` prüft `user.isOnlineInChannel()` sowie die aktuelle HOG-Header-Sitzung einschließlich Inhalt und Öffnungszeit. Nur die passende Antwort `hog:channel:presence` erlaubt `Client.executeSlashCommand('/confirm')`. Antworten sind höchstens 15 Sekunden gültig und werden einmal verarbeitet. Der Client begrenzt Befehlsversuche auf einen pro Minute. Bei bestätigtem Channel-Verlassen oder ersetzter Sitzung stoppt er; ohne Antwort erfolgt kein Befehl. `pagehide` entfernt Timer und offene Anfrage, `pageshow` startet nach Wiederherstellung genau einen Timer ohne nachgeholte Aufrufserie. Versand- und Plattformfehler bleiben vom Spielbetrieb getrennt.

Der Aufrufvertrag ist über die offiziellen Dokumentationen für [Client](https://developer.knuddels.de/docs/classes/Client.html#method_executeSlashCommand), [User](https://developer.knuddels.de/docs/classes/User.html#method_isOnlineInChannel) und [AppContentSession](https://developer.knuddels.de/docs/classes/AppContentSession.html) geprüft (04.11.2026). Die [Best Practices](https://github.com/knuddelsgmbh/UserApps/wiki/Best-Practices), [HTML-UI](https://github.com/knuddelsgmbh/UserApps/wiki/HTML-UI), [Kommunikation](https://github.com/knuddelsgmbh/UserApps/wiki/Client-Server-Kommunikation) und der [Lifecycle](https://github.com/knuddelsgmbh/UserApps/wiki/App-Lifecycle) wurden für Ladefolge, kleine Nachrichten und Sitzungsende berücksichtigt. Die vorhandene Cache-Berechnung versioniert das neue Skript mit der gemeinsamen HOG-Kennung; `Client.includeJS()`, `Client.includeCSS()` und `Client.getCacheInvalidationId()` erfordern dafür keine zusätzliche Ladefolge oder manuelle Versionsliste.

Die Wirkung von `/confirm` auf den Knuddels-Inaktivitätslogout ist vom Nutzer bestätigt, aber kein dokumentierter API-Vertrag: `/confirm` fehlt in der offiziell aufgeführten Whitelist, und `executeSlashCommand` liefert kein Ausführungs-ACK. Automatisierte Prüfungen und Emulator können den Ablauf bis zum Befehl nachweisen; das Verhindern eines echten Live-Logouts und das Verhalten auf echten Mobilgeräten bleiben gesondert zu prüfen. Die Nachrichten sind keine echten Tastatur- oder Mauseingaben und werden nicht als solche für Spielregeln oder Statistiken verwendet.

Änderungen an einzelnen Spielen werden getrennt versioniert und veröffentlicht. Der lokale Emulator ist die gemeinsame Laufzeit unter `project/emulator/project/Emulator/` im Repository-Stamm; `npm run emulator --prefix project/hall-of-games/project` baut zuerst und startet sie gegen `dist/`. Plattform-Autoupdates sind mit `autoUpdate = false` deaktiviert; Updates laufen ausschließlich über den [kontrollierten Updateweg](versionierung-und-updates.md).

Vor dem Live-Gang muss die Entwicklerangabe `appDeveloper...` in `project/hall-of-games/project/src/backend/app.config` ergänzt und der vollständige Ablauf im lokalen Emulator geprüft werden. Zugangsdaten gehören nie ins Repository.
