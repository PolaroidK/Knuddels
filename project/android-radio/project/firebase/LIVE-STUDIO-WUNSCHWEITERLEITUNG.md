# Weiterleitung der Knuddels-Wunschupdates ans Live Studio

Historische Beschreibung des früheren projektübergreifenden Wegs. Die aktuelle Implementierung verarbeitet die Outbox bereits innerhalb von radio-mischwerk. Für die lokal vorbereitete Studioautorität ist ausschließlich [STUDIO_BROADCAST_CONTRACT.md](../docs/STUDIO_BROADCAST_CONTRACT.md) maßgeblich; keine zweite Firebase-Queue oder Empfängerfunction einrichten.

## Zweck und Richtung

Knuddels sendet wie bisher seinen signierten Status-POST an `publishKnuddelsState` im Firebase-Projekt `radio-mischwerk`. Nach erfolgreicher Annahme schreibt diese Function die eingehenden `wishUpdates` in eine private Firestore-Outbox. `forwardLiveStudioWishes` übermittelt genau diese Updates serverseitig an das Firebase-Projekt des Live Studios.

Knuddels wird dafür nicht geändert und erhält keine zweite Firebase-Anbindung. Es entsteht keine zusätzliche Wunschannahme und keine neue Queue. Die Weiterleitung umfasst die von Knuddels empfangenen Status- und Positionsupdates sowie den dazugehörigen Wunschtext, den Firebase zuvor bei `submitWish` angenommen und an Knuddels ausgeliefert hat. Der Text bleibt dafür in der privaten Owner-Zuordnung erhalten. Anzeigenamen, Konten und UIDs werden nicht weitergegeben.

## Absender: `radio-mischwerk`

Die Hosting-/Knuddels-Antwort und der vorhandene Wunschweg bleiben unverändert. Der Outbox-Eintrag wird in derselben Firestore-Transaktion wie die tatsächlich angewendeten Statusänderungen erstellt. Ein durch Timeout verworfener Wunsch wird als `discarded` gespiegelt; ein nach einem terminalen Zustand ignoriertes `pending` wird nicht gespiegelt. Der asynchrone Trigger schlägt bei fehlender Konfiguration oder einem nicht erfolgreichen Empfang fehl und wird von Cloud Functions erneut versucht; der bestehende Knuddels-POST wird durch einen Fehler des Live-Studios nicht nachträglich abgelehnt. Nach erfolgreicher Quittung entfernt er Wunschtexte aus dem Outbox-Dokument.

Im Projekt `radio-mischwerk` sind die beiden String-Parameter konfiguriert:

- String-Parameter `LIVE_STUDIO_WISHES_ENDPOINT`: HTTPS-URL der Empfangs-Function im Live-Studio-Firebase.
- String-Parameter `LIVE_STUDIO_WISHES_AUDIENCE`: vom Empfänger bestätigte Google-OIDC-Audience der Function.
- Die Function verwendet das Google-ID-Token ihres Laufzeitdienstkontos `164723186428-compute@developer.gserviceaccount.com`. Der Empfänger erteilt diesem Konto auf seiner privaten HTTPS-Function `roles/run.invoker`; es werden keine gemeinsam zu verwaltenden Secrets benötigt.

Die neue Function liegt im vorhandenen Codebestand `functions-publish` und heißt `forwardLiveStudioWishes`.

## Empfangsvertrag für das Live Studio

Das Live-Studio-Firebase richtet eine HTTPS-POST-Function `receiveLiveStudioWishes` ein. Sie nimmt JSON mit folgendem Schema entgegen:

```json
{
  "schemaVersion": 1,
  "eventId": "1762700000000",
  "sourceUpdatedAt": 1762700000000,
  "wishUpdates": [
    {
      "submissionId": "opaque-id",
      "state": "queued",
      "position": 2,
      "text": "Interpret und Titel"
    }
  ]
}
```

Erlaubte Zustände sind `pending`, `received`, `queued`, `preparing`, `playing`, `done` und `discarded`. `position` ist eine positive Ganzzahl oder `null`. Die Liste enthält höchstens 100 Updates. Ein aktiver Eintrag kann zusätzlich `text` enthalten (1–300 Zeichen, derselbe Interpret-/Titeltext, der ursprünglich über `submitWish` eingereicht wurde). Bei `done` und `discarded` muss `text` nicht enthalten sein. Der Empfänger bewahrt bereits gespeicherten Text bei Updates ohne `text`; fehlende IDs im Array sind kein Löschbefehl.

Der Absender ruft die HTTPS-Function mit einem Google-OIDC-ID-Token im `Authorization: Bearer …`-Header auf. Der Empfänger setzt die Function auf private IAM-Aufrufe und erteilt ausschließlich dem genannten Laufzeitdienstkonto die Rolle `roles/run.invoker`. Die Google-Plattform validiert das Token; der Empfänger benötigt keinen zusätzlichen geteilten Secret-Wert.

Bei gültigem Request verarbeitet der Empfänger `eventId` idempotent und bestätigt Erfolg mit einem HTTP-2xx-Status und JSON `{ "accepted": true, "eventId": "…" }`. Updates werden in die vorhandene Live-Studio-Wunschverwaltung eingearbeitet, nicht als zweite Queue daneben gespeichert. Je `submissionId` darf ein älterer `sourceUpdatedAt` keinen neueren Status oder eine neuere Position überschreiben. `done` und `discarded` entfernen den Eintrag entsprechend den bestehenden Regeln des Live Studios aus der aktiven Ansicht; aktive Einträge folgen der gemeldeten Position.

## Bereitstellung und Prüfung

Die Ziel-Function `receiveLiveStudioWishes` ist privat bereitgestellt. Ihre IAM-Freigabe beschränkt den Aufruf auf `164723186428-compute@developer.gserviceaccount.com`; ein anonymer Aufruf wird abgewiesen.

Beide Functions laufen mit Node.js 22 in `europe-west3`. Der normale Knuddels-POST erzeugt die Outbox-Einträge atomar mit der übernommenen Statusprojektion; der asynchrone Weiterleiter bleibt von der HTTP-Antwort an Knuddels entkoppelt.

Der Firestore-Create-Trigger erzeugt für bereits vorher vorhandene aktive Wünsche keinen automatischen Startbestand; ein solcher Abgleich erfolgt gesondert und nur aus tatsächlich vorhandenen Firebase-Daten. Fehlender oder bereits gelöschter Wunschtext wird nicht rekonstruiert.
