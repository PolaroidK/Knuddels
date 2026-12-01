# Kompatibilität und realistische Tests

Der Emulator prüft dokumentierte Regeln der Knuddels-UserApps und simuliert
lokale Testszenarien. Eine erfolgreiche Ausführung unter Node.js und Chromium
bestätigt weder die Rhino-Ausführung noch das Verhalten eines echten
iOS-Geräts oder die Freigaben des Knuddels-Servers.

## Bericht und Testszenarien öffnen

In der Kopfzeile **Kompatibilität & Tests** öffnen. Der Bericht zeigt:

- iOS-Voraussetzungen und den Status der lokalen Verbindung;
- die Abdeckung sämtlicher 20 inhaltlicher Wiki-Seiten in 15 Themenbereichen;
- beobachtete nicht unterstützte API-Aufrufe und Laufzeitfehler;
- lokale Kontostände, Tageslimits, Testshops, Quests und Client-Fähigkeiten;
- Nutzerprofile, Moderationsvorgaben und getrennte lokale App-Instanzen;
- die lokalen Freigaben für externe Domains.

Der Bericht lässt sich als JSON speichern. Er enthält bewusst keine pauschale
Bestätigung vollständiger Plattformkompatibilität.

Testszenarien liegen mit den App-Daten in `_emulation.json`. Sie bleiben nach
einem Neustart erhalten und bewegen keine echten Knuddel. Ein neuer Testnutzer
und der App-Bot beginnen mit jeweils 100 Testknuddeln. Für Fehlerfälle kann der
Kontostand auf null gesetzt werden. Quests erhalten einen Schlüssel, ein Ziel
und einen Fortschritt; jeder Aufruf von `solvedQuest()` oder `setSolved()`
erhöht den Fortschritt genau einmal. Abgeschlossene Quests sind nicht mehr offen.

Die vorgegebenen Ansichten gelten für weitere Öffnungsversuche. Bereits offene
Fenster werden durch eine Änderung des Testszenarios nicht geschlossen.
**Testnutzer löschen…** ruft `onUserDeleted(userId, userPersistence)` auf und
entfernt anschließend dessen lokale Nutzerdaten. Ein späterer Beitritt erzeugt
eine neue Nutzer-ID.

## Verbindliche lokale Regeln

| Bereich | Verhalten |
| --- | --- |
| iOS | Fehlende oder offensichtliche Platzhalter in `appleDeveloperId` blockieren App-Inhalte. Die Gültigkeit einer eingetragenen Apple-Lizenz wird nicht behauptet. |
| Android-Popup | Darstellung im zentralen Vollbildbereich statt als verschiebbares Desktop-Fenster. |
| Ansichten | `canShowAppViewMode` prüft die Ansicht und lokale Voraussetzungen; `canSendAppContent` berücksichtigt zusätzlich einen gerade laufenden Sendevorgang. |
| AppContent | Ein Inhalt kann mehreren Nutzern gehören. Broadcast, Ersetzen und Entfernen betreffen alle zugehörigen Sessions. Einzelantworten bleiben an ihre Session gebunden. |
| Schließen | Listener erhalten `user`, `appContent`, `replacing`. Ersetzen wird als solches gemeldet; wiederholtes Schließen löst keinen zweiten Listener-Aufruf aus. |
| Event-Sessions | Fremde, geschlossene und unbekannte Sessions werden verworfen. |
| JSON | Ereignisse und pageData werden kopiert; Funktionen, zyklische Daten, undefinierte Werte und nicht endliche Zahlen werden abgelehnt. |
| Events | Typ: 1–100 Zeichen, nicht der einzelne Stern. JSON-Daten: höchstens 10.000 Zeichen. `false`, `0` und `null` werden nicht durch `{}` ersetzt. |
| DirectConnection | Die lokale Verbindung verwendet das normale Event-Limit. Ein gesetzter Config-Eintrag allein täuscht keine aktive DirectConnection vor. |
| Fenstergrößen | Popup/Global: 50–1000 px, Overlay laut Methodenreferenz: 20–1000 px; Headerbar-Höhe: 20–500 px. Standardgrößen: Popup/Global 300 × 400, Overlay 200 × 350. |
| Responsive | Standard ist `false`. Feste logische Maße werden skaliert; bei `true` kann der gewählte Viewport die CSS-Fläche verändern. |
| Persistenz | Höchstens 102.400 Zeichen pro String beziehungsweise JSON-Objekt, endliche Zahlen, kopierte Objekte. Filter folgen `%` und `_` aus der API-Referenz. |
| Ranglisten | Werte werden aus gespeicherten Nutzerdaten gelesen; Einträge liefern Position und Rang. Ein `count` begrenzt nicht die separate Rangabfrage. |
| Datenbanklimit | Lokal standardmäßig 10.000.000 Bytes, im Bericht einstellbar. Gezählt werden App- und Nutzer-Persistenzdateien einschließlich JSON-Struktur. Das echte Datenbankformat hat eine andere Größe. |
| Knuddel | Cent-genaue Testkonten, Mindesttransfer 0,01, Guthabenprüfung, Tageslimit, lokale Steuer, Annahme/Ablehnung und Erfolg-/Fehlercallbacks. Speicherfehler setzen die Kontobewegung zurück. |
| Bot-Nachrichten | Höchstens 30 öffentliche Bot-Nachrichten innerhalb von 15 Sekunden. |
| Lebenszyklus | App-Timer werden beim Shutdown beendet. Startfehler werden nicht als erfolgreicher App-Start ausgegeben. |

## Erweiterte Laufzeitfunktionen

**Persistenz und Ranglisten:** `UserPersistenceNumbers`, `Strings` und `Objects`
unterstützen Sammellöschung, Schlüsselabfragen und asynchrone Iteration mit
Start-/Endcallbacks und Abbruch. Zahlen unterstützen Wertebereiche,
Zielnutzer, Sammeländerungen, Schlüsselumbenennung, Paging und benachbarte
Einträge. Sortierung ist standardmäßig aufsteigend, Seitengröße 25, maximal 100.
Gleiche Werte erhalten denselben Rang, aber unterschiedliche Positionen.
Sammeländerungen lösen laut Referenz keine Ranglisten-Listener aus.
Einzeländerungen melden Rang-, Label- und Überholereignisse. Labels und
Sortierreihenfolge der Toplisten sind konfigurierbar. Nullwerte bleiben sichtbar.
`getAllKeys(filterKey)` der Sammel-API verwendet einen Teilstring; die Filter
der einzelnen App-Persistenz verwenden `%` und `_`.

**Nutzer und Channel:** Im Bericht lassen sich Alter, Status,
Registrierungsdatum, Foto-URL, Readme, Teams, Rollen, Verifikation,
Mute/Colormute, Sperre, Rederecht und eine Test-IP vorgeben. Eine Sperre
entfernt den Nutzer aus dem Channel und verhindert den erneuten Beitritt.
Topic, Sichtbarkeit und Gesprächsmodus gehören zum Channelszenario.
`TalkOnce` wird nach einer zugelassenen Nachricht verbraucht. Der lokale
Moderatorenmodus verwendet diese vorgegebenen Rechte; er bildet keine
Moderationswarteschlange eines echten Channels nach. Private Nachrichten und
öffentliche Ereignisnachrichten erreichen die entsprechenden App-Hooks.

**Würfel:** Die Factory liest Würfelketten wie `2w6 + 1w10`, `/dice`,
`/diceo` und private Würfe mit `!`. Konfigurationen, Einzelergebnisse,
Summen und `onUserDiced` sind vorhanden. Offene Würfe wiederholen einen
Maximalwurf. Online-, Mute- und globale Session-Regeln werden berücksichtigt.
Ein lokales Ressourcenlimit begrenzt einen Aufruf auf 10.000 Einzelwürfe;
es ist eine Schutzgrenze des Emulators und keine belegte Plattformgrenze.

**Globale Apps:** Favoriten sind über `/fav ID` und `/unfav ID` testbar.
`restrictToOneIp` vergleicht die im Nutzerprofil vorgegebenen Test-IPs.
`openGlobalApp()` liefert eine Session; wiederholtes Öffnen verwendet diese,
sofern `forceReplace` nicht gesetzt wurde. Der Session-Callback läuft einmal
pro neuer Session. Registrierung und Favoriten gelten lokal je Testinstanz.

**Testwirtschaft:** Der Shop liefert asynchron Produkte, Bonusinformationen,
Shops und Treuedaten. Im Bericht sind Produktkatalog, Bonusende, Treuepunkte
und das Antwortszenario Erfolg/Zeitüberschreitung einstellbar. Offline-Abfragen
liefern den entsprechenden Fehlerstatus. Der Kaufdialog schreibt erst beim
ausdrücklichen Testabschluss Guthaben gut; Abbruch und wiederholter Abschluss
werden geprüft. Produktbindung, Bonusauszahlung und die Weiterleitung an den
Bot sind testbar. Die vorgegebene Steuer wird cent-genau abgerundet. Das
Tageslimit gilt für Zahlungen an die App und wird nach Berliner Kalendertagen
geführt. Ein Kauf kann erfolgreich sein, obwohl seine anschließende
Weiterleitung an den Bot am Guthabenlimit oder Annahme-Hook scheitert;
das gekaufte Testguthaben bleibt dann beim Nutzer. Es gibt keine echte Zahlung.

**Instanzen und Updates:** Im Bericht können bei `multiChannel=true` bis zu
neun Tochterchannel und weitere registrierte lokale Apps gestartet werden.
Sie haben eigene Nutzer, Sessions, WebSocket-Verbindungen und Datenordner.
Instanzabfragen und `sendAppEvent` funktionieren zwischen den lokalen
Laufzeiten. `updateAppFiles` meldet Änderungen vorhandener lokaler Dateien;
es lädt keine Dateien per FTP. Cache-Invalidierung, geplantes Update,
Abbruch, Neustart und Stopp sind testbar. Ein Update startet die App-Familie
neu und lässt andere Apps weiterlaufen. Die kurze lokale Update-Wartezeit
bildet keine reale Plattformwarteschlange nach. Die Liste gestarteter
Testinstanzen gilt bis zum Ende des Emulatorprozesses; ihre Daten bleiben
gespeichert.

**Darstellung und Text:** Ladeanzeigen berücksichtigen Text, Farben, Bilder
und Deaktivierung. Das zusätzliche Client-Profil **PC-App** verwendet den
API-Typ `Applet`; Fenstersymbole und `setResizable` gelten laut Referenz nur
für dessen Popups. Symbole erscheinen in der lokalen Fenstertitelleiste.
KCode unterstützt einfache Tabellen, Bildwechsel beim Überfahren, Bildlinks
und dokumentierte Buttonoptionen. PC-Buttons werden in anderen Profilen als
Text oder Link dargestellt. Unbekannte Varianten werden gemeldet. Native
Countdowns und alle Einzelheiten des echten KCode-Renderers bleiben offen.
Levenshtein-Distanz, CamelCase und weitere String-Hilfen sind korrigiert.
Textbreiten und Kürzungen verwenden eine ausdrücklich gemeldete Näherung.
Die unveröffentlichten Wortfilter (`isOk`, `isAllowedAsNick`,
`isAllowedAsChatMessage`) werfen einen erklärenden Fehler.

## Externe Server

Domains im Testszenario explizit freigeben, beispielsweise `api.beispiel.de`.
Keine URL, Zugangsdaten, Ports, Pfade oder Wildcards eintragen. Die Freigabe
gilt für diesen genauen Hostnamen. Alternativ beim Start mit
`EMULATOR_ALLOWED_DOMAINS=api.beispiel.de,localhost` eine lokale Vorgabe setzen.
Gespeicherte Szenarien haben Vorrang vor der Startvorgabe.

Die dokumentierten Kontingente werden einschließlich Header-Daten angewendet:
10 kB Request, 50 kB Antwort, 50 parallele Requests, 100 Requests und 50 MB
innerhalb von zehn Minuten. Netzwerkgrößen werden in UTF-8-Bytes gezählt;
Event- und Persistenzgrenzen in Zeichen. Im Emulator werden kB/MB dezimal
gezählt. Ein zusätzliches lokales Zeitlimit von 15 Sekunden verhindert
hängende Tests. Die Freigabe ist keine Bestätigung einer Freigabe durch Knuddels.

`getURL`, `postURL`, `callURL` und `touchURL` sind vorhanden. POST verwendet
ein Datenobjekt mit String-Werten und Form-Encoding. Eigene Header werden laut
Methodenreferenz über `header` übergeben. HTTP-Fehlerstatus und Transportfehler
gehen an `onFailure(data, response)`. Weiterleitungen werden nicht automatisch
verfolgt. Bei Proxybetrieb wird ein HTTPS-Proxy aus der Umgebung oder den
Windows-Systemeinstellungen berücksichtigt.

## Quellen und widersprüchliche Beispiele

Abgleich: **28. Oktober 2026**, Wiki-Revision
`131dd6fd88c1cbd1b8f9df9db94c88eecec7abd2`.
Die vollständige Zuordnung aller Wiki-Seiten steht in
[`www/compatibility-coverage.json`](../Emulator/www/compatibility-coverage.json).

Primärquellen sind das [offizielle Wiki](https://github.com/knuddelsgmbh/UserApps/wiki)
und die [API-Referenz](https://developer.knuddels.de/docs/). Bei Widersprüchen
hat die konkrete Methodendokumentation Vorrang:

- Die Wiki-Beispiele verwenden für Persistence-Filter teilweise `*`;
  die API beschreibt `%` und `_`.
- Das Wiki nennt pauschal 50 px als Mindestgröße für Overlays;
  die Methodenreferenz erlaubt 20 px.
- Das Wiki bezeichnet HTTP-Header teilweise als nicht unterstützt;
  die Referenz nennt den Parameter `header`.
- `KnuddelAccount` ist laut Referenz veraltet; neue Tests sollen
  `getKnuddelAmount()` und `transferKnuddelToApp()` verwenden.
- KCode-Beispiele vertauschen teilweise Anzeigetext und Aktion. Der Emulator
  verwendet für Links `°>Anzeigetext|/befehl<°` entsprechend der API-Referenz.

## Grenzen der Nachbildung

Native Apple-Lizenzen und WebKit, DirectConnection, Entwicklerfreischaltungen,
FTP, Installation im Live-System, die Synchronisierung mit externen Instanzen,
echte Shopkäufe, Plattformabrechnung, Profilzustellung und Questbelohnungen
müssen im offiziellen Dev-Server beziehungsweise auf echten Geräten geprüft
werden. Unter Windows erzeugt ein iOS-User-Agent keinen iOS-Browserkern.

Einige Plattformabfragen liefern weiterhin lokale Testwerte. Nicht belegte
Platzhalteraktionen werfen einen sichtbaren Fehler; Metadatenabfragen melden
ihren Testcharakter. `KnuddelPot` ist in der beim Abgleich erreichbaren
aktuellen API-Referenz nicht dokumentiert und bleibt ausdrücklich
ununterstützt. Vollständige native Darstellung, Wortfilter und Plattformmoderation
sind weiterhin externe Prüfaufgaben. Die Abdeckung steht je Thema im Bericht.

## Prüfungen

`npm test` umfasst 16 allgemeine Testsuiten mit den bisherigen Regressionen sowie
Laufzeit-, Datenbank-, Wirtschafts-, Netzwerk- und HTTP/Verbindungstests.
Geprüft werden auch Speicherfehler, doppelte Käufe, Tageswechsel,
Ranggleichheit und Nachrichtenisolation zwischen Instanzen.
Die wiederverwendbare Test-App unter
`test/fixtures/compatibility` prüft Statusereignisse, Broadcasts, Testkäufe,
Questfortschritt und Punktevergabe auch in der Oberfläche:

```powershell
node server.js test/fixtures/compatibility
```

Für den iOS-Negativtest fehlt dort absichtlich die Entwickler-ID. Für einen
Positivtest eine eigene Kopie der Test-App mit einer eingetragenen ID verwenden;
eine Beispiel-ID ersetzt keine gültige Entwicklerlizenz.

## Abgleich vorhandener Submodul-Korrekturen

Die Korrekturen aus dem bisherigen Submodul-Zweig wurden gegen die aktuellen
Quellen und gezielte Regressionen geprüft. Erhalten bleiben getrennte
JavaScript-Grundobjekte je App und der tokenizerbasierte Syntaxscanner.
Der Scanner ignoriert Text, Kommentare und reguläre Ausdrücke; ausführbare
Ausdrücke innerhalb von Templates werden weiterhin geprüft. Der Maßstab
bleibt die [Rhino-Angabe im offiziellen FAQ](https://github.com/knuddelsgmbh/UserApps/wiki/FAQ).
Node.js wird dadurch nicht zu Rhino.

Die frühere pauschale JSON-Kodierung von POST-Daten und der nicht dokumentierte
Parameter `headers` werden nicht übernommen. Maßgeblich sind das String-Werteobjekt
und `header` aus [ExternalServerAccess](https://developer.knuddels.de/docs/classes/ExternalServerAccess.html).
Bestehende HTTP-Kontingente bleiben erhalten.

Projektspezifische Registry-Pfade werden durch die Erkennung des Host-Projekts
ersetzt. Dieselbe Fassung unterstützt `project/Emulator` und
`project/tools/emulator`. Optionale OnlyMen-Regressionen laufen nur mit einem
vorhandenen lokalen OnlyMen-Build. Sitzungslose Testereignisse werden durch
echte Test-Sessions ersetzt; Text-Escaping folgt der
[String-Referenz](https://developer.knuddels.de/docs/classes/String.html).

Der deaktivierte automatische Systembrowserstart bleibt als lokale
Arbeitsablaufregel erhalten; er ist keine Knuddels-Plattformvorgabe.
Rendering lässt sich nur beim tatsächlichen Desktop-Neustart ändern.
Ein HTTP-Aufruf bestätigt keinen Rendererwechsel. Der Fähigkeitenbericht
unterscheidet Startvorgabe und tatsächlich gemessenen WebGL-Renderer.
