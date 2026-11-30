# App-Version 1.0 / Build 1 und kontrollierte Updates

Der Auslieferungsstand führt App-Version **1.0**, eigene positive **Buildnummer 1**
und npm-Version **1.0.0**. Die erstmalige Installation auf Knuddels bleibt ein
getrennter Betreiberauftrag. Öffentliche Folgeversionen verwenden X.X, beispielsweise 1.1 oder
1.10. Die eigene Buildnummer wird bei freigegebenen neuen Auslieferungen
fortgeführt, nicht bei Wiederholungsbuilds und nicht zurückgesetzt.

## Konsistente Metadaten

`project/package.json` führt npm-Version und `buildNumber`. Der Build prüft die
Übereinstimmung mit `project/src/backend/app.config`, dessen Buildnummer-Kommentar
und `HOG.version`/`HOG.buildNumber` in `core/HogNamespace.js`. Eine eigene
Buildnummer ist kein zusätzlicher Knuddels-Konfigurationsschlüssel.
Plattform-Autoupdates sind ausdrücklich deaktiviert; es gibt keinen neuen Timer.

Die bestehende zentrale Berechnung der HOG- und Spiel-Cachekennungen bleibt
separat erhalten. Versionsfreigabe und Cachekennung sind unterschiedliche
Aufgaben. Ein Updateauftrag umfasst keine neue Spielmechanik oder Spielgestaltung.

## Gemeinsamer Updateweg

`/update` und die Verwaltungsaktion benutzen dieselbe `createAppUpdate`-Instanz
und bleiben AppManagern vorbehalten. Aktive Partien werden über die bestehende
Registry-/Drain-Schnittstelle geschützt. Während einer Prüfung, nach angenommener
Anforderung und bei Shutdown sind weitere Anforderungen gesperrt.

1. Rechte, bekannter unveränderter Prozessstand und aktive Partien prüfen.
2. `updateAppFiles()` gleicht den Dateikatalog ab. Danach nur erzeugte reine
   Metadatenskripte mit `KnuddelsServer.execute()` lesen, keine Fachmodule.
3. Gleiche `appVersion`: kein Neustart, auch bei geänderten Dateien oder höherem
   Build. Andere gültige Version benötigt höheren Build und vollständigen Dateiplan.
4. `HogReleaseMetadata.js` und alle Inventarteile müssen in Version/Buildnummer
   zusammenpassen. Die gruppierten Dateinamen werden mit `listFiles()` abgeglichen.
   Fehlende, vermischte, doppelte oder unzulässige Teile geben keine Freigabe.
   Jede reine Datendatei bleibt unter 9.500 Zeichen. Der temporäre globale
   Callback wird bei Erfolg und bei Fehlern wiederhergestellt.
5. Erst nach erfolgreicher Prüfung Clientcache erneuern und Update anfordern.
   Erst eine akzeptierte Anforderung darf die vorhandene Lobbyvorbereitung und
   Updateankündigung auslösen. Die Rückmeldung bestätigt die Anforderung und
   gegebenenfalls die gemeldete Wartezeit, keinen abgeschlossenen Neustart.

Fehler vor Annahme erlauben nach Korrektur einen erneuten Versuch. Eine bereits
angenommene Anforderung bleibt auch bei Fehlern in der anschließenden
Vorbereitung dedupliziert. Laufende HOG-Version und Buildnummer bleiben erhalten.

## Grenzen und erste Übernahme

`updateAppFiles()` ersetzt bereits den Dateikatalog, bevor die Versionsprobe
möglich ist. Die Sperre kontrolliert den anschließenden Neustart; sie lehnt nicht
atomar alle HTML-/Ressourcenänderungen ab. Nicht freigegebene Änderungen mit
gleicher Version daher nicht produktiv hochladen. Bei Fehl- oder Teiluploads den
vollständigen richtigen Stand wiederherstellen; keine automatische Rücknahme.

Das Inventar prüft Namen statt Inhaltshashes alter Dateien mit gleichem Namen
und bestätigt keinen atomaren FTP-Snapshot. Vollständigen freigegebenen `dist/`-
Stand verwenden. Externe administrative Knuddels-Neustarts liegen außerhalb der
appinternen Sperre. Bisher installierter alter Code kennt sie noch nicht; die
erste Übernahme und echte Plattformabnahme sind getrennte Betreiberaufträge.

## Build, Geheimnisse und Nachweise

Der bisherige sichere Build mit erhaltenem `dist/`-Verzeichnispfad und das interne
FTP-Manifest bleiben erhalten. Die vorhandenen Spiel-Auslieferungsdateien,
insbesondere Billard, werden durch diesen Versionsauftrag nicht geändert.
Der vorhandene Bug-Receiver im Auslieferungsstand bleibt bytegleich.

Build und `check:dist` benötigen nach dem vorhandenen Vertrag dieselbe ausdrücklich
gewählte Bugpostfach-Konfiguration. Die persönliche lokale Konfiguration kann
von einem vorhandenen Auslieferungsstand abweichen. Für diesen Versionsauftrag
wurden dessen bereits ausgelieferte Werte ausschließlich im Speicher als
Build-Eingabe übernommen; keine lokale Konfiguration oder GitHub-Secrets geändert
und keine Schlüsselrotation durchgeführt. Der generelle eigene Konfigurationsweg
bleibt in [development.md](development.md) und [BUILD.md](BUILD.md) dokumentiert.
Isolierte Buildtests verwenden ausschließlich synthetische Empfängerwerte.

Gezielte Tests prüfen Versionen, Builds, Dateien, Rechte, aktive Partien,
Parallelität, Shutdown und Wiederholungen. Ein AppRunner-Test lädt die tatsächliche
HOG-Komposition und alle echten Metadatenteile; native Updateaktionen und ein
Teilupload im Dateikatalog werden ausschließlich simuliert. Kein echter Upload,
kein Plattformupdate und keine neue visuelle Abnahme der Spiele.

## Offizielle API-Verträge

- [RootAppInstance: Updatewarteschlange und Dateikatalog](https://developer.knuddels.de/docs/classes/RootAppInstance.html)
- [KnuddelsServer: execute und nicht rekursives listFiles](https://developer.knuddels.de/docs/classes/KnuddelsServer.html)
- [App: Vorbereitung auf Shutdown](https://developer.knuddels.de/docs/classes/App.html)
- [Best Practices](https://github.com/knuddelsgmbh/UserApps/wiki/Best-Practices)

Die konkreten Signaturen wurden für den Zusatzauftrag mit der offiziellen
Online-Dokumentation abgeglichen; lokale Emulatorprüfungen ersetzen keine
produktive Knuddels-Abnahme.
