# MischWerk – Playlists nach Genre und Jahrzehnt

Genres sind offen; die vereinbarten Jahrzehntgrenzen bleiben erhalten.

## Genres

Das Genre ist ein freies Eingabefeld. Vorschläge stammen ausschließlich aus den eingelesenen Dateitags und begrenzen die Eingabe nicht. Auch vor dem ersten Import kann beispielsweise eine Playlist für „Dream Pop“ angelegt werden. Es gibt keine inhaltliche Positivliste, automatische Umbenennung oder Zuordnung zu „Sonstiges“.

Ein einzelner Wert umfasst höchstens 4096 UTF-16-Zeichen. Leere Eingaben und Steuerzeichen sind ungültig. Groß-/Kleinschreibung bleibt gespeichert; der genaue Vergleich ignoriert sie und äußere Leerzeichen. „Trance“, „Goa“ und „Psytrance Remix“ treffen deshalb keine Playlist „Psytrance“.

Mehrere vom Dateileser gelieferte Genrewerte werden strukturiert erhalten. Jeder einzelne Wert kann im Bibliotheksfilter und in einer Genre-Playlist verwendet werden. Komma, Schrägstrich und Semikolon innerhalb eines Werts bleiben Text. Bei ID3v2.4 trennt NUL die tatsächlichen Einzelwerte. Studio schreibt keine Tags und führt keine eigene Online-Recherche aus.

Alte Cacheeinträge ohne strukturiertes Genre-Array lesen ihre Metadaten beim nächsten normalen Einlesen einmal nach. Unveränderte neue Einträge werden danach wiederverwendet; geänderte Tags erkennt die vorhandene Dateiüberwachung. Fehler erhalten vorhandene Daten, bleiben sichtbar und werden beim nächsten Einlesen erneut versucht. Musikpfade, stabile Titelkennungen, Playlists und Warteschlangen werden nicht neu vergeben. Alte gespeicherte Genre-Playlists bleiben erhalten.

## Jahrzehnte

| Auswahl | Jahresbereich | Gespeicherter Playlist-Wert |
|---|---|---|
| 50er | 1951–1959 | 1950 |
| 60er | 1961–1969 | 1960 |
| 70er | 1971–1979 | 1970 |
| 80er | 1981–1989 | 1980 |
| 90er | 1991–1999 | 1990 |
| 2000er | 2001–2009 | 2000 |
| 2010er | 2011–2019 | 2010 |
| 2020er | 2021–2029 | 2020 |
| 2030er | 2031–2039 | 2030 |
| 2040er | 2041–2049 | 2040 |
| 2050er | 2051–2059 | 2050 |
| 2060er | 2061–2069 | 2060 |
| 2070er | 2071–2079 | 2070 |
| 2080er | 2081–2089 | 2080 |
| 2090er | 2091–2099 | 2090 |

Die Jahresangabe aus den Dateimetadaten wird vollständig ausgewertet. Der gespeicherte Jahrzehntwert wie `1990` ist ein Anker; zugeordnet werden ausschließlich die Jahre `1991` bis `1999`. Das Ankerjahr selbst gehört nicht dazu. Dasselbe gilt für alle 15 angebotenen Jahrzehnte.

Neben vierstelligen Werten akzeptiert die Playlist-Erstellung eindeutige Kurzwerte: `50` bis `90` stehen für `1950` bis `1990`, `00` bis `40` für `2000` bis `2040`. Für `2050` bis `2090` ist die vierstellige Schreibweise erforderlich, da zweistellige Werte sonst mehrdeutig wären. Ohne lesbare Jahresangabe oder bei Jahren außerhalb von 1950 bis 2099 bleibt der Titel für Jahrzehnt-Playlists unzugeordnet. Mischwerk ermittelt keine Erstveröffentlichung aus dem Internet.

## Prüfungen

`tests/funktionen/bibliothek/playlists.test.js` prüft freie und mehrfache Genres, Unicode, wörtliche Satzzeichen, technische Eingabegrenzen, genaue Vergleiche, alle 15 Jahrzehnte sowie Speicherung und Erhalt vorhandener Playlists.

Die Studio-Simulation (`tests/funktionen/oberflaeche/`) prüft das freie Feld bei leerer Bibliothek, Vorschläge aus unbekannten Tags und die unabhängige Jahrzehntzuordnung. `tests/funktionen/bibliothek/bibliothekscache.test.js` liest echte synthetische ID3v2.4-Dateien mit mehreren Genres, prüft Satzzeichen, Cache-Neustart und einmalige Altcache-Ergänzung. Der Pakettest prüft zusätzlich Import, Filter und Erstellung einer Dream-Pop-Playlist über die wirkliche Oberfläche und die echten IPC-Handler.
