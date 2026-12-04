<p align="center"><img src="../Emulator/assets/emulator-icon.png" width="160" alt="K-UserAppEmulator Logo"></p>

# K-UserAppEmulator – Laufzeit

Diese Quelle wird im Knuddels-Monorepo unter `project/emulator/Emulator` gepflegt. Die UserApps des Repositories nutzen sie direkt über den relativen Pfad, ohne Submodul und ohne Kopie. Das Windows-Programm heißt K-UserAppEmulator, Version 1.0.

## UserApp lokal starten

Node.js 24 verwenden. Eine App kann per Registry-Alias (`hall-of-games`, `michasecke`, `onlymen`) oder über den Pfad ihres `dist`-Ordners gestartet werden. Laufzeitdaten ausdrücklich getrennt ablegen, etwa unter `build/emulator/` des Repository-Stamms:

```powershell
npm ci --ignore-scripts --prefix project/emulator/Emulator
$env:EMULATOR_RUNTIME_DATA_ROOT = "$PWD\build\emulator\emulator-data"
node project/emulator/Emulator/server.js hall-of-games
node project/emulator/Emulator/server.js 'C:\Testprojekt\dist'
```

Von einer App-Bereichswurzel `project/<app>/` aus lautet der Einstieg `../emulator/Emulator/server.js`. `PORT`, `EMULATOR_HOST` und `EMULATOR_NO_BROWSER=1` steuern Adresse und Browserstart; der Server öffnet keinen externen Browser. Die Desktop-Anwendung besitzt ein eigenes Fenster. Bestehende Benutzerprofile werden nicht durch Testdaten ersetzt.

`npm test` im Paketordner führt die eigene Testsuite des Emulators aus; die Apps führen in ihrer CI nur ihre eigenen Tests gegen diese Laufzeit aus.

## Windows-Installer

Die feste Installation baut das WiX-Projekt `project/emulator/installer/K-UserAppEmulator.Installer.wixproj` mit `dotnet build -c Release -p:Version=<Version>`; es packt vorher mit `npm run build --prefix project/emulator/Emulator` das Programmverzeichnis nach `build/emulator/desktop-package/win-unpacked` im Repository-Stamm. Das einzige Nutzerartefakt ist die unsignierte `K-UserAppEmulator-<Version>.msi`; sie installiert für alle Benutzer nach `C:\Program Files\Solvex\K-UserAppEmulator`. Freigegebene Installer sind Release-Assets zum Tag `emulator/v<Version>`.

## Referenzen

- [Unterstützte Plattformverträge und Grenzen](KOMPATIBILITAET.md)
- [Rendering, Fähigkeiten und Fallbacks](FAEHIGKEITEN.md)
- [Entwicklung und Prüfung](ENTWICKLUNG.md)

Die Laufzeitquelle enthält weder Benutzerprofile noch Abhängigkeiten oder fertige Windows-Produkte. Die offiziellen Knuddels-API-Referenzen liegen einmal im Repository unter `project/extern/UserApps` und `project/extern/UserApps.wiki`. Verantwortlich: PolaroidK; eigene Projektlizenz noch nicht festgelegt.
