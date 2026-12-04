# Änderungen

## Noch nicht veröffentlicht

- Build- und Assetwerkzeuge tragen einheitliche Dateinamen; ihre Aufrufe und Dokumentation sind angepasst. Spielpaket- und News-Verträge liegen unter `contracts/`. Spieldokumente und Assetbeschreibungen sind nach dem Dokumentstandard eingeordnet. Die lokale Bugempfänger-Konfiguration wird unter `.local/hall-of-games/` geführt und bei Bedarf aus dem bisherigen Ort übernommen.

- Die Tests folgen dem gemeinsamen Testmodell (`project/docs/TESTEN.md`): Grundlagen und ein einheitlicher Spiel-Grundtest laufen bei jedem Prüflauf, spieleigene Regeltests nur bei Änderung des Spiels. Simulationen, Physik- und Lösbarkeitsschleifen, je Spiel kopierte Prüfungen gemeinsamer Bausteine, Quelltext-Regex-Tests und Doppelungen sind entfallen; die Pool-Abnahme entfällt. Eigener Testläufer und eigene Pfad- und Löschhelfer sind durch die gemeinsamen Werkzeuge ersetzt.

- Die ausgelieferte Lizenzressource `www/assets/licenses/THIRD_PARTY_NOTICES.txt` entsteht beim Build aus den unveränderten Lizenztexten von three.js 0.160.0 und Tabler Icons 3.46.0 unter `licenses/`; die getrennt gepflegte Kopie unter `src/client/assets/licenses/` entfällt. Die Drittanbieterhinweise sind als Tabelle auf Deutsch gefasst.

## Version 1.1 – 2. Dezember 2026

Build 2. Tag `hall-of-games/v1.1`, Release „Knuddels-UserApp HOG 1.1“. Ausführlich in [RELEASE_NOTES.md](docs/RELEASE_NOTES.md).

- Die Knuddels-API-Referenzen liegen zentral unter `project/extern/referenz` statt als Kopie im Bereich.
- Das Aufräumen alter Build-Ausgaben ist mit einem eigenen Test abgesichert; Zeilenende-, Architektur- und Testwerkzeuge sind an die gemeinsame Struktur angepasst.
- Bereichsdokumente, Überblick und CI-Auslöser sind an den gemeinsamen Standard angeglichen; die erledigte Kalibriernotiz unter `tests/` ist entfernt.
- Ungenutzte Altgrafiken (PNG-Fassungen der Knuddelmory-Szenen, Billardkugeln v3, 1024er-Schachbretter, alte Knuddelkreuz-, Knuddelmerkmale-, Plaketten- und Katalogbilder) und einmalige Grafikgeneratoren sind entfernt; das ausgelieferte FTP-Paket wird dadurch rund 151 MiB kleiner. Datierte Prüfprotokolle in den Spielbeschreibungen sind entfallen, die Knuddelkatapult-Assetnotizen zusammengeführt und bislang unverlinkte Fachdokumente in der Entwicklungsanleitung verlinkt.
- Entbehrliche eigene Build- und Testdateien unter `build/hall-of-games/` löscht `tools/removeBuild.js` jetzt direkt statt über den Papierkorb; die Pfad- und Verknüpfungsprüfungen bleiben. Die Knuddelkatapult-Assetnotiz heißt einheitlich `knuddelkatapult-assets.md`, überholte Prompt-Verlaufsnotizen und der Verweis auf ein nicht vorhandenes Prompt-Archiv sind entfernt, und die Knuddelkatapult-Beschreibung nennt nur noch den dauerhaft gespeicherten Fortschritt.

## Version 1.0 – 30. November 2026

Build 1. Tag `hall-of-games/v1.0`, Release „Knuddels-UserApp HOG 1.0“. Ausführlich in [RELEASE_NOTES.md](docs/RELEASE_NOTES.md).

- Erste Veröffentlichung des vollständigen Hall-of-Games-Stands: gemeinsamer Spielkatalog, Favoriten, eigene Lobbys, Computergegner, Regelhilfen und Rollenverwaltung.
- Eigene positive Buildnummer und kontrollierter Updateweg.
