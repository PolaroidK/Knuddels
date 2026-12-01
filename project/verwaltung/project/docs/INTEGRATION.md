# Firebase und Ausgliederung

## Eine gemeinsame Datenquelle

Die Verwaltung nutzt das bestehende Firebase-Projekt `radio-mischwerk`, Firestore `(default)` und die bestehenden Endpunkte. Es werden keine Konten kopiert, keine Passwörter migriert und keine zusätzliche Kontendatenbank angelegt.

Die führende Backendimplementierung liegt im Bereich Android Radio unter `project/android-radio/project/firebase/functions/permissions.js` und `project/android-radio/project/firebase/functions-desktop/account-permissions.js` (Profilzuordnung: `editorial-bindings.js`). Dieser Bereich besitzt bewusst keine zweite Kopie der Functions oder Sicherheitsregeln und keinen Firebase-Deploybefehl. Der Backendname `createMusikredaktionAccount` bleibt zur Kompatibilität unverändert.

| Bereich | Bestehender Vertrag |
| --- | --- |
| Anmeldung | Firebase Authentication `accounts:signInWithPassword`, Erneuerung über Secure Token API |
| Feste Inhaberschaft | `manageAccountPermissions`, `operation: self`, `canManagePermissions`; serverseitig `permissionManagement/config.ownerUid` |
| Konten und Rechte | `manageAccountPermissions`: `list`, `save`, `setName`, `history` |
| Rechte | `accountPermissions/{uid}`, atomare Rechte- und Namensrevisionen |
| Private Namen | `permissionManagement/private/accountNames/{uid}`, nur für die Inhaberschaft sichtbar |
| Neues Konto | `createMusikredaktionAccount`, Antwort mit leerer Rolle und `needsPermissionAssignment: true` |
| DJ-Zugang | `users/{uid}/profiles/account/djAccess/server`, bestehende Firestore-Regeln |
| Nick lesen | `djKnuddelsLinks/{uid}` |
| Nick speichern/aufheben | `studioWishAction`, `operation: setDjKnuddelsLink`; der Dienst pflegt den eindeutigen privaten Nickindex atomar |

Die Functions liegen in `europe-west3`; ihre URLs werden aus der festgelegten Firebase-Projektkennung gebildet. Direkte DJ-Schreibvorgänge aktualisieren ausschließlich die neun definierten Felder und verlangen eine bestätigte Firestore-Antwort mit passendem Dokumentnamen und Feldwerten.

## Zugriffsschutz

Die Verwaltung zeigt auch für das feste Inhaberkonto alle vom Server bestätigten Freigaben und den Arbeitszugang. Diese Felder sind dort gesperrt; Änderungen des privaten Namens verwenden ausschließlich `setName`. Alle sichtbaren Rechtenamen stammen unverändert aus dem Serverkatalog; `musicMetadataEdit` heißt dort **Gemeinsame Musikdaten und Ramp pflegen**. Ramp ist Bestandteil dieser Freigabe; es gibt kein zusätzliches Ramp-Recht.

Nach der Passwortanmeldung fragt die App die feste Inhaberschaft und die geschützte Kontenliste beim Server ab. Eine Rolle, ein Anzeigename oder eine gleich geschriebene E-Mail ersetzt diese Prüfung nicht. Jeder tatsächliche Serverabruf und jede Änderung durchlaufen weiterhin den geschützten Client; die bestehenden Functions und Firestore-Regeln prüfen den Zugriff an ihrer jeweiligen Vertrauensgrenze unabhängig davon. Bereits ausgelieferte Lesestände können innerhalb derselben Sitzung kurzzeitig erneut angezeigt werden. Diese Lesestände erteilen keine Schreibrechte; insbesondere verwendet ein Schreibvorgang keine zwischengespeicherte Inhaberfreigabe.

Der lokal vorbereitete Katalog enthält separate Rechte für die sechs Seitentexte sowie `scheduleEdit`, `designManage`, `teamProfilesEdit`, `chartsView`, `chartsManage`, `musicPublish`, `musicMetadataEdit`, `musicAudioEdit` und `djBroadcast`. `designManage` steuert die gemeinsame Gestaltung von Web und Android. `chartsView` erlaubt die Monatsauswertung und deren Export, `chartsManage` die öffentliche Sichtbarkeit. Empfang und Download sind die abgeleitete Grundfähigkeit `musicUse` jedes aktiven Arbeitskontos und kein Kästchen. Die drei Musikfreigaben bestimmen ausschließlich, welche lokalen Änderungen automatisch für alle übernommen werden. Weder `musicManage` noch `libraryAuthority` werden als Kästchen angeboten. Die Inhaberbefugnisse werden nicht über `save` geändert; der eigene private Name verwendet `setName`. Neue Konten erhalten keine ungefragten Zusatzrechte.

Bei vorhandenen Datensätzen ohne die neuen Schlüssel entspricht `designManage` zunächst der bisherigen Gestaltungsfreigabe aus Homepage oder Sendeplan; `chartsView` entspricht der bisherigen Chartfreigabe. Explizit gespeicherte Werte haben Vorrang. Beim nächsten Speichern werden die Werte atomar und revisionsgeschützt übernommen, ohne den aktiven oder pausierten Zustand zu ändern. Ältere Verwaltungsprogramme erhalten weiterhin ihren bisherigen Katalog; ihre Speicherungen erhalten die neuen Werte. Bei neuen Konten bleiben diese Werte zunächst aus. Die vollständige Freigabe erfordert abgestimmte Firebase-Functions, Hosting und eine aktualisierte Verwaltung; der lokale Quellstand allein ändert keine produktiven Berechtigungen.

Sitzungen werden ausschließlich im Arbeitsspeicher gehalten. Beim Abmelden werden laufende Clientanfragen abgebrochen und die Sitzung verworfen. Tokens werden innerhalb der Sitzung erneuert; eine abweichende UID in der Erneuerungsantwort wird zurückgewiesen. Es gibt weder eine lokale E-Mail-Whitelist noch gespeicherte Alex-Zugangsdaten.

`AdministrationSession` bewahrt Konten, Rechtekatalog und Verlauf höchstens eine Minute als gültigen Lesestand auf, DJ-Zugänge und Nickzuordnungen höchstens 30 Sekunden. Abgelaufene Einträge werden beim nächsten Abruf ersetzt. **Neu laden** verwirft die Lesestände ausdrücklich. Jede Änderung verwirft sie vor dem Aufruf und auch nach Erfolg oder Fehler. Die bestehenden Revisionsprüfungen für Rechte und private Namen bleiben erhalten. Ergebnisse bereits laufender älterer Abrufe werden nach einer Verwerfung nicht wieder in den Cache eingetragen. Es gibt keine Dateiablage und keinen gemeinsamen Cache zwischen Anmeldungen.

## Abgrenzung zur Musikredaktion

Die Verwaltung ist der eigene geschützte Ort für Konten, private Namen, DJ-Zugänge, Knuddels-Zuordnungen und Rechtevergabe. Die Musikredaktion verwendet die zugewiesenen Musikfreigaben automatisch. Sie zeigt dafür keine zusätzlichen Auswahlen oder Berechtigungsanzeigen; ohne gemeinsame Freigabe bleibt die Arbeit lokal. Backenddaten und feste Inhaberbindung werden durch den Verwaltungsinstaller nicht migriert oder geändert.

## Musikvertrag und Prüfung

Der führende Schreibdienst `syncSharedMusic` in der führenden Backendquelle `project/android-radio/project/firebase` prüft Katalogänderungen, kleine gebundene Tag-/Ramp-Patches und Audioersatz getrennt. Direkte Katalogschreibvorgänge sind auch für die Inhaberschaft gesperrt. Gemeinsame Löschvermerke bleiben ausschließlich dem festen Inhaberkonto vorbehalten. Tag-/Ramp-Revisionen und vollständige Firestore-Dokumentversionen schützen vor konkurrierenden Änderungen. Die führenden Verträge bleiben dort; die Verwaltung pflegt keine zweite Backendkopie.

Die lokal aktualisierte Verwaltung verwendet Protokollversion 3 und erwartet 27 sichtbare Fachrechte. Bisherige Homepagefreigaben werden bei alten Datensätzen auf alle sechs Seiten übertragen; einzeln gesetzte Werte haben Vorrang. Ältere Programme erhalten ihren bisherigen Katalog. Sobald ein Konto feinere, darin nicht darstellbare Rechte besitzt, weist das Backend die alte Kontenliste beziehungsweise widersprüchliche Speicherungen ab und verlangt eine aktualisierte Verwaltung. So werden neue Freigaben nicht überschrieben oder irreführend als entzogen dargestellt. Die Freigaben sind unabhängig; es gibt keine automatische Ableitung aus `djBroadcast`, früheren Rollen oder `musicUse` und keine ungefragte Vergabe neuer Rechte. Die oben beschriebene Altbestandsübernahme erhält ausschließlich die bisher tatsächlich wirksamen Webfreigaben.

Die lokal vorbereitete Profilzuordnung verwendet eine private Zuordnung zwischen Konto und Teamprofil sowie den bereits bestätigten Moderationsnick. Der neue Reiter in der Verwaltung lädt und speichert sie revisionsgeschützt; ein Profil kann nicht gleichzeitig zwei Konten zugeordnet werden. Die lokalen Prüfungen für eigene Profile und Sendungen berücksichtigen diese Zuordnung erneut während der Speicherung. Getrennte Entwurfsrechte erlauben es, Seiten, Profile und Sendungen einzureichen; die Freigabe erfordert das jeweilige direkte Verwaltungsrecht. Vor der Übernahme werden Berechtigungen und Revision erneut geprüft. Der Gesamtstand ist noch nicht bereitgestellt.

Die synthetischen Fach-/WPF-Prüfungen bestätigen den Client einschließlich Fehler-, Authentisierungs-, Revisions- und Sitzungspfaden. Zusätzliche Prüfungen gegen die echten lokalen Functions belegten einzeln gespeicherte Musikrechte, Empfang ohne Musik-Schreibfreigabe, Pause, Konflikte und Verlauf. Die produktive Einführung wurde koordiniert und schreibfrei auf unveränderte Rechteauswahl, Titelwiederholung und feste Inhaberbindung geprüft. Lokale Integrationsnachweise und persönliche Daten werden nicht veröffentlicht.

Der gemeinsame Redaktions-/Firebase-/Studio-Test verwendete ausschließlich synthetische Musik: Eine zuvor taglose Empfängerkopie übernahm eine Ramp und deren manuelle Korrektur ohne erneute Audioübertragung. Das gebaute Studio prüfte beide Decks, Pause, Positionswechsel, Ordnerwächter und lokalen Ramp-Cache nach Neustart. Das belegt keine KI-Trefferquote oder neue Offline-Firebase-Anmeldung. Diese Gegenstellen bleiben eigenständig betreut.

## Veröffentlichung

Eine Version wird ausschließlich auf ausdrücklichen Nutzerauftrag über den annotierten Tag `verwaltung/v<Version>` am geprüften Commit veröffentlicht, für Version 1.1 also `verwaltung/v1.1`. Der GitHub-Installer entsteht erst nach den vollständigen Prüfungen des Tag-Laufs. Veröffentlichter Download und persönliche Releases-Datei werden per SHA-256 abgeglichen. Die bestehende persönliche Installation bleibt bei dieser Veröffentlichung erhalten. Es gibt dabei keinen Backenddeploy und keine zusätzliche Konten- oder Rechteänderung.
