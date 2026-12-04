# App-Version 1.1 / Build 2 und kontrollierte Updates

Der Auslieferungsstand führt App-Version **1.1**, eigene positive **Buildnummer 2**
und dieselbe npm-Version **1.1**. Die erstmalige Installation auf Knuddels bleibt ein
getrennter Betreiberauftrag. Öffentliche Folgeversionen verwenden X.X, beispielsweise 1.1 oder
1.10. Die eigene Buildnummer wird bei freigegebenen neuen Auslieferungen
fortgeführt, nicht bei Wiederholungsbuilds und nicht zurückgesetzt.

## Konsistente Metadaten

`package.json` führt dieselbe Version X.X und `buildNumber`. Der Build prüft die
Übereinstimmung mit `src/backend/app.config`, dessen Buildnummer-Kommentar
und `HOG.version`/`HOG.buildNumber` in `core/HogNamespace.js`. Eine eigene
Buildnummer ist kein zusätzlicher Knuddels-Konfigurationsschlüssel.
Plattform-Autoupdates sind ausdrücklich deaktiviert.

Die zentrale Berechnung der HOG- und Spiel-Cachekennungen ist davon getrennt.
Versionsfreigabe und Cachekennung sind unterschiedliche Aufgaben.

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
appinternen Sperre. Vor der Einführung installierter Code kennt sie nicht; die
erste Übernahme und echte Plattformabnahme sind getrennte Betreiberaufträge.

## Build, Geheimnisse und Nachweise

Der sichere Build erhält den `dist/`-Verzeichnispfad und erzeugt das interne
FTP-Manifest ([ENTWICKLUNG.md](ENTWICKLUNG.md#bauen)). Build und `check:dist`
benötigen dieselbe ausdrücklich gewählte Bugpostfach-Konfiguration; die
persönliche lokale Konfiguration kann von einem vorhandenen Auslieferungsstand
abweichen. Die Konfigurationswege stehen unter
[Empfängerkonfiguration](ENTWICKLUNG.md#empfängerkonfiguration). Isolierte
Buildtests verwenden ausschließlich synthetische Empfängerwerte.

Gezielte Tests prüfen Versionen, Builds, Dateien, Rechte, aktive Partien,
Parallelität, Shutdown und Wiederholungen. Ein AppRunner-Test lädt die tatsächliche
HOG-Komposition und alle echten Metadatenteile; native Updateaktionen und ein
Teilupload im Dateikatalog werden ausschließlich simuliert. Die Tests führen
keinen echten Upload und kein Plattformupdate aus und belegen keine visuelle Abnahme.

## Offizielle API-Verträge

- [RootAppInstance: Updatewarteschlange und Dateikatalog](https://developer.knuddels.de/docs/classes/RootAppInstance.html)
- [KnuddelsServer: execute und nicht rekursives listFiles](https://developer.knuddels.de/docs/classes/KnuddelsServer.html)
- [App: Vorbereitung auf Shutdown](https://developer.knuddels.de/docs/classes/App.html)
- [Best Practices](https://github.com/knuddelsgmbh/UserApps/wiki/Best-Practices)

Maßgeblich ist die aktuelle offizielle Online-Dokumentation; lokale
Emulatorprüfungen ersetzen keine produktive Knuddels-Abnahme.
