# Firebase-Anbindung für Android und Knuddels

## Pflichtkonfiguration des Release-Builds

Die lokale Radio-Konfiguration bleibt unter `app/google-services.json` und
ist aus Git ausgeschlossen. Der signierte GitHub-Workflow stellt dieselbe Datei
über `ANDROID_GOOGLE_SERVICES_JSON_BASE64` bereit; der Inhalt wird nicht in Dokumentation ausgegeben.
`verifyReleaseConfiguration` prüft Projekt und App-Kennung und verhindert einen
Release ohne diese Pflichtkonfiguration. Emulatorziele und eine fremde
Functions-Region sind im Release ebenfalls gesperrt. Debug-Prüfungen mit
synthetischen Daten bleiben davon unabhängig.

Die Firebase-Clientdatei enthält die Zuordnung der Android-App zu Radio
MischWerk. Sie ersetzt weder den Signierschlüssel noch private Server-Secrets.
Bei Änderungen an der freigegebenen Firebase-App muss das CI-Secret bewusst
nachgeführt werden. Details stehen in
[Entwicklung und Release](ENTWICKLUNG.md).

## Firebase-Projekt

- Projekt: `Radio MischWerk` (`radio-mischwerk`), gemeinsam mit Live Studio, Musikredaktion und Verwaltung ([Übersicht](GEMEINSAMES-FIREBASE.md)).
- Android-App: `de.solvex.radiomischwerk`; die lokale `app/google-services.json` ist ignoriert und bleibt außerhalb von Git.
- Tarif: Blaze aktiviert. Kostenüberwachung und Budgetwarnung sind auf Betreiberwunsch zurückgestellt und keine Voraussetzung.
- Authentication: anonyme Anmeldung aktiviert. App Check API aktiviert, Play Integrity für den lokalen Release-Schlüssel registriert. Ein Debug-Token für das AVD `Pixel_9_Pro_XL` ist registriert. Die Callables erzwingen App Check; ein Release-Lauf mit Play Integrity auf einem physischen Gerät bleibt ein gesonderter Nachweis.
- Firestore: Standarddatenbank, Standard-Tarif, Region `europe-west3`, produktive Regeln aktiv. Die Region ist dauerhaft festgelegt.
- Cloud Functions Runtime ist Node.js 22 in `europe-west3`.

## Zuständigkeiten und Datenfluss

Firebase führt Sendung, Thema, Wunschbox und die Wunschqueue; das Live Studio steuert sie nach dem [Studiovertrag V2](STUDIO-SENDUNGSVERTRAG.md). Knuddels ist Empfänger und reicht eigene Wünsche ein. Die Uhr ist nur eine Begleiterin der Smartphone-App und greift nicht selbst auf Firebase zu.

```text
Live Studio --HTTPS--> studioBroadcastAction / studioWishAction --> Firestore
Android/Web --Callable submitWish--> zentrale Studioqueue
Android/Web <--Firestore/Callable-- station/current und eigener Wunschstatus
Knuddels <--signierter POST publishKnuddelsState, HTTP-200-Antwort--> Firebase
```

Knuddels erhält keine Firestore-Client-Schreibrechte. `publishKnuddelsState` prüft eine HMAC-Signatur mit dem serverseitigen Sync-Secret und schreibt über das Firebase Admin SDK; Admin-Zugriffe umgehen Firestore Security Rules, daher prüft die Function selbst Schema und Authentisierung. Android kann nur lesen: den Senderstatus und den eigenen Wunschstatus. Direkte Client-Schreibzugriffe auf diese Dokumente sind gesperrt.

Einen WebHook gibt es nicht: Der Knuddels-AppServer verweigert die Registrierung für diese App. Eine WebHook-Freischaltung, neue Ziel-URL und ein zusätzlicher Relay-Schlüssel sind keine Voraussetzung. Vorhandene alte Secret-Container bleiben unangetastet und werden nicht verwendet.

## Firestore-Pfade und Verträge

- `station/current`: `wishboxOpen`, `onAir`, `moderatorNick`, `topic`, optional `ticker`, `updatedAt`; im Vertrag V2 zusätzlich `contractVersion`, `protocolEpoch`, `revision`, `broadcastState`, `validUntil` und `queueRevision`.
- `users/{uid}/wishStatuses/{submissionId}`: `state`, `position`, `updatedAt`, optional `expiresAt`.
- `wishOwners/{submissionId}`: private serverseitige Zuordnung der opaken Einreichungs-ID zur Firebase-UID; nicht vom Client lesbar oder schreibbar.
- `pendingWishes/{submissionId}` (nur früherer Weg ohne Studioautorität): serverprivate Übermittlungsaufträge mit Text, optionalem Namen, UID, `createdAt` und fester `deliveryDeadlineAt`. Nur bis zur Quittung vorhanden; keine zweite DJ-Warteliste.
- `wishSubmitLimits/{uid}`: serverprivater Zeitstempel für höchstens einen neuen Wunsch je UID alle 30 Sekunden. Idempotente Wiederholungen verbrauchen keinen neuen Zeitraum.
- Terminale Stati `done` und `discarded` laufen nach sieben Tagen ab. TTL-Indizes sind für `wishStatuses` und `wishOwners` konfiguriert.
- Erlaubte Statuswerte: `pending`, `received`, `queued`, `preparing`, `playing`, `done`, `discarded`. Eine aktive Position ist eine positive Ganzzahl, sonst `null`.
- `station/current` gilt nach 45 Sekunden als veraltet. Fehlender, veralteter oder ungültiger Zustand gilt für Android als geschlossen/unbekannt.

### Knuddels → Firebase: `publishKnuddelsState`

HTTPS-Function in `europe-west3`, ausschließlich `POST`. Der Knuddels-Statuskanal authentisiert sich über einen signierten Body, weil Authorization-Header des AppServers nicht am Function-Eingang ankommen. Nutzlasten mit `contractVersion: 2` folgen dem [Studiovertrag](STUDIO-SENDUNGSVERTRAG.md#knuddels-über-bestehenden-hmac-kanal). Die Transportsignatur ist für beide Verträge gleich.

Der folgende V1-Vertrag bleibt als Kompatibilitätsweg im Code und in den Tests. Bei Studioautorität weist er Statusschreibvorgänge mit HTTP 409 `legacy_writer_disabled` ab. Fachliche V1-Nutzlast:

```json
{
  "station": {
    "wishboxOpen": true,
    "onAir": true,
    "moderatorNick": "Beispiel",
    "topic": "Sendung",
    "ticker": { "enabled": true, "text": "Willkommen bei Radio MischWerk.", "speed": 48, "direction": "left" },
    "updatedAt": 1790000000000
  },
  "wishUpdates": [
    { "submissionId": "opaque-client-id", "state": "queued", "position": 4 }
  ]
}
```

`data` enthält genau die vier Strings `payload`, `ts`, `nonce`, `sig`. Firebase akzeptiert JSON und `application/x-www-form-urlencoded`, einschließlich der bereits vom Framework dekodierten Felder in `request.body`:

```javascript
var payload = JSON.stringify(contract);
var ts = String(new Date().getTime());
var nonce = RandomOperations.getRandomString(16,
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789");
var sig = hmacSha256HexUtf8(syncSecret, "v1." + ts + "." + nonce + "." + payload);
externalServerAccess.postURL(syncUrl, {
  data: { payload: payload, ts: ts, nonce: nonce, sig: sig },
  onSuccess: handleSuccess,
  onFailure: handleFailure
});
```

`hmacSha256HexUtf8` ist im Knuddels-Backend ES5-/Rhino-kompatibel zu implementieren; es ist keine vorhandene Knuddels-Crypto-API. Der Signaturtext wird exakt wie übertragen als UTF-8 gehasht, einschließlich JSON-Leerzeichen, Umlauten und Emoji. Schlüssel sind die UTF-8-Bytes des vorhandenen `KNUDDELS_SYNC_SECRET`, Version 1. `sig` ist HMAC-SHA256 als 64-stellige Hexfolge mit Kleinbuchstaben. `ts` ist Unix-Millisekunden als String und muss zwischen 45 Sekunden zurück und 15 Sekunden voraus liegen; `nonce` enthält genau 16 alphanumerische Zeichen. `getRandomString` erwartet ein tatsächliches Zeichenalphabet, keinen regulären Ausdruck. [Knuddels RandomOperations](https://developer.knuddels.de/docs/classes/RandomOperations.html)

Die Function prüft erst die Signatur mit Längenprüfung und `crypto.timingSafeEqual`, dann JSON/Schema und zuletzt Firestore. Der bestehende Bearer-Pfad bleibt für PC-Kontrollen erhalten. Ein vorhandener ungültiger Bearer fällt nicht auf den signierten Body zurück. Fehler beim signierten Vertrag liefern einheitlich `401 {"error":"unauthorized"}`. Logs enthalten ausschließlich Kategorien, Zahlen und Boolesche: `authMode`, `payloadPresent`, `tsPresent`, `nonceStringOk`, `sigPresent`, `sigLength`, `tsSkewBucket`, `requestContentType` sowie die bisherigen sicheren Bearer-Felder. Headerwerte, Bodies, Signaturen und Schlüssel werden nicht protokolliert.

Ohne Nonce-Speicher begrenzen Zeitfenster und eine Firestore-Transaktion Wiederholungen: Ein älteres `station.updatedAt` wird mit `409 stale_state` abgewiesen. Gleiche Zeitstempel werden mit `200 accepted:true` quittiert, ohne Senderzustand, Wunschstatus oder TTL erneut zu schreiben. Für jede neue V1-Projektion einschließlich Wunschänderungen muss Knuddels einen streng steigenden `station.updatedAt` verwenden; Wiederholungen behalten die ursprüngliche Nutzlast. Alle beteiligten Reads liegen innerhalb der Transaktion vor deren Writes, damit parallele Aufrufe keinen neueren Stand überschreiben. [Firestore-Transaktionen](https://firebase.google.com/docs/firestore/manage-data/transactions)

`wishUpdates` darf höchstens 100 Einträge enthalten. `submissionId` ist eine opake ID aus `[a-zA-Z0-9_-]` mit höchstens 80 Zeichen. Die Function aktualisiert ausschließlich Wunschstatus mit vorhandener serverseitiger Zuordnung. Die 200-Antwort enthält zusätzlich `wishes`, ein Array mit höchstens zehn Einträgen `{submissionId,text,displayName}`, älteste zuerst. Bei 400, 401, 405 und 409 fehlt dieses Feld vollständig. Ein signiertes `{}` ergibt `400` ohne Schreibzugriff. Der bestehende Signaturvertrag und beide Dummy-Testvektoren bleiben unverändert.

Der V1-POST akzeptiert optional `studioWishUpdates` für native Knuddels-Wünsche mit stabiler ID `knuddels:[A-Za-z0-9_-]{1,84}`, denselben Zuständen und tatsächlichen Positionen. `origin` ist dort ausschließlich `knuddels`; Text und optionaler öffentlicher Anzeigename werden über den gemeinsamen Studio-Vertrag validiert. Native und externe Updates dürfen zusammen höchstens 100 Einträge ergeben. Die maßgebliche Version bleibt `station.updatedAt`. Endzustände entfernen die Anzeigemetadaten; ausgelassene Einträge eines Teilupdates werden nicht gelöscht.

Erst ein an `origin` angepasster Knuddels-Empfänger sendet optional `wishMetadataVersion: 1`. Dann ergänzt die Antwort bei bekannter Herkunft `origin: "web"` oder `"android"`. Ohne dieses Versionsfeld bleiben exakt die bisherigen drei Antwortfelder erhalten. Knuddels-URLs und Secrets bleiben unverändert. Die weiterhin geprüften Regiefelder beschreibt [STUDIO-WUNSCHREGIE.md](STUDIO-WUNSCHREGIE.md).

Ein erfolgreicher V1-POST führt genau eine auf zehn Dokumente begrenzte Abfrage von `pendingWishes`, sortiert nach `createdAt`, aus. Die Abfrage liegt außerhalb wiederholbarer Transaktionen; deshalb erzeugen Transaktions-Neuversuche keine zusätzlichen Collection-Abfragen. Einzelne Dokumente werden anschließend transaktional erneut geprüft. Auch ein 200-Replay mit identischem `station.updatedAt` liefert offene Wünsche, ohne Sender-/Wunschprojektion erneut zu schreiben. Antwortverlust ist unkritisch: derselbe Auftrag bleibt lieferbar, bis Knuddels ihn mit `received`, `queued`, `preparing`, `playing`, `done` oder `discarded` quittiert. `pending` ist keine Quittung. Quittung und Entfernen des privaten Auftrags erfolgen atomar; die UID wird niemals ausgeliefert.

Die Quittierungsfrist des V1-Wegs beträgt unveränderlich drei Minuten ab Speicherung. Wiederholte Einreichung oder Auslieferung verlängert sie nicht. Abgelaufene Aufträge werden bei der nächsten erfolgreichen Publisher-Antwort serverseitig als `discarded` mit `failureReason=delivery_timeout` gespeichert und nicht ausgeliefert. Je POST werden höchstens zehn Kandidaten verarbeitet, ohne Nachladeschleife. Bei großem Altbestand verteilt sich die Bereinigung auf reguläre Heartbeats; nach der festen Deadline ist auch eine verspätete Quittung ausgeschlossen. Es gibt keinen zusätzlichen Scheduler. Android wertet die gespeicherte Deadline ebenfalls aus und zeigt den Fehlschlag auch bei ausgefallenem Publisher oder Netzwerk an. Firestore-TTL dient ausschließlich der späteren siebentägigen Datenbereinigung, nicht dieser Übermittlungsfrist. [Firestore-TTL](https://firebase.google.com/docs/firestore/ttl)

`postURL` erhält in `onSuccess(responseData: string, externalServerResponse)` den Antwortbody; Nicht-2xx führt zu `onFailure`. Knuddels liest die Antwort mit `JSON.parse(responseData)` und behandelt Text und Namen als nicht vertrauenswürdige Eingaben. Antwortgrößenlimits sind nicht dokumentiert; maximal zehn kurze Einträge halten den Body klein.

Die Function verwendet `maxInstances=2`, `concurrency=8`, `timeoutSeconds=15`, 256 MiB Speicher und das gebundene `KNUDDELS_SYNC_SECRET`. Ungültige Authentisierung erreicht keine Firestore-Lese- oder Schreiboperation.

Bekannte Grenze: `FirebaseWishRelayApi.getStatus()` prüft das absolute Alter gegen die Geräteuhr. Ein bei jedem Abruf aus der gespeicherten `serverTime` abgeleiteter Offset würde alte Daten neu verjüngen, weil dieser Wert den letzten Schreibvorgang statt die aktuelle Serverzeit beschreibt. Für die Geräteabnahme sind automatische Zeit und höchstens zwei Sekunden Abweichung zur vertrauenswürdigen UTC-Zeit Voraussetzung. Abruffehler löschen zuvor offene Zustände. UI und Broadcast-Tracker schließen eine abgelaufene Projektion per lokalem Timer, ohne auf den nächsten Netzwerk-Poll zu warten.

Die Function- und Regeltests decken Begrenzung/Sortierung, Antwortverlust, alle Quittierungszustände, Fristablauf, Fehlerstatus ohne Auslieferung, private Pfade, parallele Wiederholungen und Rate-Limit ab. Wiederholung: `npm --prefix tools run test:changed` mit der Einheit `regeln` (Java 21, Demo-Projekt `demo-android-radio`, temporäre Dateien unter `build/android-radio/firebase-emulators/`). Keine produktiven Wunschdaten werden für diese Tests verwendet. Zehn maximal lange Einträge passen auch bei ungünstiger JSON-Maskierung unter den lokalen Schutzrahmen von 32768 UTF-16-Zeichen beziehungsweise UTF-8-Bytes; dies ist keine dokumentierte Plattformgarantie.

Der Live-Test `FirebaseWishRoundTripTest` läuft nur mit `firebaseWishRoundTrip=true`, expliziter stabiler `firebaseWishSubmissionId` und vom Betreiber vorgegebenem `firebaseWishTextBase64`; Standard-CI überspringt ihn. Eine feste ID verhindert Doppeleinreichung bei Wiederholung. Für diesen Live-Test APKs mit `adb install -r` installieren und die Instrumentierung direkt mit `adb shell am instrument` starten, damit das App-Check-Testprofil erhalten bleibt. Technische Nachweise enthalten keine Wunschtexte, Namen, UID oder Tokens. `FirebaseReadinessTest` greift nur mit ausdrücklichem Instrumentation-Argument `firebaseReadiness=true` produktiv zu. Ein physisches Smartphone und Wear sind durch Emulatorläufe nicht abgedeckt.

Vor einem solchen Lauf die Uhr des AVD prüfen: Im Emulator kann die Telefoniezeit priorisiert sein und abweichen. Nur im Test-AVD lässt sich bei aktiver automatischer Zeit `time_detector_origin_priorities_override=network,telephony` setzen; die ursprüngliche Konfiguration stellt `adb -e shell device_config delete system_time time_detector_origin_priorities_override` wieder her. [Android-Zeiterkennung](https://source.android.com/docs/core/connect/time)

Zuständigkeit: Android und alle Firebase-Bereitstellungen liegen in diesem Bereich. Die Knuddels-UserApp wird im Bereich `project/mischwerk` gepflegt; dieser Bereich führt keine Knuddels-Builds oder -Deployments aus.

### Android und Web: Callable-Functions

Die Radio-Callables erzwingen App Check. `submitWish`, `getWishStatus`, eigene Bewertungen und die Redaktions-Callables verlangen zusätzlich Firebase Authentication. Die öffentlichen Lese-Callables `getPublicPageContent`, `getPublicSchedule`, `getPublicTeam`, `getWishboxStatus`, `getRecentSongRatings` und `getSongRatingSettings` sind ohne Nutzerkonto abrufbar. `getWishboxStatus` und `getWishStatus` liegen in der eigenständigen Codebase `station-read`; `submitWish` sowie die redaktionellen Zugriffs- und Änderungs-Callables liegen in `default`. Die authentifizierten Desktop-Dienste liegen in `desktop-admin`; eine normale Radio-Anmeldung vergibt dort keine Rechte.

- `getWishboxStatus({})` liefert den aktuellen Senderzustand aus `station/current`; fehlend/veraltet wird geschlossen/unbekannt abgebildet.
- `submitWish({submissionId,text,displayName})` prüft ID, Text, frischen offenen Senderzustand und Rate-Limit (30 Sekunden je UID). Bei Studioautorität werden Queueaufnahme, Besitzerzuordnung und eigener Status atomar bestätigt: `{accepted:true,state:"queued",position,submissionId,deliveryDeadlineAt:null}`; weitere Einzelheiten im [Studiovertrag](STUDIO-SENDUNGSVERTRAG.md#wunschregie-und-hörer). Gleiche ID und gleicher Inhalt ergeben dieselbe Einreichung; fremde UID oder geänderter Inhalt werden abgelehnt. Die Wiederholung einer vorhandenen Einreichung ist auch nach Boxschließung abrufbar und stellt keinen neuen Wunsch dar. Fehlercodes: `CLOSED`, `INVALID`, `RATE_LIMITED`. Ohne Studioautorität bleibt der frühere Weg mit `state:"pending"` und fester Zustellfrist als Rückfall im Code.
- `getWishStatus({submissionId})` gibt nur den Status des angemeldeten Firebase-Nutzers zurück.

`submitWish` akzeptiert ergänzend `origin: "android"` oder `"web"`. Die
Herkunft wird aus der verifizierten App-Check-App-ID bestimmt; ein dazu
widersprüchlicher Eingabewert wird abgewiesen. Auch bisherige Clients ohne
dieses neue Feld erhalten dadurch bei nachweisbarer App-Herkunft eine korrekte
Zuordnung. Der optionale Name bleibt Anzeige ohne zusätzliche Berechtigung.

### Öffentlicher Sendeplan und öffentliches Team

- `getPublicSchedule({week})` liest eine Montag-bis-Sonntag-Projektion für die aktuelle, vorherige oder nächste Woche. Antwort: `{version,ok,ready,week,today,days,revision,previousRevision,boundaryRevision,entries}`. Einträge enthalten ausschließlich öffentliche Felder (`id,date,start,end,until,kind,timing,week,topic,moderator`); Uhrzeiten liegen auf vollen Stunden.
- `getPublicTeam({})` liefert `{version,ok,ready,revision,moderators:[{nick}],profileRevision,contentRevision,profiles}`. Keine Knuddels-User-IDs oder privaten Kontodaten werden veröffentlicht.
- Firebase ist die führende Quelle: Sendeplanwochen liegen als Firebase-gepflegte Dokumente `publicSchedules/{monday}` mit `source="firebase"`, lokaler `revision` und `entries`; die Teamliste liegt separat unter `editorialTeam/current`. `getPublicTeam` liest ausschließlich diese redaktionelle Firebase-Liste. Andere frühere Knuddels-Projektionen sind keine Quelle.
- Android und Homepage lesen diese beiden Functions direkt. Die Android-App verwendet dieselben Functions über Firebase Functions SDK und App Check; ohne Firebase-App-Konfiguration zeigen die Seiten einen klaren Einrichtungs-/Verfügbarkeitsstatus.
- `station/current` stammt bei Studioautorität aus dem zentralen Sendungszustand; `getWishboxStatus` und `getPublicStationState` prüfen Frist und Bindung zusätzlich frisch. `currentSong` und `currentArtist` gehören nicht zum Knuddels-Vertrag; die öffentliche Statusantwort behält ihre getrennten Titelfelder.

### Redaktionelle Sendeplan- und Moderatoren-Callables

- `getScheduleEditorAccess({})` und `getModeratorEditorAccess({})` prüfen getrennt die zentral in `accountPermissions` vergebenen Rechte; die E-Mail-Bestätigung bleibt Voraussetzung. Mit `{moderatorOptions:true}` liefert `getScheduleEditorAccess` zusätzlich die Moderationsauswahl. Seiten-, Team-, Gestaltungs- und Chartrechte meldet `getModeratorEditorAccess` einzeln unter `capabilities`.
- `submitScheduleChange({commandId,operation,week,expectedRevision,id?,entry?})` speichert den gültigen Firebase-Plan und seinen privaten idempotenten Beleg atomar (Nutzerentscheidung vom 11. November 2026). `expectedRevision` ist ausschließlich die Firebase-Revision. Eine native Knuddels-Revision oder Quittung wird nicht benötigt; `scheduleCommands` werden weder geschrieben noch gelesen. Antwort: `{saved:true,state:"applied",delivery:"public-json",commandId,firebaseRevision,replayed}`. `applied` bedeutet hier bestätigte Firebase-Speicherung. Der vorhandene öffentliche JSON-Endpunkt liefert denselben vollständigen Plan einschließlich AutoDJ wie die Lese-Callables für Web und Android. `getScheduleChangeStatus({commandId})` liefert Eigner oder Kontoinhaberschaft den Speicherbeleg; ohne Beleg lautet die Antwort `{state:"unknown"}`. Wochenwechsel und Löschen werden in Firebase atomar abgeschlossen; gelöschte IDs bleiben gesperrt.
- `submitModeratorChange({commandId,operation,expectedRevision,nick})` mit `add`/`remove` ist der frühere Nickauftrag an Knuddels. Bei Studioautorität wird er mit `failed-precondition` abgewiesen; der Nickvertrag und seine offenen Altbelege bleiben im Code lesbar.
- Derselbe Callable pflegt mit `saveProfile`/`removeProfile` öffentliche Profile und
  deren eigene `profileRevision`, ohne einen Knuddels-Auftrag anzulegen. Nötig ist
  `teamProfilesEdit` oder für das eigene zugeordnete Profil `teamOwnEdit`. Bilder werden
  serverseitig in Firebase Storage gespeichert. Der gesamte Vertrag und die lokale
  Prüfung stehen in
  [Homepage-Team](HOMEPAGE-TEAM.md#dauerhafte-firebase-profile-und-admin-pflege),
  der Bildspeicher unter
  [Produktiver Bildspeicher](HOMEPAGE-TEAM.md#produktiver-bildspeicher) und der lokale
  Echtzugang unter
  [Echter Admin-Zugang](HOMEPAGE-TEAM.md#echter-admin-zugang-aus-der-lokalen-vorschau).
- `moderatorCommands` enthalten keine UID-, Konto-, E-Mail-, Rollen- oder Berechtigungsfelder. Die private Zuordnung des Status-Auftragseigners liegt getrennt in `scheduleCommandOwners/{commandId}` und `moderatorCommandOwners/{commandId}`. Diese Owner-Dokumente sind durch Firestore-Regeln gesperrt und werden nie an Knuddels ausgegeben.
- Im V1-Vertrag meldet Knuddels nur `scheduleRevisions:[{week,revision}]` und `moderatorRevision`; vollständige `scheduleUpdates` und `teamUpdates` werden ignoriert. `scheduleResults` bleiben zulässig, werden aber nicht mehr ausgewertet; `moderatorResults` ändern nur den Status des zugehörigen Einzelauftrags. Eine Ablehnung rollt Firebase-Inhalte nicht zurück.

Androids gleichnamige Methode `FirebaseWishRelayApi.getWishStatus()` liest den eigenen Firestore-Pfad per `Source.SERVER` und ruft bei vorhandener `wishRevision` den kanonischen Stand über `getWishStatus` ab. Eigene Statusdokumente und `station/current.queueRevision` dienen als Änderungssignal. Im früheren Weg wird eine abgelaufene Pending-Deadline als `DISCARDED` mit Fehlerdarstellung behandelt; die Smartphone-App synchronisiert den Zustand zur Uhr. Die Uhr erhält keine eigene Sendefunktion.

Die öffentlichen Lese-Callables stehen in `firebase/functions-read/index.js`, Wunsch- und Redaktions-Callables in `firebase/functions/` und der signierte Knuddels-Eingang in `firebase/functions-publish/`. Firebase CLI-Projektzuordnung: `firebase/.firebaserc`; Regeln, Indizes, Emulator-Konfiguration und Functions-Quellen: `firebase/`.

Gezieltes Deployment nur auf Auftrag, zum Beispiel im Ordner `firebase/`: `firebase deploy --only "functions:default:submitWish,functions:knuddels-relay:publishKnuddelsState" --project radio-mischwerk`. Beide Funktionen werden einschließlich ihrer Codebase angegeben. Lese-Functions, Regeln, Hosting und Indizes werden dabei nicht neu deployed. Knuddels führt keine Firebase-Deployments aus.

## Firebase Hosting als öffentlicher Knuddels-Eingang

Das Firebase-Projekt hat die Hosting-Site `radio-mischwerk` mit der Domain `https://radio-mischwerk.web.app`. Die Hosting-Konfiguration leitet `/api/publishKnuddelsState` an die Function `publishKnuddelsState` aus der getrennten Codebase `knuddels-relay` in `europe-west3` weiter. Der stabile Zielpfad lautet:

```text
https://radio-mischwerk.web.app/api/publishKnuddelsState
```

Damit kann der Knuddels-AppServer einen öffentlich erreichbaren HTTPS-Host verwenden, während die Verarbeitung und Firestore-Schreibzugriffe vollständig in Firebase bleiben. Das ist kein lokaler PC-Dienst. Firebase Hosting kann statische Dateien und Function-Rewrites unter derselben Domain bereitstellen; statische Dateien haben Vorrang vor Rewrites. [Firebase Hosting + Functions](https://firebase.google.com/docs/hosting/functions)

Knuddels `ExternalServerAccess` verlangt laut API-Dokumentation eine öffentliche `knuddelsAccess.txt` am Root der Ziel-Domain. Sie enthält die FTP-User-ID des Knuddels-Entwicklers, ist am Firebase-Hosting-Site-Root veröffentlicht und von Git ausgeschlossen. Die Datei ist öffentlich und enthält weder Passwort noch Shared Secret. `canAccessURL()` ist für die Freigabe maßgeblich; `getAllAccessibleDomains()` listet die genaue Domain nicht zwingend.

Die [Signaturvalidierung](../firebase/functions-publish/request-auth.js) und ihre [Tests einschließlich Dummy-Testvektoren](../firebase/functions-publish/tests/funktionen/knuddels-relay/publish-state.test.js) bleiben die ausführbare Referenz für den Statuskanal. Geheimnisse und Tokens gehören weder in Quellcode noch in Dokumentation.

## Android-Debug mit Firebase Emulator Suite

Vom Android-Emulator ist der Host-PC typischerweise unter `10.0.2.2` erreichbar. Aus der Bereichswurzel `project/android-radio`:

```powershell
.\gradlew.bat :app:assembleDebug `
  -PwishRelay.useFirebaseInDebug=true `
  -Pfirebase.auth.emulatorHost=10.0.2.2 `
  -Pfirebase.functions.emulatorHost=10.0.2.2 `
  -Pfirebase.firestore.emulatorHost=10.0.2.2
```

Standardports: Auth `9099`, Functions `5001`, Firestore `8080`. Debug verwendet ohne `wishRelay.useFirebaseInDebug=true` weiterhin den steuerbaren Fake.

## Hörerkennungen

Öffentliche Abrufe erzeugen kein Gastkonto. Erst ein eigener Wunsch oder eine eigene Bewertung verwendet die gespeicherte Auth-Sitzung. Sichtbarkeit und Songliste bleiben ohne Anmeldung lesbar; eigene Sterne und Wunschstatus behalten ihre Nutzerzuordnung. [Vollständiger aktueller Vertrag](HOERERKENNUNGEN.md).

## Hörercharts: gemeinsame Firebase-Schnittstelle für Web und App

Homepage und Android bieten unter „Chartstürmer“ zehn zuletzt gespielte Songs mit
unabhängigen Sternebewertungen; die Homepage zusätzlich eine monatliche Auswertung.
Der gemeinsame Firebase-Vertrag und der Monatsabschluss
sind in [HOMEPAGE-CHARTS.md](HOMEPAGE-CHARTS.md) dokumentiert. Die sechs Callables
liegen in `europe-west3` und erzwingen App Check; eigene Bewertungen benötigen zusätzlich Firebase Auth. Android
übernimmt `songId` und `month` aus `getRecentSongRatings` und schreibt über
`submitSongRating`; es gibt keine zweite App-Stimmensammlung. Android
fragt außerdem `getSongRatingSettings({})` ab:
`visible:false` entfernt den Startseitenbutton und schließt eine geöffnete Chartsseite.
Der fünfte Platz der unteren Navigation führt unabhängig davon direkt zur Historie.
Im Vordergrund erfolgt der Abruf alle fünf Sekunden, nach Rückkehr sofort.
Konten mit `chartsManage` verwenden dafür im Web denselben Schalter „Hörercharts anzeigen“.
Bewertungen und Monatsauswertung bleiben beim Ausblenden erhalten.

Android bindet auch die dokumentierte Rücknahme
über `submitSongRating({commandId,month,songId,stars:0})` an. Der Button erscheint
nur bei einer eigenen Wertung. Während der Rücknahme bleiben die bestätigten
Sterne sichtbar und die Eingaben gesperrt. Erst eine passende Serverquittung
setzt die Wertung auf null; eine unklare Übermittlung erhält bei Wiederholung
dieselbe UUID. Die vorhandene Absicherung gegen veraltete Listen schützt auch
die bestätigte Rücknahme. Der verbindliche Backendvertrag steht in
[HOMEPAGE-CHARTS.md](HOMEPAGE-CHARTS.md#eigene-bewertung-zurücknehmen).
Die Android-Prüfungen verwenden synthetische Stimmen.

## Gemeinsame lokale Vorschau mit Firebase-Inhalten

Der normale Desktop-Starter öffnet die lokale Homepage mit `?firebase=live`
(Nutzerauftrag vom 10. November 2026). Damit verwenden Homepage und Android
dieselben `getPublicTeam`-/`getPublicSchedule`-Antworten; die Vorschau selbst
veröffentlicht nichts.

Fehlende Sendungen ergänzt die Firebase-Leseschnittstelle automatisch als
„MischWerk am Pult“ / „MischWerk Radio Show“: leere Tage ganztägig, sonst alle
freien Zeiträume vor, zwischen und nach echten Einträgen. Das gilt auch für
zukünftige Wochen ohne gespeicherten Plan und die gehostete Homepage.
Die AutoDJ-Blöcke erzeugen keine zusätzlichen gespeicherten Einträge und keine
Knuddels-Aufträge. Eine ausgefallene Datenbank wird weiterhin als Fehler gemeldet.

Ein Android-Debug-Build mit `-PpublicRadio.usePreviewData=true` ist weiterhin eine
ausdrücklich getrennte Ansichtsdemo aus Assets. Für den gemeinsamen Firebase-Weg
mit `-PpublicRadio.usePreviewData=false` bauen. Details und Befehle:
[Entwicklung und Release](ENTWICKLUNG.md).

## Android-Redaktionszugang

Die native Sendeplanpflege verwendet dieselben bereitgestellten Callables mit einer
getrennten Auth-Sitzung und gemeinsamem App Check.
Bedienung, Kontentrennung, Speicherbelege und Emulatorprüfung stehen in
[Android-Sendeplanpflege](ANDROID-SENDEPLANREDAKTION.md).
