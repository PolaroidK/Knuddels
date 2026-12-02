# Version 1.1 / Build 2 und kontrollierte Updates

Der aktuelle Stand heißt **1.1 / Build 2**, npm führt **1.1.0**; der Ausgangsstand war 1.0 / Build 1.
`project/michasecke/project/package.json` führt Version und positive ganzzahlige
`buildNumber`. Der Build prüft diese Werte gegen `project/config/app.config` (Pfade
ab der Bereichswurzel `project/michasecke/`), dessen erklärenden Buildnummer-Kommentar
und `config.version`/`config.buildNumber` in `project/src/backend/config.js`. Wiederholungsbuilds erhöhen keine Nummer.
Eine eigene Buildnummer ist kein zusätzlicher Knuddels-Konfigurationsschlüssel.

Weitere freigegebene Versionen haben zwei numerische Bestandteile, beispielsweise
1.2 oder 1.10. Zur neuen Version wird auch der Build fortgeführt, etwa 1.2 / Build 3.
Keine Rücksetzung auf 0 und keine neue Patchstelle. Reine Dokumentationspflege
erzwingt keinen Versionswechsel.

## Ablauf und Rechte

`/update` behält seine vorhandenen MCM-/Namensrechte, die Verwaltung ihre eigenen
bestehenden Berechtigungen. Beide Wege und der interne Einstieg für geplante
Prüfungen verwenden `_inspectAppUpdates`. Der bisher deaktivierte eigene Monitor
bleibt deaktiviert; Plattform-Autoupdates sind ausdrücklich `false`.

1. Fremder Channel, laufende Prüfung, Shutdown und bereits angenommene
   Updateanforderung sperren weitere Aktionen.
2. `updateAppFiles()` erneuert den Dateikatalog. Eine separat ausgeführte reine
   Metadatenprobe liest danach ausschließlich `server/release-metadata.js`.
   Die vom Build erzeugten Namen sind nach Verzeichnis gruppiert. Fachmodule
   werden nicht nachgeladen; Konfiguration und beim Start erfasste Version bleiben
   erhalten. Der globale Proben-Callback wird auch bei Fehlern wiederhergestellt.
3. Gleiche `appVersion` sperrt den Update-Neustart, auch bei geänderten Dateien,
   höherem Build oder einem Chatparameter wie `neustart`.
4. Eine andere gültige Version verlangt zusätzlich höheren Build und vollständige
   erwartete Dateinamen. Fehlende oder ungültige Metadaten und Teiluploads geben
   keine Freigabe. `1.10` und `1.1` werden als unterschiedliche Versionen behandelt.
5. Erst danach werden Clientcache und Update-Warteschlange angesprochen.
   Die Rückmeldung bestätigt eine Anforderung, keinen abgeschlossenen Neustart.
   Doppelte Anforderungen werden verhindert, auch wenn die Statusspeicherung
   nach einer bereits angenommenen Anforderung scheitert.

Prüf- oder Warteschlangenfehler erlauben nach Korrektur einen erneuten Versuch.
`/update ?` zeigt weiterhin Dateiänderungen; auch das gleicht bereits den Katalog
ab und aktiviert allein keinen Update-Neustart.

## Grenzen und erste Übernahme

Der notwendige Dateiabgleich erfolgt vor der Versionsprobe und ersetzt bereits
den verwendeten Dateikatalog. Die Sperre kontrolliert den anschließenden Neustart;
sie kann HTML- und Ressourcenänderungen nicht atomar zurückweisen. Nicht
freigegebene Änderungen mit gleicher Version deshalb nicht produktiv hochladen.
Nach abgelehnten Fehl- oder Teiluploads muss der Betreiber den vollständigen
richtigen Stand wiederherstellen. Keine automatische Rücknahme versprechen.

Das Dateiinventar prüft Namen statt Inhaltshashes alter Dateien mit gleichem Namen
und bestätigt keinen atomaren FTP-Snapshot. Vollständigen freigegebenen `dist/`-
Stand verwenden. Externe administrative Knuddels-Neustarts liegen außerhalb
appinterner Kontrolle. Bisher installierter alter Code kennt die neue Sperre
noch nicht; Erstinstallation und echte Knuddels-Abnahme sind getrennte Aufträge.
GitHub-Commit, Push und lokaler Build installieren nichts auf Knuddels.

## Nachweise

Gezielte Tests decken Versionen, Buildnummern, Gruppeninventar, Rechte, Channel,
Shutdown, Deduplizierung, Fehler und erfolgreiche Wiederholungen ab. Ein Test am
echten lokalen AppRunner liest tatsächliche Serverdateien und prüft Teilupload,
Korrektur und unveränderten Prozessstand. Die wenigen nativen Updateaktionen
werden dabei abgefangen; es findet kein echtes Plattformupdate statt.
