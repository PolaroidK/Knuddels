# Projektstatus – Version 1.1

Version 1.1 enthält den verbesserten Wunschabgleich, lesbare Herkunftsangaben, größere Decktexte und bereinigte Sendebuttons. Die Versionsbeschreibung steht in [RELEASE.md](RELEASE.md); Einrichtung, Prüfwege und Ausgabeorte stehen in [BUILD.md](BUILD.md).

## Wunschabgleich und Lesbarkeit

Der Wunschabgleich berücksichtigt vertauschte Reihenfolgen, normalisierte Schreibvarianten und begrenzte Tippfehler einschließlich Buchstabendrehern. Unscharfe Treffer erscheinen als vorhandene Vorschläge zur Aufnahmeprüfung, ohne automatische Bindung oder falschen Fehlbestand. Titel, Herkunft samt Wunschsteller und Bedienung erhalten getrennte Zeilen. Decktitel und Interpret sind größer; der Sendebutton zeigt ein einziges Symbol ohne doppelte Stoppsymbole.

Die isolierte Electron-Prüfung umfasst lange Namen, mehrere Fenstergrößen, 150 Prozent Zoom, beide Darstellungsmodi sowie vier Zustände des Sendebuttons. Zusätzliche gezielte Prüfungen decken kurze Tippfehlertitel, die bestätigte Aufnahmeauswahl und die weiterhin sichtbaren Interpreten bei langen Decktiteln ab.

## Oberfläche

Die Kopfzeile bündelt links Crossfade, Sprechen, Jingles und Uhr. Radio-Emblem und zentrierter Programmtitel stehen in der Mitte; rechts folgen Sendestatus, Sendungsvorbereitung, quadratische Initialen, Hilfe und Einstellungen. Die zum Theme passende Headerfläche läuft vor den Decks aus. Alle acht Farbwelten, beide Modi, mehrere Fenstergrößen und Zoom sind Teil der Oberflächenprüfung.

Deck A, Deck B und Sendethema stehen über Bibliothek, Warteschlange und Wunschbox. Das Thema wird direkt in der Card bearbeitet. Spaltenbreiten sind per Maus verstellbar und profilbezogen gespeichert. Warteschlangentitel lassen sich auf freie beziehungsweise pausierte Decks ziehen; laufende Decks bleiben nativ geschützt. Eine gemeinsame interaktive Führung erklärt die Bedienung.

„Jingles“ schaltet Intro, Outro und direkte Jingles ausschließlich lokal stumm. Der Stream bleibt unverändert; rote durchgestrichene Kopfhörer zeigen den Zustand. Die Uhr öffnet ein wiederverwendbares Liveinfo-Fenster mit DWD-ICON-Prognosen über Open-Meteo für acht Städte sowie kurzen Deutschland-/Welt-Feedmeldungen. Wetter bleibt vollständig sichtbar, nur die Nachrichtenliste scrollt intern.

## Prüfung und Grenzen

Die Prüfungen umfassen native Wiedergabe, Mikrofon-DSP, Intro/Outro, Crossfade, Jingle-Abhöre, Profile, Wunschregie, Spaltenbedienung, Themes und lokale Teststreams. Der Pakettest startet tatsächlich das gebaute Electron-Programm mit NAudio und FFmpeg. Tests verwenden isolierte Profile, synthetische Medien, lokale Emulatoren und Loopback-Ziele; persönliches Mikrofon und produktive Sendung werden damit nicht abgenommen. Aktuelle Ergebnisse entstehen bei jedem Lauf unter `build/live-studio/` im Repository-Stamm (`test-results.json`, `test-runs/`, `packaged-app-results.json`); frühere Einzelmessungen sind kein aktueller Nachweis.

Ramp-Daten sind an Aufnahme, Revision und native Dateiposition gebunden. Synthetische Vertragsprüfungen und empfangene Redaktionsdaten sind von allgemeiner Erkennungsqualität zu unterscheiden. Backend-Bereitstellung und externe Hörbarkeit bleiben eigene Nachweise. Führende Verträge stehen in [BUILD.md](BUILD.md), [WISH_SYNC.md](WISH_SYNC.md) und [RAMP-DATENVERTRAG.md](../../../docs/RAMP-DATENVERTRAG.md).

## Auslieferung

Produktversion 1.1 mit dem annotierten Tag live-studio/v1.1. Ausschließlich MischWerk-Live-Studio-Setup.exe wird als Release-Datei bereitgestellt; persönliche Releases-Ablage und zurückgeladener GitHub-Download werden per SHA-256 abgeglichen. Das Repository bleibt privat. Produktive Firebase-/Knuddels-Bereitstellungen gehören nicht zur Studio-Auslieferung.
