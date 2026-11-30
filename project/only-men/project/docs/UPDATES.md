# App-Version, Buildnummer und kontrollierte Updates

Der Ausgangsstand bleibt **App-Version 1.0**, jetzt mit der eigenen **Buildnummer 1**.
Die öffentliche Version hat genau zwei numerische Bestandteile: 1.0, 1.1, 1.2,
später beispielsweise 1.10. Eine Patchstelle wird nicht ergänzt. npm verwendet
dazu technisch 1.0.0, 1.1.0 oder 1.10.0.

## Versionsquelle und Fortschreibung

`project/package.json` in der Bereichswurzel `project/only-men` führt die technische npm-Version und die positive ganzzahlige
`buildNumber`. Die Produktversion und Buildnummer stehen zusätzlich im laufenden
Namensraum `OM.version` und `OM.buildNumber`; `project/src/backend/app.config`
enthält `appVersion` und den erklärenden Buildnummer-Kommentar.

Bei einer beauftragten neuen Auslieferung alle Angaben gemeinsam fortführen,
beispielsweise von **1.0 / Build 1** auf **1.1 / Build 2**. Die Buildnummer beginnt
nicht bei 0 und wird auch bei einer neuen Hauptversion nicht zurückgesetzt. Sie
ist keine automatische Knuddels-Einstellung. Ein wiederholter Build desselben
Quellstands verändert weder Version noch Buildnummer. Reine Dokumentationspflege
erzwingt keinen Versionssprung.

Der Build verwirft ungültige oder widersprüchliche Angaben und verlangt
`autoUpdate = false`. Er erzeugt innerhalb der regulären Serverdateien
`dist/server/core/OnlyMenRelease.js` mit Version, Buildnummer und dem erwarteten
Dateiinventar. Diese kurze Probe liefert ausschließlich Daten; sie lädt keine
Fachmodule. Die bereits vorhandene Ressourcen-Cache-Kennung bleibt davon getrennt.

## Geschützter Updateweg

Automatische Knuddels-Updates sind deaktiviert. Der Chatbefehl `/update` und die
Updateaktion unter `/om` verwenden dieselbe serverseitige Prüfung. Nur AppManager
und Channelinhaber dürfen sie auslösen. Während eines Newsletters oder beim
Herunterfahren ist kein Update zulässig; eine bereits angenommene Anforderung
wird nicht erneut in die Warteschlange gestellt.

1. `updateAppFiles()` gleicht den Dateikatalog mit dem FTP-Stand ab.
2. `KnuddelsServer.execute()` liest ausschließlich die erzeugte Versionsprobe.
   Die temporäre globale Probe wird nach Erfolg und Fehler wiederhergestellt.
3. **Gleiche `appVersion`: kein Update-Neustart**, auch bei geänderten Dateien
   oder einer höheren Buildnummer.
4. Eine andere gültige Version benötigt zusätzlich eine höhere positive
   Buildnummer und alle im Dateiplan aufgeführten Dateien. Fehlende, doppelte,
   unzulässige oder unlesbare Angaben brechen die Anforderung ab.
5. Erst danach werden Clientcache und Update-Warteschlange angesprochen. Die
   Antwort bestätigt die Anforderung und gegebenenfalls die Plattform-Wartezeit;
   sie behauptet keinen bereits abgeschlossenen Neustart.

Nach einem Fehler kann der berechtigte Betreiber den vollständigen Upload
korrigieren und erneut prüfen. Auch bereits geladene Dateien bleiben nach einer
fehlgeschlagenen Warteschlangenanforderung erneut startbar. Die Version des noch
laufenden Prozesses wird durch die Probe nicht überschrieben. `1.10` und `1.1`
werden als unterschiedliche Versionsangaben behandelt.

## Grenzen und erstmalige Übernahme

Die dokumentierte API stellt die neue Probe erst nach `updateAppFiles()` bereit.
Dieser Aufruf **ersetzt bereits den verwendeten Dateikatalog**. Die Versionssperre
verhindert den anschließenden App-Neustart; sie ist keine atomare Sperre vor dem
Dateiabgleich. Bereits übernommene HTML-/Ressourcendateien können sich daher auch
bei abgelehntem Neustart auswirken. Nicht freigegebene Änderungen mit derselben
Version nicht in den produktiven FTP-Stand übertragen. Nach einem solchen
Fehl- oder Teilupload muss der Betreiber den richtigen vollständigen Stand
wiederherstellen. Es wird keine automatische Rücknahme des Dateikatalogs behauptet.

Die Paketprüfung erkennt fehlende Dateinamen, jedoch keine inhaltlich alten
Dateien unter demselben Namen und keinen atomaren FTP-Snapshot. Deshalb immer
den vollständig geprüften `dist/`-Inhalt übertragen und vor einer Live-Freigabe
auf der echten Plattform abnehmen. Direkte administrative Knuddels-Neustarts
liegen außerhalb dieser appinternen Sperre.

Der alte bereits installierte Stand besitzt diesen Schutz noch nicht. Die
erstmalige Übernahme von **1.0 / Build 1** muss deshalb als ausdrücklich
beauftragte Betreiberinstallation erfolgen. Erst im tatsächlich laufenden neuen
Code gelten `autoUpdate = false` und die neue Versionssperre. Lokale Tests,
Git-Commits oder GitHub-Pushes installieren diese Änderung nicht bei Knuddels.

## Prüfungen

`npm test --prefix project` enthält gezielte Gegenproben zu Versionsgleichheit,
Buildnummern, Metadatenfehlern, Teiluploads, Berechtigungen, Wiederholungen und
Fehlerkorrekturen. Der Buildtest prüft außerdem widersprüchliche Versionsquellen,
LF/CRLF und den Erhalt des letzten vollständigen Stands bei Buildfehlern.

`npm run test:integration --prefix project` prüft die vorhandene Channel-Verbindung
und den Versionswechsel am echten lokalen AppRunner. Dieser lädt und führt die
wirklichen Serverdateien der isolierten Testkopie aus. Nur Dateiabgleich,
Cache-Aktualisierung und Update-Warteschlange werden als Plattformaktionen im
Testmodell abgefangen. Das belegt keine echte Knuddels-Neustartwirkung.
