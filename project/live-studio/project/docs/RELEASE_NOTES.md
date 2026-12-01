MischWerk Live Studio 1.1

Version 1.1 räumt das Programm auf und gleicht es mit dem aktuellen gemeinsamen Backend ab:

- Wünsche laufen ausschließlich über den zentralen Vertrag 2. Statusabfragen erkennen auch Belege, deren Anzeige noch nachläuft.
- Sendeablauf, Überblendung, Sitzung und DJ-Übergabe haben getrennte Zuständigkeiten; Bedienung und gespeicherte Einstellungen bleiben erhalten.
- Das Programm öffnet sofort nach dem Kontoprofil; Bibliothek, Warteschlange und Sendevorbereitung folgen im Hintergrund.
- Genre-Playlists und Bibliotheksfilter kennen Hauptgruppen: „Rock“ umfasst auch Pop-Rock, Soft Rock oder Alternative Rock. Ein genaues Genre gilt weiterhin genau.
- Cloudprofile lesen den Sendezugang nur noch aus dem zentralen DJ-Zugang; die abgeschlossene Profilumstellung entfällt.
- Nach einem Startfehler im Mixpilot bleibt der Titel samt Wunschzuordnung in der Warteschlange, auch nach dem nächsten Wunschabgleich.

Die Aktualisierung vom 21. November 2026 verbessert die Erkennung und Lesbarkeit von Musikwünschen:

- Titel und Interpret werden auch bei vertauschter Reihenfolge und üblichen Schreibvarianten erkannt. Kleine Tippfehler einschließlich Buchstabendrehern liefern passende vorhandene Aufnahmen zur Prüfung; mehrere Fassungen bleiben zur Auswahl. Originaltexte und Musikdateien werden nicht verändert.
- Titel, Herkunft mit Wunschsteller sowie Status und Bedienung stehen in getrennten Zeilen. Lange Angaben umbrechen. Die Positionsschaltfläche zeigt die tatsächlichen Plätze ohne doppelte Warteschlangenbeschriftung.
- Titel und Interpret sind in beiden Decks deutlich größer. Bei sehr langen Angaben bleibt der Interpret sichtbar; die Texte sind getrennt scrollbar.
- Sendebuttons zeigen ein klares Symbol mit Beschriftung statt doppelter Stoppsymbole. Schmale Fenster behalten zugängliche Namen.

Die freigegebene Studiooberfläche bündelt Crossfade, Mikrofon, Jingle-Abhöre, Uhr und Sendesteuerung in einer aufgeräumten Kopfzeile. Radio-Symbol und zentrierter Programmtitel bilden die Mitte. Links stehen Crossfade, Sprechen, Jingles und Uhr, rechts Sendestatus, Sendungsvorbereitung, quadratische Initialen, Hilfe und Einstellungen. Die Oberfläche passt sich an Fenstergröße und Zoom an.

- Crossfade-Dauer direkt eintippen; der Aktiv-Schalter sitzt mittig darunter. Der Header hebt sich mit einer zum Theme passenden Fläche und sanftem Auslauf ab.
- Neuer README-Header mit Radio-Emblem und Programmnamen; Dokumentation, Projektvorgaben und ungenutzte Altdateien bereinigt.
- Einheitliche Gestaltung in allen acht Farbwelten sowie im Hell- und Dunkelmodus.
- Warteschlangentitel per Drag & Drop auf freie oder pausierte Decks laden; laufende Decks bleiben geschützt.
- „Jingles“ schaltet Intro, Outro und Jingles ausschließlich lokal stumm. Ein roter Durchstrich kennzeichnet die stummen Kopfhörer; der Stream bleibt unverändert.
- Tabellenspalten mit der Maus verbreitern und pro Profil speichern. Doppelklick stellt die Standardbreiten wieder her.
- Sendethema über den Stift direkt in der Card bearbeiten. Mikrofoneinstellungen und Programmende liegen in den allgemeinen Einstellungen.
- Eine gemeinsame interaktive Führung erklärt die Studiofunktionen.
- Der Uhrklick öffnet Liveinfos mit DWD-ICON-Wetterdaten über Open-Meteo für acht deutsche Städte, Höchst-/Tiefstwerten und Heute/Morgen. Die Nachrichten wechseln zwischen Deutschland und Welt und zeigen kurze Feedmeldungen statt vollständiger Artikel. Die Nachrichtenliste scrollt innerhalb ihrer Karte; das Wetter bleibt sichtbar.

Decksteuerung, Mixpilot, optionale Intros und Outros, SPCast-/Icecast-Übertragung, DJ-Übergabe, freie Sprechtasten, Ramp-Anzeige, Musikbibliothek, Playlists und die bestätigungsgebundene Wunschregie bleiben erhalten. Persönliche Profile und Zugänge bleiben bei Updates erhalten.

52 lokale Prüfsuiten sowie der Funktionstest des tatsächlich gebauten Programmpakets sind bestanden. Dazu gehören native Wiedergabe, Intro/Outro, Crossfade, lokale Jingle-Stummschaltung, Profiltrennung, Spaltenbedienung, Themewechsel und lokale Teststreams. Eine produktive Sendung und das persönliche Mikrofon wurden für die Prüfung nicht verwendet.

Der Installer enthält Electron, die selbstständige .NET-Audiolaufzeit und FFmpeg einschließlich DLLs und Lizenzhinweisen. Ausgeliefert wird ausschließlich MischWerk-Live-Studio-Setup.exe, entsprechend der bestehenden Projektentscheidung ohne digitale Signatur. Der feste Installationspfad lautet C:\Program Files\MischWerk.

Produktversion 1.1 (maßgeblich in project/package.json) mit dem annotierten Tag live-studio/v1.1.
