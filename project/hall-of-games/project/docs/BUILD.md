# Build und Funktionstests

Der Auslieferungsstand führt **1.0 / Build 1**. Konsistente
Metadaten, Versionssperre, Inventarteile und Nachweisgrenzen stehen unter
[Versionierung und Updates](versionierung-und-updates.md).

Die App-Version ist 1.0. Der reproduzierbare Build erzeugt aus den Quellen unter `project/hall-of-games/project/` den vollständigen FTP-Stand unter `build/hall-of-games/dist/`. Der Bereich liegt im gemeinsamen Repository `PolaroidK/Knuddels`; alle Pfade in dieser Anleitung beziehen sich auf den Repository-Stamm, sofern nicht die Bereichswurzel `project/hall-of-games/` ausdrücklich genannt ist.

## Einrichtung

Lokale Entwicklung und GitHub-Prüfung verwenden Node.js 24, Git und npm. Das Arbeitsverzeichnis für Paketbefehle ist `project/hall-of-games/project`; vom Repository-Stamm werden alle App-Befehle mit `--prefix project/hall-of-games/project` ausgeführt:

```powershell
npm ci --ignore-scripts --prefix project/hall-of-games/project
npm ci --ignore-scripts --prefix project/emulator/project/Emulator
$env:HOG_BUG_RECEIVER_CONFIG = 'project/config/bug-receiver.example.json'
npm run build --prefix project/hall-of-games/project
npm audit --prefix project/hall-of-games/project --audit-level=low
npm run test:build --prefix project/hall-of-games/project
npm run check:structure --prefix project/hall-of-games/project
npm test --prefix project/hall-of-games/project
npm run test:acceptance --prefix project/hall-of-games/project
npm run check:dist --prefix project/hall-of-games/project
Remove-Item Env:HOG_BUG_RECEIVER_CONFIG
```

`test:build` prüft die Konfigurations-, Build-, Cache-, 3D-Bundle- und Checkoutverträge. Sie sind auch in den regulären Tests enthalten und werden nicht doppelt als eigenständige Gesamtfälle gezählt. Die langsamen unveränderten Pool-Akzeptanztests bleiben über `test:acceptance` getrennt erreichbar. Die gemeinsame Emulator-Laufzeit wird für die AppRunner-Integration der regulären Tests benötigt; ihre eigene Testsuite läuft nur im Workflow des Bereichs `emulator`.

## Frischer Klon und eigener lokaler Prüfbuild

Nach `git clone https://github.com/PolaroidK/Knuddels.git` zunächst die deklarierten App-Abhängigkeiten installieren. Die API-Referenzen sind Submodule unter `project/api/` (`git submodule update --init -- project/api`); für Build und Tests werden sie nicht benötigt. Für Build, Entwicklung und Tests ist keine private Signierung erforderlich. Die eigene Konfiguration wird ausdrücklich gewählt; der Build benötigt keine geheime Datei vom ursprünglichen Rechner. Für einen rein lokalen Prüfbuild ohne echten Empfänger:

```powershell
npm ci --ignore-scripts --prefix project/hall-of-games/project
$env:HOG_BUG_RECEIVER_CONFIG = 'project/config/bug-receiver.example.json'
try {
    npm run build --prefix project/hall-of-games/project
    npm run check:dist --prefix project/hall-of-games/project
} finally {
    Remove-Item Env:HOG_BUG_RECEIVER_CONFIG
}
```

Relative Pfade in `HOG_BUG_RECEIVER_CONFIG` gelten ab der Bereichswurzel `project/hall-of-games/`, nicht ab dem Aufrufverzeichnis. Das Beispiel ist synthetisch, verwendet keinen aktiven Dienst und darf nicht produktiv ausgeliefert werden. Der vollständige lokale Build liegt ausschließlich unter `build/hall-of-games/dist/`; eine zweite Paketierung, ein Archiv und ein Maintainer-Passwort sind nicht erforderlich. Für einen eigenen produktiven Bugempfänger seine zulässige HTTPS-Adresse und seinen Submit-Token über einen der folgenden Konfigurationswege bereitstellen. Ein eigener Empfänger verändert erwartungsgemäß den einzelnen erzeugten Header; er darf nicht als bytegleiche offizielle Auslieferung ausgegeben werden. Eine bereits gesetzte JSON-Umgebung vorher im eigenen Prozess bewusst auflösen, da zwei gleichzeitige Konfigurationswege abgelehnt werden.

Für Neubau und Dist-Vergleich dieselbe gültige Empfängerkonfiguration wie für den zu prüfenden Kandidaten bereitstellen. Das kann über eine vorhandene `.local/bug-receiver.json` in der Bereichswurzel, `HOG_BUG_RECEIVER_CONFIG` als Dateipfad oder `HOG_BUG_RECEIVER_JSON` aus einem Secret-Speicher erfolgen. Nur einen expliziten Weg gleichzeitig verwenden. Die [ausführliche Referenz](development.md#buildkonfiguration-und-ci) beschreibt Felder, CI und Fehlermeldungen. Bestehende lokale Einstellungen bleiben geschützt.

Der Konfigurationsloader darf keine echten Werte ausgeben. Ausschließlich der bereits freigegebene Auslieferungsheader `HOG_BUG_RECEIVER_DEFAULT` in der einzelnen vorgesehenen Backenddatei enthält die produktiven Empfängerwerte. Es werden weder Poller-Zugangsdaten noch weitere Geheimnisse kopiert.

## Verzeichnisse und sicherer FTP-Stand

- `project/hall-of-games/project/`: Paketdateien, Quellen, Tests, Werkzeuge, Fachanleitungen und bereichseigene Entwicklungsreferenzen (`API/`).
- `build/hall-of-games/` im Repository-Stamm: temporäre Kandidaten, Rollbackkopien, synthetische Testprojekte, Emulator-Testdaten und das interne FTP-Manifest. Werkzeuge bilden diesen Pfad relativ zu `project/tools/areaPaths.js`, nie relativ zum Aufrufverzeichnis.
- `project/hall-of-games/.local/`: vorhandene geschützte lokale Konfiguration; keine allgemeine Build-Ablage.
- `build/hall-of-games/dist/`: temporärer FTP-Kandidat. Die fertige Ausgabe liegt mit Freigabe unter `<Dokumente>/Releases/Knuddels User Apps/Hall of Games`. Die einzelne notwendige Lizenzressource `www/assets/licenses/THIRD_PARTY_NOTICES.txt` gehört zum FTP-Paket; sonstige TXT-Beilagen sind verboten.
- `project/emulator/project/Emulator/`: gemeinsame Emulator-Laufzeit (eigener Bereich, kein Submodul, keine Kopie).
- `project/api/UserApps` und `project/api/UserApps.wiki`: Knuddels-API-Referenzen als Submodule des Repository-Stamms.

Der Build bereitet den vollständigen Kandidaten auf demselben Laufwerk unter `build/hall-of-games/` vor. Erst nach Inhalts- und Größenprüfung synchronisiert er in den bestehenden Dist-Ordner, damit ein Uploader seinen beobachteten Ordner behält. Ein Synchronisierungsfehler stellt den letzten Stand wieder her. Die Gegenproben für absichtlichen Kopierfehler und den Windows-UNKNOWN-Fallback bleiben wirksam. Kandidaten, ersetzte erzeugte Dateien und nicht mehr benötigte Rollbackkopien werden lokal in den Betriebssystem-Papierkorb verschoben; eine bei fehlgeschlagener Wiederherstellung noch notwendige Sicherung darf nicht verworfen werden.

`build/hall-of-games/ftp-manifest.txt` enthält ausschließlich relative FTP-Pfade für die interne Prüfung. Es wird nicht hochgeladen. `check:dist` vergleicht jede Datei einschließlich des erlaubten Empfängerheaders bytegenau; es verändert `dist/` nicht. Der Build berechnet die Cache-Kennungen aus den tatsächlichen Spielquellen und Abhängigkeiten. Ein erneuertes 3D-Bundle invalidiert das zugehörige Spiel, nicht die übrigen Spiele. Kein zweiter Dist-Ordner, keine Transport-ZIPs und keine zusätzlichen Release-Beilagen.

## Gemeinsame Emulator-Laufzeit

Nur die Laufzeit des Bereichs `emulator` im selben Repository verwenden; keine globale, installierte oder andere Projektfassung starten. Ihre Abhängigkeiten werden einmal installiert:

```powershell
npm ci --ignore-scripts --prefix project/emulator/project/Emulator
npm run emulator --prefix project/hall-of-games/project
```

Der Startadapter `project/hall-of-games/project/tools/start-emulator.js` baut zuerst sicher und startet `project/emulator/project/Emulator/server.js` mit dem absoluten vollständigen `dist/`-Pfad des Bereichs. Er setzt `EMULATOR_RUNTIME_DATA_ROOT` auf `build/hall-of-games/emulator-data/`, `EMULATOR_REPORTS_DIR` auf `build/hall-of-games/emulator-reports/` sowie `EMULATOR_SKIP_LOCAL_DELIVERY=1` und `EMULATOR_NO_BROWSER=1`. Vorhandene Benutzer-/Emulatordaten bleiben unangetastet. Bindung ist ausschließlich Loopback; den ausgegebenen Port verwenden, bei Bedarf zuvor `PORT` setzen. Andere Bereiche können dieselbe Laufzeit parallel mit eigenem Port nutzen.

Interaktiv ausschließlich den integrierten Browser des verwendeten Werkzeugs nutzen. Einstieg, Katalog, Lobby, mindestens drei echte Züge mit Gegnerantwort und ein erreichbarer Abschluss sind für die ausgewählten repräsentativen Abläufe nachzuweisen. Dies ist keine vollständige visuelle Abnahme sämtlicher Spiele oder echten Android-/iOS-Geräte.

## Vorschau und lokale Bereinigung

Der [vollständige Aufnahmeweg](vorschau.md) verwendet den integrierten Browser, echte App-Sitzungen und ein eigenes synthetisches Profil. Die Vorschau für den Bereichsüberblick liegt unter `project/docs/screenshots/`. Entbehrliche eigene Build-/Testverzeichnisse unter `build/hall-of-games/` beseitigt `project/tools/recycleBuild.js` über Windows-Papierkorb, Linux `gio trash` oder macOS Finder. Ohne geeigneten Mechanismus bleiben die Dateien erhalten und die Prüfung meldet einen Fehler. Ausschließlich eigene temporäre Dateien auf wegwerfbaren GitHub-gehosteten CI-Runnern werden direkt entfernt. Produktive Daten und lokale Konfiguration bleiben geschützt.

## GitHub und Prüfgrenzen

Der Workflow `.github/workflows/hall-of-games-ci.yml` läuft bei Änderungen unter `project/hall-of-games/`, `project/emulator/`, `project/api/`, an `project/tools/userapp-**` und an der eigenen Workflow-Datei. Die externen Actions sind auf vollständige Commit-SHAs festgelegt; der Prüfjob hat nur Leserechte und speichert keine Git-Zugangsdaten im Checkout. Es werden keine Actions-Artefakte hochgeladen. Die CI installiert aus `project/hall-of-games/project/package-lock.json` und die gemeinsame Emulator-Laufzeit, prüft sämtliche Entwicklungsabhängigkeiten mit npm audit, einen mit synthetischen Daten gebauten FTP-Kandidaten, Bereichsstruktur, Architektur, Build-Verträge, Dist-Bytegleichheit, die regulären Tests und die getrennte Pool-Abnahme; `git diff --exit-code -- project/hall-of-games` bestätigt den unveränderten Bereichsstand.

Ein Versionstag `hall-of-games/v<Version>` führt dieselben Prüfungen aus, vergleicht den Tag mit `appVersion` und legt den GitHub-Release **Knuddels-UserApp HOG <Version>** ohne Dateianhänge an; der FTP-Stand wird für die persönliche Auslieferung aus dem Quellstand erzeugt. Die Bereichsstruktur prüft `project/tools/checkArchitecture.js`: Pflichtdateien, erlaubte Einträge der Bereichswurzel, Linkziele in `UEBERBLICK.md`, den `dist/`-Vertrag, keine Ausgaben außerhalb `build/hall-of-games/` und die gepinnten bereichseigenen Workflows. Stammdateien wie `README.md`, `AGENTS.md` und `agent-rules.json` werden zentral geprüft.

esbuild 0.28.2 und three.js 0.160.0 sind festgelegte Entwicklungsabhängigkeiten für die lokalen 3D-Bundles von Schach und Knuddelturm. Es wird kein esbuild-Entwicklungsserver gestartet. Die Bundle-Vertragstests bauen zweimal im Speicher, vergleichen das Ergebnis mit den ausgelieferten Quellen und laden die tatsächliche Browser-API. Spielregeln, 3D-Quellen und geschützte Billard-Dateien werden durch das Werkzeugupdate nicht verändert.

Echte Knuddels-Rhino-/Geräteabnahme und Live-FTP-Veröffentlichung sind durch lokale Node- und Emulatorprüfungen nicht nachgewiesen. Die Live-Wirkung von `/confirm` bleibt vom überprüfbaren Aufrufweg getrennt. Produktive Newsletter oder Bugmeldungen werden für die Abnahme nicht versendet.

## Konfiguration für Prüfungen und Auslieferung

Die GitHub-CI verwendet ausschließlich die synthetische Beispielkonfiguration. Der produktive Empfänger und sein Submit-Token bleiben in der lokalen geschützten Konfiguration oder einer ausdrücklich gesetzten Prozessumgebung und werden nicht versioniert. Die persönliche Auslieferung wird mit `node project/tools/userapp-release.cjs hall-of-games --publish` aus dem Repository-Stamm erstellt. Ein aktiv eingerichtetes MyChannel Deploy kann die neue Freigabe automatisch übertragen. Für Prüfungen `--test-root build/hall-of-games/<prüfordner>` verwenden.
