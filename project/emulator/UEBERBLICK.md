<p align="center"><img src="project/Emulator/assets/emulator-icon.png" width="190" alt="K-UserAppEmulator Logo"></p>

# K-UserAppEmulator
![Windows 11](https://img.shields.io/badge/Platform-Windows%2011-0078D6?logo=windows&logoColor=white) ![Electron](https://img.shields.io/badge/Desktop-Electron-47848F?logo=electron&logoColor=white) ![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black) [![K-UserAppEmulator CI](https://github.com/PolaroidK/Knuddels/actions/workflows/emulator-ci.yml/badge.svg)](https://github.com/PolaroidK/Knuddels/actions/workflows/emulator-ci.yml)

K-UserAppEmulator führt Knuddels-UserApps lokal auf einem Windows-PC aus. Du kannst Testnutzer in einen Channel schicken, App-Ansichten öffnen und Nachrichten, Berechtigungen sowie Client-/Server-Ereignisse prüfen. Verwendet wird der gebaute App-Ordner einer UserApp, meist `dist`. Der Emulator ist ein eigener Bereich des Knuddels-Monorepos (`project/emulator`); die UserApps Hall of Games, Michasecke und OnlyMen liegen als Nachbarbereiche daneben und nutzen ihn direkt über den relativen Pfad.

Dieser Bereich gehört zum gemeinsamen Repository [Knuddels](../../README.md).

## Vorschau

Der Emulator zeigt einen lokalen Beispielchannel mit einer UserApp und ausschließlich synthetischen Testdaten.

![K-UserAppEmulator mit Beispielchannel, synthetischem Testnutzer und bestätigtem Client-/Server-Ereignis](project/docs/screenshots/k-userapp-emulator-beispielchannel.png)

Die [Vorschauanleitung](project/docs/VORSCHAU.md) beschreibt die unsichtbare, wiederholbare Aufnahme mit getrenntem Testprofil.

## Funktionen

- Mehrere lokale Apps registrieren und zwischen ihnen wechseln; die drei UserApps des Monorepos sind vorregistriert.
- Synthetische Nutzer, Rollen, Altersverifizierung und verschiedene Knuddels-Clienttypen testen.
- Headerbar, Popups, Overlays und die Kommunikation zwischen App-Backend und HTML-Ansichten prüfen.
- Persistenz, mehrere Instanzen, Testguthaben, Käufe, Quests und Ranglisten ausprobieren.
- Browserfähigkeiten einschließlich WebGL und WebAssembly prüfen und Fallback-Profile wählen.
- App-Builds automatisch laden, auch nach Austausch des vollständigen `dist`-Ordners.

## Voraussetzungen und Installation

Geprüfte Plattform: **Windows 11, x64**. Die Laufzeit ist im Setup enthalten; für das installierte Programm brauchst du keine eigene Node.js-Installation. Deine UserApp muss als vollständiger lokaler App-Ordner mit `main.js` vorliegen.

1. [`K-UserAppEmulator-Setup-1.0.exe`](https://github.com/PolaroidK/Knuddels/releases/download/emulator/v1.0/K-UserAppEmulator-Setup-1.0.exe) ausführen.
2. Die feste Installation abschließen. Voreingestellt ist `%LOCALAPPDATA%\Programs\K-UserAppEmulator`.
3. **K-UserAppEmulator** über das Startmenü öffnen.

Freigegebene Setup-Dateien liegen als Release-Assets zum Tag `emulator/v<Version>` in der [Releaseübersicht](https://github.com/PolaroidK/Knuddels/releases). Das Repository ist bis zum Abschluss der ersten CI-Läufe öffentlich und wird danach privat gestellt; die Downloads benötigen anschließend entsprechende Zugriffsrechte. Persönlich ausgelieferte Installer liegen zusätzlich unter `<Dokumente>\Releases\Windows\K-UserAppEmulator`.

## Erste Schritte

1. Beim ersten Start den `dist`-Ordner deiner UserApp auswählen.
2. Nickname und Clienttyp wählen; Rollen und Altersverifizierung passend zum Test setzen.
3. **Channel betreten** wählen und den Einstieg der App prüfen.
4. Nachrichten oder App-Befehle senden und die geöffneten App-Ansichten bedienen.
5. Über **Kompatibilität & Tests** weitere Szenarien öffnen. **Fähigkeiten prüfen** untersucht die tatsächlichen Browserfunktionen.

Weitere Apps fügst du über **Emulator → App registrieren…** hinzu. Beim Entfernen einer Registrierung bleiben die Projektdateien erhalten. Ein App-Build wird bei aktivierter automatischer Aktualisierung mit einer neuen lokalen Sitzung geladen.

## Konfiguration und Daten

Das Menü **Emulator** enthält die App-Auswahl, automatisches Laden und den bewussten Wechsel auf Software-Rendering. Der Clienttyp beim Channel-Beitritt simuliert den Knuddels-Client; er ändert nicht das Betriebssystem des PCs.

Registrierungen, Fensterzustand und getrennte App-Daten liegen unter `%LOCALAPPDATA%\KnuddelsEmulator`. Die Windows-Deinstallation entfernt das Programm; persönliche Testdaten werden nicht automatisch gelöscht.

Der Emulator veröffentlicht keine App auf Knuddels und lädt nichts per FTP hoch. Lokale Prüfungen ergänzen den Test auf der echten Plattform. Unterschiede und Grenzen beschreibt die [Kompatibilitätsreferenz](project/Emulator/COMPATIBILITY.md).

## Entwicklung

Die UserApps nutzen die Laufzeit ohne Submodul und ohne Kopie direkt aus diesem Bereich: `project/emulator/project/Emulator/server.js`, von einer App-Bereichswurzel `project/<app>/` aus also `../emulator/project/Emulator/server.js`. Die eingebaute Registry `project/Emulator/emulator.apps.json` kennt `hall-of-games`, `michasecke` und `onlymen` mit ihren gebauten Kandidaten unter `build/<bereich>/dist`. Baue die jeweilige App vor dem Start. Vom Repository-Stamm aus:

```powershell
npm ci --ignore-scripts --prefix project/emulator/project/Emulator
$env:EMULATOR_RUNTIME_DATA_ROOT = "$PWD\build\emulator\emulator-data"
node project/emulator/project/Emulator/server.js hall-of-games
```

Die [Laufzeitanleitung](project/Emulator/LAUFZEIT.md) beschreibt Start, Datenpfade und Grenzen des Servers.

Für die Entwicklung auf Windows x64 mit Node.js 24 vom Repository-Stamm aus:

```powershell
git clone https://github.com/PolaroidK/Knuddels.git
cd Knuddels
git submodule update --init -- project/api
npm ci --prefix project/emulator/project/Emulator
node project/emulator/project/Emulator/node_modules/electron/install.js
npm test --prefix project/emulator/project/Emulator
npm run app --prefix project/emulator/project/Emulator
npm run build --prefix project/emulator/project/Emulator
```

Das Arbeitsverzeichnis für Paketbefehle ist `project/emulator/project/Emulator`. `npm run build` erzeugt den unsignierten Installer unter `build/emulator/desktop-package/`, ohne private Schlüssel oder persönliche Ablagepfade zu benötigen. Die [Entwicklungsanleitung](project/docs/ENTWICKLUNG.md) beschreibt Prüfungen, Datenpfade, Installer-Abnahme und Veröffentlichung.

## Hilfe und Mitwirken

Beiträge mit einem nachvollziehbaren Fehlerfall oder Test abstimmen.

Die [Bedienungsanleitung](project/docs/BEDIENUNG.md) erklärt Registrierung, Clientprofile und Datenablage. Die [Fähigkeitenreferenz](project/Emulator/CAPABILITIES.md) behandelt WebGL, Rendering und Fallbacks. Für Fehler und Vorschläge gibt es den [Issue-Tracker](https://github.com/PolaroidK/Knuddels/issues); bitte ein synthetisches Beispiel und die betroffene Version nennen.

## Lizenz und Verantwortliche

Verantwortlich: **BerlinAlexK93**. Eine eigene Projektlizenz ist noch nicht festgelegt. Die [Drittanbieterhinweise](THIRD_PARTY_NOTICES.md) erläutern die enthaltenen Komponenten. K-UserAppEmulator ist ein unabhängiges Werkzeug und keine offizielle Knuddels-Anwendung.
