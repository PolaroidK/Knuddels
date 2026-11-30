# Echte App-Vorschau erneuern

Der Bereichsüberblick (UEBERBLICK.md) zeigt die tatsächlich laufende Hall-of-Games-App in der gemeinsamen Emulator-Laufzeit des Repositories. Das Bild wird als `project/docs/screenshots/hall-of-games-emulator.jpg` versioniert. Es enthält ausschließlich den künstlichen Nutzer **BeispielGast** und den lokalen AppBot. Die Aufnahme ist keine echte Knuddels- oder Geräteabnahme.

## Isolierte Umgebung starten

Node.js 24 verwenden und die Emulator-Laufzeit wie in [BUILD.md](BUILD.md) installieren. Zuerst den vollständigen `dist/`-Stand mit ausdrücklich gewählten Empfängerwerten bauen und prüfen. Für eine reine Vorschau sind die synthetischen Beispielwerte aus der Build-Anleitung ausreichend; solche Dateien nicht produktiv hochladen. Bestehende Empfängerkonfiguration nicht ersetzen.

Anschließend im Repository-Stamm eine eigene PowerShell-Sitzung öffnen und ausführen:

```powershell
$env:EMULATOR_SKIP_LOCAL_DELIVERY = '1'
$env:EMULATOR_NO_BROWSER = '1'
$env:EMULATOR_HOST = '127.0.0.1'
$env:PORT = '17101'
$env:EMULATOR_APP_PROFILE = 'hog-standard7-preview'
$env:EMULATOR_RUNTIME_DATA_ROOT = Join-Path (Get-Location) 'build/hall-of-games/preview-data'
$env:EMULATOR_REPORTS_DIR = Join-Path (Get-Location) 'build/hall-of-games/preview-reports'
$env:LOCALAPPDATA = Join-Path (Get-Location) 'build/hall-of-games/preview-profile'
node project/emulator/project/Emulator/server.js (Join-Path (Get-Location) 'build/hall-of-games/dist')
```

Die Umgebungswerte gelten nur für diese Sitzung. Auch die Registrierung zusätzlicher Emulator-Apps liegt dadurch im isolierten Prüfbereich. Vorhandene Browser-, Emulator- und Betreiberprofile bleiben unberührt. Falls der Port belegt ist, die vom Server tatsächlich ausgegebene Loopback-Adresse verwenden. Der Server öffnet keinen Systembrowser.

## Im integrierten Browser aufnehmen

1. Die ausgegebene Adresse ausschließlich im integrierten Browser des verwendeten Werkzeugs öffnen; keinen Systembrowser starten. Für die wiederholbare Desktopaufnahme den Viewport auf **1280 × 800** setzen.
2. **BeispielGast** als Nick eintragen, **Desktop / Web** wählen und beide Rollen **Channelmoderator** und **AppManager / AppDeveloper** deaktiviert lassen. Den Channel betreten.
3. Im echten HOG-Spielekopf **Alle Spiele** öffnen und **Katalog vergrößern** wählen. Warten, bis Spielmotive geladen sind und **Fähigkeiten: OK** erscheint.
4. Den vollständigen Browser-Viewport als JPEG nach `project/docs/screenshots/hall-of-games-emulator.jpg` aufnehmen. Die integrierte Browseraufnahme liefert JPEG-Bytes; keine andere Dateiendung vortäuschen und keine Spieloberfläche nachzeichnen. Danach Beschriftungen, Motive und den ausschließlich synthetischen Nutzerbestand prüfen.
5. Bei weitergehender Abnahme die benötigten realen Spielaktionen ausführen. Eine Katalogaufnahme allein belegt keine Spielbarkeit aller Spiele. Die aktuelle Strukturübernahme prüft zusätzlich eine Computerpartie Knuddelkästchen und einen erreichbaren Abschluss.
6. Den temporären Viewport zurücksetzen, den Testtab schließen und den Server mit **Strg+C** beenden. Erst danach die selbst erzeugten Prüfprofile und Aufnahmen unter `build/hall-of-games/` in den Betriebssystem-Papierkorb verschieben. Ältere produktive oder fremde Profile nicht bereinigen.

Der Aufnahmeweg enthält keine privaten Zugangsdaten, produktiven Nachrichten, FTP-Uploads oder externen KI-/Übersetzungsaufrufe. Neue Screenshots ersetzen alte Ansichten erst nach erfolgreicher Aufnahme; ersetzte Bilder werden nach der Bereinigungsregel in den Papierkorb verschoben.

## Beobachtete Emulatorgrenze

Bei 1280 × 800 lag im separaten Knuddelkästchen-Popup die Aufgabe-Schaltfläche außerhalb des sichtbaren Mausbereichs. Sie war per Tastatur mit **Enter** erreichbar; Bestätigung, genau eine Ergebnisszene und Rückkehr zur Lobby funktionierten. Die Ergebnisansicht wurde zusätzlich bei 1440 × 900 geprüft. Dieser Befund betrifft die beobachtete Emulatoransicht und belegt keinen Fehler oder Erfolg auf echten Knuddels-Geräten. Die Standardübernahme verändert weder das Spiel noch den extern gepflegten Emulator, um diesen älteren Darstellungsfall zu kaschieren.
