# Firebase-Anbindung des Live Studios

## Projekt und Zuständigkeit

Live Studio, Musikredaktion, Verwaltung, Android und Homepage verwenden das gemeinsame Projekt **radio-mischwerk**. Führendes Backend, Firestore-/Storage-Regeln, Indizes, Functions und produktive Bereitstellung liegen ausschließlich im Bereich project/android-radio unter project/android-radio/project/firebase (vom Repository-Stamm); nur von dort wird bereitgestellt. Live Studio enthält ausschließlich seinen Clientcode und die sichere Beispielkonfiguration project/live-studio/project/firebase/firebase-config.example.json, aber keine Kopie von Regeln, Indizes, Functions oder Bereitstellungskonfiguration. Die lokale Regelprüfung test:firestore-rules liest die führenden Regeln direkt aus dieser Quelle.

| Einstellung | Wert |
| --- | --- |
| Firebase-Projekt | radio-mischwerk |
| Firestore | (default) |
| Storage-Bucket | radio-mischwerk.firebasestorage.app |
| Functions-Region | europe-west3 |

Die öffentliche Clientkonfiguration wird über den dokumentierten [Einrichtungsweg](ENTWICKLUNG.md#einrichtung) erzeugt. Persönliche Konten, Passwörter, ID-Tokens und DJ-Zugänge werden nicht mitgeliefert.

## Konten und private Daten

accountPermissions ist maßgeblich. Die zentrale Verwaltung vergibt einzelne Fachrechte; Live Studio verlangt djBroadcast und einen gültigen eigenen Sendezugang. Kontoinhaberschaft und Bibliotheksleitung sind serverseitig geschützt. Ein Client darf sich weder Rechte noch ownerProtected geben. Private interne Kontonamen, öffentliche DJ-Kennung und lokale Streamzugänge bleiben getrennt.

Das persönliche Studioprofil liegt unter users/{uid}/profiles/account. Der reguläre Sendezugang liegt gesondert unter users/{uid}/profiles/account/djAccess/server. Nur die dafür serverseitig berechtigten Konten erhalten Zugriff. Das Encoderziel wird mit seiner tatsächlichen Firestore-updateTime an die Reservierung gebunden; eine spätere Zieländerung verhindert einen Start mit veralteter Freigabe.

Lokale Profile und geschützte Sitzungen bleiben unter %APPDATA%\mischwerk. Kontowechsel verwirft fremde Antworten und trennt Profile, Warteschlangen und Zugangsdaten. Ein Token eines anderen Firebase-Projekts wird nicht wiederverwendet.

## Gemeinsame Musik

musikredaktion_catalog enthält stabile Titelkennungen und den gemeinsamen Bestand. audioMetadata überträgt den bestätigten Tag- und Prüfstand, ohne unveränderte Audiodateien erneut hochzuladen. musicPublish, musicMetadataEdit und musicAudioEdit sind unabhängige Schreibrechte. Aktive Arbeitskonten dürfen gemeinsame Musik empfangen; ausschließlich das geschützte Inhaberkonto bestimmt gemeinsame Entfernungen. Technische Löschvermerke verhindern die Wiederveröffentlichung alter Kopien.

Studio liest aktualisierte Dateien und Tags über die vorhandene Bibliotheksüberwachung. Es implementiert keine eigene Recherche, Ramp-Erkennung oder konkurrierende Tag-Verteilung. Lokale Arbeit bleibt unabhängig von gemeinsamen Schreibrechten möglich. Zeitbasis und Aufnahmebindung: [Ramp-Datenvertrag](../../../docs/RAMP-DATENVERTRAG.md).

## Sendung und Hörerwünsche

studioBroadcastAction führt Reservierung, öffentliche Bestätigung, Lebenszeichen, Wunschbox und DJ-Transfer. Erst nach Source-Handshake und tatsächlichem PCM-/MP3-Fortschritt wird eine Sendung öffentlich. Audio läuft bei späterem Cloudausfall weiter; Wiederverbindung prüft aktuelle Rechte, Sendeziel und Nutzfortschritt erneut.

studioWishAction führt bestätigte Wunschaktionen und revisionsgebundene Queue-Seiten. Reguläre Studioaktionen sind accept, prepare und done. Frühere Belege anderer Aktionen bleiben klärbar. Nur die eigene gültige Live-Verantwortung darf die private Liste lesen. listDjAccounts liefert die berechtigt sichtbare DJ-Auswahl. Der vollständige Studioablauf steht in [WUNSCHREGIE.md](WUNSCHREGIE.md).

Web und Android reichen über submitWish ein. Knuddels verwendet seinen bestehenden signierten Transport. Herkunft und Anzeigenamen sind Anzeigedaten und vergeben keine Rechte. Es gibt keine direkte Studio-Knuddels-Anbindung. publishCurrentTrack ist stillgelegt und darf nicht erneut als Encoder-Schreibweg aktiviert werden.

## Prüfgrenzen

Lokale Handler-, Auth-/Firestore-Emulator- und Paketprüfungen verwenden synthetische Konten und Medien. Sie bestätigen keine neue produktive Bereitstellung, App-Check-Abnahme oder externe Hörbarkeit. Installations-, Veröffentlichungs- und Backendaufträge bleiben getrennt.
