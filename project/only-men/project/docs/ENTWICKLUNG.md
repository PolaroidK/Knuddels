# Entwicklung

OnlyMen ist der Bereich `project/only-men` im gemeinsamen privaten Repository `PolaroidK/Knuddels`. Das vorhandene Logo und die Teilnahme-/Datenschutzregeln bleiben bei Änderungen erhalten. Ein lokaler Build veröffentlicht oder installiert die App nicht.

## Voraussetzungen

- Git, Node.js 24 und npm.
- Microsoft Edge für die Vorschau.
- Die initialisierten API-Submodule und die gemeinsamen Signaturreferenzen unter `project/api/referenz` für die Strukturprüfung.
- Die installierte Emulator-Laufzeit aus `project/emulator` für Grundtest, Versionstor, Kanalverbindung und den lokalen Emulatorstart.

Die App lässt sich ohne FTP-Zugang und ohne private Schlüssel vollständig bauen. Für App-Build, Tests und Vorschau genügen die eigenen Quellen, die npm-Lockdateien von App und Emulator-Laufzeit, Node.js 24 und für die Vorschau Edge. Ein frischer Klon übernimmt weder `project/.local/` noch gespeicherte Emulator-Profile.

## Einrichtung

```powershell
git clone https://github.com/PolaroidK/Knuddels.git
cd Knuddels
git submodule update --init -- project/api
cd project/only-men
npm ci --ignore-scripts --prefix project
npm ci --ignore-scripts --prefix ../emulator/project/Emulator
```

Alle folgenden Befehle laufen in der Bereichswurzel `project/only-men`; `--prefix project` entspricht dem Arbeitsverzeichnis `project/only-men/project`, in dem Paket- und Lockdatei liegen. Die offiziellen Knuddels-Referenzen sind Submodule des Repository-Stamms und werden einmal nach dem Klonen geholt. Playwright ist eine festgelegte Entwicklungsabhängigkeit unter `project/` für die Vorschauaufnahme.

## Aufbau

- `project/src/`: bearbeitbare App-Quellen; `project/tools/`: Build-, Prüf- und Startwerkzeuge; `project/tests/`: Tests nach dem gemeinsamen Testmodell. Alle Pfade bildet der gemeinsame Helfer `project/tools/testing/paths.cjs` im Repository-Stamm, nie relativ zum Aufrufverzeichnis.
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

Der vorherige FTP-Stand und die Kandidaten werden nach einer erfolgreichen Übergabe lokal über `removeBuildPath` aus `project/tools/testing/paths.cjs` im Repository-Stamm direkt gelöscht; ein Papierkorb ist nicht erforderlich. Das Werkzeug prüft vorher den aufgelösten absoluten Pfad, löscht nur unterhalb von `build/only-men/` und folgt keinen Verknüpfungen.

## Prüfen

Die Tests folgen dem gemeinsamen Testmodell; Stufen, Ordner, Testplan und Befehle beschreibt [TESTEN.md](../../../docs/TESTEN.md).

```powershell
npm run build --prefix project              # FTP-Kandidat; Voraussetzung für npm test
npm run check:structure --prefix project    # Bereichsstruktur
npm run check:dist --prefix project         # Dist-Bytegleichheit
npm test --prefix project                   # Stufe 1 und 2: Grundlagen und Grundtest
npm run test:changed --prefix project       # Stufe 3: Funktionstests der seit origin/main geänderten Einheiten
npm run test:all --prefix project           # alle Stufen
```

Die Tests verwenden ausschließlich künstliche Konten und Daten. Grundtest, Versionstor und Kanalverbindung laufen am echten AppRunner der gemeinsamen Emulator-Laufzeit; die übrigen Fälle führen den gebauten Stand mit den Knuddels-Grenzen für Persistenz und Ereignisse aus (`project/tests/hilfen/plattform.js`). Eine Abnahmestufe (Stufe 4) gibt es nicht. Eine echte Knuddels-Rhino-Ausführung, der offene iOS-Punkt (fehlende `appleDeveloperId`) und Geräteprüfungen auf Android/iOS sind dadurch nicht nachgewiesen; echte Knuddels-DEV- und Channeltests bleiben vor einem Live-Einsatz erforderlich. Die eigene Testsuite des Emulators läuft ausschließlich in dessen eigenem Workflow.

### Plattformabgleich und Prüfung der Verwaltung

Maßgeblich für die betroffenen Zugriffe sind die lokalen Referenzen und die offizielle Dokumentation: [User](https://developer.knuddels.de/docs/classes/User.html), [UserAccess](https://developer.knuddels.de/docs/classes/UserAccess.html), [RootAppInstance](https://developer.knuddels.de/docs/classes/RootAppInstance.html), [Client.HostFrame](https://developer.knuddels.de/docs/classes/Client.HostFrame.html) sowie [Benutzer und Nachrichten](https://github.com/knuddelsgmbh/UserApps/wiki/Benutzer-und-Nachrichten). Die API erlaubt private Online-Nachrichten und Post an Offline-Nutzer; `eachAccessibleUser` besitzt einen Abschluss-Callback.

Die Funktionstests der Einheiten `verwaltung`, `meldungen` und `kommunikation` prüfen Rechte, Sessionbindung, vertrauliche Meldungen, ausdrückliche Abos und den Widerruf während eines Versandlaufs; der Updateschutz bei laufendem Newsletter gehört zu den Grundlagen. Ein echter Knuddels-Test und ein FTP-Upload sind getrennte Schritte.

Öffentliche Begrüßungen bleiben auf aktive Teilnehmer mit Einwilligung beschränkt und beachten Wiederholungs- und Sichtbarkeitseinstellungen.

## Vorschau

Die [Aufnahmeanleitung](VORSCHAU.md) beschreibt die vollständige Erzeugung und sichere Erneuerung der Vorschau mit künstlichen Daten. Aufnahmebilder sind keine FTP-Eingaben und verändern den App-Build nicht.

## Version und Release

OnlyMen behält die fachliche Version **1.0** aus `app.config` und `OM.version`; die npm-Metadaten stehen passend auf **1.0.0**, die eigene positive Buildnummer auf **1**. [Versionspflege und Updates](UPDATES.md) beschreiben die Fortschreibung und die Grenzen des Dateiabgleichs.

Der Tag dieses Bereichs lautet `only-men/v<Version>`, aktuell `only-men/v1.0`; der zugehörige Release heißt „Knuddels-UserApp OnlyMen 1.0“ und trägt keine Datei-Assets, der FTP-Kandidat wird aus dem getaggten Quellstand erzeugt. Der Text des Releases steht in [RELEASE_NOTES.md](RELEASE_NOTES.md), alle Versionsänderungen im [CHANGELOG.md](../../CHANGELOG.md).

## CI

Der Workflow `.github/workflows/only-men-ci.yml` läuft bei Änderungen an `project/only-men/**`, `project/emulator/**`, `project/api/**`, `project/tools/userapp-**`, am gemeinsamen Testrunner `project/tools/test-runner.mjs` mit `project/tools/testing/**` und an der eigenen Workflow-Datei sowie für den Tag `only-men/v*`. Er initialisiert die API-Referenzen, installiert App und Emulator-Laufzeit aus den Lockdateien, prüft Abhängigkeiten, Struktur und Dist-Bytegleichheit, führt `npm test` sowie die Funktionstests der geänderten Einheiten (`test:changed` gegen den vorigen Stand) aus und bestätigt mit `git diff --exit-code -- project/only-men` einen unveränderten Build. Es werden keine Secrets benötigt und keine Actions-Artefakte hochgeladen.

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
`ftp.md`-Zuordnung und Aktivierung bleiben ein gesonderter Auftrag. Ein eigenes
Uploadskript gibt es im Bereich nicht; die Übertragung übernimmt allein MyChannel Deploy.
