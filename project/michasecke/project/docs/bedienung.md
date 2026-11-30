# Bedienung und Konfiguration

Michasecke ist eine Knuddels-UserApp für den gleichnamigen Channel. Beim
regulären App-Start und beim Channelbeitritt öffnet sich die feste Headerbar.
`/ecke` führt zum zentralen Einstieg und `/wohnzimmer` zum Wohnzimmer.

Wohnzimmeraktionen können gemeinschaftlich oder für eine anwesende Person
ausgelöst werden. MichasCat, Tageszeit und Ereignisse verändern die Atmosphäre.
Die übrigen Bereiche sind über Navigation und Chatbefehle erreichbar:

| Befehl | Funktion |
| --- | --- |
| `/momente` | Moment-Galerie |
| `/heute` | Tagesübersicht und Aufgabe |
| `/besucher` | Besucher und Stammgäste |
| `/gästebuch` | Gästebuch |
| `/erfolge` | Persönlicher Fortschritt |
| `/michaadmin` | Geschützte Verwaltung |

Nicht-Wohnzimmer-Bereiche öffnen sich als genau ein Inhalts-Overlay. Schließen
per Button oder Escape führt zurück; die Verwaltung bleibt ein gesondertes
Popup mit Berechtigungsprüfung.

Das Gästebuch bietet eigene Löschrechte und Moderation. Die genauen Befugnisse stehen im
[Plattform- und Berechtigungsdokument](plattform-und-berechtigungen.md).

## Konfiguration

Pfade ab der Bereichswurzel `project/michasecke/`:

- `project/config/app.config`: App-Version 1.0, Entwickler und Installation.
- `project/src/backend/config.js`: Channel-Freigabe und fachliche Einstellungen.
- `project/src/client/`: bestehende warme Gestaltung und MichasCat.

Der vorbereitete Stand führt App-Version 1.0 / Build 1; npm führt 1.0.0.
[Versionierung und kontrollierte Updates](updates.md) beschreibt Fortschreibung
und Versionssperre.
Vorhandene lokale FTP-Konfiguration unter `.local/michasecke/ftp/` im
Repository-Stamm bleibt unberührt.
