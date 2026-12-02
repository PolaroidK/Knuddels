# Entwicklung und Prüfung

Das Windows-Programm heißt **K-UserAppEmulator**. Es ist der Bereich `project/emulator` des Knuddels-Monorepos `PolaroidK/Knuddels`. Die bestätigte Grundlage ist Electron. UserApps laufen als JavaScript in der vorhandenen Node-VM; die Desktop-Ansicht nutzt Chromium. Die Produktversion heißt 1.0, intern npm 1.0.0.

## Voraussetzungen

Benötigt werden Windows x64, Node.js 24 und npm. Außerdem wird Netzwerkzugriff auf die deklarierten Paketquellen benötigt.

## Einrichtung

Aus einem frischen Klon; alle weiteren Befehle laufen vom Repository-Stamm:

```powershell
git clone https://github.com/PolaroidK/Knuddels.git
cd Knuddels
git submodule update --init -- project/api
npm ci --prefix project/emulator/project/Emulator
node project/emulator/project/Emulator/node_modules/electron/install.js
```

Für den Windows-Build wird Electron aus dem gepinnten npm-Paket verwendet; das Paket `electron` besitzt kein Postinstall mehr, deshalb lädt `node node_modules/electron/install.js` das Binary einmalig nach `npm ci` (für `app`, `build`, `test:desktop`, `capture:preview`; der reine Server und die App-Bereiche benötigen es nicht).

Der Klon enthält den vollständigen Quellstand, die Lockdatei, Markenressourcen, synthetische Fixtures und alle eigenen Werkzeuge. Der Emulator selbst benötigt keine Submodule; die API-Referenzen sind Nachschlagewerke. `npm ci` lädt die festgelegten npm-Abhängigkeiten, `install.js` das Electron-Binary; der Build lädt bei Bedarf die NSIS-Werkzeuge. Keine Maintainer-Dateien oder privaten Profile in den Klon kopieren.

## Aufbau

Die Bereichswurzel `project/emulator/` enthält noch die innere `project/`-Ebene aus dem früheren Einzel-Repo. Das Arbeitsverzeichnis für Paketbefehle ist `project/emulator/project/Emulator`; alle folgenden Pfade sind relativ zur Bereichswurzel.

| Pfad | Inhalt |
| --- | --- |
| `UEBERBLICK.md`, `THIRD_PARTY_NOTICES.md` | Bereichsüberblick und Drittanbieterhinweise |
| `project/Emulator/app` | Desktop-Start, Fenster, Registrierung und IPC |
| `project/Emulator/runtime` | UserApp-Laufzeit, Daten, Kompatibilität, Strukturprüfung und Buildstarter |
| `project/Emulator/www` | Emulatoroberfläche und Browser-API |
| `project/Emulator/assets` | Logo, Windows-ICO und Installer-Eingaben |
| `project/Emulator/test` | Laufzeit-, Netzwerk-, Projektlayout- und Desktop-Tests |
| `project/Emulator/launcher` | `Run-Emulator.ps1` (Konsolenstart einer UserApp ohne Browser) und isolierter Installationstest `Test-Installation.ps1` |
| `project/Emulator/emulator.apps.json` | Eingebaute Registry der UserApps des Monorepos und ihrer jeweiligen Apppfade |
| `project/tools` | Abhängigkeitsprüfung und Release-Veröffentlichung |
| `project/docs` | Fachanleitungen und die versionierte Vorschau |

Temporäre Paketierungs- und Prüfausgaben liegen ausschließlich unter `build/emulator/` im Repository-Stamm; die Skripte bilden diesen Pfad relativ zu ihrer eigenen Lage. Abhängigkeiten (`node_modules`), lokale Laufzeitdaten (`project/Emulator/data`) und Berichte (`project/Emulator/reports`) sind werkzeugeigene, ignorierte Ausgabeorte und werden nicht versioniert. Der Bereich besitzt keinen `dist/`-Ordner; Installer sind Release-Assets. Die Workflows des Bereichs liegen im Repository-Stamm unter `.github/workflows/emulator-*.yml`.

Die offiziellen Knuddels-API-Referenzen liegen genau einmal im Repository als Submodule `project/api/UserApps` und `project/api/UserApps.wiki` (`git submodule update --init -- project/api`); von der Bereichswurzel aus `../api/UserApps`.

## Bauen

```powershell
npm run app --prefix project/emulator/project/Emulator
npm run build --prefix project/emulator/project/Emulator
```

Der Buildstarter (`runtime/buildDesktop.js`) paketiert ausschließlich aus `project/emulator/project/Emulator` und schreibt nach `build/emulator/desktop-package` im Repository-Stamm; dort liegt auch der fertige `K-UserAppEmulator-Setup-1.1.exe`. Ein normaler lokaler Build exportiert keine zusätzliche persönliche Kopie. Bei beauftragter fertiger Auslieferung wird `EMULATOR_RELEASE_DIRECTORY` auf die bestätigte Ablage `<Dokumente>\Releases\Windows\K-UserAppEmulator` gesetzt (`<Dokumente>` über den Windows Known Folder MyDocuments aufgelöst); `EMULATOR_SKIP_DESKTOP_EXPORT=1` unterdrückt den zusätzlichen Export. Portable Ausgabe und Blockmap-Beilagen sind deaktiviert.

### Lokaler Release-Build

```powershell
npm run verify:release --prefix project/emulator/project/Emulator
```

`verify:release` baut den Installer und führt Paket- und Desktopprüfung ausdrücklich mit der gerade gebauten EXE aus. Ein Fehler in einem Teilschritt beendet den Aufruf mit Fehlerstatus. Installation und Deinstallation bleiben die getrennte Prüfung `test:installation`; sie verwendet ausschließlich ein neues Verzeichnis unter `build/emulator`, prüft Setup, Windows-Eintrag, Verknüpfungen, Icon und Lizenzdateien, führt den nativen Funktionstest mit der installierten EXE aus und deinstalliert die Testkopie wieder. Eine vorhandene Installation oder Verknüpfung wird nicht überschrieben.

Der lokale Build verwendet keine private Signierung. Setup und EXE sind unsigniert; Windows kann deshalb einen Herausgeber-/SmartScreen-Hinweis anzeigen. Es gibt keinen bestätigten privaten Signiervertrag und keinen behaupteten signierten Updatepfad. Installer-GUID und `%LOCALAPPDATA%\KnuddelsEmulator` bleiben für Updates erhalten. Bei einer beauftragten fertigen Auslieferung muss dieselbe geprüfte Setup-Datei zwischen `build/emulator/desktop-package`, der persönlichen Releases-Ablage und dem GitHub-Release bytegleich sein. Ein lokaler Build allein ist keine Veröffentlichung.

## Prüfen

```powershell
node --test project/emulator/project/tools/audit-dependencies.test.mjs
node project/emulator/project/tools/audit-dependencies.mjs
npm run check:structure --prefix project/emulator/project/Emulator
npm run test:build --prefix project/emulator/project/Emulator
npm test --prefix project/emulator/project/Emulator
node project/emulator/project/Emulator/test/packaged-release.test.js
npm run test:desktop --prefix project/emulator/project/Emulator
npm run test:installation --prefix project/emulator/project/Emulator
npm run verify:release --prefix project/emulator/project/Emulator
```

`check:structure` prüft die Bereichswurzel: `UEBERBLICK.md` mit versionierten Linkzielen, keine `README*`-, `AGENTS*`-, Regel- oder `.github`-Dateien im Bereich, erlaubte Einträge der Bereichswurzel, Pflichtdateien, keine versionierten Ausgaben, die Ausgabeorte unter `build/emulator/`, die App-Registry und die Versionskonsistenz. Der Repository-Stamm wird zentral geprüft.

Die Desktopprüfung startet ein echtes, unsichtbares Electron-Fenster mit synthetischer App und isoliertem Profil. Sie prüft IPC, zwei Konten, Client-/Server-Ereignisse, Diagnosefenster, WebGL-2-Pixelausgabe, WebAssembly, ignorierte Datenschreibvorgänge sowie wiederholten vollständigen `dist`-Austausch und Backend-Neuladen. `EMULATOR_TEST_EXECUTABLE` richtet dieselbe Prüfung auf die gebaute oder installierte EXE.

Die OnlyMen-Fachregression läuft nur, wenn `EMULATOR_ONLYMEN_APP_DIR` auf eine bewusst gewählte isolierte Kopie des OnlyMen-Builds zeigt; sie wird dann der Testsuite vorangestellt.

## Vorschau

Den Aufnahmeweg beschreibt [VORSCHAU.md](VORSCHAU.md).

## Version und Release

Die `appId` lautet `de.solvex.userappemulator`. `nsis.guid` ist fest auf `cbd4eef0-b369-5c3b-ae37-6ac22f50c2ad` gesetzt, den aus der früheren App-ID `de.knuddels.userapp-emulator` abgeleiteten Wert. Deinstallationseintrag und Installationspfad vorhandener Installationen bleiben dadurch zugeordnet; der Benutzerprofilpfad ist unverändert. Nur die Verknüpfungen erhalten die neue App-ID; eine manuell angeheftete Taskleistenverknüpfung kann neu anzuheften sein. Produktname, Programm-EXE, ICO, Dateiversion, Setup und Verknüpfungen verwenden die Marke K-UserAppEmulator. Die sichtbare Versionsnummer hat zwei Bestandteile, zum Beispiel `1.0`; `displayVersion` und `build.buildVersion` in `package.json` halten diese Form für Anzeige, Installerdatei und Windows-Dateieigenschaften fest, npm und electron-builder benötigen intern die normalisierte Paketversion `1.0.0`. `displayVersion` ist die einzige maßgebliche Versionsstelle.

Der Tag lautet `emulator/v<Produktversion>`, für die aktuelle Version `emulator/v1.1`; der Release-Titel ist `K-UserAppEmulator 1.1`. Ein solcher Tag löst ausschließlich den Release-Job in `emulator-ci.yml` aus: Er führt dieselben Prüfungen wie der Prüfjob aus, baut den Installer und veröffentlicht ihn mit `project/tools/Publish-GitHubRelease.ps1` über das kurzlebige `GITHUB_TOKEN` als einziges Asset des GitHub-Releases. Das Skript prüft, dass Version, Tag und Commit übereinstimmen, dass kein Release zu diesem Tag existiert, und lädt das veröffentlichte Asset bytegleich zurück. Es werden keine zusätzlichen Secrets benötigt. Der Download-Link lautet `https://github.com/PolaroidK/Knuddels/releases/download/emulator/v1.1/K-UserAppEmulator-Setup-1.1.exe`.

Weitere Veröffentlichungen benötigen ihren jeweiligen Auftrag. Kein Live-FTP-Upload durch Build oder Tests; der Emulator veröffentlicht keine UserApp.

## CI

Der Workflow `.github/workflows/emulator-ci.yml` prüft den Bereich bei Pushes auf `main`, Pull Requests und manuellem Start unter Windows mit Node.js 24, sobald sich `project/emulator/**`, `project/api/**` oder die eigene Workflow-Datei ändern. Er führt die Abhängigkeitsprüfung, die Strukturprüfung, Laufzeit- und Buildvertragstests, den Installer-Build nach `build/emulator/desktop-package`, die Paket- und Desktopprüfung mit der gebauten EXE sowie den isolierten Installationstest aus und bestätigt mit `git diff --exit-code -- project/emulator` unveränderte Quellen. Der Prüfjob benötigt ausschließlich Leserechte und keine Secrets; es gibt keine Actions-Artefakt-Uploads. Eigene Formatierungs- oder Lint-Skripte sind nicht eingerichtet. Die Testsuite des Emulators läuft nur in diesem Workflow; die UserApp-Bereiche installieren die Laufzeit lediglich mit `npm ci --ignore-scripts --prefix project/emulator/project/Emulator` für ihre eigenen Tests.

## Freigegebene Ausnahme für Buildwerkzeuge

Der Nutzer hat am 17. November 2026 ausschließlich [GHSA-fc5q-39xc-vjpf](https://github.com/advisories/GHSA-fc5q-39xc-vjpf) in der vorhandenen reinen Buildkette freigegeben. Die aktualisierte Warnung betrifft auch picomatch 4.0.7; eine korrigierte Version ist derzeit nicht veröffentlicht. Die Abhängigkeit kommt über tinyglobby/node-gyp/electron-builder und verarbeitet hier die festgelegten Buildmuster, keine Eingaben der laufenden UserApps. Die ausgelieferte Anwendung enthält diese Buildwerkzeuge nicht.

`project/tools/audit-dependencies.mjs` führt beide npm-Audits aus: Der Produktionsbaum muss vollständig frei von bekannten Funden sein. Im vollständigen Baum sind nur diese eine Advisory und ihre abgeleiteten Meldungen mit exakt den geprüften Paketversionen und `dev: true` in der Lockdatei zulässig. Neue Advisories, andere Versionen, Laufzeitabhängigkeiten und unvollständige Auditergebnisse brechen ab. Gegenfälle sind automatisiert geprüft; die Paketprüfung lehnt eine versehentliche Auslieferung der betroffenen Buildpakete ab. Die Ausnahme bei Verfügbarkeit einer Korrektur erneut bewerten und entfernen; keine pauschale Abschaltung von npm audit und kein erzwungenes Tool-Downgrade.

## Abhängigkeiten

Die Lockdatei pinnt die überprüften Pakete. Das Override `minimatch@>=7 <11.0.10` verwendet die korrigierte Version 11.0.10 (Advisories [GHSA-g3hv-75wg-m249](https://github.com/isaacs/minimatch/security/advisories/GHSA-g3hv-75wg-m249), [GHSA-cf2h-pxjq-68xw](https://github.com/advisories/GHSA-cf2h-pxjq-68xw) und [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4)). Die tatsächlich verwendeten Schnittstellen werden durch die Windows-Paketierung geprüft; nicht betroffene ältere Hauptversionen werden nicht pauschal ersetzt. Der [proxy-addr-Befund](https://github.com/jshttp/proxy-addr/security/advisories/GHSA-jqcg-44mw-7w3h) wird kompatibel behoben. Kein ungeprüftes `npm audit fix --force` verwenden.

## Server und Datenpfade

```powershell
$env:EMULATOR_RUNTIME_DATA_ROOT = "$PWD\build\emulator\emulator-data"
node project/emulator/project/Emulator/server.js 'C:\Testprojekt\dist'
```

App- und Emulatorpfade werden unabhängig vom Arbeitsverzeichnis aufgelöst. Eine explizite `persistenceRoot`-Option hat Vorrang vor `EMULATOR_RUNTIME_DATA_ROOT`; anschließend wird der historische Adaptername `KNUDDELS_EMULATOR_DATA_DIR` unterstützt. Der Desktop setzt seinen Datenpfad selbst unter `%LOCALAPPDATA%\KnuddelsEmulator`. Bestehende persönliche Profile werden nicht automatisch verschoben.

Die Ordnerbeobachtung des Desktop-Emulators lädt lokale Entwickleränderungen, auch bei gleicher App-Version. Das ist von der produktiven Update-Sperre innerhalb der UserApps getrennt: deren `appVersion`-/Build-Vertrag wird nicht geändert oder umgangen.

## Lokale Ordnung und Wiederherstellung

Testkonten, Daten, Berichte und Electron-Profile werden ausschließlich in eigenen temporären Bereichen erzeugt. Auch die Rollen-/Alters- und MIME-Tests verwenden getrennte Datenpfade. Nach Abschluss werden eigene Testdateien über `runtime/removePath.js` direkt gelöscht; ein Papierkorb ist nicht erforderlich. Vorher werden der aufgelöste absolute Pfad, die Grenze des freigegebenen Arbeitsbereichs und Verknüpfungen geprüft; Verknüpfungen werden nie verfolgt.

`build/emulator/desktop-package` ist kein dauerhaftes Archiv. Vor einem neuen Build wird die eigene alte Paketierung direkt gelöscht. Aktuelle Nutzerinstaller, persönliche Profile, Konfiguration und offene fremde Arbeit bleiben erhalten. Die Deinstallation entfernt das Programm, aber keine persönlichen Testdaten. Vor bewusster Datenbereinigung Emulator beenden und benötigte Daten nach dem eigenen Aufbewahrungsvertrag sichern.
