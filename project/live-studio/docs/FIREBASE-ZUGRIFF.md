# Firebase-Zugriff des Live Studios

Das Live Studio ist ein reiner Client des gemeinsamen Firebase-Projekts
`radio-mischwerk` mit der Firestore-Datenbank `(default)`. Maßgeblich für
Backend, Regeln, Indizes, Functions, Rechte, Bereitstellung und alle Bereiche,
die das Studio nicht selbst nutzt, ist die
[gemeinsame Übersicht im Bereich android-radio](../../android-radio/docs/GEMEINSAMES-FIREBASE.md).
Den Ablauf von Sendung, Übergabe und Wünschen legt der
[Studio-Sendungsvertrag](../../android-radio/docs/STUDIO-SENDUNGSVERTRAG.md) fest.

## Führende Quelle

Regeln, Indizes, Functions und Bereitstellungskonfiguration liegen ausschließlich
unter `project/android-radio/firebase/` im Repository-Stamm; nur von dort
wird bereitgestellt. Dieser Bereich enthält keine Kopien davon, sondern nur
Clientcode und die sichere Vorlage
[firebase-config.json.example](../firebase-config.json.example) in der Bereichswurzel; die lokale
Konfiguration liegt ignoriert unter `.local/live-studio/firebase-config.json` im Repository-Stamm.
Die lokale Regelprüfung `tests/funktionen/firebase-regeln/` liest die führenden Regeln direkt
aus dieser Quelle; ein Tag oder Release des Live Studios stellt nichts bereit.

| Einstellung | Wert |
| --- | --- |
| Firebase-Projekt | radio-mischwerk |
| Firestore | (default) |
| Storage-Bucket | radio-mischwerk.firebasestorage.app |
| Functions-Region | europe-west3 |

Die öffentliche Clientkonfiguration wird über den dokumentierten
[Einrichtungsweg](ENTWICKLUNG.md#einrichtung) erzeugt. Persönliche Konten,
Passwörter, ID-Tokens und DJ-Zugänge werden nicht mitgeliefert.

## Konten und Sendezugang

Das Live Studio verlangt das Fachrecht `djBroadcast` aus `accountPermissions`
und einen gültigen eigenen Sendezugang; Rechte vergibt ausschließlich die
MischWerk Verwaltung. Das persönliche Studioprofil liegt unter
`users/{uid}/profiles/account`, der reguläre Sendezugang gesondert unter
`users/{uid}/profiles/account/djAccess/server`. Das Encoderziel wird mit seiner
tatsächlichen Firestore-`updateTime` an die Reservierung gebunden; eine spätere
Zieländerung verhindert einen Start mit veralteter Freigabe.

Lokale Profile und geschützte Sitzungen bleiben unter `%APPDATA%\de.solvex.livestudio` (bis Version 1.1 `%APPDATA%\mischwerk`).
Ein Kontowechsel verwirft fremde Antworten und trennt Profile, Warteschlangen
und Zugangsdaten. Ein Token eines anderen Firebase-Projekts wird nicht
wiederverwendet.

## Gemeinsame Musik

Das Studio empfängt den gemeinsamen Bestand aus `musikredaktion_catalog` und
liest aktualisierte Dateien und Tags über die vorhandene Bibliotheksüberwachung.
Es implementiert keine eigene Recherche, Ramp-Erkennung oder konkurrierende
Tag-Verteilung. Lokale Arbeit bleibt unabhängig von gemeinsamen Schreibrechten
möglich. Zeitbasis und Aufnahmebindung:
[Ramp-Datenvertrag](../../docs/RAMP-DATENVERTRAG.md).

## Sendung und Hörerwünsche

Das Studio nutzt `studioBroadcastAction` für Reservierung, öffentliche
Bestätigung, Lebenszeichen, Wunschbox und DJ-Übergabe, `studioWishAction` für
die Wunschqueue (reguläre Studioaktionen `accept`, `prepare` und `done`) und
`listDjAccounts` für die berechtigt sichtbare DJ-Auswahl. Erst nach
Source-Handshake und tatsächlichem PCM-/MP3-Fortschritt wird eine Sendung
öffentlich. Audio läuft bei späterem Cloudausfall weiter; eine Wiederverbindung
prüft aktuelle Rechte, Sendeziel und Nutzfortschritt erneut. Es gibt keine
direkte Studio-Knuddels-Anbindung. Das Studioverhalten im Einzelnen steht in
[WUNSCHREGIE.md](WUNSCHREGIE.md).

## Prüfgrenzen

Lokale Handler-, Auth-/Firestore-Emulator- und Paketprüfungen verwenden
synthetische Konten und Medien. Sie bestätigen keine neue produktive
Bereitstellung, App-Check-Abnahme oder externe Hörbarkeit. Installations-,
Veröffentlichungs- und Backendaufträge bleiben getrennt.
