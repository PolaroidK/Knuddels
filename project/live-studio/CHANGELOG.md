# Änderungen

## Noch nicht veröffentlicht

- Die Startdatei in der Bereichswurzel ist entfernt; der Quellstart steht als Befehl `npm --prefix project start` in `project/docs/ENTWICKLUNG.md`.
- Die Kurzanleitung heißt jetzt `project/docs/BEDIENUNG.md` und ist in Abschnitte gegliedert. Im Programmpaket liegt sie unverändert als `Anleitung.txt`.
- Die Oberflächenprüfung wartet auf einen eingeschwungenen Zustand statt auf feste Verzögerungen. Das behebt sporadische Fehlschläge auf langsamen CI-Runnern.
- Dokumente, Überblick, Releaseverweise und bereichsbezogene Prüfungen sind an den gemeinsamen Standard angeglichen.
- Firebase- und Wunschregie-Dokumentation auf das Studio-spezifische Verhalten gekürzt und auf die führenden Dokumente im Bereich android-radio verwiesen; überholte Entwicklungsnotizen entfernt.
- `build.ps1` löscht eine unvollständige eigene Zwischenkopie des Installers direkt statt über den Windows-Papierkorb.

## Version 1.1 – 1. Dezember 2026

Annotierter Tag `live-studio/v1.1`, Release „MischWerk Live Studio 1.1“ mit `MischWerk-Live-Studio-Setup.exe`. Ausführlich in [RELEASE_NOTES.md](project/docs/RELEASE_NOTES.md).

- Wünsche laufen ausschließlich über den zentralen Vertrag 2; Sendeablauf, Überblendung, Sitzung und DJ-Übergabe haben getrennte Zuständigkeiten.
- Das Programm öffnet sofort nach dem Kontoprofil; Bibliothek, Warteschlange und Sendevorbereitung folgen im Hintergrund.
- Genre-Playlists und Bibliotheksfilter kennen Hauptgruppen.
- Cloudprofile lesen den Sendezugang nur noch aus dem zentralen DJ-Zugang.
- Musikwünsche werden auch bei vertauschter Reihenfolge, Schreibvarianten und kleinen Tippfehlern erkannt und übersichtlicher dargestellt.
- Neu gestaltete Kopfzeile mit Crossfade, Mikrofon, Jingle-Abhöre, Uhr und Sendesteuerung; einheitliche Gestaltung in allen acht Farbwelten.
- Drag & Drop aus der Warteschlange auf freie oder pausierte Decks, ziehbare Tabellenspalten je Profil, interaktive Führung und Liveinfos mit Wetter und Nachrichten.
