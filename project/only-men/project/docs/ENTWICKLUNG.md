# Entwicklung

OnlyMen ist der Bereich `project/only-men` im gemeinsamen privaten Repository `PolaroidK/Knuddels`. Das vorhandene Logo und die Teilnahme-/Datenschutzregeln bleiben bei Änderungen erhalten. Ein lokaler Build veröffentlicht oder installiert die App nicht.

## Voraussetzungen

- Git, Node.js 24 und npm.
- Microsoft Edge für die Browserprüfungen und die Vorschau.
- Die initialisierten API-Submodule und die gemeinsamen Signaturreferenzen unter `project/api/referenz` für die Strukturprüfung.
- Die installierte Emulator-Laufzeit aus `project/emulator` für Integrationstests und den lokalen Emulatorstart.

Die App lässt sich ohne FTP-Zugang und ohne private Schlüssel vollständig bauen. Für App-Build, App-Fachtests und Vorschau genügen die eigenen Quellen, die npm-Lockdatei, Node.js 24 und bei Browserprüfungen Edge. Ein frischer Klon übernimmt weder `project/.local/` noch gespeicherte Emulator-Profile.

## Einrichtung

```powershell
git clone https://github.com/PolaroidK/Knuddels.git
cd Knuddels
git submodule update --init -- project/api
cd project/only-men
npm ci --ignore-scripts --prefix project
npm ci --ignore-scripts --prefix ../emulator/project/Emulator
```

Alle folgenden Befehle laufen in der Bereichswurzel `project/only-men`; `--prefix project` entspricht dem Arbeitsverzeichnis `project/only-men/project`, in dem Paket- und Lockdatei liegen. Die offiziellen Knuddels-Referenzen sind Submodule des Repository-Stamms und werden einmal nach dem Klonen geholt. Playwright ist eine festgelegte Entwicklungsabhängigkeit unter `project/`.

## Aufbau

- `project/src/`: bearbeitbare App-Quellen; `project/tools/`: Werkzeuge einschließlich `areaPaths.js`, das alle Pfade relativ zur Bereichswurzel bildet.
- `../api/referenz/`: gemeinsame Signaturreferenzen aller UserApps für Backend und Frontend; keine Laufzeitabhängigkeit und keine Kopie im Bereich. Offizielle Beispiele und Wiki liegen als Submodule unter `../api/UserApps` und `../api/UserApps.wiki`.
- `build/only-men/` im Repository-Stamm: temporäre Build-Kandidaten, Prüfprotokolle, Screenshots und isolierte Emulator-Daten; nicht versionieren oder hochladen. Innerhalb der Bereichswurzel entstehen keine Ausgaben; `project/node_modules/` und `project/.local/` sind die einzigen ignorierten Werkzeugorte.
- `build/only-men/dist/`: vollständiger, erzeugter FTP-Kandidat mit `main.js`, `app.config`, `server/` und `www/`. Die folgenden Abschnitte nennen ihn kurz `dist/`.

Die Emulator-Laufzeit liegt im Repository unter `project/emulator/project/Emulator/` (von der Bereichswurzel aus `../emulator/project/Emulator/`). Sie ist kein Submodul und wird nicht kopiert; es ist kein zusätzlicher Lesezugriff nötig.

## Bauen

```powershell
npm run build --prefix project
npm run check:dist --prefix project
```

Der Build prüft die Konsistenz der Versionsangaben und erzeugt die interne Versionsprobe. Er berechnet die Cache-Kennung über normalisierte Quellen, bewahrt Binärdateien und prüft maximal 9.500 Zeichen je ausgelieferter Textdatei. Kandidaten und Sicherungen entstehen auf demselben Laufwerk unter `build/only-men/`. Erst ein vollständiger erfolgreicher Kandidat ersetzt `dist/`; ein Fehler erhält den letzten erfolgreichen FTP-Stand. `check:dist` bestätigt die Bytegleichheit mit einem frischen Build.

Im FTP-Uploadordner werden keine Transport-ZIPs, Zusatzmanifeste, Prüfsummenlisten oder sonstigen Nutzerbeilagen erzeugt. Die externe Freigabedatei gehört ausschließlich zur persönlichen Übergabe an MyChannel Deploy und wird nicht hochgeladen. Ein tatsächlicher FTP-Upload erfolgt nur im gesonderten Übertragungsauftrag.

Der vorherige FTP-Stand und die Kandidaten werden nach einer erfolgreichen Übergabe lokal über den Papierkorb bereinigt. Windows benötigt dafür Windows PowerShell und Microsoft.VisualBasic; Linux `gio trash`, macOS Finder. Ohne verfügbaren Papierkorb bleibt der Restbestand erhalten und der Aufruf meldet einen Fehler. Nur eigene temporäre Dateien wegwerfbarer GitHub-Hosted-Runner werden direkt entfernt.

## Prüfen

```powershell
npm run check:structure --prefix project
npm run check:dist --prefix project
npm test --prefix project
npm run audit:platform --prefix project
npm run test:client --prefix project
npm run test:integration --prefix project
```

Für Prüfungen ausschließlich künstliche Konten und Daten verwenden; private Profile und lokale Einstellungen gehören nicht in Git. Die eigene Testsuite des Emulators läuft ausschließlich in dessen eigenem Workflow; die OnlyMen-Prüfung ruft sie nicht auf.

Der Browser-Test startet das vorhandene Microsoft Edge unsichtbar und verwendet ausschließlich synthetische Daten. Er prüft die tatsächlich gebauten HTML-/JS-/CSS-Dateien unter `dist/`, darunter Profilbestätigung, Desktop-/Kompaktheader, Newsletter und sämtliche Verwaltungsbereiche. Ergebnisse und Screenshots liegen im Repository-Stamm unter `build/only-men/platform-client-check/`, der Plattformbericht unter `build/only-men/knuddels-platform-audit.json`.

Die Plattformabnahme führt 22 erfolgreiche Prüfungen durch. Der bereits bekannte offene Konfigurationspunkt ist die fehlende `appleDeveloperId`; er wird nicht durch eine erfundene Kennung oder pauschale Rechtefreigabe verdeckt. Der Bericht benennt ausdrücklich, welche Schnittstellen lokal nachgebildet werden.

`test:integration` verbindet den ausgelieferten Keepalive-Client mit dem echten AppRunner des Emulators, zwei künstlichen Konten und den tatsächlichen Backendmodulen. Geprüft werden Header-/Sessionbindung, ein Timer ohne Eingabe, Ansichtswechsel, ungültige oder verspätete Antworten, Channel-Verlassen und Wiederaufnahme. Eine kontrollierte Uhr ersetzt die Wartezeit. Das belegt den Aufruf von `/confirm`, nicht die Verhinderung eines echten Knuddels-Logouts. Der Versionswechsel wird ebenfalls geprüft, siehe [Updates](UPDATES.md#prüfungen).

Die lokale Abnahme verwendet Edge und den repository-eigenen Node-Emulator. Eine produktive FTP-Veröffentlichung, echte Knuddels-Rhino-Ausführung oder Geräteprüfung auf Android/iOS sind dadurch nicht nachgewiesen. Echte Knuddels-DEV- und Channeltests bleiben vor einem Live-Einsatz erforderlich.

### Plattformabgleich und Prüfung der Verwaltung

Die betroffenen Zugriffe wurden am 3. November 2026 mit den lokalen Referenzen und der aktuellen offiziellen Dokumentation abgeglichen: [User](https://developer.knuddels.de/docs/classes/User.html), [UserAccess](https://developer.knuddels.de/docs/classes/UserAccess.html), [RootAppInstance](https://developer.knuddels.de/docs/classes/RootAppInstance.html) [Client.HostFrame](https://developer.knuddels.de/docs/classes/Client.HostFrame.html) sowie [Benutzer und Nachrichten](https://github.com/knuddelsgmbh/UserApps/wiki/Benutzer-und-Nachrichten). Die API erlaubt private Online-Nachrichten und Post an Offline-Nutzer; `eachAccessibleUser` besitzt einen Abschluss-Callback.

Nach `npm run build --prefix project` prüft `npm test --prefix project` Rechte, Sessionbindung, Meldungsseiten, Begrüßungszeiten, wiederholte Beitritte, Abos, Widerruf während eines Versandlaufs, Online-/Postzustellung, Zustellfehler, Ereignisgrößen, Partnerpausen, Zeitpläne und Updateschutz. `npm run audit:platform --prefix project` prüft zusätzlich den Auslieferungsstand. `project/tools/testPlatformClient.js` prüft den echten Clientcode mit Edge und einer lokalen Plattformnachbildung; Playwright ist unter project/ als festgelegte Entwicklungsabhängigkeit enthalten. Ein echter Knuddels-Test und ein FTP-Upload sind getrennte Schritte.

Die HOG-Komponenten dienten als lokale Lesereferenz für Auswahl, Varianten, Entwürfe, Bestätigungen und Nachrichtenreihen. OnlyMen importiert keine HOG-Dateien. Öffentliche Begrüßungen bleiben auf aktive Teilnehmer mit Einwilligung beschränkt und beachten Wiederholungs- und Sichtbarkeitseinstellungen; diese bewusst beibehaltenen OnlyMen-Regeln stammen nicht aus der HOG-Referenz.

## Vorschau

Die [Aufnahmeanleitung](VORSCHAU.md) beschreibt die vollständige Erzeugung und sichere Erneuerung der Vorschau mit künstlichen Daten. Aufnahmebilder sind keine FTP-Eingaben und verändern den App-Build nicht.

## Version und Release

OnlyMen behält die fachliche Version **1.0** aus `app.config` und `OM.version`; die npm-Metadaten stehen passend auf **1.0.0**, die eigene positive Buildnummer auf **1**. [Versionspflege und Updates](UPDATES.md) beschreiben die Fortschreibung und die Grenzen des Dateiabgleichs.

Der Tag dieses Bereichs lautet `only-men/v<Version>`, aktuell `only-men/v1.0`; der zugehörige Release heißt „Knuddels-UserApp OnlyMen 1.0“ und trägt keine Datei-Assets, der FTP-Kandidat wird aus dem getaggten Quellstand erzeugt. Der Text des Releases steht in [RELEASE_NOTES.md](RELEASE_NOTES.md), alle Versionsänderungen im [CHANGELOG.md](../../CHANGELOG.md).

## CI

Der Workflow `.github/workflows/only-men-ci.yml` läuft bei Änderungen an `project/only-men/**`, `project/emulator/**`, `project/api/**`, `project/tools/userapp-**` und der eigenen Workflow-Datei sowie für den Tag `only-men/v*`. Er initialisiert die API-Referenzen, installiert App und Emulator-Laufzeit aus den Lockdateien, führt Struktur-, Fach-, Browser-, Plattform- und Integrationstests aus und bestätigt mit `git diff --exit-code -- project/only-men` einen unveränderten Build. Es werden keine Secrets benötigt und keine Actions-Artefakte hochgeladen.

## Emulator

```powershell
npm run emulator --prefix project
```

Der Startadapter `project/tools/start-emulator.js` wählt ausdrücklich den registrierten Alias **onlymen** aus. Er setzt die tatsächlich vom Emulator ausgewertete Variable `EMULATOR_RUNTIME_DATA_ROOT` auf `build/only-men/emulator-data/`, legt technische Berichte unter `build/only-men/emulator-reports/` ab und deaktiviert dabei die lokale Emulator-Verteilung. Die ausgegebene Loopback-Adresse im Browser öffnen; normalerweise ist dies Port 3104, bei Belegung wird ein freier Nachfolgeport verwendet. Die App-Registrierung samt Port pflegt der Emulator-Bereich in `project/emulator/project/Emulator/emulator.apps.json`.

## Persönliche Uploadablage und Freigabe

Ein vollständig geprüfter persönlicher Bau wird zusätzlich unter
`<Dokumente>\Releases\Knuddels User Apps\OnlyMen` abgelegt. `<Dokumente>` wird über die
bekannte Windows-Dokumentablage ermittelt, beispielsweise mit
`[Environment]::GetFolderPath('MyDocuments')`; keinen Benutzernamen fest einbauen.
Ein ausdrücklich bestätigter abweichender Zielpfad hat Vorrang. Andere Klone können ihren
eigenen Ablageort verwenden; gewöhnliche Testbuilds brauchen diese persönliche Ablage nicht.

1. `npm run check:dist --prefix project`, `npm run check:structure --prefix project`
   und die passenden Funktionstests erfolgreich abschließen.
2. Den vollständigen Inhalt von `dist/` außerhalb des endgültigen OnlyMen-Ordners
   vorbereiten und alle relativen Dateipfade, Größen und SHA-256 vergleichen.
   Verknüpfungen, absolute Pfade, `..`, doppelte Namen und zusätzliche Dateien ablehnen.
3. Erst den vollständigen geprüften Ordner bereitstellen und erneut Datei für Datei
   mit `dist/` abgleichen. Direkt darin liegen `main.js`, `app.config`, `server/`
   und `www/`; keine zusätzliche `dist`- oder Versionsebene und keine Metadaten ablegen.
4. Danach die Freigabe unter
   `<Dokumente>\Releases\Knuddels User Apps\.freigaben\OnlyMen.json` erzeugen.
   Sie enthält `schemaVersion: 1`, `appName: "OnlyMen"`, die tatsächliche `appVersion`
   und `buildNumber`, eine eindeutige `releaseId` sowie ein vollständiges sortiertes
   `files`-Inventar mit `path` (relativ, mit `/`), `size` und `sha256`.
5. Die JSON zunächst im selben Metadatenordner unter einem temporären Namen
   vollständig schreiben und prüfen, dann atomar auf den endgültigen Namen umbenennen
   beziehungsweise ersetzen. Bei Fehlern keine neue Freigabe veröffentlichen und
   vorherige gültige Auslieferung und Freigabe erhalten. Version 1.0 / Build 1 bleibt erhalten.

MyChannel Deploy (Bereich `project/mychannel-deploy`) soll später je Profil diese konkrete
Freigabedatei beobachten, den App-Ordner vollständig dagegen prüfen und eine nochmals
verifizierte lokale Kopie automatisch zum zugeordneten FTP-Ziel übertragen. Zusätzliche oder
fehlende Dateien, abweichende Prüfsummen und Teilablagen sperren die Übertragung; identische
bereits übertragene Inhalte werden nicht erneut hochgeladen. Die Implementierung, die passende
`ftp.md`-Zuordnung und Aktivierung bleiben ein gesonderter Auftrag. Der bestehende optionale
FTP-Watcher wird hierfür nicht gestartet.

## Grenze des vorhandenen automatischen FTP-Watchers

`project/tools/onlymen-auto-upload.ps1` ist ein optionaler bestehender Windows-Watcher.
Er liest bei ausdrücklichem Start die gewählte FileZilla-Verbindung und beobachtet
den früheren Ordner `project/only-men/dist`, der nicht mehr besteht; ein Start bricht deshalb
mit „Projektordner nicht gefunden“ ab. Seine derzeitige Implementierung unterstützt ausschließlich
unverschlüsseltes FTP (`FtpWebRequest` ohne TLS). Sie ist kein Nachweis eines geschützten
Transportwegs. Das unveränderte Altverfahren ist vom lokalen Build und allen beschriebenen
Prüfungen getrennt; es wird nicht gestartet oder konfiguriert und liest keine
FileZilla-Daten. Der vorgesehene Nachfolger ist MyChannel Deploy. Eine Umstellung benötigt
den nachgewiesenen Protokollvertrag des konkreten Zielservers und isolierte
Übertragungsprüfungen. Ohne diesen Nachweis wird hier keine gesicherte produktive
Auslieferung bestätigt.
