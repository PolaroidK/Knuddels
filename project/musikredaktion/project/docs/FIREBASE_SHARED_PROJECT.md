# Gemeinsames Firebase-Backend aus Sicht der Musikredaktion

Die Musikredaktion ist ein reiner Client des gemeinsamen Firebase-Projekts
`radio-mischwerk` mit der Firestore-Datenbank `(default)`. Maßgeblich für
Backend, Regeln, Indizes, Functions, Bereitstellung und alle Bereiche, die die
Musikredaktion nicht selbst nutzt, ist die
[gemeinsame Übersicht im Bereich android-radio](../../../android-radio/project/docs/FIREBASE_SHARED_PROJECT.md).
Der geprüfte Musikschreibvertrag steht in
[MUSIC_PERMISSIONS.md](../../../android-radio/project/docs/MUSIC_PERMISSIONS.md).

## Führende Quelle

Regeln, Indizes, Functions und Bereitstellungskonfiguration liegen ausschließlich
unter `project/android-radio/project/firebase/` im Repository-Stamm; nur von dort
wird bereitgestellt. Dieser Bereich enthält keine Kopien davon, sondern nur
Clientcode, die sichere Vorlage [firebase-config.example.json](../firebase/firebase-config.example.json)
und die [Clientsicht der Berechtigungen](../firebase/ROLLENZUWEISUNG.md).
`Test-FirebaseRules.ps1` und `Test-SharedMetadataRules.ps1` prüfen die führenden
Regeldateien; ein Tag oder Release der Musikredaktion stellt nichts bereit.

## Vom Client genutzte Schnittstellen

| Schnittstelle | Zugriff der Musikredaktion |
| --- | --- |
| Firebase Authentication | Anmeldung mit E-Mail und Passwort, Tokenerneuerung und Passwort-Zurücksetzen. Die Sitzung liegt DPAPI-geschützt lokal. |
| `accountPermissions/{uid}` | Ausschließlich lesend: eigenes aktives Arbeitskonto und die Musikfreigaben `musicPublish`, `musicMetadataEdit` und `musicAudioEdit`; Änderungen werden über den Firestore-Änderungsstream beobachtet. |
| `musikredaktion_catalog` | Lesend und über den gRPC-Änderungsstream; direkte Clientwrites sind gesperrt. |
| Function `syncSharedMusic` (`europe-west3`) | Einziger gemeinsamer Schreibweg für neue Titel, Tags, Ramp, Audioersatz und Entfernung mit Versionsbedingung. |
| Function `lookupMusicFingerprint` (`europe-west3`) | Zentraler authentifizierter AcoustID-Zugang; übertragen werden nur Anfragenkennung, Fingerabdruck und Dauer. |
| Storage `musikredaktion_downloads/{documentId}/{sha256}` | Upload und Download der geprüften Audiofassungen; Aufräumen entfernter Titel durch die Bibliotheksleitung. |

Konten, private Namen, DJ-Zugänge, Knuddels-Nickzuordnungen und die Vergabe von
Berechtigungen gehören ausschließlich zur eigenständigen MischWerk Verwaltung.
Sendetool-Profile, Live-Studio- und Übergabebereiche bleiben vom Musikabgleich
unberührt.

## Lokale Konfiguration

Die lokale Verbindung liegt unter `%LOCALAPPDATA%\MischWerk\Musikredaktion\firebase-config.json`
und wird weder versioniert noch in Pakete kopiert. Der Installer liefert
ausschließlich die vier öffentlichen Clientfelder `ApiKey`, `ProjectId`,
`DatabaseId` und `StorageBucket` als `Einrichtung/firebase-client.json` mit.
Geheimnisse, Dienstkontoschlüssel, Sitzungstokens und Kontopasswörter gehören
nicht in diese Übersicht.
