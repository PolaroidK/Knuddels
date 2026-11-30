# OnlyMen 1.0 / Build 1 – Starter-Stand

Vollständiger Starter-Stand mit App-Version **1.0**, technischer npm-Version **1.0.0** und eigener positiver **Buildnummer 1**. Öffentliche Folgeversionen bleiben zweistellig, beispielsweise 1.1; die Buildnummer wird ohne Zurücksetzen fortgeführt.

- Dokumentation, Agentenregeln, echte Vorschau und reproduzierbarer Aufnahmeweg nach Standard 7 angeglichen.
- Automatische Plattformupdates deaktiviert. Beide internen Updateeinstiege verlangen eine geänderte App-Version, eine höhere Buildnummer und das erwartete vollständige Dateiinventar vor dem Update-Neustart.
- Gezielte Versions-, Rechte-, Fehler- und Wiederholungsprüfungen sowie tatsächlicher lokaler AppRunner, Browser- und Emulatorprüfungen ergänzt.

Der vollständige FTP-Stand wird aus dem Quellstand unter `build/only-men/dist` erzeugt. Er enthält ausschließlich main.js, app.config, server/ und www/. Keine zusätzlichen Release-Assets und kein Live-FTP-Upload. Der Release „Knuddels-UserApp OnlyMen 1.0“ gehört zu diesem Tag.

Die Versionssperre steuert den Update-Neustart; der notwendige Plattform-Dateiabgleich erfolgt davor und ist keine atomare Dateirücknahme. Vollständige Uploads, erstmalige Betreiberinstallation und echte Plattformabnahme bleiben erforderlich. Details stehen in [Versionierung und Updates](UPDATES.md). Die fehlende iOS-Kennung und der bestehende unverschlüsselte optionale FTP-Watcher bleiben benannte Grenzen.
