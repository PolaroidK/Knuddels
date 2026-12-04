# Entwicklung und Prüfung

Das Windows-Programm heißt **K-UserAppEmulator**. Es ist der Bereich `project/emulator` des Knuddels-Monorepos `PolaroidK/Knuddels`. Die bestätigte Grundlage ist Electron. UserApps laufen als JavaScript in der vorhandenen Node-VM; die Desktop-Ansicht nutzt Chromium. Die Produktversion heißt 1.0, intern npm 1.0.0.

## Voraussetzungen

Benötigt werden Windows x64, Node.js 24 und npm. Außerdem wird Netzwerkzugriff auf die deklarierten Paketquellen benötigt.

## Einrichtung

Aus einem frischen Klon; alle weiteren Befehle laufen vom Repository-Stamm:

```powershell
git clone https://github.com/PolaroidK/Knuddels.git
cd Knuddels
git submodule update --init -- project/extern
npm ci --prefix project/emulator/Emulator
node project/emulator/Emulator/node_modules/electron/install.js
```

Für den Windows-Build wird Electron aus dem gepinnten npm-Paket verwendet; das Paket `electron` besitzt kein Postinstall mehr, deshalb lädt `node node_modules/electron/install.js` das Binary einmalig nach `npm ci` (für `app`, `build`, `test:desktop`, `capture:preview`; der reine Server und die App-Bereiche benötigen es nicht).

Der Klon enthält den vollständigen Quellstand, die Lockdatei, Markenressourcen, synthetische Fixtures und alle eigenen Werkzeuge. Der Emulator selbst benötigt keine Submodule; die API-Referenzen sind Nachschlagewerke. `npm ci` lädt die festgelegten npm-Abhängigkeiten, `install.js` das Electron-Binary; der MSI-Build bezieht das WiX-SDK (`WixToolset.Sdk/6.0.2`) über `dotnet` aus NuGet, lokal zu installierende Installer-Werkzeuge gibt es nicht. Keine Maintainer-Dateien oder privaten Profile in den Klon kopieren.

## Aufbau

Die Bereichswurzel ist `project/emulator/`; die Laufzeit liegt im Komponentenordner `Emulator/`. Das Arbeitsverzeichnis für Paketbefehle ist `project/emulator/Emulator`; alle folgenden Pfade sind relativ zur Bereichswurzel.

| Pfad | Inhalt |
| --- | --- |
| `UEBERBLICK.md`, `CHANGELOG.md`, `THIRD_PARTY_NOTICES.md` | Bereichsüberblick, Änderungen und Drittanbieterhinweise |
| `licenses` | Unveränderte Lizenztexte von Electron und allen produktiven npm-Paketen; erzeugt von `tools/update-licenses.mjs` |
| `Emulator/app` | Desktop-Start, Fenster, Registrierung und IPC |
| `Emulator/runtime` | UserApp-Laufzeit, Daten, Kompatibilität, Strukturprüfung und Buildstarter |
| `Emulator/www` | Emulatoroberfläche und Browser-API |
| `Emulator/assets` | Logo und Windows-ICO (auch Symbol des Installers und der Verknüpfungen) |
| `Emulator/test` | Laufzeit-, Netzwerk-, Projektlayout-, Buildvertrags- und Desktop-Tests |
| `Emulator/launcher` | `Run-Emulator.ps1` (Konsolenstart einer UserApp ohne Browser) |
| `installer` | WiX-Projekt `K-UserAppEmulator.Installer.wixproj` mit `Package.wxs` für die MSI |
| `Directory.Build.props` | Versionsstelle `<Version>`, Hersteller, Produktname und Auslieferungsname der MSI |
| `Emulator/emulator.apps.json` | Eingebaute Registry der UserApps des Monorepos und ihrer jeweiligen Apppfade |
| `tools` | Abhängigkeitsprüfung und Release-Veröffentlichung |
| `docs` | Fachanleitungen und die versionierte Vorschau |

Temporäre Paketierungs- und Prüfausgaben liegen ausschließlich unter `build/emulator/` im Repository-Stamm; die Skripte bilden diesen Pfad relativ zu ihrer eigenen Lage. Abhängigkeiten (`node_modules`), lokale Laufzeitdaten (`Emulator/data`) und Berichte (`Emulator/reports`) sind werkzeugeigene, ignorierte Ausgabeorte und werden nicht versioniert. Der Bereich besitzt keinen `dist/`-Ordner; Installer sind Release-Assets. Die Workflows des Bereichs liegen im Repository-Stamm unter `.github/workflows/emulator-*.yml`.

Die offiziellen Knuddels-API-Referenzen liegen genau einmal im Repository als Submodule `project/extern/UserApps` und `project/extern/UserApps.wiki` (`git submodule update --init -- project/extern`); von der Bereichswurzel aus `../extern/UserApps`.

## Bauen

```powershell
npm run app --prefix project/emulator/Emulator
npm run build --prefix project/emulator/Emulator
dotnet build project/emulator/installer/K-UserAppEmulator.Installer.wixproj -c Release -p:Version=1.2 -o build/emulator/installer
```

Der Buildstarter (`runtime/buildDesktop.js`, `npm run build`) paketiert ausschließlich aus `project/emulator/Emulator` und packt mit electron-builder nur das Programmverzeichnis (Ziel `dir`) nach `build/emulator/desktop-package/win-unpacked` im Repository-Stamm; `runtime/setWindowsIcon.js` setzt dabei Symbol und Dateieigenschaften der EXE. Den Installer baut allein das WiX-Projekt `installer/K-UserAppEmulator.Installer.wixproj` (`WixToolset.Sdk/6.0.2` aus NuGet): `dotnet build -c Release -p:Version=<Version>` führt im Target `BuildApplication` `npm ci`, `install.js` und den Buildstarter aus und verpackt das Programmverzeichnis zur unsignierten `K-UserAppEmulator-<Version>.msi`. Zwischenausgaben von `dotnet` liegen unter `build/emulator/bin` und `build/emulator/obj`. Der Build legt nichts unter `<Dokumente>\Releases` ab; die Ablage des veröffentlichten Installers übernimmt ausschließlich Brieftaube aus dem GitHub-Release. Portable Ausgabe und Beilagen gibt es nicht.

Die MSI installiert für alle Benutzer (Scope `perMachine`, Hersteller Solvex, `MajorUpgrade`, fester UpgradeCode `5BE753FE-7AE1-4C63-BF66-74093B216F2F`) nach `C:\Program Files\Solvex\K-UserAppEmulator` und legt Startmenü- und Desktopverknüpfung mit dem Programmsymbol und der AppUserModelID `de.solvex.userappemulator` an. Programmdaten unter `%LOCALAPPDATA%\de.solvex.userappemulator` gehören nicht zur Installation und bleiben bei Update und Deinstallation erhalten.

### Übergang vom früheren Setup

Bis Version 1.1 lieferte electron-builder ein NSIS-Setup (`K-UserAppEmulator-Setup-<Version>.exe`), voreingestellt nur für das eigene Konto unter `%LOCALAPPDATA%\Programs\K-UserAppEmulator`, wahlweise für alle Benutzer. Sein Uninstall-Eintrag steht unter der festen GUID `cbd4eef0-b369-5c3b-ae37-6ac22f50c2ad`, dem aus der früheren App-ID `de.knuddels.userapp-emulator` abgeleiteten Wert. `installer/Package.wxs` liest diesen Eintrag nur (HKCU sowie HKLM in 64- und 32-Bit-Ansicht) und ruft vor dem Kopieren der neuen Dateien dessen `QuietUninstallString` auf (`RemoveOldUserSetup` im Benutzerkontext, `RemoveOldSetup` mit Systemrechten); gewartet wird, bis der Eintrag verschwunden ist. Danach bleibt unter „Installierte Apps“ genau ein Eintrag. Das frühere Setup wurde ohne `deleteAppDataOnUninstall` gebaut; Registrierungen, Einstellungen und App-Daten bleiben deshalb erhalten, und die Übernahme aus `%LOCALAPPDATA%\KnuddelsEmulator` (`runtime/desktopDataLocation.js`) ist davon unabhängig. `test/build-contract.test.js` hält UpgradeCode, Alt-GUID, Installationsort und Verknüpfungen fest.

### Lokaler Release-Build

```powershell
npm run verify:release --prefix project/emulator/Emulator
pwsh project/tools/windows-release/Test-WindowsInstaller.ps1 -Bereich emulator
```

`verify:release` packt das Programmverzeichnis und führt Paket- und Desktopprüfung ausdrücklich mit der gerade gebauten EXE aus. Ein Fehler in einem Teilschritt beendet den Aufruf mit Fehlerstatus. Die Installer-Abnahme `Test-WindowsInstaller.ps1 -Bereich emulator` (Baustein windows-release) baut die MSI für `0.0.1` und die aktuelle Version nach `build/emulator/installer-abnahme/<Version>/`; Installation, Update mit genau einem Uninstall-Eintrag und Deinstallation prüft sie nur auf einem isolierten GitHub-Runner. Lokal endet sie nach dem Bau mit diesem Hinweis. Den Inhalt einer gebauten MSI zeigt eine administrative Entpackung ohne Installation, etwa `msiexec /a <msi> /qn TARGETDIR=<Ordner unter build\emulator>`.

Der lokale Build verwendet keine private Signierung. MSI und EXE sind unsigniert; Windows kann deshalb einen Herausgeber-/SmartScreen-Hinweis anzeigen. Es gibt keinen bestätigten privaten Signiervertrag und keinen behaupteten signierten Updatepfad. Ein lokaler Build allein ist keine Veröffentlichung.

## Prüfen

```powershell
node --test project/emulator/tools/audit-dependencies.test.mjs
node project/emulator/tools/audit-dependencies.mjs
npm run check:structure --prefix project/emulator/Emulator
npm run test:build --prefix project/emulator/Emulator
npm test --prefix project/emulator/Emulator
node project/emulator/Emulator/test/packaged-release.test.js
npm run test:desktop --prefix project/emulator/Emulator
npm run verify:release --prefix project/emulator/Emulator
pwsh project/tools/windows-release/Test-WindowsInstaller.ps1 -Bereich emulator
```

`check:structure` prüft die Bereichswurzel: `UEBERBLICK.md` mit versionierten Linkzielen, keine `README*`-, `AGENTS*`-, Regel- oder `.github`-Dateien im Bereich, erlaubte Einträge der Bereichswurzel, Pflichtdateien, keine versionierten Ausgaben, die Ausgabeorte unter `build/emulator/`, die App-Registry, genau ein WiX-Projekt und die Versionskonsistenz zwischen `Directory.Build.props` und `package.json`. Der Repository-Stamm wird zentral geprüft.

Die Desktopprüfung startet ein echtes, unsichtbares Electron-Fenster mit synthetischer App und isoliertem Profil. Sie prüft IPC, zwei Konten, Client-/Server-Ereignisse, Diagnosefenster, WebGL-2-Pixelausgabe, WebAssembly, ignorierte Datenschreibvorgänge sowie wiederholten vollständigen `dist`-Austausch und Backend-Neuladen. `EMULATOR_TEST_EXECUTABLE` richtet dieselbe Prüfung auf die gebaute oder installierte EXE.

Die OnlyMen-Fachregression läuft nur, wenn `EMULATOR_ONLYMEN_APP_DIR` auf eine bewusst gewählte isolierte Kopie des OnlyMen-Builds zeigt; sie wird dann der Testsuite vorangestellt.

## Vorschau

Den Aufnahmeweg beschreibt [VORSCHAU.md](VORSCHAU.md).

## Version und Release

Die `appId` lautet `de.solvex.userappemulator`. Ab Version 1.2 folgt auch der Programmdatenordner der Kennung: `%LOCALAPPDATA%\de.solvex.userappemulator` (`runtime/desktopDataLocation.js`); der bisherige Ordner `%LOCALAPPDATA%\KnuddelsEmulator` wird beim ersten Start übernommen – nur wenn der neue Ort fehlt oder leer ist, zuerst per atomarem Umbenennen, sonst über eine vollständige Kopie in einen Zwischenordner, und erst nach Erfolg entfernt (`test/desktop-data-migration.test.js`). Der Prozess setzt dieselbe AppUserModelID wie die Verknüpfungen; Hersteller (`author`, Publisher, CompanyName) ist Solvex. Nur die Verknüpfungen erhalten die neue App-ID; eine manuell angeheftete Taskleistenverknüpfung kann neu anzuheften sein. Produktname, Programm-EXE, ICO, Dateiversion, Installer und Verknüpfungen verwenden die Marke K-UserAppEmulator. Die Produktversion hat zwei Bestandteile, zum Beispiel `1.2`; maßgebliche Versionsstelle ist `<Version>` in `project/emulator/Directory.Build.props` (daneben `<Product>` und `<ReleaseAsset>K-UserAppEmulator-$(Version).msi</ReleaseAsset>`). `package.json` führt denselben Wert als `displayVersion` (Anzeige im Programm) und `build.buildVersion` (Windows-Dateieigenschaften der EXE); npm und electron-builder benötigen intern die normalisierte Paketversion `version` (`1.2.0`). `check:structure` und `test:build` halten alle Stellen gleich; bei einer neuen Version werden sie gemeinsam geändert.

Der Tag lautet `emulator/v<Produktversion>`, für die aktuelle Version `emulator/v1.2`; der Release-Titel ist `K-UserAppEmulator 1.2`. Der Release-Weg ist `.github/workflows/emulator-release.yml` und läuft ausschließlich, wenn er manuell per `workflow_dispatch` auf genau diesem Tag mit den Eingaben `tag` und `publish` gestartet wird; ein Tag-Push startet keinen Lauf. Er prüft Tag, Versionsstelle und Release-Notes (`project/tools/release_state.py`), führt den Prüfweg per `workflow_call` vollständig aus, baut die MSI aus dem Stand des Tags mit der Installer-Abnahme `Test-WindowsInstaller.ps1 -Bereich emulator`, prüft das verpackte Programmverzeichnis und veröffentlicht nur mit `publish` die geprüfte `K-UserAppEmulator-<Version>.msi` aus `build/emulator/installer-abnahme/<Version>/` mit `tools/Publish-GitHubRelease.ps1` über das kurzlebige `GITHUB_TOKEN` als einziges Asset des GitHub-Releases. Das Skript prüft, dass Version, Tag und Commit übereinstimmen, und dass kein Release zu diesem Tag existiert. Danach gleicht `project/tools/release_assets.py` (Baustein release-abgleich) die veröffentlichten Assets per GitHub-Digest mit genau dieser MSI ab. Es werden keine zusätzlichen Secrets benötigt. Der Download-Link lautet `https://github.com/PolaroidK/Knuddels/releases/download/emulator/v1.2/K-UserAppEmulator-1.2.msi`. Brieftaube legt den veröffentlichten Installer unter `<Dokumente>\Releases\Windows\K-UserAppEmulator\` ab.

Weitere Veröffentlichungen benötigen ihren jeweiligen Auftrag. Kein Live-FTP-Upload durch Build oder Tests; der Emulator veröffentlicht keine UserApp.

## CI

Der Workflow `.github/workflows/emulator-check.yml` prüft den Bereich bei Pushes auf allen Branches, Pull Requests, manuellem Start und per `workflow_call` aus dem Release-Weg unter Windows mit Node.js 24, sobald sich `project/emulator/**`, `project/extern/**`, `project/tools/windows-release/Test-WindowsInstaller.ps1` oder die eigene Workflow-Datei ändern. Er führt die Abhängigkeitsprüfung, die Strukturprüfung, Laufzeit- und Buildvertragstests, das Packen des Programmverzeichnisses nach `build/emulator/desktop-package`, die Paket- und Desktopprüfung mit der gebauten EXE sowie die Installer-Abnahme der MSI (Installation von `0.0.1`, Update auf die aktuelle Version, Deinstallation) aus und bestätigt unveränderte Quellen ohne neue Dateien im Bereich. Er benötigt ausschließlich Leserechte und keine Secrets und lädt keine Actions-Artefakte hoch; nur der Release-Weg reicht die geprüfte MSI für einen Tag als Artefakt an seinen Veröffentlichungsjob weiter. Eigene Formatierungs- oder Lint-Skripte sind nicht eingerichtet. Die Testsuite des Emulators läuft nur in diesem Workflow; die UserApp-Bereiche installieren die Laufzeit lediglich mit `npm ci --ignore-scripts --prefix project/emulator/Emulator` für ihre eigenen Tests.

## Sicherheitsprüfung

`tools/audit-dependencies.mjs` führt beide npm-Audits aus: Der ausgelieferte und der vollständige Abhängigkeitsbaum müssen frei von bekannten Funden sein. Ausnahmen gibt es keine; die frühere Freigabe für GHSA-fc5q-39xc-vjpf ist seit dem 2. Dezember 2026 entfallen, weil die Buildkette den Befund nicht mehr enthält. Unvollständige Auditergebnisse brechen ebenfalls ab. Die Paketprüfung lehnt zusätzlich eine versehentliche Auslieferung von Buildwerkzeugen wie electron-builder, node-gyp oder picomatch im Installer ab.

## Lizenztexte

`licenses/` und die Tabelle in `THIRD_PARTY_NOTICES.md` sind die einzige Quelle der mitgelieferten Fremdlizenztexte. Nach jeder Änderung an `Emulator/package-lock.json` oder der Electron-Version werden sie nach `npm ci` und `node node_modules/electron/install.js` mit `node project/emulator/tools/update-licenses.mjs` neu erzeugt. `Emulator/test/third-party-licenses.test.js` (Teil von `npm test`) vergleicht jeden Text mit der Paketquelle und verlangt jeden produktiven Eintrag des Sperrbaums; `Emulator/test/packaged-release.test.js` vergleicht die von electron-builder mitgelieferten `LICENSE.electron.txt` und `LICENSES.chromium.html` mit `licenses/`. Die MSI installiert die Texte der npm-Pakete aus `licenses/` nach `Lizenzen\`.

## Abhängigkeiten

Die Lockdatei pinnt die überprüften Pakete. Das Override `minimatch@>=7 <11.0.10` verwendet die korrigierte Version 11.0.10 (Advisories [GHSA-g3hv-75wg-m249](https://github.com/isaacs/minimatch/security/advisories/GHSA-g3hv-75wg-m249), [GHSA-cf2h-pxjq-68xw](https://github.com/advisories/GHSA-cf2h-pxjq-68xw) und [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4)). Die tatsächlich verwendeten Schnittstellen werden durch die Windows-Paketierung geprüft; nicht betroffene ältere Hauptversionen werden nicht pauschal ersetzt. Das Override `tar@<8.0.2` hebt tar auf 8.0.5, weil alle 7er-Versionen betroffen sind und electron-builder sowie node-gyp noch `^7` verlangen; Build und Installer sind damit geprüft. Der [proxy-addr-Befund](https://github.com/jshttp/proxy-addr/security/advisories/GHSA-jqcg-44mw-7w3h) wird kompatibel behoben. Kein ungeprüftes `npm audit fix --force` verwenden.

## Server und Datenpfade

```powershell
$env:EMULATOR_RUNTIME_DATA_ROOT = "$PWD\build\emulator\emulator-data"
node project/emulator/Emulator/server.js 'C:\Testprojekt\dist'
```

App- und Emulatorpfade werden unabhängig vom Arbeitsverzeichnis aufgelöst. Eine explizite `persistenceRoot`-Option hat Vorrang vor `EMULATOR_RUNTIME_DATA_ROOT`; anschließend wird der historische Adaptername `KNUDDELS_EMULATOR_DATA_DIR` unterstützt. Der Desktop setzt seinen Datenpfad selbst unter `%LOCALAPPDATA%\de.solvex.userappemulator`; der bisherige Ordner `%LOCALAPPDATA%\KnuddelsEmulator` wird einmalig übernommen (siehe Version und Release).

Die Ordnerbeobachtung des Desktop-Emulators lädt lokale Entwickleränderungen, auch bei gleicher App-Version. Das ist von der produktiven Update-Sperre innerhalb der UserApps getrennt: deren `appVersion`-/Build-Vertrag wird nicht geändert oder umgangen.

## Lokale Ordnung und Wiederherstellung

Testkonten, Daten, Berichte und Electron-Profile werden ausschließlich in eigenen temporären Bereichen erzeugt. Auch die Rollen-/Alters- und MIME-Tests verwenden getrennte Datenpfade. Nach Abschluss werden eigene Testdateien über `runtime/removePath.js` direkt gelöscht; ein Papierkorb ist nicht erforderlich. Vorher werden der aufgelöste absolute Pfad, die Grenze des freigegebenen Arbeitsbereichs und Verknüpfungen geprüft; Verknüpfungen werden nie verfolgt.

`build/emulator/desktop-package` und `build/emulator/installer-abnahme` sind keine dauerhaften Archive. Vor einem neuen Build wird die eigene alte Paketierung direkt gelöscht. Aktuelle Nutzerinstaller, persönliche Profile, Konfiguration und offene fremde Arbeit bleiben erhalten. Die Deinstallation entfernt das Programm, aber keine persönlichen Testdaten. Vor bewusster Datenbereinigung Emulator beenden und benötigte Daten nach dem eigenen Aufbewahrungsvertrag sichern.
