# Wunschregie V1 – Kompatibilitätsvertrag und DJ-Nick-Zuordnung

Der geltende Vertrag für Sendung, Wunschqueue und Knuddels-Kanal steht ausschließlich in [STUDIO-SENDUNGSVERTRAG.md](STUDIO-SENDUNGSVERTRAG.md). Die frühere Wunschregie zwischen Live Studio und Knuddels ist entfallen. Dieses Dokument bleibt, weil Code und Tests folgende Teile weiterhin verwenden:

- die Nick-Zuordnung `setDjKnuddelsLink`, unverändert gültig;
- die Prüfung der zulässigen V1-Felder `studioWishControl` und `studioWishResults` in [studio-wish-control.js](../firebase/functions-publish/studio-wish-control.js) mit [Tests](../firebase/functions-publish/tests/funktionen/knuddels-relay/studio-wish-control.test.js) für ältere Knuddels-Pakete;
- die sechs historischen Aktionsnamen in gespeicherten Belegen von Firebase, Live Studio und MischWerk-UserApp.

## Dauerhafte DJ-Zuordnung über den Nick

MischWerk Verwaltung speichert den tatsächlichen Knuddels-Nick dauerhaft zum gewählten Firebase-DJ-Konto. Der lokale interne Kontoname bleibt unabhängig davon. Leeres Speichern hebt die Zuordnung auf.

Firebase verwaltet die Zuordnung geschützt unter `djKnuddelsLinks/{uid}` und einen privaten eindeutigen Nickindex `djKnuddelsNickIndex/{sha256(normalizedNick)}`. Nur die Serveroperation `{operation:"setDjKnuddelsLink",uid,knuddelsNick}` am authentifizierten HTTP-Endpunkt `studioWishAction` schreibt beide atomar. Sie verlangt die feste Kontoinhaberschaft (`musicManage`, sonst HTTP 403 `editor_required`). Das Zielkonto muss beim Zuordnen vorhanden und aktiv sein, einen DJ-Zugang und `djBroadcast` besitzen. Direkte Client-Schreibzugriffe sind gesperrt. Nickabgleich: Leerraum am Rand entfernen, Unicode NFC und Kleinschreibung, höchstens 50 Zeichen. Kein Ableiten aus E-Mail, Anzeigename, Sendeserver-Benutzername oder frei behaupteter Clientrolle.

Umbenennen, Entfernen oder Neuverknüpfen erzeugt eine neue Zuordnungsrevision und entzieht die bisherige Studiobindung transaktional. Ein bereits vergebener Nick ergibt `nickname_already_linked`. Knuddels benötigt keine Firebase-UID-Tabelle.

## V1-Felder im signierten Kanal

Der V1-Statusweg von `publishKnuddelsState` prüft weiterhin:

- `studioWishControl`: `null` oder genau `{version:1,nick,sessionId}`. `sessionId` besteht aus 16–128 ASCII-Zeichen: Buchstaben, Ziffern, Unterstrich oder Bindestrich. Bei `station.onAir=true` muss der Nick zum gemeldeten Moderationsnick passen. Sonst HTTP 400 `invalid_studio_control`.
- `studioWishResults`: höchstens ein Eintrag `{commandId,sessionId,state,reason}`; `commandId` sind 64 kleine Hexadezimalzeichen. `applied` verlangt `reason:null`; `rejected` verlangt `stale_wish`, `not_allowed`, `not_found`, `moderation_changed` oder `storage_failed`. Sonst HTTP 400 `invalid_studio_result`.

Die Felder bewirken keine Speicherung. Auf eine gültige Fähigkeitsmeldung antwortet der V1-Weg mit der leeren Liste `studioWishCommands: []`; Aufträge an Knuddels werden nicht mehr ausgegeben. Bei Studioautorität weist der V1-Weg neue Statusschreibvorgänge insgesamt mit HTTP 409 `legacy_writer_disabled` ab. `studioWishAction` ohne `contractVersion:2` antwortet, abgesehen von `setDjKnuddelsLink`, mit HTTP 409 `unsupported_version`.

`wishUpdates` bestätigt im V1-Weg externe Wünsche, `studioWishUpdates` native Wünsche. Native Kennungen: `knuddels:` plus 1–84 Zeichen aus Buchstaben, Ziffern, Unterstrich oder Bindestrich. Native und externe Updates zusammen höchstens 100 pro POST; externe Rücklieferung höchstens zehn.

## Historische Aktionen

Gespeicherte Belege können diese Aktionen enthalten. Neue Mutationen gibt es nur für `accept`, `prepare` und `done` im Vertrag V2; `defer`, `playing` und `discard` ergeben dort HTTP 409 `action_retired`. Vorhandene Belege bleiben aufklärbar und werden nie als gespielt umgedeutet.

| Aktion | Frühere Wirkung |
| --- | --- |
| `accept` | Empfang bestätigen, vorhandenen Platz erhalten; `queued` wird `received`, `received` und `preparing` bleiben erhalten. Kein erneutes Annehmen von `playing`. |
| `prepare` | `queued` oder `received` an beliebiger Position vorbereiten; vorhandenes `preparing` idempotent bestätigen. |
| `defer` | Vorbereitung zurücknehmen, Empfangsbeleg erhalten. |
| `playing` | Vorbereiteten Wunsch an Position 1 als laufend markieren, ohne zusätzliche Audiowiedergabe. |
| `done` | Abschließen und aus der offenen Liste entfernen. |
| `discard` | Verwerfen und aus der offenen Liste entfernen. |

Keine Sortierung, kein `move`, kein Einfügeanker.

## API-Grenzen und Takt

Der bestehende **20-Sekunden-Publisher-Timer** bleibt der einzige Timer für diesen Kanal. Höchstens ein tatsächlicher HTTP-Aufruf gleichzeitig. Kein rekursiver Folge-POST aus einer HTTP-Antwort und kein zusätzlicher Schnellpoller. `postURL` überträgt `payload`, `ts`, `nonce` und `sig` als Strings; URL, Signatur und Secret bleiben bestehen. Keine neue Knuddels-API, kein Callable und kein zusätzliches Secret.

Die lokale gemeinsame HTTP-Antwortgrenze beträgt **32768 UTF-16-Zeichen und UTF-8-Bytes**. Das ist ein zusätzlicher eigener Schutzwert, keine behauptete offizielle Knuddels-Quote. Firebase kürzt im V1-Weg bei Bedarf ausschließlich noch ausstehende externe Wunschrücklieferungen; Pflichtteile und Verwaltungsaufträge werden nicht still abgeschnitten. Die Studio-Abfrage im Firebase-Projekt beschleunigt den nativen Takt nicht.
