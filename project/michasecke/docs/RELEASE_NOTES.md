Michasecke 1.1

Version 1.1 / Build 2 ist ein Wartungsstand ohne neue Funktionen: Wohnzimmer, MichasCat, Momente, Gästebuch,
Erfolge und Verwaltung verhalten sich wie in Version 1.0.

- Neun ungenutzte Wohnzimmer-Grafiken sind nicht mehr im FTP-Paket.
- Der ungenutzte Speicherschlüssel `michasecke.profile.tracks` entfällt;
  vorhandene Besucherdaten, Punkte und Erfolge bleiben erhalten.
- Die Cache-Kennungen der Oberfläche folgen der neuen Version, damit Besucher
  nach dem Update den aktuellen Stand laden.

Version 1.1 ist eine neue App-Version: Nach dem vollständigen Upload ist ein
appinterner Update-Neustart über `/update` oder die Verwaltung möglich. Details
und Grenzen stehen in [UPDATES.md](UPDATES.md).

Keine zusätzlichen GitHub-Release-Assets: Der Tag `michasecke/v1.1` im Repository
`PolaroidK/Knuddels` ist die Grundlage für den FTP-Stand unter
`build/michasecke/dist/`. Upload und Update auf Knuddels bleiben getrennte
Betreiberaufträge.
