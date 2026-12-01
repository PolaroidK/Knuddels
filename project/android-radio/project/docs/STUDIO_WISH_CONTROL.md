# Wunschregie zwischen Live Studio und Knuddels

Die folgenden Abschnitte beschreiben ausschließlich den historischen Legacybetrieb. Der produktiv bereitgestellte V2-Vertrag steht ausschließlich in [STUDIO_BROADCAST_CONTRACT.md](STUDIO_BROADCAST_CONTRACT.md). Der gesondert freigegebene Originalimport und Daten-Cutover ist am 17. November 2026 um 22:54:34 Uhr MEZ abgeschlossen; Firebase führt jetzt die Queue und Studio-Regie. Regulär nur „Annehmen; Vorbereitung; Gespielt“, kleine revisionsgebundene Queueabfragen und direkte zentrale Web-/Android-Annahme. Historische technische Zustände, alle Originalbelege und Eigentümerzuordnungen bleiben erhalten. Native Commitabhängigkeit und Knuddels-Moderationsautorität entfallen. Die Umschaltung startet keine Sendung; Wunschbox geschlossen. Persönliche Clientinstallation und APK-Veröffentlichung sind damit nicht abgenommen.

## Stand und Umfang

Stand: 13. November 2026. Die produktive native Gegenstelle ist **0.1.392 / Build 392**; der ursprüngliche Empfang mit Build 391 bleibt ein historischer Nachweis. Firebase-Wunschregie, geschützte Regeln, Nickzuordnung und beide Windows-Programme sind bereitgestellt beziehungsweise installiert. Alle sechs Aktionen sind laut Nutzer live abgenommen. Eigene technische Einzelbelege liegen zusätzlich für Annahme und Abschluss vor. Aktuell sind nach Encoder-Stilllegung und anschließender zentraler Berechtigungsverwaltung 28 Functions aktiv. Der vollständige aktuelle Stand steht in [Gemeinsames Firebase](FIREBASE_SHARED_PROJECT.md).

Beide Oberflächen behalten Zugriff auf dieselbe Wunschliste. Es gibt genau sechs Aktionen: Annehmen, Vorbereiten, Zurückstellen, Läuft gerade, Gespielt und Verwerfen. **Keine Sortierung, kein `move`, kein Einfügeanker.** Die native Ankunftsreihenfolge bleibt erhalten. Eine bestätigte Annahme kann die gewählte Aufnahme am Ende der lokalen Studio-Musikwarteschlange ergänzen; diese ist keine zweite native Wunschliste. Ohne passende Aufnahme ist auch eine reine Annahme möglich. Laufende Decks werden durch den Listenabgleich nicht umgeschaltet.

## Bestehenden Kanal erhalten

Firebase-Projekt **radio-mischwerk**, Region **europe-west3**. Knuddels verwendet weiterhin den vorhandenen signierten POST an **publishKnuddelsState** über **/api/publishKnuddelsState**. URL, Signatur und Secret bleiben bestehen. Keine neue Knuddels-API, kein Callable, kein Firebase-Passwort und kein zusätzliches Secret.

`wishUpdates` bestätigt externe Wünsche, `studioWishUpdates` native Wünsche. Die vorhandenen Kennungen, Herkunft und Namen bleiben erhalten. Keine zusätzliche Wunschkopie für einen Regieauftrag erzeugen. Native Kennungen: `knuddels:` plus 1–84 Zeichen aus Buchstaben, Ziffern, Unterstrich oder Bindestrich. Externe Kennungen bleiben unverändert.

## Dauerhafte DJ-Zuordnung über den Nick

Die Musikredaktion ergänzt unter „Konten und DJ-Zugänge“ das Feld **„Knuddels-Nick für die Wunschregie“**. Berechtigte Redaktionskonten speichern den tatsächlichen Knuddels-Nick dauerhaft zum gewählten Firebase-DJ-Konto. Der lokale interne Kontoname bleibt unabhängig davon. Leeres Speichern hebt die Zuordnung auf.

Firebase verwaltet die Zuordnung geschützt unter `djKnuddelsLinks/{uid}` und einen privaten eindeutigen Nickindex `djKnuddelsNickIndex/{sha256(normalizedNick)}`. Nur die geprüfte Serveroperation `setDjKnuddelsLink` am bereitgestellten authentifizierten HTTP-Endpunkt `studioWishAction` schreibt beide atomar. Sie verlangt die vorhandene editor-Rolle, ein vorhandenes nicht deaktiviertes Zielkonto und dessen DJ-Zugang. Direkte Client-Schreibzugriffe sind gesperrt. Nickabgleich: Leerraum entfernen, Unicode NFC und Kleinschreibung. Kein Ableiten aus E-Mail, Anzeigename, Sendeserver-Benutzername oder frei behaupteter Clientrolle.

**Knuddels benötigt keine Firebase-UID-Tabelle.** Die App meldet den Nick der tatsächlich authentifizierten aktuellen Moderation und ihre native Sitzung:

```json
{
  "studioWishControl": {
    "version": 1,
    "nick": "Synthetische-Regie",
    "sessionId": "native-session-00000001"
  },
  "studioWishResults": []
}
```

Die bestehende native Anwesenheits-, Moderations- und Rechteprüfung bleibt maßgeblich. Kein natives Benutzerobjekt aus Firebase-Daten nachbauen. `sessionId` besteht aus 16–128 ASCII-Zeichen: Buchstaben, Ziffern, Unterstrich oder Bindestrich. Bei Ende, Abmeldung, Rechteverlust oder ungültiger Sitzung `studioWishControl: null` senden; bei neuer Moderationssitzung eine neue Kennung verwenden. Steuerfähigkeit läuft ohne frische Bestätigung nach 45 Sekunden ab. Firebase vergleicht den Nick zusätzlich mit der aktuellen Senderprojektion und bindet ihn an die geschützte Zuordnungsrevision.

Umbenennen, Entfernen oder Neuverknüpfen der Zuordnung entzieht die alte Freigabe und verwirft alte offene Aufträge transaktional. Statusabfrage, Einreichung und Zustellung prüfen die Revision erneut. Ein bereits dauerhaft ausgeführter nativer Auftrag bleibt lokal ausgeführt; eine alte Quittung wird keiner neuen Sitzung zugeschrieben.

## Auftrag und Ausführung

Das Studio verwendet `studioWishAction` mit `status` und `submit`; die Musikredaktion ausschließlich die zusätzliche geschützte Verwaltungsoperation. Knuddels empfängt in der regulären HTTP-Antwort höchstens einen offenen `studioWishCommands`-Eintrag:

```json
{
  "studioWishCommands": [{
    "commandId": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    "submissionId": "knuddels:42",
    "action": "accept",
    "expectedState": "queued",
    "expectedPosition": 1,
    "expectedSourceUpdatedAt": 1794513600000,
    "sessionId": "native-session-00000001",
    "expiresAt": 1794513720000
  }]
}
```

Kein UID-Feld. `beforeSubmissionId` wird nicht ausgegeben; beim Einlesen ist es aus Kompatibilitätsgründen ausschließlich fehlend oder `null` zulässig. Ein echter Anker und `move` werden abgewiesen.

`commandId` ist eine stabile Kennung aus 64 kleinen Hexadezimalzeichen. Doppelte Zustellung und Neustart dürfen keine erneute Fachausführung auslösen. `expectedState`, `expectedPosition` und `expectedSourceUpdatedAt` beziehen sich auf den tatsächlich exportierten Snapshot dieses Wunsches. Auch Empfang und zwischenzeitliche Statusänderungen zurück zum sichtbaren Ausgangswert machen einen alten Snapshot ungültig. Eine globale Queue-Revision oder ein beliebiger späterer Heartbeat ersetzt den individuellen Exportbeleg nicht. Änderungen an einem anderen Wunsch allein machen diesen Bezug nicht ungültig.

Der Auftrag läuft nach 120 Sekunden ab. Unmittelbar vor dauerhaftem Commit mit bestätigter Serverzeit und seit Empfang verstrichener Zeit prüfen. Bestehende native Fachfunktionen, Rechte und Persistenz verwenden; die native Bedienung wird durch einen wartenden Fernauftrag nicht gesperrt.

| Aktion | Wirkung |
| --- | --- |
| `accept` | Empfang bestätigen, vorhandenen Platz erhalten; `queued` wird `received`, `received` und `preparing` bleiben erhalten. Kein erneutes Annehmen von `playing`. |
| `prepare` | `queued` oder `received` an beliebiger Position vorbereiten; vorhandenes `preparing` idempotent bestätigen. |
| `defer` | Vorbereitung zurücknehmen, Empfangsbeleg erhalten. Der exportierte Zustand kann deshalb `received` sein. |
| `playing` | Nur vorbereiteten Wunsch an Position 1 als laufend markieren; startet keine zusätzliche Audiowiedergabe. |
| `done` | Nach vorhandenen Fachregeln abschließen und aus der offenen Liste entfernen. |
| `discard` | Nach vorhandenen Fachregeln verwerfen und aus der offenen Liste entfernen. |

## Dauerhafte Quittung und Rückprojektion

Erst nach dauerhaftem Fachcommit im nächsten regulären signierten POST quittieren:

```json
{
  "studioWishResults": [{
    "commandId": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    "sessionId": "native-session-00000001",
    "state": "applied",
    "reason": null
  }]
}
```

Ein angewandter Auftrag benötigt **im selben POST den tatsächlichen aktuellen Zielwunsch-Update**, auch bei einer idempotenten Aktion. Je nach Herkunft in `wishUpdates` oder `studioWishUpdates`; auch terminale Einträge exportieren. Der aktuelle Stand darf bereits weiter fortgeschritten sein. Firebase gibt erst nach Quittung und aktueller Projektion die lokale Studio-Übernahme frei.

Ablehnung: `state: "rejected"` mit `stale_wish`, `not_allowed`, `not_found`, `moderation_changed` oder `storage_failed`. Speicherfehler dürfen keinen Erfolg erzeugen. Ein Fehler nach erfolgreichem dauerhaftem Fachcommit macht diesen nicht rückgängig. Bei Sitzungswechsel und unsicherem Ausgang aktuellen Wunschstand prüfen; keine falsche Zusicherung, dass eine bereits committed Aktion nicht stattgefunden habe.

## API-Grenzen und Takt

Der bestehende **20-Sekunden-Publisher-Timer** bleibt der einzige Timer für diesen Kanal. Höchstens ein tatsächlicher HTTP-Aufruf gleichzeitig. Kein rekursiver Folge-POST aus einer HTTP-Antwort und kein zusätzlicher Schnellpoller. Vorhandene native Ereignisanstöße dürfen unter derselben In-flight-Sperre arbeiten. Die Leerlaufprüfung berücksichtigt auch Wunschregie-Aufträge.

`postURL` überträgt die vorhandenen Werte `payload`, `ts`, `nonce` und `sig` als Strings. Native und externe Updates zusammen höchstens 100 pro POST; externe Rücklieferung höchstens 10. Höchstens ein Studio-Auftrag beziehungsweise eine Quittung pro Paket. Vorhandene UI- und Persistenzgrenzen bleiben bestehen; keine unbegrenzten Zusatzlisten.

Die lokale gemeinsame HTTP-Antwortgrenze beträgt **32768 UTF-16-Zeichen und UTF-8-Bytes**. Das ist ein zusätzlicher eigener Schutzwert, keine behauptete offizielle Knuddels-Quote. Firebase kürzt bei Bedarf ausschließlich noch ausstehende externe Wunschrücklieferungen; diese bleiben für einen späteren Abruf ausstehend. Pflichtteile und Verwaltungsaufträge werden nicht still abgeschnitten. Ohne neue Fähigkeitsmeldung bleibt der bisherige Antwortvertrag erhalten. Die Studio-Abfrage im Firebase-Projekt beschleunigt den nativen Takt nicht.

## Nachweise und abgeschlossene Produktivabnahme

Lokal geprüft: 114 zentrale Relayfälle, 134 Auth-/Firestore-Regeltests, 374 Musikredaktionsprüfungen einschließlich Nick-Verwaltung, verspätetem Kontowechsel und minimalem Fenster. Der gemeinsame isolierte Vertragstest verbindet die echten nativen Appmodule mit den echten Firebase-Handlern: native HMAC-Signatur, Nickauflösung, alle sechs Aktionen, dauerhafte Quittung und aktuelle Rückprojektion über reguläre Timer. Ausschließlich synthetische Konten, Namen und Geheimnisse; Plattform, Auth und Firestore isoliert, kein Produktivnetz.

Die separaten nativen Tests meldet die Knuddels-Seite zusätzlich als erfolgreich; das ersetzt keine gemeinsame Live-Abnahme. Auslieferungsdateien, Installation, produktiver Functions-Bestand und laufende Sendung werden durch die lokalen Tests nicht verändert. Firebase-Regeln/Function und beide Desktop-Anwendungen sind bereitgestellt beziehungsweise installiert. Build 392 ist laut Nutzer auch per FTP bereitgestellt. Nickzuordnungen sind gespeichert. Der Nutzer bestätigt die Live-Abnahme aller sechs Aktionen; Annahme und Abschluss wurden zusätzlich technisch über die gesamte Kette geprüft. `deleteAfter` ist für sieben Tage gesetzt und die Cloud-TTL ist aktiviert. Die frühere lokale Prüfung und die später bestätigte Live-Abnahme werden getrennt dokumentiert.
