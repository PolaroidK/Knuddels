<p align="center"><img src="Emulator/assets/emulator-icon.png" width="190" alt="K-UserAppEmulator Logo"></p>

# K-UserAppEmulator

<p align="center">
  <img src="https://img.shields.io/badge/Platform-Windows%2011-0078D6?logo=windows&logoColor=white" alt="Windows 11">
  <img src="https://img.shields.io/badge/Desktop-Electron-47848F?logo=electron&logoColor=white" alt="Electron">
  <img src="https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black" alt="JavaScript">
</p>

[![K-UserAppEmulator prüfen](https://github.com/PolaroidK/Knuddels/actions/workflows/emulator-check.yml/badge.svg?branch=main)](https://github.com/PolaroidK/Knuddels/actions/workflows/emulator-check.yml)

K-UserAppEmulator führt Knuddels-UserApps lokal auf einem Windows-PC aus. Du kannst Testnutzer in einen Channel schicken, App-Ansichten öffnen und Nachrichten, Berechtigungen sowie Client-/Server-Ereignisse prüfen. Der Emulator ist der Bereich `emulator` des gemeinsamen Repositories [Knuddels](../../README.md); Hall of Games, Michasecke, OnlyMen und MischWerk liegen als Nachbarbereiche daneben und nutzen ihn direkt.

## Vorschau

Der Emulator zeigt einen lokalen Beispielchannel mit einer UserApp und ausschließlich synthetischen Testdaten.

<p align="center"><img src="docs/screenshots/k-userapp-emulator-beispielchannel.png" width="820" alt="K-UserAppEmulator mit Beispielchannel, synthetischem Testnutzer und bestätigtem Client-/Server-Ereignis"></p>

Die [Vorschauanleitung](docs/VORSCHAU.md) beschreibt die unsichtbare, wiederholbare Aufnahme mit getrenntem Testprofil.

## Funktionen

- Mehrere lokale Apps registrieren und zwischen ihnen wechseln; die vier UserApps des Monorepos sind vorregistriert.
- Synthetische Nutzer, Rollen, Altersverifizierung und verschiedene Knuddels-Clienttypen testen.
- Headerbar, Popups, Overlays und die Kommunikation zwischen App-Backend und HTML-Ansichten prüfen.
- Persistenz, mehrere Instanzen, Testguthaben, Käufe, Quests und Ranglisten ausprobieren.
- Browserfähigkeiten einschließlich WebGL und WebAssembly prüfen und Fallback-Profile wählen.
- App-Builds automatisch laden, auch nach Austausch des vollständigen `dist`-Ordners.

## Voraussetzungen und Installation

Geprüfte Plattform: **Windows 11, x64**. Die Laufzeit ist im Installer enthalten; für das installierte Programm brauchst du keine eigene Node.js-Installation. Deine UserApp muss als vollständiger lokaler App-Ordner mit `main.js` vorliegen.

1. [`K-UserAppEmulator-1.2.msi`](https://github.com/PolaroidK/Knuddels/releases/download/emulator/v1.2/K-UserAppEmulator-1.2.msi) ausführen. Der Installer ist nicht signiert; Windows kann deshalb vor dem Start warnen.
2. Die Installation bestätigen. Sie gilt für alle Benutzer des PCs und liegt fest unter `C:\Program Files\Solvex\K-UserAppEmulator`; Windows fragt dafür nach Administratorrechten.
3. **K-UserAppEmulator** über das Startmenü oder die Desktopverknüpfung öffnen.

Eine frühere Installation aus dem Setup bis Version 1.1 (`K-UserAppEmulator-Setup-<Version>.exe`) entfernt der Installer dabei still, sodass unter **Installierte Apps** genau ein Eintrag bleibt; Registrierungen, Einstellungen und App-Daten bleiben erhalten. Neuere Versionen installierst du einfach über die vorhandene.

Freigegebene Installer liegen als Release-Assets zum Tag `emulator/v<Version>` in der [Releaseübersicht](https://github.com/PolaroidK/Knuddels/releases). Das Repository ist privat; die Downloads benötigen entsprechende Zugriffsrechte. Brieftaube legt veröffentlichte Installer zusätzlich unter `<Dokumente>\Releases\Windows\K-UserAppEmulator` ab.

## Erste Schritte

1. Beim ersten Start den `dist`-Ordner deiner UserApp auswählen.
2. Nickname und Clienttyp wählen; Rollen und Altersverifizierung passend zum Test setzen.
3. **Channel betreten** wählen und den Einstieg der App prüfen.
4. Nachrichten oder App-Befehle senden und die geöffneten App-Ansichten bedienen.
5. Über **Kompatibilität & Tests** weitere Szenarien öffnen. **Fähigkeiten prüfen** untersucht die tatsächlichen Browserfunktionen.

Weitere Apps fügst du über **Emulator → App registrieren…** hinzu. Beim Entfernen einer Registrierung bleiben die Projektdateien erhalten. Ein App-Build wird bei aktivierter automatischer Aktualisierung mit einer neuen lokalen Sitzung geladen.

## Konfiguration und Daten

Das Menü **Emulator** enthält die App-Auswahl, automatisches Laden und den bewussten Wechsel auf Software-Rendering. Der Clienttyp beim Channel-Beitritt simuliert den Knuddels-Client; er ändert nicht das Betriebssystem des PCs.

Registrierungen, Fensterzustand und getrennte App-Daten liegen unter `%LOCALAPPDATA%\de.solvex.userappemulator`; der bisherige Ordner `%LOCALAPPDATA%\KnuddelsEmulator` wird beim ersten Start übernommen und danach entfernt. Die Windows-Deinstallation entfernt das Programm; persönliche Testdaten werden nicht automatisch gelöscht.

Der Emulator veröffentlicht keine App auf Knuddels und lädt nichts per FTP hoch. Lokale Prüfungen ergänzen den Test auf der echten Plattform. Unterschiede und Grenzen beschreibt die [Kompatibilitätsreferenz](docs/KOMPATIBILITAET.md).

## Entwicklung

Die UserApps nutzen die Laufzeit ohne Submodul und ohne Kopie direkt aus diesem Bereich: `project/emulator/Emulator/server.js`. Die eingebaute Registry `Emulator/emulator.apps.json` kennt `hall-of-games`, `michasecke` und `onlymen` mit ihren gebauten Kandidaten unter `build/<bereich>/dist` sowie `mischwerk` mit seinem App-Arbeitsbestand. Baue die jeweilige App vor dem Start. Vom Repository-Stamm aus:

```powershell
npm ci --ignore-scripts --prefix project/emulator/Emulator
$env:EMULATOR_RUNTIME_DATA_ROOT = "$PWD\build\emulator\emulator-data"
node project/emulator/Emulator/server.js hall-of-games
```

Die [Laufzeitanleitung](docs/LAUFZEIT.md) beschreibt Start, Datenpfade und Grenzen des Servers.

Für die Entwicklung auf Windows x64 mit Node.js 24 vom Repository-Stamm aus:

```powershell
git clone https://github.com/PolaroidK/Knuddels.git
cd Knuddels
git submodule update --init -- project/extern
npm ci --prefix project/emulator/Emulator
node project/emulator/Emulator/node_modules/electron/install.js
npm test --prefix project/emulator/Emulator
npm run app --prefix project/emulator/Emulator
npm run build --prefix project/emulator/Emulator
```

Das Arbeitsverzeichnis für Paketbefehle ist `project/emulator/Emulator`. `npm run build` packt das Programmverzeichnis nach `build/emulator/desktop-package/win-unpacked`; den unsignierten MSI-Installer baut `dotnet build project/emulator/installer/K-UserAppEmulator.Installer.wixproj -c Release -p:Version=<Version>`, ohne private Schlüssel oder persönliche Ablagepfade zu benötigen. Die [Entwicklungsanleitung](docs/ENTWICKLUNG.md) beschreibt Prüfungen, Datenpfade, Installer-Abnahme und Veröffentlichung.

## Hilfe und Mitwirken

Beiträge mit einem nachvollziehbaren Fehlerfall oder Test abstimmen.

Die [Bedienungsanleitung](docs/BEDIENUNG.md) erklärt Registrierung, Clientprofile und Datenablage. Die [Fähigkeitenreferenz](docs/FAEHIGKEITEN.md) behandelt WebGL, Rendering und Fallbacks. Für Fehler und Vorschläge gibt es den [Issue-Tracker](https://github.com/PolaroidK/Knuddels/issues); bitte ein synthetisches Beispiel und die betroffene Version nennen.

## Lizenz und Verantwortliche

Verantwortlich: **PolaroidK**. Eine eigene Projektlizenz ist noch nicht festgelegt. Die [Drittanbieterhinweise](THIRD_PARTY_NOTICES.md) erläutern die enthaltenen Komponenten. K-UserAppEmulator ist ein unabhängiges Werkzeug und keine offizielle Knuddels-Anwendung.
