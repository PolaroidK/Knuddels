# Entwicklung

Diese Anleitung beschreibt Einrichtung, Build, Prüfung und Auslieferung von Hall of Games. Der Bereich liegt unter `project/hall-of-games/` im gemeinsamen Repository `PolaroidK/Knuddels`; alle Pfade beziehen sich auf den Repository-Stamm, sofern nicht die Bereichswurzel `project/hall-of-games/` ausdrücklich genannt ist. Kurzangaben wie `src/`, `tools/` oder `config/` gelten ab der Bereichswurzel; `project/extern/`, `project/emulator/` und `project/tools/userapp-*` liegen im Repository-Stamm. `dist/` bezeichnet den vollständigen FTP-Kandidaten unter `build/hall-of-games/dist/`.

## Voraussetzungen

- Node.js 24, npm und Git; der Workflow verwendet dieselbe Node-Version.
- Die mit `npm ci` installierten Entwicklungsabhängigkeiten aus `project/hall-of-games/package-lock.json`.
- Die gemeinsame Emulator-Laufzeit unter `project/emulator/Emulator/`; sie wird für die AppRunner-Integration der regulären Tests benötigt.
- Microsoft Edge für die Abnahme (Stufe 4) sowie Python 3 mit `reportlab` für das PDF der Bug-Empfänger-Anleitung.
- Eine ausdrücklich gewählte Bugempfänger-Konfiguration. Das synthetische Beispiel genügt für lokale Prüfbuilds und Tests ohne private Zugangsdaten.

Für Build, Entwicklung und Tests ist keine private Signierung erforderlich; der Build benötigt keine geheime Datei vom ursprünglichen Rechner. Die offiziellen Knuddels-Repositories sind Submodule unter `project/extern/` (`git submodule update --init -- project/extern`); sie und die Signaturreferenzen unter `project/extern/referenz/` werden für Build und Tests nicht benötigt.

## Einrichtung

Das Arbeitsverzeichnis für Paketbefehle ist `project/hall-of-games`; vom Repository-Stamm werden alle App-Befehle mit `--prefix project/hall-of-games` ausgeführt.

### Frischer Klon und eigener lokaler Prüfbuild

Für einen rein lokalen Prüfbuild ohne echten Empfänger:

```powershell
git clone https://github.com/PolaroidK/Knuddels.git
cd Knuddels
npm ci --ignore-scripts --prefix project/hall-of-games
npm ci --ignore-scripts --prefix project/emulator/Emulator
$env:HOG_BUG_RECEIVER_CONFIG = 'tests/hilfen/bug-receiver.json'
try {
    npm run build --prefix project/hall-of-games
    npm run check:dist --prefix project/hall-of-games
} finally {
    Remove-Item Env:HOG_BUG_RECEIVER_CONFIG
}
```

Das Beispiel ist synthetisch, verwendet keinen aktiven Dienst und darf nicht produktiv ausgeliefert werden. Der vollständige lokale Build liegt ausschließlich unter `build/hall-of-games/dist/`; eine zweite Paketierung, ein Archiv und ein Maintainer-Passwort sind nicht erforderlich. Für einen eigenen produktiven Bugempfänger seine zulässige HTTPS-Adresse und seinen Submit-Token über einen der [Konfigurationswege](#empfängerkonfiguration) bereitstellen. Ein eigener Empfänger verändert erwartungsgemäß den einzelnen erzeugten Header; er darf nicht als bytegleiche offizielle Auslieferung ausgegeben werden.

### Empfängerkonfiguration

`npm run build --prefix project/hall-of-games` und `npm run check:dist --prefix project/hall-of-games` benötigen denselben gültigen Empfänger wie der zu prüfende FTP-Kandidat. Dafür sind die Felder `workerUrl` (HTTPS-Adresse unter `workers.dev`) und `submitToken` (32–128 Zeichen aus Buchstaben, Ziffern, `_` und `-`) erforderlich. Vorhandene zusätzliche Poller-Felder werden nicht ausgeliefert. Keine Schlüsselwerte in Befehle, Logs, Dokumentation oder getrackte Dateien kopieren.

Für eine offizielle bytegleiche Auslieferung eine vorhandene, echte Empfängerkonfiguration über **einen** dieser Wege bereitstellen:

| Weg | Einrichtung |
| --- | --- |
| Lokale Standarddatei | Die echte Konfiguration unter `.local/hall-of-games/bug-receiver.json` im Repository-Stamm ablegen. Vorhandene Dateien aus `project/hall-of-games/.local/` oder vom früheren Desktop-Pfad werden beim ersten lokalen Zugriff übernommen; der vorhandene Zielbestand wird nicht überschrieben und die alte Datei bleibt erhalten. |
| Frei gewählte Datei | `HOG_BUG_RECEIVER_CONFIG` auf ihren Pfad setzen. Relative Pfade gelten ab der Bereichswurzel `project/hall-of-games/`, nicht ab dem Aufrufverzeichnis; absolute Pfade und Leerzeichen sind erlaubt. |
| Geschützte Umgebung | `HOG_BUG_RECEIVER_JSON` über einen Secret-Speicher als vollständiges JSON bereitstellen. Nicht zusätzlich `HOG_BUG_RECEIVER_CONFIG` setzen. |

Nur einen expliziten Weg gleichzeitig verwenden. Eine bereits gesetzte JSON-Umgebung vorher im eigenen Prozess bewusst auflösen, da zwei gleichzeitige Konfigurationswege abgelehnt werden.

Beispiel für eine bereits vorhandene Datei, ohne Schlüsselwerte in der Konsole:

```powershell
$env:HOG_BUG_RECEIVER_CONFIG = '../../.local/hall-of-games/bug-receiver.json'
npm run build --prefix project/hall-of-games
npm run check:dist --prefix project/hall-of-games
Remove-Item Env:HOG_BUG_RECEIVER_CONFIG
```

Unter Linux entsprechend `export HOG_BUG_RECEIVER_CONFIG='../../.local/hall-of-games/bug-receiver.json'`, anschließend dieselben npm-Befehle ausführen und die Variable danach mit `unset HOG_BUG_RECEIVER_CONFIG` entfernen. Außerhalb von CI werden die früheren lokalen Dateien beim ersten Zugriff zum neuen Standardort kopiert. Eine fehlerhafte explizite oder lokale Konfiguration wird abgelehnt; der Build weicht dann nicht auf einen anderen Empfänger aus. Bestehende lokale Einstellungen bleiben geschützt.

Der produktive Empfänger und sein Submit-Token bleiben in der lokalen geschützten Konfiguration oder einer ausdrücklich gesetzten Prozessumgebung und werden nicht versioniert. Der Konfigurationsloader darf keine echten Werte ausgeben. Der Build übernimmt den Schlüssel ausschließlich als `HOG_BUG_RECEIVER_DEFAULT` in `dist/server/core/HogBugReportDelivery.js`; nur dieser bereits freigegebene Auslieferungsheader enthält die produktiven Empfängerwerte. Es werden weder Poller-Zugangsdaten noch weitere Geheimnisse kopiert.

Der Dist-Vergleich bleibt für **alle** Dateien bytegenau, einschließlich des injizierten Empfängerschlüssels des temporären Kandidaten. Ein abweichender Schlüssel muss deshalb zu `dist/ weicht vom frischen Build ab` führen. Bei einer beabsichtigten Rotation müssen die geschützte lokale Konfiguration aktualisiert und der produktive Kandidat mit der neuen Konfiguration neu gebaut werden.

## Aufbau

- `project/hall-of-games/`: Paketdateien, Quellen, Tests, Werkzeuge und Fachanleitungen.
  - `src/backend/`: Backend-Quellen; `src/client/`: WebApp-Quellen.
  - `src/backend/games/<spiel-id>/` und `src/client/games/<spiel-id>/`: Spielpakete.
  - `tests/` und `tools/`: Tests und Werkzeuge; `tools/game-prompts/` enthält die Arbeitsliste der geplanten Spiele (`game-prompts.json`) mit ihrer [Startanleitung](../tools/game-prompts/00_START_HIER.md).
- `build/hall-of-games/` im Repository-Stamm: temporäre Kandidaten, Rollbackkopien, synthetische Testprojekte, Emulator-Testdaten und das interne FTP-Manifest. Werkzeuge bilden diesen Pfad über den gemeinsamen Helfer `project/tools/testing/paths.cjs` im Repository-Stamm, nie relativ zum Aufrufverzeichnis.
- `build/hall-of-games/dist/`: temporärer FTP-Kandidat. Die fertige Ausgabe liegt mit Freigabe unter `<Dokumente>/Releases/Knuddels User Apps/Hall of Games`. Die einzelne notwendige Lizenzressource `www/assets/licenses/THIRD_PARTY_NOTICES.txt` gehört zum FTP-Paket; der Build erzeugt sie aus den unveränderten Texten unter `licenses/` (siehe [Drittanbieterhinweise](../THIRD_PARTY_NOTICES.md)); sonstige TXT-Beilagen sind verboten.
- `project/hall-of-games/.local/`: vorhandene geschützte lokale Konfiguration; keine allgemeine Build-Ablage.
- `project/emulator/Emulator/`: gemeinsame Emulator-Laufzeit (eigener Bereich, kein Submodul, keine Kopie).
- `project/extern/UserApps` und `project/extern/UserApps.wiki`: offizielle Knuddels-Repositories als Submodule des Repository-Stamms.
- `project/extern/referenz/`: gemeinsame Signaturreferenzen der Knuddels-API.

## Bauen

```powershell
npm run build --prefix project/hall-of-games        # baut dist/; bei Fehler bleibt dist/ unverändert
npm run check:dist --prefix project/hall-of-games   # vergleicht dist/ mit einem frischen Build
```

Der reproduzierbare Build erzeugt aus den Quellen unter `project/hall-of-games/` den vollständigen FTP-Stand. Er bereitet den Kandidaten auf demselben Laufwerk unter `build/hall-of-games/` vor. Erst nach Inhalts- und Größenprüfung synchronisiert er in den bestehenden Dist-Ordner, damit ein Uploader seinen beobachteten Ordner behält. Ein Synchronisierungsfehler stellt den letzten Stand wieder her; fehlende oder ungültige Konfiguration und abgelehnte Inhalte lassen den bisherigen `dist/`-Stand unverändert. Die Gegenproben für absichtlichen Kopierfehler und den Windows-UNKNOWN-Fallback bleiben wirksam. Kandidaten, ersetzte erzeugte Dateien und nicht mehr benötigte Rollbackkopien werden direkt gelöscht; eine bei fehlgeschlagener Wiederherstellung noch notwendige Sicherung darf nicht verworfen werden.

Beide Befehle prüfen den vorbereiteten vollständigen FTP-Inhalt auf Entwicklungsdateien, die Textgrößengrenze einschließlich injiziertem Header sowie die erlaubte Schlüsselstelle. Nach erfolgreicher Prüfung erzeugen sie `build/hall-of-games/ftp-manifest.txt` mit relativen, sortierten FTP-Pfaden. Das Manifest dient ausschließlich der internen Prüfung, enthält keine Schlüssel und wird nicht hochgeladen. `check:dist` vergleicht jede Datei einschließlich des erlaubten Empfängerheaders bytegenau und schreibt nie nach `dist/`.

Der Build berechnet die Cache-Kennungen aus den tatsächlichen Spielquellen und Abhängigkeiten. Ein erneuertes 3D-Bundle invalidiert das zugehörige Spiel, nicht die übrigen Spiele. Kein zweiter Dist-Ordner und keine Transport-ZIPs; als einzige Release-Beilage ist das PDF der Bug-Empfänger-Anleitung vorgesehen.

Der Build normalisiert CRLF in Textquellen vor Cache-Berechnung und Auslieferung auf LF; vorhandene Quelldateien im Arbeitsbaum werden dabei nicht umgeschrieben. Ein bisher aus gemischten Zeilenenden berechneter FTP-Stand muss einmal regulär neu gebaut werden. Dieser Übergang kann Cache-Kennungen und versionierte HTML-Dateinamen ändern, ohne Spielregeln oder Assets zu verändern. Geschützte Spielpfade bleiben dabei an die Freigaben in den Bereichsregeln (`agent-rules.json`) gebunden. Die Checkoutregeln für App-Quellen stehen in `.gitattributes`; binäre Assets werden nicht konvertiert. Das verwendet den dokumentierten [Git-Vertrag für `text=auto` und `eol=lf`](https://git-scm.com/docs/gitattributes#_eol).

esbuild 0.28.2 und three.js 0.160.0 sind festgelegte Entwicklungsabhängigkeiten für die lokalen 3D-Bundles von Schach und Knuddelturm. Es wird kein esbuild-Entwicklungsserver gestartet. Playwright 1.64.1 steuert in der Abnahme Microsoft Edge und lädt keine eigenen Browser.

### Bug-Empfänger-Anleitung als PDF

Quelle ist [BUG-EMPFAENGER-ANLEITUNG.md](BUG-EMPFAENGER-ANLEITUNG.md). Das PDF entsteht daraus und wird nicht versioniert:

```powershell
python -m pip install reportlab==4.5.1                               # einmalig
python project/hall-of-games/tools/create_bug_receiver_guide.py      # erzeugt build/hall-of-games/BUG-EMPFAENGER-ANLEITUNG.pdf
```

Das Werkzeug versteht den Markdown-Umfang der Quelle (Überschriften, Absätze, nummerierte Listen, Tabellen, **fett** und `Code`) und erzeugt bei gleicher Quelle ein bytegleiches PDF. Es ist zur Auslieferung als Datei-Asset des GitHub-Release bestimmt.

## Prüfen

Die Tests folgen dem gemeinsamen Testmodell; Stufen, Ordner, Testplan und Befehle beschreibt [Teststufen der npm-Bereiche](../../docs/ENTWICKLUNG.md#teststufen-der-npm-bereiche). Bereichseigenes steht in [Tests und Prüfverträge](PRUEFVERTRAEGE.md).

```powershell
npm ci --ignore-scripts --prefix project/hall-of-games          # Abhängigkeiten aus package-lock.json installieren
npm ci --ignore-scripts --prefix project/emulator/Emulator      # gemeinsame Emulator-Laufzeit (Versionstor am AppRunner)
$env:HOG_BUG_RECEIVER_CONFIG = 'tests/hilfen/bug-receiver.json'
npm run build --prefix project/hall-of-games                    # FTP-Kandidat; Voraussetzung für npm test
npm run check:structure --prefix project/hall-of-games          # Bereichsstruktur und Modulgrenzen
npm run check:dist --prefix project/hall-of-games               # Dist-Bytegleichheit
npm test --prefix project/hall-of-games                         # Stufe 1 und 2: Grundlagen und Spiel-Grundtest
npm run test:changed --prefix project/hall-of-games             # Stufe 3: Funktionstests der seit origin/main geänderten Einheiten
npm run test:acceptance --prefix project/hall-of-games          # Stufe 4: Abnahme des gebauten Stands im Emulator mit Microsoft Edge
npm run test:all --prefix project/hall-of-games                 # alle Stufen einschließlich Abnahme
npm audit --prefix project/hall-of-games --audit-level=low      # sämtliche Entwicklungsabhängigkeiten
Remove-Item Env:HOG_BUG_RECEIVER_CONFIG
```

Die Abnahme (Stufe 4, `tests/abnahme/`) läuft vor einem Release oder auf ausdrücklichen Start: Sie startet die gemeinsame Emulator-Laufzeit mit dem gebauten Stand (vorher `npm run build`) nur auf 127.0.0.1, bedient deren Channel-Oberfläche ohne Fenster mit Microsoft Edge und prüft Versionsangabe sowie den Weg vom Katalog über die Lobby in eine laufende Knuddelminen-Partie mit einem ersten Zug. Laufzeitdaten liegen unter `build/hall-of-games/test-temp/` und werden danach gelöscht. Die eigene Testsuite der gemeinsamen Emulator-Laufzeit läuft nur im Workflow des Bereichs `emulator`.

Die Bereichsstruktur prüft `tools/check-structure.js` über die gemeinsame Strukturprüfung `project/tools/check-area-structure.cjs`: Pflichtdateien, erlaubte Einträge der Bereichswurzel, Linkziele aller Markdown-Dateien, kein `dist/` in der Bereichswurzel, keine Ausgaben außerhalb `build/hall-of-games/` und die gemeinsamen Bezüge; danach die Modulgrenzen der Hall of Games. Stammdateien wie `README.md`, `AGENTS.md` und `agent-rules.json` sowie die Workflows werden zentral geprüft. `check:dist` vergleicht über `project/tools/userapp-dist.cjs`.

### Abnahme

Abgenommen wird der über MyChannel Deploy übertragene Release-Stand im echten Channel Hall of Games; das Ergebnis steht im Abschlussbericht.

- [ ] Installation und Update: Upload über MyChannel Deploy und `/update` übernehmen die neue Version; Favoriten, Einstellungen, Statistiken, Ranglisten und Saisonstand bleiben erhalten.
- [ ] Erststart und Versionsangabe: Nach dem Neustart erscheint die Katalogleiste, und App-Liste sowie Update-News zeigen die neue Version und Buildnummer.
- [ ] Hell- und Dunkelmodus: Katalog, Lobby und eine Partie bleiben in beiden Knuddels-Darstellungen lesbar.
- [ ] Echte Clients: Im Browser-Client, in der PC-App und in der Android-App eine Einzelpartie gegen den Computer und eine Lobby-Partie zweier Personen mit mindestens drei Zügen bis zum Ende spielen.
- [ ] Ohne Netz: Nach Verbindungsabbruch und Wiederverbindung eines Spielers findet er seine laufende Partie wieder.
- [ ] Bugmeldung: Eine Testmeldung über `/bug` erreicht den Bug-Empfänger nach der [Anleitung](BUG-EMPFAENGER-ANLEITUNG.md).
- [ ] Rückkehr zur Vorversion: Die zuvor freigegebene Version lässt sich über MyChannel Deploy erneut bereitstellen, ohne gespeicherte Daten zu verlieren.

### Gemeinsame Emulator-Laufzeit

Nur die Laufzeit des Bereichs `emulator` im selben Repository verwenden; keine globale, installierte oder andere Projektfassung starten. Ihre Abhängigkeiten werden einmal installiert:

```powershell
npm ci --ignore-scripts --prefix project/emulator/Emulator
npm run emulator --prefix project/hall-of-games
```

`npm run emulator` baut zuerst sicher und startet über den gemeinsamen Startadapter `project/tools/userapp-start-emulator.cjs` die Laufzeit `project/emulator/Emulator/server.js` mit dem registrierten Alias `hall-of-games` (FTP-Kandidat `build/hall-of-games/dist/`). Er setzt `EMULATOR_RUNTIME_DATA_ROOT` auf `build/hall-of-games/emulator-data/`, `EMULATOR_REPORTS_DIR` auf `build/hall-of-games/emulator-reports/` sowie `EMULATOR_NO_BROWSER=1`. Vorhandene Benutzer-/Emulatordaten bleiben unangetastet. Bindung ist ausschließlich Loopback; den ausgegebenen Port verwenden, bei Bedarf zuvor `PORT` setzen. Andere Bereiche können dieselbe Laufzeit parallel mit eigenem Port nutzen.

Interaktiv ausschließlich den integrierten Browser des verwendeten Werkzeugs nutzen. Einstieg, Katalog, Lobby, mindestens drei echte Züge mit Gegnerantwort und ein erreichbarer Abschluss sind für die ausgewählten repräsentativen Abläufe nachzuweisen. Dies ist keine vollständige visuelle Abnahme sämtlicher Spiele oder echter Android-/iOS-Geräte.

### Lokale Bereinigung

Entbehrliche eigene Build-/Testverzeichnisse unter `build/hall-of-games/` löscht `removeBuildPath` aus `project/tools/testing/paths.cjs` direkt; ein Papierkorb ist nicht erforderlich. Es löscht nur aufgelöste Ziele unterhalb von `build/hall-of-games/`, nie den Ausgabeort selbst, und bricht ab, sobald der Pfad oder der Inhalt eine Verknüpfung enthält. Produktive Daten und lokale Konfiguration bleiben geschützt.

### Prüfgrenzen

Echte Knuddels-Rhino-/Geräteabnahme und Live-FTP-Veröffentlichung sind durch lokale Node- und Emulatorprüfungen nicht nachgewiesen. Die Live-Wirkung von `/confirm` bleibt vom überprüfbaren Aufrufweg getrennt. Produktive Newsletter oder Bugmeldungen werden für die Abnahme nicht versendet.

## Vorschau

Den vollständigen Aufnahmeweg mit echten App-Sitzungen und eigenem synthetischem Profil beschreibt [VORSCHAU.md](VORSCHAU.md).

## Version und Release

Der Auslieferungsstand führt **1.1 / Build 2**. Konsistente Metadaten, Versionssperre, Inventarteile und Nachweisgrenzen stehen unter [Versionierung und Updates](UPDATES.md).

Der Release-Weg auf dem Tag `hall-of-games/v<Version>` wiederholt die Prüfungen der CI (ohne npm audit), vergleicht den Tag mit `appVersion` und legt den GitHub-Release **Hall of Games <Version>** ohne Dateianhänge an; die Notizen stammen aus [RELEASE_NOTES.md](RELEASE_NOTES.md). Der FTP-Stand wird für die persönliche Auslieferung aus dem Quellstand erzeugt.

Die persönliche Auslieferung wird mit `node project/tools/userapp-release.cjs hall-of-games --publish` aus dem Repository-Stamm erstellt. Ein aktiv eingerichtetes MyChannel Deploy kann die neue Freigabe automatisch übertragen. Für Prüfungen `--test-root build/hall-of-games/<prüfordner>` verwenden.

Änderungen an einzelnen Spielen werden getrennt versioniert und veröffentlicht. Plattform-Autoupdates sind mit `autoUpdate = false` deaktiviert; Updates laufen ausschließlich über den [kontrollierten Updateweg](UPDATES.md). Vor dem Live-Gang muss die Entwicklerangabe `appDeveloper...` in `project/hall-of-games/src/backend/app.config` ergänzt und der vollständige Ablauf im lokalen Emulator geprüft werden. Zugangsdaten gehören nie ins Repository.

## CI

Der Workflow `.github/workflows/hall-of-games-check.yml` läuft bei Pushes auf allen Branches und in Pull Requests mit Änderungen unter `project/hall-of-games/`, `project/emulator/Emulator/`, `project/extern/`, an `project/tools/userapp-**`, am gemeinsamen Testrunner `project/tools/test-runner.mjs` mit `project/tools/testing/**` und an der eigenen Workflow-Datei sowie manuell und per `workflow_call` aus dem Release-Weg. Er verwendet ausschließlich die synthetische Beispielkonfiguration. Die externen Actions sind auf vollständige Commit-SHAs festgelegt; der Prüfjob hat nur Leserechte und speichert keine Git-Zugangsdaten im Checkout. Es werden keine Actions-Artefakte hochgeladen.

Die CI installiert aus `project/hall-of-games/package-lock.json` und die gemeinsame Emulator-Laufzeit, baut einen FTP-Kandidaten mit synthetischen Daten, prüft sämtliche Entwicklungsabhängigkeiten mit npm audit, Bereichsstruktur, Architektur und Dist-Bytegleichheit und führt `npm test` sowie die Funktionstests der geänderten Einheiten (`test:changed` gegen den vorigen Stand) aus; `git diff --exit-code -- project/hall-of-games` bestätigt den unveränderten Bereichsstand.

Der Release-Weg `.github/workflows/hall-of-games-release.yml` startet nur manuell per `workflow_dispatch` auf dem Tag `hall-of-games/v<Version>` mit den Eingaben `tag` und `publish`. Er prüft Tag, Versionsstelle, `appVersion` und die erste Zeile der Release-Notes, führt diesen Prüfweg per `workflow_call` vollständig aus und legt nur mit `publish` den GitHub-Release „Knuddels-UserApp HOG <Version>“ ohne Dateianhänge an. Ein vorhandener Release wird nicht verändert; der Lauf schlägt dann fehl.

## Entwicklungsreferenzen

Die offiziellen Knuddels-Quellen sind genau einmal als Git-Submodule im Repository-Stamm unter `project/extern/` eingebunden. Beide stehen nach der Initialisierung lokal zum Nachschlagen bereit:

| Referenz | Lokaler Einstieg | Offizielle Quelle |
| --- | --- | --- |
| UserApps-Hauptrepository mit Beispielen | [UserApps](../../extern/UserApps) | [knuddelsgmbh/UserApps](https://github.com/knuddelsgmbh/UserApps) |
| Entwickler-Wiki mit Plattformhinweisen und Best Practices | [Wiki-Startseite](https://github.com/knuddelsgmbh/UserApps/wiki) | [UserApps-Wiki](https://github.com/knuddelsgmbh/UserApps/wiki) |

Das Wiki hat ein eigenes Git-Repository (`https://github.com/knuddelsgmbh/UserApps.wiki.git`); ein Checkout des Hauptrepositorys enthält die Wiki-Seiten nicht. Zum Laden der im Repository festgehaltenen Stände im Repository-Stamm ausführen:

```bash
git submodule update --init -- project/extern
```

Neue Upstream-Stände der Referenzen werden zentral für alle Bereiche übernommen (`git submodule update --remote -- project/extern`, Prüfung mit `git diff --submodule=log -- project/extern`); das Aktualisieren der Referenzen ändert keine App-Quellen und ersetzt keinen API-Abgleich.

Die Signaturreferenzen liegen einmal für alle UserApps unter `project/extern/referenz/`: [knuddels-userapp-backend-api.js](../../extern/referenz/knuddels-userapp-backend-api.js) und [knuddels-webapp-frontend-api.js](../../extern/referenz/knuddels-webapp-frontend-api.js). Sie sind Suchhilfe und ohne Submodul-Initialisierung verfügbar. Maßgeblich für konkrete Signaturen, Rückgaben und Grenzen ist weiterhin die aktuelle [offizielle Online-API](https://developer.knuddels.de/docs/). Für betroffene Entwicklungsaufgaben zusätzlich die passenden Wiki-Kapitel und [Best Practices](https://github.com/knuddelsgmbh/UserApps/wiki/Best-Practices) lesen; Beispiele vor der Übernahme gegen Online-API und HOG-Verträge prüfen.

Signaturreferenzen und Submodule unter `project/extern/` im Repository-Stamm dienen ausschließlich der Entwicklung. Referenzen und Beispiele weder zur Laufzeit importieren noch ausführen oder ausliefern. Der Build übernimmt App-Quellen aus `src/backend/` und `src/client/`; die Referenzen gehören nicht dazu. Die bestehende FTP-Inhaltsprüfung lehnt außerdem `API/`- und Git-Verzeichnisse in `dist/` ab.

## Beitrag zu einem neuen Spiel

Neue Spiele erhalten jeweils ein eigenes Paket unter `src/backend/games/<spiel-id>/` und `src/client/games/<spiel-id>/`. Die Registrierung erfolgt über die zentrale Kompositionsschicht. Ergänze passende Tests und führe anschließend vom Repository-Stamm `npm test --prefix project/hall-of-games`, `npm run build --prefix project/hall-of-games` und `npm run check:dist --prefix project/hall-of-games` aus.

Offene Arbeitsaufträge stehen in der [erneuerten Prompt-Sammlung](../tools/game-prompts/00_START_HIER.md). Neue Katalogspiele benötigen außerdem den gemeinsamen [News-/Newsletter-Eintrag](SPIELER-NEWS.md); fehlende Angaben stoppen den Build.

Gemeinsame Verträge für Spielpakete: [Asset-Regeln](ASSET-REGELN.md), [Gewinnanimation](GEWINNANIMATION.md), [KI-Standard](KI-STANDARD.md) und [Spielerfarben](SPIELERFARBEN.md). Spielbeschreibungen einzelner Spiele mit ihren verlinkten Assetnotizen: [4-Knuddel-Gewinnt](spiele/4-knuddel-gewinnt.md), [8-Ball](spiele/8-ball.md), [Domino](spiele/domino.md), [Knuddelcode](spiele/knuddelcode.md), [Knuddelkatapult](spiele/knuddelkatapult.md), [Knuddelmeister](spiele/knuddelmeister.md), [Knuddelnetz](spiele/knuddelnetz.md) und [Knuno](spiele/knuno.md).

## Funktionsstand

Beim Betreten des Channels erscheint ein HOG-Reiter „Alle Spiele“. Die Spieleübersicht bietet die Ansichten **Alle Spiele**, **Offene Lobbys** und **Favoriten**. Mehrspielerspiele nutzen eigene Lobbys für offene Partien, private Einladungen, Statistiken und Sieg-Ranglisten.

8-Ball unterstützt Partien gegen einen anderen Spieler oder den Computer. Optional sind Zeitlimit, private Einladung und die Variante „Acht gegenüber letztem Loch“. Nach Fouls kann die Weiße innerhalb der gültigen Tischfläche frei platziert werden. Der Tisch zeigt verbleibende Kugeln und gegebenenfalls das Zielloch an.

## Gestaltung

Alle sichtbaren HOG-Ansichten laden `src/client/app/channel-theme.js`. Die Komponente übernimmt die Channelfarben vom Backend als Quellwerte und setzt die sichtbaren Designvariablen aus einer festen, kontrastgeprüften Palette ([Kanaldesign](KANALDESIGN-FARBEN.md)). Spielpakete referenzieren sie über `../../app/channel-theme.js`; eigene Kopien oder abweichende Farbableitungen sind nicht zulässig.

Kopfbereich und Lobbys verwenden PNG-Masken mit `currentColor`; allgemeine Symbole liegen unter `src/client/assets/icons/`. Die verbindlichen Produkt-, Darstellungs- und Verhaltensentscheidungen stehen in [ARCHITEKTUR.md](ARCHITEKTUR.md).

### Spielbezogene 3D-Darstellung

Schach besitzt eine eigene echte 3D-Szene und Kamerasteuerung unter `src/client/games/schach/client/`. Renderer und automatisch erzeugtes Vendor-Bundle folgen der ausdrücklich erlaubten 3D-Ausnahme in `agent-rules.json`, Abschnitt 4.3; daraus entsteht keine allgemeine Canvas-Freigabe.

## Channel-Verbindung

`app/hog-channel-keepalive.js` wird genau einmal in `games-hub.html` nach `channel-theme.js` geladen. Der dauerhafte Spielekopf deckt damit alle Spiele, Lobbys, Menüs und Wartephasen im Channel ab. Einzelne Spiele erhalten keine eigenen Timer und keine geänderten Spielregeln. Auch ohne Eingaben und bei einem Hintergrund-Tab fragt der Header beim Start und danach alle 60 Sekunden die Channel-Anwesenheit ab. Browser können Hintergrund-Timer verzögern oder vollständig anhalten.

Der bestehende `HogClientTransport` sendet `hog:channel:keepalive` mit einer kurzen Anfragekennung. `HogGamesHeader.keepAlive` prüft `user.isOnlineInChannel()` sowie die aktuelle HOG-Header-Sitzung einschließlich Inhalt und Öffnungszeit. Nur die passende Antwort `hog:channel:presence` erlaubt `Client.executeSlashCommand('/confirm')`. Antworten sind höchstens 15 Sekunden gültig und werden einmal verarbeitet. Der Client begrenzt Befehlsversuche auf einen pro Minute. Bei bestätigtem Channel-Verlassen oder ersetzter Sitzung stoppt er; ohne Antwort erfolgt kein Befehl. `pagehide` entfernt Timer und offene Anfrage, `pageshow` startet nach Wiederherstellung genau einen Timer ohne nachgeholte Aufrufserie. Versand- und Plattformfehler bleiben vom Spielbetrieb getrennt.

Der Aufrufvertrag ist über die offiziellen Dokumentationen für [Client](https://developer.knuddels.de/docs/classes/Client.html#method_executeSlashCommand), [User](https://developer.knuddels.de/docs/classes/User.html#method_isOnlineInChannel) und [AppContentSession](https://developer.knuddels.de/docs/classes/AppContentSession.html) geprüft (04.11.2026). Die [Best Practices](https://github.com/knuddelsgmbh/UserApps/wiki/Best-Practices), [HTML-UI](https://github.com/knuddelsgmbh/UserApps/wiki/HTML-UI), [Kommunikation](https://github.com/knuddelsgmbh/UserApps/wiki/Client-Server-Kommunikation) und der [Lifecycle](https://github.com/knuddelsgmbh/UserApps/wiki/App-Lifecycle) wurden für Ladefolge, kleine Nachrichten und Sitzungsende berücksichtigt. Die vorhandene Cache-Berechnung versioniert das Skript mit der gemeinsamen HOG-Kennung; `Client.includeJS()`, `Client.includeCSS()` und `Client.getCacheInvalidationId()` erfordern dafür keine zusätzliche Ladefolge oder manuelle Versionsliste.

Die Wirkung von `/confirm` auf den Knuddels-Inaktivitätslogout ist vom Nutzer bestätigt, aber kein dokumentierter API-Vertrag: `/confirm` fehlt in der offiziell aufgeführten Whitelist, und `executeSlashCommand` liefert kein Ausführungs-ACK. Automatisierte Prüfungen und Emulator können den Ablauf bis zum Befehl nachweisen; das Verhindern eines echten Live-Logouts und das Verhalten auf echten Mobilgeräten bleiben gesondert zu prüfen. Die Nachrichten sind keine echten Tastatur- oder Mauseingaben und werden nicht als solche für Spielregeln oder Statistiken verwendet.

## Zurückgestellte iOS-Freigabe

Der Betreiber besitzt keine Apple-Entwicklerkennung und hat deren Einrichtung ausdrücklich zurückgestellt. Quell- und Dist-`app.config` enthalten keine `appleDeveloperId`; die echte iOS-Freigabe bleibt offen und wird nicht behauptet. Der App-Einstieg prüft `canShowAppViewMode(Headerbar)` und `canSendAppContent`; bei Verweigerung erfolgt eine kontrollierte private Rückmeldung, keine Popup- oder Direktnavigations-Migration. Eine spätere Wiederaufnahme benötigt eine rechtmäßig für HOG vorgesehene Kennung, einen bestätigten Freigabeweg und eine Prüfung auf echten iOS-Geräten.
