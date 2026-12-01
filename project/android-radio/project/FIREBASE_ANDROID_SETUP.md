# Firebase-Anbindung für Android und Knuddels

## Pflichtkonfiguration des Release-Builds

Die lokale Radio-Konfiguration bleibt unter `android/google-services.json` und
ist aus Git ausgeschlossen. Der signierte GitHub-Workflow stellt dieselbe Datei
über `ANDROID_GOOGLE_SERVICES_JSON_BASE64` bereit. Das Secret wurde auf
Nutzerfreigabe eingerichtet; der Inhalt wird nicht in Dokumentation ausgegeben.
`verifyReleaseConfiguration` prüft Projekt und App-Kennung und verhindert einen
Release ohne diese Pflichtkonfiguration. Emulatorziele und eine fremde
Functions-Region sind im Release ebenfalls gesperrt. Debug-Prüfungen mit
synthetischen Daten bleiben davon unabhängig.

Die Firebase-Clientdatei enthält die Zuordnung der Android-App zu Radio
MischWerk. Sie ersetzt weder den Signierschlüssel noch private Server-Secrets.
Bei Änderungen an der freigegebenen Firebase-App muss das CI-Secret bewusst
nachgeführt werden. Der erste tatsächliche Lauf des geänderten GitHub-Workflows
bleibt bis zum später beauftragten Push offen. Details stehen in
[Build und Veröffentlichung](docs/BUILD_RELEASE.md).


## Firebase-Projekt

- Projekt: `Radio MischWerk` (`radio-mischwerk`), getrennt vom Firebase-Projekt des Windows-Programms.
- Android-App: `de.solvex.radiomischwerk`; die lokale `project/android/google-services.json` ist ignoriert und bleibt außerhalb von Git.
- Tarif: Blaze aktiviert. Auf ausdrücklichen Betreiberwunsch vorläufig keine Kostenüberwachung/Budgetwarnung; sie ist keine Startvoraussetzung.
- Authentication: anonyme Anmeldung aktiviert. App Check API aktiviert, Play Integrity für den lokalen Release-Schlüssel registriert. Der aktuelle Debug-Token des `Pixel_9_Pro_XL` ist registriert; Tokenaustausch und beide Lese-Callables wurden mit Auth und App Check erfolgreich aufgerufen. Die Callables erzwingen App Check; ein Release-Lauf mit Play Integrity auf einem physischen Gerät ist noch nicht nachgewiesen.
- Firestore: Standarddatenbank, Standard-Tarif, Region `europe-west3`, produktive Regeln aktiv. Die Region ist dauerhaft festgelegt.
- Cloud Functions Runtime ist Node.js 22 in `europe-west3`.

## Zuständigkeiten und Datenfluss

Knuddels bleibt fachliche Quelle der Wahrheit für Wunschboxzustand, Queue, Reihenfolge und Moderationsstatus. Die Uhr ist nur eine Begleiterin der Smartphone-App und greift nicht selbst auf Firebase zu.

```text
Knuddels-Zustand --HTTPS POST--> publishKnuddelsState --Admin SDK--> Firestore
Android --Firestore lesen--> station/current und eigener Wunschstatus
Android --Callable submitWish--> private Firestore-Übermittlung (pending)
publishKnuddelsState --200-Antwort mit wishes--> Knuddels --wishUpdates im nächsten POST--> Firebase
```

Knuddels erhält keine Firestore-Client-Schreibrechte. `publishKnuddelsState` prüft eine HMAC-Signatur mit dem serverseitigen Sync-Secret und schreibt über das Firebase Admin SDK; Admin-Zugriffe umgehen Firestore Security Rules, daher prüft die Function selbst Schema und Authentisierung. Android kann nur lesen: den Senderstatus und den eigenen Wunschstatus. Direkte Client-Schreibzugriffe auf alle Dokumente sind gesperrt.

Der WebHook entfällt dauerhaft: Der Knuddels-AppServer verweigert die Registrierung für diese App. Seit Revision 27 verwendet der Wunschweg ausschließlich die Antwort auf den ohnehin laufenden signierten Status-POST. Eine WebHook-Freischaltung, neue Ziel-URL und ein zusätzlicher Relay-Schlüssel sind keine Voraussetzung. Bereits vorhandene Secret-Container bleiben unangetastet und werden von diesem Wunschweg nicht verwendet.

## Firestore-Pfade und Verträge

- `station/current`: `wishboxOpen`, `onAir`, `moderatorNick`, `topic`, optional `ticker`, `updatedAt`.
- `users/{uid}/wishStatuses/{submissionId}`: `state`, `position`, `updatedAt`, optional `expiresAt`.
- `wishOwners/{submissionId}`: private serverseitige Zuordnung der opaken Einreichungs-ID zur Firebase-UID; nicht vom Client lesbar oder schreibbar.
- `pendingWishes/{submissionId}`: serverprivate Übermittlungsaufträge mit Text, optionalem Namen, UID, `createdAt` und fester `deliveryDeadlineAt`. Nur bis zur Quittung vorhanden; keine zweite DJ-Warteliste.
- `wishSubmitLimits/{uid}`: serverprivater Zeitstempel für höchstens einen neuen Wunsch je UID alle 30 Sekunden. Idempotente Wiederholungen verbrauchen keinen neuen Zeitraum.
- Terminale Stati `done` und `discarded` laufen nach sieben Tagen ab. TTL-Indizes sind für `wishStatuses` und `wishOwners` konfiguriert.
- Erlaubte Statuswerte: `pending`, `received`, `queued`, `preparing`, `playing`, `done`, `discarded`. Eine aktive Position ist eine positive Ganzzahl, sonst `null`.
- `station/current` gilt nach 45 Sekunden als veraltet. Fehlender, veralteter oder ungültiger Zustand gilt für Android als geschlossen/unbekannt.

### Knuddels → Firebase: `publishKnuddelsState`

HTTPS-Function in `europe-west3`, ausschließlich `POST`. Der Knuddels-Statuskanal authentisiert sich über einen signierten Body, da im nativen Build 265 weder Authorization noch Testheader am Function-Eingang ankamen. Die Header-Diagnose ist abgeschlossen. Fachliche Nutzlast:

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

Ohne Nonce-Speicher begrenzen Zeitfenster und eine Firestore-Transaktion Wiederholungen: Ein älteres `station.updatedAt` wird mit `409 stale_state` abgewiesen. Gleiche Zeitstempel werden mit `200 accepted:true` quittiert, ohne Senderzustand, Wunschstatus oder TTL erneut zu schreiben. Für jede neue Projektion einschließlich Wunschänderungen muss Knuddels einen streng steigenden `station.updatedAt` verwenden; Wiederholungen behalten die ursprüngliche Nutzlast. Alle beteiligten Reads liegen innerhalb der Transaktion vor deren Writes, damit parallele Aufrufe keinen neueren Stand überschreiben. [Firestore-Transaktionen](https://firebase.google.com/docs/firestore/manage-data/transactions)

`wishUpdates` darf höchstens 100 Einträge enthalten. `submissionId` ist eine opake ID aus `[a-zA-Z0-9_-]` mit höchstens 80 Zeichen. Die Function aktualisiert ausschließlich Wunschstatus mit vorhandener serverseitiger Zuordnung. Die 200-Antwort enthält zusätzlich `wishes`, ein Array mit höchstens zehn Einträgen `{submissionId,text,displayName}`, älteste zuerst. Bei 400, 401, 405 und 409 fehlt dieses Feld vollständig. Ein signiertes `{}` ergibt `400` ohne Schreibzugriff. Der bestehende Signaturvertrag und beide Dummy-Testvektoren bleiben unverändert.

Ergänzung vom 12. November: Der bestehende POST akzeptiert optional `studioWishUpdates` für native Knuddels-Wünsche mit stabiler ID `knuddels:[A-Za-z0-9_-]{1,84}`, denselben Zuständen und tatsächlichen Positionen. `origin` ist dort ausschließlich `knuddels`; Text und optionaler öffentlicher Anzeigename werden über den gemeinsamen Studio-Vertrag validiert. Native und externe Updates dürfen zusammen höchstens 100 Einträge ergeben. Die maßgebliche Version bleibt `station.updatedAt`. Endzustände entfernen die Anzeigemetadaten; ausgelassene Einträge eines Teilupdates werden nicht gelöscht. Die nur lesbare Knuddels-Gegenseite muss ihren nativen Export noch ergänzen.

Erst ein an `origin` angepasster Knuddels-Empfänger sendet optional `wishMetadataVersion: 1`. Dann ergänzt die Antwort bei bekannter Herkunft `origin: "web"` oder `"android"`. Ohne dieses Versionsfeld bleiben exakt die bisherigen drei Antwortfelder erhalten. Die Firebase-Annahme projiziert ausstehende Wünsche direkt im gemeinsamen Projekt `radio-mischwerk`; Knuddels bestätigt anschließend echte Reihenfolge und Status. Details und Nachweisgrenzen stehen in [FIREBASE_SHARED_PROJECT.md](docs/FIREBASE_SHARED_PROJECT.md). Es werden keine Knuddels-URLs oder Secrets ersetzt.

Ein erfolgreicher POST führt genau eine auf zehn Dokumente begrenzte Abfrage von `pendingWishes`, sortiert nach `createdAt`, aus. Die Abfrage liegt außerhalb wiederholbarer Transaktionen; deshalb erzeugen Transaktions-Neuversuche keine zusätzlichen Collection-Abfragen. Einzelne Dokumente werden anschließend transaktional erneut geprüft. Auch ein 200-Replay mit identischem `station.updatedAt` liefert offene Wünsche, ohne Sender-/Wunschprojektion erneut zu schreiben. Antwortverlust ist unkritisch: derselbe Auftrag bleibt lieferbar, bis Knuddels ihn mit `received`, `queued`, `preparing`, `playing`, `done` oder `discarded` quittiert. `pending` ist keine Quittung. Quittung und Entfernen des privaten Auftrags erfolgen atomar; die UID wird niemals ausgeliefert.

Die Quittierungsfrist beträgt unveränderlich drei Minuten ab Speicherung. Wiederholte Einreichung oder Auslieferung verlängert sie nicht. Abgelaufene Aufträge werden bei der nächsten erfolgreichen Publisher-Antwort serverseitig als `discarded` mit `failureReason=delivery_timeout` gespeichert und nicht ausgeliefert. Je POST werden höchstens zehn Kandidaten verarbeitet, ohne Nachladeschleife. Bei großem Altbestand verteilt sich die Bereinigung auf reguläre Heartbeats; nach der festen Deadline ist auch eine verspätete Quittung ausgeschlossen. Es gibt keinen zusätzlichen Scheduler. Android wertet die gespeicherte Deadline ebenfalls aus und zeigt den Fehlschlag auch bei ausgefallenem Publisher oder Netzwerk an. Firestore-TTL dient ausschließlich der späteren siebentägigen Datenbereinigung, nicht dieser Übermittlungsfrist. [Firestore-TTL](https://firebase.google.com/docs/firestore/ttl)

Laut Knuddels-Übergabe erhält `postURL` in `onSuccess(responseData: string, externalServerResponse)` den Antwortbody; Nicht-2xx führt zu `onFailure`. Knuddels liest `JSON.parse(responseData).wishes`, behandelt Text und Namen als nicht vertrauenswürdige Eingaben, reiht idempotent nach `submissionId` in die vorhandene DJ-Queue ein und quittiert im nächsten regulären POST. Antwortgrößenlimits sind nicht dokumentiert; maximal zehn kurze Einträge halten den Body klein.

Der erste echte signierte Status-POST aus Build 270 wurde mit exaktem unabhängigem Firestore-Zeitstempel abgenommen. Build 289 ist tatsächlich installiert und regulär aktiv: `publisherActive=true`, `enabled=true`, `runtimeVerified=true`. Der erste reguläre POST vom 7. November 2026, 14:36:44.319 UTC, lieferte HTTP 200 und `accepted:true`.

Build 289 übernimmt Antwortwünsche idempotent in die persistente DJ-Queue und quittiert im nächsten regulären POST. Revision 31 bestätigt den ersten echten vom Betreiber autorisierten Android-Wunsch: `pending` → native Quittung `queued` → Position 1 im Android-Tracker und in der normalen App. Unabhängiges Firestore-Lesen bestätigt denselben Status und die Entfernung des privaten Pending-Auftrags nach Quittung. Zustandsänderungen werden sofort übertragen, neue Projektionen erhöhen `station.updatedAt` streng. Ohne frischen Zustand zeigt Android nach mehr als 45 Sekunden unbekannt/geschlossen.

Die technische Übergabe ist mit Revision 32 beidseitig abgeschlossen: Knuddels bestätigt genau einen empfangenen und übernommenen Android-Wunsch, keine Dubletten/Verwerfungen/ungültigen Einträge und vier bestätigte technische Statusupdates. Es sind keine vier Wünsche. Weitere Implementierung, Bereitstellung oder Aktivierung ist für diesen Stand nicht erforderlich. Das Vorrücken wird bei einer späteren natürlichen Queue-Situation beobachtet und ist kein bestätigter Fehler oder Anlass für einen weiteren Übergabezyklus.

Die Function ist mit `maxInstances=2`, `concurrency=8`, `timeoutSeconds=15` und 256 MiB Speicher deployed und ACTIVE; Secret-Version 1 bleibt gebunden. Ungültige Authentisierung erreicht keine Firestore-Lese- oder Schreiboperation. Die technischen Ressourcenlimits bleiben erhalten. Kostenüberwachung und Budgetwarnung sind auf Betreiberwunsch vorläufig zurückgestellt und keine Voraussetzung für den Heartbeat.

Bekannte Grenze: `FirebaseWishRelayApi.getStatus()` prüft das absolute Alter gegen die Geräteuhr. Ein bei jedem Abruf aus der gespeicherten `serverTime` abgeleiteter Offset würde alte Daten neu verjüngen, weil dieser Wert den letzten Schreibvorgang statt die aktuelle Serverzeit beschreibt. Für die Geräteabnahme sind automatische Zeit und höchstens zwei Sekunden Abweichung zur vertrauenswürdigen UTC-Zeit Voraussetzung. Ein tatsächlicher Fehler wurde korrigiert: Abruffehler löschen jetzt zuvor offene Zustände. UI und Broadcast-Tracker schließen eine abgelaufene Projektion per lokalem Timer, ohne auf den nächsten Netzwerk-Poll zu warten.

Für den Rückkanal bestehen 71 Function-Tests und 104 Tests gegen Firestore/Auth Emulator, davon 97 Regeln und sieben echte transaktionale Integrationsfälle. Abgedeckt sind Begrenzung/Sortierung, Antwortverlust, alle Quittierungszustände, Fristablauf, Fehlerstatus ohne Auslieferung, private Pfade, parallele Wiederholungen und Rate-Limit. Wiederholung: `project/tools/Test-FirebaseRules.ps1` (Java 21, Demo-Projekt, temporäre Dateien unter `build/android-radio/firebase-rules/`). Keine produktiven Wunschdaten werden für diese Tests verwendet.

Zusätzlich bestehen 26 betroffene Kotlin-Unit-Tests und fünf Wunschbox-Oberflächentests auf `Pixel_9_Pro_XL`, einschließlich Pending-Receipt statt vorzeitiger Empfangsbestätigung, anschließend Position und Fehleranzeige. Android und Wear bauen als Debug-APKs. Ein expliziter nativer Live-Test über `FirebaseWishRelayApi` mit echtem App Check besteht. Noch nicht nativ beobachtet ist das Vorrücken nach Vorgängerentfernung: Dieser erste Wunsch hatte unmittelbar Platz 1.

Revision 31 bestätigt alle vier Functions als ACTIVE mit unveränderten Deployment-Hashes und unabhängig beobachtete frische, streng neuere Senderprojektionen. Der zusätzliche Grenztest bestätigt weiterhin: Zehn maximal lange Einträge passen auch bei ungünstiger JSON-Maskierung unter den lokalen Knuddels-Schutzrahmen von 32768 UTF-16-Zeichen beziehungsweise UTF-8-Bytes; dies ist keine dokumentierte Plattformgarantie. Die vorhandene Firebase-Debug-App zeigt die echte zurückgemeldete Position auf `Pixel_9_Pro_XL`.

Der Live-Test `FirebaseWishRoundTripTest` läuft nur mit `firebaseWishRoundTrip=true`, expliziter stabiler `firebaseWishSubmissionId` und vom Betreiber vorgegebenem `firebaseWishTextBase64`; Standard-CI überspringt ihn. Eine feste ID verhindert Doppeleinreichung bei Wiederholung. Für diesen Live-Test APKs mit `adb install -r` installieren und die Instrumentierung direkt mit `adb shell am instrument` starten, damit das App-Check-Testprofil erhalten bleibt. Der erste Gradle-Connected-Versuch wurde vor Wunsch-Speicherung abgewiesen und entfernte anschließend die App; nach Registrierung des aktuellen Debugprofils bestand der manuelle Durchlauf mit derselben ID. Sync-Schlüssel, Functions und Verträge wurden dafür nicht geändert. Technische Nachweise enthalten keine Wunschtexte, Namen, UID oder Tokens.

Die Android-/Firebase-Gegenseite hat zusätzlich einen echten Connected-Bereitschaftstest im vorhandenen AVD `Pixel_9_Pro_XL` bestanden: anonyme Anmeldung, `station/current` per `Source.SERVER`, veralteter Zustand unbekannt und Senden gesperrt. Die normale Debug-App wurde ebenfalls geöffnet und geprüft, anschließend zur Vermeidung laufender Firestore-Polls angehalten. Der Test `FirebaseReadinessTest` greift nur mit ausdrücklichem Instrumentation-Argument `firebaseReadiness=true` produktiv zu; standardmäßig wird er übersprungen. Ein physisches Smartphone und Wear sind dadurch nicht abgedeckt.

Die unabhängige Uhrprüfung fand zunächst 21 Sekunden Abweichung durch die im Emulator priorisierte Telefoniezeit. Nur im Test-AVD wurde bei weiter aktiver automatischer Zeit `time_detector_origin_priorities_override=network,telephony` gesetzt und NTP aktualisiert. Danach betrug die gerundete Differenz zur Google-HTTP-Date 0 Sekunden bei 196 ms Messdauer. Vor dem gemeinsamen Lauf erneut prüfen; nach Abschluss lässt sich die ursprüngliche AVD-Konfiguration mit `adb -e shell device_config delete system_time time_detector_origin_priorities_override` wiederherstellen. Die generelle Geräteuhr-Abhängigkeit der App bleibt als bekannte Grenze dokumentiert. [Android-Zeiterkennung](https://source.android.com/docs/core/connect/time)

Zuständigkeit: Android und alle Firebase-Bereitstellungen bleiben auf unserer Seite. Der Knuddels-Codex übernimmt UserApp, unabhängige Owner-Aktivierung, Rückkanalverarbeitung und Queue. Yves installiert den fertigen Knuddels-Build und aktiviert den regulären Betrieb. Codexe und PCs müssen nicht gleichzeitig arbeiten; ein formeller Starttermin ist nicht erforderlich. Bestandene Authentisierung und der exakte Firestore-Schreibnachweis werden nicht neu diagnostiziert.

### Android → Knuddels: Callable-Functions

Die bisherigen Radio-Callables verlangen erzwungenen App Check. Wunsch- und Redaktions-Callables verlangen zusätzlich Firebase Authentication. Die öffentlichen Lese-Callables `getPublicSchedule` und `getPublicTeam` sind ohne Nutzerkonto abrufbar. `getWishboxStatus` und `getWishStatus` liegen in der eigenständigen Codebase `station-read`; `submitWish` sowie die redaktionellen Zugriffs- und Änderungs-Callables liegen in `default`. Ergänzend liegen die übernommenen authentifizierten Desktop-Verwaltungsfunktionen `createMusikredaktionAccount` und `listDjAccounts` in `desktop-admin`; sie prüfen die geschützten Desktop-Rollen und vergeben durch eine normale Radio-Anmeldung keine Rechte.

- `getWishboxStatus({})` liefert den aktuellen Senderzustand aus `station/current`; fehlend/veraltet wird geschlossen/unbekannt abgebildet.
- `submitWish({submissionId,text,displayName})` prüft ID, Text, frischen offenen Senderzustand und Rate-Limit. UID-Zuordnung, eigener Status `pending`, privater Übermittlungsauftrag und Rate-Limit werden atomar gespeichert. Die Antwort bestätigt ausschließlich Firebase-Speicherung, keine Knuddels-Annahme: `{accepted:true,state:"pending",position:null,deliveryDeadlineAt,serverTime,message}`. Gleiche ID und gleicher Inhalt ergeben dieselbe Einreichung ohne neue Frist oder Writes; fremde UID oder geänderter Inhalt werden abgelehnt. Die Wiederholung einer vorhandenen Einreichung ist auch nach Boxschließung abrufbar und stellt keinen neuen Wunsch dar. Fehlercodes: `CLOSED`, `INVALID`, `RATE_LIMITED`.
- `getWishStatus({submissionId})` gibt nur den Status des angemeldeten Firebase-Nutzers zurück.

`submitWish` akzeptiert ergänzend `origin: "android"` oder `"web"`. Die
Herkunft wird aus der verifizierten App-Check-App-ID bestimmt; ein dazu
widersprüchlicher Eingabewert wird abgewiesen. Auch bisherige Clients ohne
dieses neue Feld erhalten dadurch bei nachweisbarer App-Herkunft eine korrekte
Zuordnung. Der optionale Name bleibt Anzeige ohne zusätzliche Berechtigung.
Ein Statuswechsel oder Zustellzeitablauf aktualisiert dieselbe geschützte
Studio-Projektion, ohne einen Wunsch erneut einzureichen.

### Öffentlicher Sendeplan und öffentliches Team

- `getPublicSchedule({week})` liest eine Montag-bis-Sonntag-Projektion für die aktuelle, vorherige oder nächste Woche. Antwort: `{version,ok,ready,week,today,days,revision,previousRevision,boundaryRevision,entries}`. Einträge enthalten ausschließlich öffentliche Felder (`id,date,start,end,until,kind,timing,week,topic,moderator`); Uhrzeiten liegen auf vollen Stunden.
- `getPublicTeam({})` liefert `{version,ok,ready,revision,moderators:[{nick}]}`. Keine Knuddels-User-IDs oder privaten Kontodaten werden veröffentlicht.
- Firebase ist die führende Quelle: Sendeplanwochen liegen als Firebase-gepflegte Dokumente `publicSchedules/{monday}` mit `source="firebase"`, lokaler `revision` und `entries`; die Teamliste liegt separat unter `editorialTeam/current`. `getPublicTeam` liest ausschließlich diese redaktionelle Firebase-Liste. Das alte `publicTeam/current` und verschachtelte Schedule-Seiten aus Knuddels werden nicht mehr als Quelle ausgewertet.
- Android und Homepage lesen diese beiden Functions direkt. Die Android-App verwendet dieselben Functions über Firebase Functions SDK und App Check; ohne Firebase-App-Konfiguration zeigen die Seiten einen klaren Einrichtungs-/Verfügbarkeitsstatus.
- Der signierte Knuddels-Publisher bleibt Quelle für `station/current` und Wunschquittungen. Optionale Songfelder `station.currentSong` und `station.currentArtist` werden veröffentlicht, wenn sie eintreffen. Die öffentliche Statusantwort bietet beide Felder ebenfalls an.

### Redaktionelle Sendeplan- und Moderatoren-Callables

- `getScheduleEditorAccess({})` und `getModeratorEditorAccess({})` prüfen getrennt die Berechtigung für Sendeplan beziehungsweise Moderatoren. Beide benötigen ein verifiziertes E-Mail-Konto und prüfen serverseitig die festgelegten UIDs. Admin behält Vollzugriff. Die Sendeplan-Redaktion darf nach Nutzerentscheidung vom 9. November 2026 ausschließlich den Sendeplan pflegen; Moderatorenänderungen und deren Statusabfragen bleiben dem Admin vorbehalten. Die bestehende Kontozuordnung wird beibehalten. Die Einschränkung der Moderatorenpflege wurde am 10. November 2026 mit den Profil-Functions bereitgestellt.

  Lesende Prüfung in Firebase Authentication am 9. November 2026: Beide vorhandenen
  Konten stimmen mit ihren bestehenden UID-Rollen überein und sind aktiviert.
  Nach dem Klick auf die getrennt erzeugten Bestätigungslinks ergab die erneute
  lesende Prüfung für beide Konten `emailVerified: true`. Der bestätigte E-Mail-Claim
  bleibt Voraussetzung für den echten Redaktionszugang. Die Zugriffseinschränkung
  ist inzwischen mit den Profil-Functions produktiv bereitgestellt.
- Seit Nutzerentscheidung vom 11. November 2026 speichert `submitScheduleChange({commandId,operation,week,expectedRevision,id?,entry?})` den gültigen Firebase-Plan und seinen privaten idempotenten Beleg atomar. `expectedRevision` ist ausschließlich die Firebase-Revision. Eine native Knuddels-Revision oder Quittung wird nicht benötigt; `scheduleCommands` werden weder geschrieben noch gelesen. Antwort: `{saved:true,state:"applied",delivery:"public-json",commandId,firebaseRevision,replayed}`. `applied` bedeutet hier bestätigte Firebase-Speicherung. Der vorhandene öffentliche JSON-Endpunkt liefert denselben vollständigen Plan einschließlich AutoDJ wie die Lese-Callables für Web und Android. `getScheduleChangeStatus({commandId})` liefert Eigner oder Admin den Speicherbeleg; ohne Beleg lautet die Antwort `{state:"unknown"}`. Wochenwechsel und Löschen werden in Firebase atomar abgeschlossen; gelöschte IDs bleiben gesperrt.
- `submitModeratorChange({commandId,operation,expectedRevision,nick})` prüft die Firebase-Teamrevision, schreibt `editorialTeam/current` sowie den Einzelauftrag atomar und setzt als ausgehende `expectedRevision` die separat gespeicherte Knuddels-Teamrevision `knuddelsRevisions/team`. `getModeratorChangeStatus({commandId})` liefert nur dem Auftragseigner oder Admin den Status.
- Zusätzlich pflegt derselbe Callable als Admin mit `saveProfile`/`removeProfile`
  öffentliche Profile und deren eigene `profileRevision`, ohne einen Knuddels-Auftrag
  anzulegen. Bilder werden serverseitig in Firebase Storage gespeichert. Der alte
  Nickvertrag bleibt erhalten; `getPublicTeam` ergänzt öffentliche Profile neben der
  bisherigen Nickliste. Der gesamte Vertrag und die lokale Prüfung stehen in
  [Homepage-Team](docs/HOMEPAGE_TEAM.md#dauerhafte-firebase-profile-und-admin-pflege).
- Der Standard-Bildspeicher `radio-mischwerk.firebasestorage.app` ist seit dem
  separaten Einrichtungsauftrag vom 9. November 2026 in Frankfurt eingerichtet.
  Aktive Storage-Regeln sperren direkte Clientschreibvorgänge; zusätzliche
  Laufzeitrechte sind auf `team-profiles/` begrenzt. Upload und tokengebundener
  Bildabruf wurden mit einer anschließend entfernten synthetischen Datei geprüft.
  Profil-Functions und Homepage wurden dabei nicht neu bereitgestellt. Nachweis:
  [Produktiver Bildspeicher](docs/HOMEPAGE_TEAM.md#produktiver-bildspeicher).
- Am 10. November 2026 wurden anschließend ausschließlich die drei Moderatoren-
  Zugriffs-/Änderungs-Functions und `getPublicTeam` bereitgestellt. Die lokale
  Homepage kann über `?firebase=live#team` und eine private lokale App-Check-Freigabe
  mit dem echten Admin-Konto verwendet werden. Hosting und alle anderen Functions
  blieben unverändert. Details:
  [Echter Admin-Zugang](docs/HOMEPAGE_TEAM.md#echter-admin-zugang-aus-der-lokalen-vorschau).
- `moderatorCommands` enthalten keine UID-, Konto-, E-Mail-, Rollen- oder Berechtigungsfelder. Die private Zuordnung des Status-Auftragseigners liegt getrennt in `scheduleCommandOwners/{commandId}` und `moderatorCommandOwners/{commandId}`. Diese Owner-Dokumente sind durch Firestore-Regeln gesperrt und werden nie an Knuddels ausgegeben.
- Knuddels meldet nur `scheduleRevisions:[{week,revision}]` und `moderatorRevision`; vollständige `scheduleUpdates` und `teamUpdates` werden ignoriert. `scheduleResults` und `moderatorResults` ändern nur den Status des zugehörigen Einzelauftrags und aktualisieren den Knuddels-Revisionsstand. Eine Ablehnung rollt Firebase-Inhalte nicht zurück.

Androids gleichnamige Methode `FirebaseWishRelayApi.getWishStatus()` liest weiterhin direkt den eigenen Firestore-Pfad per `Source.SERVER`. Die UI und der Tracker übernehmen den im Receipt gelieferten Status, zeigen bis zur ersten Knuddels-Quittung „Dein Wunsch wird übermittelt …“ und danach die bestehende Position. Eine abgelaufene Pending-Deadline wird als `DISCARDED` mit Fehlerdarstellung behandelt; die Smartphone-App synchronisiert diesen Zustand zur Uhr. Die Uhr erhält keine eigene Sendefunktion.

Die öffentlichen Lese-Callables stehen in `project/firebase/functions-read/index.js`, Wunsch- und Redaktions-Callables in `project/firebase/functions/index.js` und der signierte Knuddels-Eingang in `project/firebase/functions-publish/index.js`. Firebase CLI-Projektzuordnung: `project/firebase/.firebaserc`; Regeln, Indizes, Emulator-Konfiguration und Functions-Quellen: `project/firebase/`.

Gezieltes Rückkanal-Deployment im Ordner `project/firebase/`: `firebase deploy --only "functions:default:submitWish,functions:knuddels-relay:publishKnuddelsState" --project radio-mischwerk`. Beide Funktionen werden einschließlich ihrer Codebase angegeben. Lese-Functions, Regeln, Hosting und Indizes werden dabei nicht neu deployed. Der Knuddels-Codex führt keine Firebase-Deployments aus.

## Firebase Hosting als öffentlicher Knuddels-Eingang

Das Firebase-Projekt hat bereits die Hosting-Site `radio-mischwerk` mit der Domain `https://radio-mischwerk.web.app`. Die Hosting-Konfiguration leitet `/api/publishKnuddelsState` an die Function `publishKnuddelsState` aus der getrennten Codebase `knuddels-relay` in `europe-west3` weiter. Der stabile Zielpfad lautet:

```text
https://radio-mischwerk.web.app/api/publishKnuddelsState
```

Damit kann der Knuddels-AppServer einen öffentlich erreichbaren HTTPS-Host verwenden, während die Verarbeitung und Firestore-Schreibzugriffe vollständig in Firebase bleiben. Das ist kein lokaler PC-Dienst. Firebase Hosting kann statische Dateien und Function-Rewrites unter derselben Domain bereitstellen; statische Dateien haben Vorrang vor Rewrites. [Firebase Hosting + Functions](https://firebase.google.com/docs/hosting/functions)

Knuddels `ExternalServerAccess` verlangt laut API-Dokumentation eine öffentliche `knuddelsAccess.txt` am Root der Ziel-Domain. Sie enthält die FTP-User-ID des Knuddels-Entwicklers, ist am Firebase-Hosting-Site-Root veröffentlicht und von Git ausgeschlossen. Die Datei ist öffentlich und enthält weder Passwort noch Shared Secret. Ein vom Betreiber übermittelter nativer Bericht aus Knuddels-Build 0.1.229 bestätigt `canAccessURL()` für die Relayadresse und die Datei jeweils mit `true`. `getAllAccessibleDomains()` listet die genaue Domain weiterhin nicht; das widerspricht den konkreten Freigabeantworten nicht. Build 270 hat den signierten HTTP-POST samt exakt nachgewiesenem Firestore-Schreibvorgang erfolgreich ausgeführt.

Kostenüberwachung und Budgetwarnung sind vorläufig nicht beauftragt. In diesem Schritt wird kein Budget eingerichtet, geprüft oder als Blocker geführt; der Blaze-Tarif bleibt unverändert.

Die technische Übergabe ist abgeschlossen. Konfiguration, Datenverträge und Betriebsstand werden in dieser Dokumentation gepflegt. Die [Signaturvalidierung](firebase/functions-publish/request-auth.js) und ihre [Tests einschließlich Dummy-Testvektoren](firebase/functions-publish/test/publish-state.test.js) bleiben die ausführbare Referenz für den Statuskanal. Geheimnisse und Tokens gehören weder in Quellcode noch in Dokumentation.

## Aktueller Bereitstellungsstand

- Firestore und restriktive Regeln/Indizes sind eingerichtet und deployed.
- Revision 27: Ausschließlich `submitWish` neu bereitgestellt und `publishKnuddelsState` aktualisiert; beide ACTIVE. Alle vier Functions sind damit aktiv. Die beiden Lese-Functions haben unveränderte Deployment-Hashes; Regeln, Indizes und Hosting wurden nicht neu deployed. Live-Kontrolle: unsignierter Status-POST HTTP 401 ohne `wishes`, nicht angemeldeter Callable-Aufruf HTTP 401.
- Firebase Hosting, Rewrite `/api/publishKnuddelsState`, öffentliche `knuddelsAccess.txt` und die separate Function sind deployed; `KNUDDELS_SYNC_SECRET` Version 1 ist unverändert gebunden. Build 289 ist nativ aktiv, frische Projektionen sind unabhängig bestätigt und der erste echte Android-Wunsch wurde angenommen/quittiert.
- Android-Client, Firestore-Lesezugriffe und Functions-Quellcode sind vorbereitet. Debug verwendet weiter den Fake, außer `-PwishRelay.useFirebaseInDebug=true` gesetzt ist.
- Der Rückkanal ersetzt die blockierte WebHook-Integration vollständig. `submitWish` benötigt keine Secret-Bindungen; `publishKnuddelsState` verwendet weiterhin ausschließlich das unveränderte `KNUDDELS_SYNC_SECRET` Version 1. Vorhandene alte Secret-Container werden weder gelöscht noch verwendet.
- Statuskanal, signierter Rückkanal, Android-Übermittlung, private UID-Zuordnung, native Quittung, Positionsrückgabe und Anzeige in der normalen App sind für einen echten Wunsch belegt. Sein direkter Platz 1 liefert noch keinen Nachweis des Vorrückens.
- Installation und Aktivierung von 289 sind erledigt. Den angekommenen Wunsch normal in der vorhandenen Regie behandeln; die Wunschbox bleibt über ihre bestehende Knuddels-Schaltung steuerbar. Weitere Queue-Evidenz nur bei realen Vorgänger-/Statusänderungen nachtragen.

## Android-Debug mit Firebase Emulator Suite

Vom Android-Emulator ist der Host-PC typischerweise unter `10.0.2.2` erreichbar:

```powershell
cd project
.\gradlew.bat :android:assembleDebug `
  -PwishRelay.useFirebaseInDebug=true `
  -Pfirebase.auth.emulatorHost=10.0.2.2 `
  -Pfirebase.functions.emulatorHost=10.0.2.2 `
  -Pfirebase.firestore.emulatorHost=10.0.2.2
```

Standardports: Auth `9099`, Functions `5001`, Firestore `8080`. Debug verwendet ohne `wishRelay.useFirebaseInDebug=true` weiterhin den steuerbaren Fake.

## Hörerkennungen ab 13. November 2026

Öffentliche Abrufe erzeugen kein Gastkonto. Erst ein eigener Wunsch oder eine eigene Bewertung verwendet die gespeicherte Auth-Sitzung. Sichtbarkeit und Songliste bleiben ohne Anmeldung lesbar; eigene Sterne und Wunschstatus behalten ihre Nutzerzuordnung. [Vollständiger aktueller Vertrag](docs/LISTENER_IDENTITIES.md).

## Hörercharts: gemeinsame Firebase-Schnittstelle für Web und App

Die lokale Homepage bietet unter dem vorläufigen Namen „Hörercharts“ zehn zuletzt
gespielte Songs mit unabhängigen Sternebewertungen sowie eine monatliche
Adminauswertung. Der gemeinsame Firebase-Vertrag und der aktive Monatsabschluss
sind in [HOMEPAGE_CHARTS.md](docs/HOMEPAGE_CHARTS.md) dokumentiert. Die sechs Callables
liegen in `europe-west3` und erzwingen App Check; eigene Bewertungen benötigen zusätzlich Firebase Auth. Android
übernimmt `songId` und `month` aus `getRecentSongRatings` und schreibt über
`submitSongRating`; es gibt keine zweite App-Stimmensammlung. Der aktuelle
unveröffentlichte Android-Stand fragt außerdem `getSongRatingSettings({})` ab:
`visible:false` entfernt den Startseitenbutton und schließt eine geöffnete Chartsseite.
Der fünfte Platz der unteren Navigation führt unabhängig davon direkt zur Historie.
Im Vordergrund erfolgt der Abruf alle fünf Sekunden, nach Rückkehr sofort.
Der Webadmin verwendet dafür denselben Schalter „Hörercharts anzeigen“.
Bewertungen und Monatsauswertung bleiben beim Ausblenden erhalten. Die
veröffentlichte Starter-APK erhält diese Änderungen nicht automatisch.

Der unveröffentlichte Android-Stand bindet auch die dokumentierte Rücknahme
über `submitSongRating({commandId,month,songId,stars:0})` an. Der Button erscheint
nur bei einer eigenen Wertung. Während der Rücknahme bleiben die bestätigten
Sterne sichtbar und die Eingaben gesperrt. Erst eine passende Serverquittung
setzt die Wertung auf null; eine unklare Übermittlung erhält bei Wiederholung
dieselbe UUID. Die vorhandene Absicherung gegen veraltete Listen schützt auch
die bestätigte Rücknahme. Der verbindliche Backendvertrag und sein eigener
Bereitstellungsnachweis stehen in
[HOMEPAGE_CHARTS.md](docs/HOMEPAGE_CHARTS.md#eigene-bewertung-zurücknehmen).
Die Android-Prüfungen verwenden synthetische Stimmen; eine tatsächliche eigene
Bewertung nimmt der Nutzer über den Button zurück.

## Gemeinsame lokale Vorschau mit Firebase-Inhalten

Seit dem Nutzerauftrag vom 10. November 2026 öffnet der normale Desktop-Starter
die lokale Homepage mit `?firebase=live`. Damit verwenden Homepage und Android
dieselben `getPublicTeam`-/`getPublicSchedule`-Antworten. Die Homepage bleibt
lokal; Firebase Hosting wurde nicht veröffentlicht. Der Startstand enthält
„Mitglied 1“ und „Mitglied 2“ samt Funktionen, Geschlecht und Texten.

Fehlende Sendungen ergänzt die Firebase-Leseschnittstelle automatisch als
„MischWerk am Pult“ / „MischWerk Radio Show“: leere Tage ganztägig, sonst alle
freien Zeiträume vor, zwischen und nach echten Einträgen. Das gilt auch für
zukünftige Wochen ohne gespeicherten Plan und die später gehostete Homepage.
Die AutoDJ-Blöcke erzeugen keine zusätzlichen gespeicherten Einträge und keine
Knuddels-Aufträge. Eine ausgefallene Datenbank wird weiterhin als Fehler gemeldet.

Ein Android-Debug-Build mit `-PpublicRadio.usePreviewData=true` ist weiterhin eine
ausdrücklich getrennte Ansichtsdemo aus Assets. Für den gemeinsamen Firebase-Weg
mit `-PpublicRadio.usePreviewData=false` bauen. Der Pixel-Emulator wurde damit
aktualisiert und der echte Abruf von zwei Profilen, drei Wochen und dem
Sichtbarkeitsschalter geprüft. Details und Befehle:
[Build und Nachweise](docs/BUILD_RELEASE.md).

## Android-Redaktionszugang

Die native Sendeplanpflege verwendet dieselben bereitgestellten Callables mit einer
getrennten Auth-Sitzung und gemeinsamem App Check. Rules und Functions wurden für
diesen Zugang geprüft; eine Erweiterung oder ein Deployment war nicht erforderlich.
Bedienung, Kontentrennung, Speicherbelege und Emulatorprüfung stehen in
[Android-Sendeplanpflege](docs/ANDROID_SCHEDULE_EDITOR.md).
