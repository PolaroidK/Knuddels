# Gemeinsames Firebase für MischWerk

## Gemeinsamer Weihnachtsmodus für Website und Android

Im lokal vorbereiteten Rechtekatalog ist die gemeinsame Gestaltung unabhängig
über `designManage` freigebbar. Bestehende Homepage- oder Sendeplanfreigaben
werden bei Altbeständen berücksichtigt. Zusätzlich sind Freigaben für
Seitentexte, Teamprofile und Sendeplan sowie geschützte Entwürfe vorbereitet.
Dieser Stand ist noch nicht produktiv bereitgestellt; die folgenden Angaben
beschreiben den bisherigen produktiven Vertrag.

Der Reiter „Designs“ in der Web-Hauptnavigation ist nach der Anmeldung mit Homepage- oder Sendeplanrecht sichtbar. Dort steuert der Schalter „Weihnachtsmodus“ Homepage und Android-App gemeinsam. Das öffentliche Dokument `appearanceSettings/current` enthält `appearance` mit `standard` oder `christmas`. Es darf ohne Anmeldung einzeln gelesen werden. Clients dürfen es nicht direkt schreiben. Fehlende oder unbekannte Werte ergeben die Standardoptik.

Die Callable `setSeasonalAppearance` in der `default`-Codebase prüft App Check, eine bestätigte E-Mail und transaktional die vorhandene Freigabe `homepageEdit` oder `scheduleEdit`. Das bestehende Konto von Yves ist aktiv und hat zum Zeitpunkt der Prüfung die Sendeplan-Freigabe. Knuddels verwaltet seine Gestaltung separat.

Am 26. November 2026 wurden die Callable `setSeasonalAppearance` in `europe-west3`, die Firestore-Regel aus Ruleset `a26c05e9-918e-41f9-88ec-e53882e97f33` und die Hosting-Version `1e64a31a35b58cb6` bereitgestellt. Live wurden Function-Status, aktive Regelquelle, Hosting-Dateien und Startseite geprüft. Das Einstellungsdokument fehlte beim Leseabgleich, damit war die Standardoptik aktiv. Das produktive Umschalten wurde nicht ausgeführt.

Web und Android wurden gemeinsam mit lokalen Emulatoren geprüft, einschließlich Offline-Kaltstart, Listener-Neuanmeldung, laufender Wiedergabe und Sleeptimer. Der veröffentlichte Android-Vorabstand `v1.0` enthält diese Anbindung noch nicht. Die Regelkopien der anderen Repositories wurden bei dieser Änderung nicht angepasst und müssen vor deren nächster eigener Regelprüfung mit dem führenden Stand abgeglichen werden.

Aktueller Bereitstellungsnachweis vom 17. November 2026: **32 Functions** in `europe-west3`, einschließlich `studioBroadcastAction`. Die zwölf abgestimmten V2-Handler sind anhand ihrer tatsächlich bereitgestellten Quellarchive bytegleich geprüft; Firestore-Regeln stimmen mit den führenden Quellen, beide neuen Indizes sind READY, vier zusätzliche technische TTLs ACTIVE und die regulären Hosting-Leser bereitgestellt. Führender Fachvertrag: [STUDIO_BROADCAST_CONTRACT.md](STUDIO_BROADCAST_CONTRACT.md); privater Ablauf: [STUDIO_OPERATOR_RUNBOOK.md](STUDIO_OPERATOR_RUNBOOK.md). Das zweite gezielte Folgepaket mit drei Wunschaktionen, kleinem QueueToken-Abgleich, rückwärtskompatibel ignorierten nativen Tickerfeldern und aktualisierten Weblesern ist ebenfalls bereitgestellt und anhand der Cloudquellen geprüft; Hostingfreigabe um 22:24:56 Uhr MEZ.

Der anschließend gesondert und ausdrücklich freigegebene produktive Originalimport und Daten-Cutover ist um **22:54:34 Uhr MEZ** abgeschlossen: `authority=studio`, `frozen=false`, geprüfter Migrationslauf aktiv. Erhalten sind zehn terminale Einträge (fünf `done`, fünf `discarded`), alle 16 Originalbelege einschließlich zehn Replay-Endbelegen und zehn Aliasse; null aktive Wünsche. Die fünf alten Cloudprojektionen sind vollständig nach Kennungen und Endzuständen abgedeckt. Beide vorhandenen Firebase-UID-Eigentümerbindungen sind erhalten. Vor der Installation wurden die alten Projektionen samt zugehörigen Owner-/Hörerbelegen privat gesichert; der empfangene Originalimport ist separat geschützt abgelegt. Native Originale wurden nicht bereinigt. Eine Sendung wurde nicht gestartet, die Wunschbox bleibt geschlossen. Der danach ausdrücklich beauftragte GitHub-Abschluss verwendet Version 1.0 / Build 1, den einzigen Rootcommit `Starter Commit 1.0` mit `v1.0`, reguläre CI und aktuelle signierte App-/Watch-Pakete. Persönliche Geräteinstallation und neue Produktivaktionen gehören nicht dazu. Die folgenden Bestandszahlen sind historische Zeitpunktnachweise.

Stand: 16. November 2026. **31 Functions sind im gemeinsamen Zielprojekt aktiv, alle in `europe-west3`.** Musik-Writer, acht zuweisbare Fachrechte und restriktive Musikregeln sind bereitgestellt und samt beiden persönlichen Windows-Aktualisierungen abgenommen. Der anschließende getrennte serverseitige AcoustID-Lookup ist als einzige weitere Function aktiviert und mit zwei isolierten Clientprofilen sowie einem echten produktiven C#-Aufruf geprüft. Die passende normale Proxy-Folgeausgabe der Redaktion ist persönlich installiert; Anmeldung, Einstellungen und Musikdateien sind erhalten. Die Cloudabgleiche bestätigen unveränderte Kontenzuordnungen, 1.059 Katalogdokumente, 1.055 Musikobjekte, Hosting, Regeln und unbeteiligte Functions. Backend, Regeln und Bereitstellung betreut der ausdrücklich benannte Firebase-Chat; Verwaltung, Musikredaktion und Studio betreuen ihre jeweiligen Clients. Führende aktuelle Verträge im Radio-Repository: `project/docs/MUSIC_PERMISSIONS.md` und `project/docs/ACOUSTID_ACCESS.md`.

Historischer Auslieferungsstand vom 13. November 2026: Die zentrale Berechtigungsverwaltung war einschließlich ihrer bestehenden Zuordnungen, privater Kontonamen und geschützter Regeln bereitgestellt. Die Homepage und beide persönlichen Windows-Installationen waren aktualisiert. Alle sechs Wunschaktionen sind laut Nutzer live abgenommen; für Annahme und Abschluss liegen zusätzlich eigene Cloud- und Studio-Belege vor. Der Starterstand 1.0 bündelte zentrale Rechteverwaltung, Musikabgleich, Encoder-Bereinigung und wiederverwendbare Hörerkennungen. Die aktuelle Musikrechte-/Ramp-Folgearbeit enthält keinen erneuten GitHub-Auftrag; lokale Folgeänderungen sind vom veröffentlichten Starter und dessen Downloads zu unterscheiden.

## Projekt und beteiligte Repositories

| Einstellung | Gemeinsamer Wert |
| --- | --- |
| Firebase-/Google-Cloud-Projekt-ID | `radio-mischwerk` |
| Projektnummer | `164723186428` |
| Firestore-Datenbank | `(default)` |
| Storage-Bucket | `radio-mischwerk.firebasestorage.app` |
| Functions-Region | `europe-west3` |
| Firebase-Konsole | [radio-mischwerk](https://console.firebase.google.com/project/radio-mischwerk/overview) |
| Homepage | [radio-mischwerk.web.app](https://radio-mischwerk.web.app/) |

Die drei eigenständigen Repositories `Windows-MischWerk-Musikredaktion`, `Windows-MischWerk-Live-Studio` und `Android-Radio-MischWerk` verwenden dieses Projekt. Android und Homepage gehören zum dritten Repository. Die bestehende Knuddels-Anbindung verwendet weiterhin ihren vorhandenen signierten Statuskanal. Die GitHub-Repositories werden nicht zusammengelegt.

Die führende gemeinsame Functions-Bereitstellung liegt im Android-/Radio-Repository unter `project/firebase/`. Dort sind vier Codebases registriert: `default` aus `functions/`, `station-read` aus `functions-read/`, `knuddels-relay` aus `functions-publish/` und `desktop-admin` aus `functions-desktop/`. Die überholte Functions-Kopie im Studio wurde einschließlich eigener npm-Abhängigkeiten entfernt. Das Studio enthält seine Firebase-Clients und Regelquellen für lokale Prüfungen; Backend-Bereitstellungen erfolgen ausschließlich aus dem Radio-Repository. Der projektübergreifende Wunsch-Empfänger gehört nicht zum Zielbestand.

## Vorhandene Funktionen und ihre Nutzung

| Funktion | Art / Codebase | Nutzung |
| --- | --- | --- |
| `submitWish` | Callable / `default` | Android und Web reichen Wünsche ein. Speichert eigenen Status, Zustellung und ausstehende Studio-Projektion atomar; erhält bekannte Herkunft und optionalen Namen. |
| `getScheduleEditorAccess` | Callable / `default` | Android-/Web-Sendeplanredaktion prüft bestehende Berechtigung. |
| `getModeratorEditorAccess` | Callable / `default` | Web prüft die getrennte Moderatoren-/Teamverwaltung. |
| `submitScheduleChange` | Callable / `default` | Android und Web speichern berechtigte Sendeplanänderungen. |
| `getScheduleChangeStatus` | Callable / `default` | Android und Web klären den gespeicherten Status derselben Änderung. |
| `submitModeratorChange` | Callable / `default` | Web-Admin verwaltet Team-/Moderatorenprofile; vorhandene Knuddels-Aufträge für Nickänderungen bleiben erhalten. |
| `getModeratorChangeStatus` | Callable / `default` | Web prüft das Ergebnis einer Moderatorenänderung. |
| `savePageContent` | Callable / `default` | Web-Redaktion speichert berechtigte Homepage-Inhalte mit Revisionen. |
| `getRecentSongRatings` | Callable / `default` | Android und Web lesen die aktuellen Hörercharts. |
| `getSongRatingSettings` | Callable / `default` | Android und Web lesen die Sichtbarkeit der Hörercharts. |
| `setSongRatingVisibility` | Callable / `default` | Berechtigte Web-Verwaltung ändert deren Sichtbarkeit. |
| `submitSongRating` | Callable / `default` | Android und Web geben berechtigte Stimmen ab. |
| `getSongRatingMonths` | Callable / `default` | Web liest vorhandene abgeschlossene Chartmonate. |
| `getMonthlySongRatings` | Callable / `default` | Web liest die zugehörigen Monatsauswertungen. |
| `closeSongRatingMonths` | Scheduler / `default` | Serverseitiger Monatsabschluss, jeweils am Monatsersten um 00:00 Uhr in `Europe/Berlin`; kein Clientaufruf. |
| `cleanUnusedListenerAccounts` | Privater Scheduler / `default` | Täglich um 03:20 Uhr in `Europe/Berlin`: datenlose, seit 30 Tagen ungenutzte Gastkonten bereinigen. Profile, E-Mail-Konten, Rechte, Wunschbelege und Bewertungsquittungen schützen die Zuordnung. |
| `getPublicPageContent` | Callable / `station-read` | Android und Web lesen öffentliche Seiteninhalte. |
| `getPublicStationState` | HTTP / `station-read` | Öffentlicher Status-/Titelfallback für Android und Web; Hosting-Pfad `/api/station-state`. |
| `getPublicScheduleHttp` | HTTP / `station-read` | Öffentlicher Sendeplan als JSON; Hosting-Pfad `/api/public-schedule`. |
| `getPublicSchedule` | Callable / `station-read` | Android und Web lesen den öffentlichen Sendeplan. |
| `getPublicTeam` | Callable / `station-read` | Android und Web lesen das öffentliche Team. |
| `getWishboxStatus` | Callable / `station-read` | Android und Web prüfen den frischen Öffnungsstatus der Wunschbox. |
| `getWishStatus` | Callable / `station-read` | Android liest ausschließlich den eigenen Wunschstatus; Web beobachtet seine geschützten Statusdokumente direkt. |
| `publishKnuddelsState` | Signierter HTTP-POST / `knuddels-relay` | Bestehender Knuddels-Statuskanal über `/api/publishKnuddelsState`: Senderstatus, Quittungen und auszuliefernde Aufträge. Build 392 überträgt native Wünsche, Herkunft, Namen und bestätigte Regieergebnisse über den bestehenden Vertrag. |
| `studioWishAction` | Authentifizierter HTTP-POST / `knuddels-relay` | Sechs bestätigte Wunschaktionen, eigene Auftragsbelege und geschützte dauerhafte DJ-Nick-Zuordnung. |
| `forwardLiveStudioWishes` | Firestore-Trigger / `knuddels-relay` | Verarbeitet `liveStudioWishOutbox/{eventId}` direkt im selben Projekt. Pflegt Studio-Reihenfolge, Status, Herkunft und Namen; keine Weitergabe an ein zweites Firebase-Projekt. |
| `createMusikredaktionAccount` | Authentifizierter HTTP-POST / `desktop-admin` | Nur die feste Kontoinhaberschaft darf E-Mail-Konten anlegen. Neue Konten erhalten keine ungefragten Arbeitsrechte und erscheinen sofort zur Zuordnung. Dies ist kein Callable. |
| `manageAccountPermissions` | Authentifizierter HTTP-POST / `desktop-admin` | Eigene Freigaben lesen; ausschließlich die feste Kontoinhaberschaft darf alle E-Mail-Konten, private Namen und Verlauf lesen sowie einzelne Freigaben und private Namen speichern. |
| `syncSharedMusic` | Authentifizierter HTTP-POST / `desktop-admin` | Bereitgestellter transaktionaler Writer für neue Titel, getrennte Musikdaten-/Audioänderungen, kleine Tag-/Ramp-Patches auch bei großen Covern und die ausschließlich dem Inhaber erlaubten Löschvermerke. Kein Callable und keine zweite Bibliothek. |
| `lookupMusicFingerprint` | Authentifizierter HTTP-POST / `desktop-admin` | Gemeinsamer serverseitiger AcoustID-Anwendungszugang für aktive Arbeitskonten, unabhängig von den drei gemeinsamen Schreibrechten. Lokaler Chromaprint plus Dauer, begrenzte tatsächliche Kandidaten zurück; keine Schlüsselweitergabe, Audiodateien oder Submits. |
| `listDjAccounts` | Authentifizierter HTTP-POST / `desktop-admin` | Live Studio lädt die berechtigt sichtbaren DJ-Konten für seine Übergabe. Dies ist kein Callable. |

## Hörerkennungen und Aufbewahrung

Web und Android erzeugen beim Start, Radiohören und öffentlichen Lesen keine Gastkennung mehr. Erst eigene Wünsche und Bewertungen benötigen die gespeicherte Firebase-Sitzung. Browser-Neuladen und Android-Prozessneustarts verwenden sie wieder; gleichzeitige Web-Anmeldungen sind gebündelt. App Check und die Eigentumsprüfung privater Daten bleiben erhalten. Eine unbrauchbar gewordene Gastanmeldung kann vor einer neuen Aktion ersetzt werden, E-Mail-Konten bleiben geschützt.

Die Bestandsprüfung im Ziel fand 125 Auth-Konten (zwei mit E-Mail, 123 Gäste), aber nur zwei Konto-Profile und zwei zusätzliche Wunschstatus-Bereiche unter `users`. Es gab dort keine verdoppelten alten E-Mail-Profile. 97 seit mindestens 24 Stunden ungenutzte, nachweislich leere Altkonten wurden gezielt entfernt. Danach blieben zwei unveränderte E-Mail-Konten und 26 noch benötigte beziehungsweise neuer genutzte Gastkennungen. Stimmen und Quittungen blieben unverändert.

Die private tägliche Wartung verwendet anschließend 30 Tage ohne Anmeldung oder Token-Erneuerung. Profile, unbekannte Nutzer-Unterordner, Rechte, Wunschbesitz und gespeicherte Bewertungsquittungen schützen vor Kontolöschung. Abgeschlossene abgelaufene Wunschstatus-/Besitzerzuordnungen werden vor einem Eingriff gemeinsam geprüft; bestehende TTL-Regeln bleiben aktiv. Die dafür benötigte aufsteigende Ablaufindexierung steht in der führenden `firestore.indexes.json`. Vollständiger Fachvertrag im Radio-Repository: `project/docs/LISTENER_IDENTITIES.md`.

Firebase und Homepage sind aktualisiert und ohne neue Auth-Kennung produktiv lesend geprüft. Die Android-Korrektur hat drei getrennte native Prozessläufe bestanden, einschließlich Wiederherstellung und ersetzbarer entfernter Gastsitzung. Die neue persönliche Debug-APK mit echten Firebase-Diensten ist ohne Deinstallation installiert und gestartet. Ihre installierten Bytes sind geprüft; der Kontenbestand blieb auch auf dem echten Android-Gerät bei 28. Die tägliche private Bereinigung ist mit HTTP 200 produktiv abgenommen. Die Windows-Programme benötigen für diese Höreränderung kein erneutes Installationspaket. Diese Änderungen gehören zur erneut beauftragten Starter-/v1.0-Auslieferung aller drei Repositories.

## Direkte Firebase-Datenwege und Rechte

Die Anmeldung erfolgt über Firebase Authentication. Die bisherigen Desktop-Konten wurden anhand eindeutiger E-Mail den bereits vorhandenen Radio-Konten zugeordnet. Deren Ziel-UIDs und Anmeldedaten bleiben bestehen. Eine einmalige neue Anmeldung der Desktop-Programme ist nach dem Projektwechsel erforderlich. Alte Projekttokens werden nicht im Ziel verwendet.

Die Musikredaktion liest und schreibt den geschützten gemeinsamen Katalog `musikredaktion_catalog`, die zugehörigen Metadaten und die Musikobjekte unter `musikredaktion_downloads/`. Weitere Musik-Anwendungsdaten behalten ihre bisherigen geschützten Pfade. Alex behält den Bibliotheksvorrang: maßgebliche Tags, gemeinsame Prüfbestätigung und gemeinsame Entfernungen. Metadatenänderungen werden separat übertragen; ein vollständiger Audioersatz ist für tatsächlich geänderte Audiodaten vorgesehen. Titelkennungen und Cloud-Objektzuordnung bleiben erhalten.

Live Studio verwendet geschützte private Profile und DJ-Zugänge unter `users/{uid}/profiles/`, den Übergabestand in `djHandovers` sowie die Wunschprojektion `liveStudioWishes` mit dem Änderungssignal `liveStudioWishSync/current`. Diese Zugriffe benötigen keine neue Function pro Profil oder Titel. Seine Audiobibliothek bleibt der ausgewählte lokale Musik-/Jingle-Bestand.

Öffentliche Radio-Projektionen, private Benutzerstatus und redaktionelle Rechte bleiben getrennt. Eine gewöhnliche Radio-Anmeldung vergibt keine Desktop-Verwaltungsrolle. Die ursprüngliche Überführung übernahm die Desktop-Rollen ergänzend. Der spätere ausdrückliche Auftrag ersetzt feste Backendliste und maßgebliche Profilrollen durch die unten beschriebene zentrale Zuordnung; die bisherigen Freigaben bleiben erhalten.

Die einzige Quelle der Firestore- und Storage-Regeln ist `project/firebase/firestore.rules` und `project/firebase/storage.rules` in diesem Bereich; Live Studio und Musikredaktion prüfen gegen genau diese Dateien und halten keine eigenen Kopien. Die gemeinsamen produktiven Regeln enthalten sowohl die bisherigen Radio-Pfade als auch die gezielten Desktop-Pfade. Bereitstellungen immer gezielt ausführen; Regeln, Hosting und fremde Functions nicht beiläufig ersetzen. Geheimnisse, private Schlüssel, Sitzungstokens und Kontopasswörter gehören nicht in diese Übersicht.

## Bereitgestellte Erweiterung: dauerhafter DJ-Nick und Wunschregie

`studioWishAction` ist bereitgestellt und ergänzt in der bestehenden Codebase `knuddels-relay` die Operationen `status`, `submit` und `setDjKnuddelsLink`. Die zusätzliche Nick-Verwaltung nutzt dieselbe neue Function. Nach der anschließenden Berechtigungserweiterung beträgt der erneut abgefragte Produktivbestand 28 aktive Functions.

Die Musikredaktion speichert unter „Konten und DJ-Zugänge“ den tatsächlichen Knuddels-Nick dauerhaft beim DJ-Konto. Geschützte Zuordnung: `djKnuddelsLinks/{uid}`; eindeutiger privater Index: `djKnuddelsNickIndex/{sha256(normalizedNick)}`. Ausschließlich die feste Kontoinhaberschaft darf über die geprüfte Serveroperation zuordnen oder leeren; ein frei vergebbares Fachrecht erlaubt dies nicht. Das Ziel benötigt ein aktives Auth-Konto und einen vorhandenen DJ-Zugang. Direkte Client-Schreibzugriffe sind gesperrt; der lokale interne Kontoname bleibt unabhängig. Änderung der Zuordnung entzieht alte offene Freigaben und Aufträge.

Knuddels bestätigt im bestehenden signierten Kanal `{version:1,nick,sessionId}` aus seiner tatsächlichen Moderation; keine UID-Tabelle und kein neues Secret. Firebase prüft Zuordnungsrevision und Sitzung. Sechs Aktionen ohne Sortierung: accept, prepare, defer, playing, done und discard. Native Reihenfolge und Bedienung bleiben erhalten; lokale Aufnahmen werden erst nach dauerhafter Bestätigung am Ende der Studio-Musikwarteschlange ergänzt.

Der vorhandene native 20-Sekunden-Timer und eine tatsächliche HTTP-Anfrage gleichzeitig bleiben erhalten. Kein rekursiver Folge-POST aus der HTTP-Antwort. Mengenlimits und eigener Antwortschutz von 32768 UTF-16-Zeichen und UTF-8-Bytes bleiben eingehalten; dies ist keine behauptete offizielle Plattformquote. Der Nutzer bestätigt den produktiven Build 0.1.392 / Build 392; der bisherige Empfangsnachweis mit Build 391 bleibt historisch.

Historische Vollprüfung: 114 Relayfälle, 134 Auth-/Firestore-Regeltests und 374 Musikredaktionsprüfungen erfolgreich. Nach Entfernung der sechs ausschließlich zum stillgelegten Encoder gehörenden Tests bestehen alle 108 verbleibenden Relayfälle sowie 24 Lese-Backendtests, 12 Desktop-/Mobilbrowserfälle zur Titelanzeige und die gezielten Android-Fallbacktests. Der gemeinsame isolierte Vertragstest verbindet echte native Appmodule und echte Firebase-Handler mit synthetischen Plattform-/Datenadaptern und bestätigt alle sechs Aktionen einschließlich Signatur, Quittung und aktueller Projektion. Firebase-Bereitstellung, geschützte Regeln und Windows-Installation sind abgeschlossen; die siebentägige Auftrags-TTL ist aktiviert. Alle sechs Aktionen sind vom Nutzer als live abgenommen bestätigt; eigene Einzelbelege liegen für Annahme und Abschluss vor. Ausführlicher Vertrag im Radio-Repository: `project/docs/STUDIO_WISH_CONTROL.md`.

## Wunschwege und verbleibende Abhängigkeiten

Web und Android reichen über `submitWish` ein. Das Studio sieht die ausstehende Annahme direkt im gemeinsamen Projekt; die maßgebliche Knuddels-Queue bestätigt danach tatsächliche Reihenfolge und Status. `origin` und optionaler Anzeigename bleiben Anzeigedaten und vergeben keine Identität oder Rechte.

Native Knuddels-Wünsche kommen seit Build 391 über `studioWishUpdates` an. Der Nutzer bestätigt den produktiven Regie-Build 0.1.392 / Build 392 und die Live-Abnahme aller sechs Aktionen. Herkunft, Absendername und aktuelle Projektion bleiben erhalten. `wishMetadataVersion: 1` ermöglicht im bestehenden Rückkanal Herkunftsangaben für Web und Android; ohne dieses Feld bleibt der alte Drei-Felder-Vertrag erhalten. Die ursprünglichen Build-391-Prüfungen sind historische Nachweise.

Alle Programme nutzen ausschließlich `radio-mischwerk`. Der ungenutzte Encoder-Schreibweg `publishCurrentTrack` ist entfernt.

Diese Übersicht liegt bewusst in allen drei Repositories. Die drei Fassungen beschreiben denselben gemeinsamen Stand; maßgeblich sind die tatsächliche Bereitstellung und die zugehörigen geprüften Quellen.

## Ergebnis der ersten Funktionsbereinigung

Die nicht mehr verwendeten Variablen `LIVE_STUDIO_WISHES_ENDPOINT` und `LIVE_STUDIO_WISHES_AUDIENCE` sind aus den Konfigurationen von `publishCurrentTrack`, `forwardLiveStudioWishes` und `publishKnuddelsState` entfernt. Der tatsächliche Archivinhalt wurde unabhängig per SHA-256 verglichen; Google erzeugt bei Konfigurationsupdates neue Archivgenerationen. Anwendungscode, URLs, Secretversionen, Laufzeitidentitäten und der fachliche Eventarc-Vertrag bleiben erhalten. Insbesondere bleibt die wiederholende Outbox-Verarbeitung notwendig. Beim ersten Bereinigungsschritt wurde die Wunschregie noch nicht ausgerollt; die spätere beauftragte Bereitstellung ist oben getrennt dokumentiert.

Knuddels bezieht aktuelle Titel unmittelbar vom SPCast-Anschluss `currentsong?sid=1`. Die Homepage verwendet `statistics?json=1`; Android hat neben seiner optionalen Firebase-Titelprojektion bereits einen geprüften Ersatzweg über aktuelle Streamdaten. Das sind getrennte Wege. Die Jingle-Namen werden bereits im Studio vor Übermittlung an den Radioserver verborgen; diese Funktion hängt nicht von `publishCurrentTrack` ab. Die anschließend installierte Studio-Korrektur ergänzt für Jingles den sendenden DJ als Interpreten und „Live bei Radio MischWerk“ als neutralen Titel. Die neue persönliche Installation enthält diese Korrektur.

Die identischen Firestore- und Storage-Regelquellen bleiben in allen drei Repositories für ihre getrennten lokalen Prüfungen erhalten. Ihre produktive Bereitstellungsquelle bleibt das Radio-Repository. Rollen, Callables, bestehende Knuddels-Adressen und Secrets wurden durch die Bereinigung nicht neu entworfen.

## Stilllegung des ungenutzten Encoder-Schreibwegs

`publishCurrentTrack` wurde am 13. November 2026 auf ausdrücklichen Nutzerauftrag gezielt gelöscht. Function und Cloud-Run-Dienst melden danach 404; die Dienst-IAM enthält keine Aufruferbindung mehr. Die anderen 27 Functions sind anhand ihrer Aktualisierungszeiten unverändert aktiv. Die führende Quelle exportiert den Endpunkt nicht mehr; bei einer späteren Bereitstellung wird er dadurch nicht erneut angelegt. Seine überholten Tests wurden in den lokalen Papierkorb verschoben.

Öffentliche Statusfelder und der optionale geschützte Schreibbereich der bestehenden Firestore-Regeln werden für installierte Clients nicht beiläufig verändert. Android liest bei fehlender Titelprojektion die Streamstatistik; die Homepage und Knuddels beziehen aktuelle Titel ebenfalls vom Sendeserver. Die Jingle-Anonymisierung und der DJ-Name werden weiterhin vom Live Studio vor der Metadatenübermittlung erzeugt. Erreichbarkeit der drei öffentlichen Lesewege vor und nach der Löschung geprüft; keine Sendung beendet, kein Secret geändert und keine Musikdatei angefasst.

In allen 27 Ziel-Functions wurden bei der damaligen lesenden Prüfung keine frühere Laufzeitidentität, Secret-Projektbindung oder Dienst-IAM-Aufruferbindung und auf Zielprojektebene keine frühere IAM-Bindung gefunden.

## Zentrale Berechtigungen mit einzelnen Fachrechten

Die Musikredaktion verwaltet unter **Einstellungen → Berechtigungen** alle Firebase-Konten mit E-Mail-Adresse, einschließlich noch unzugeordneter und gesperrter Konten. Die eigene Kontoinhaberschaft wird dort nicht als auswählbare Berechtigung dargestellt und kann weder übertragen noch pausiert werden. Namen bleiben bearbeitbar. Gewöhnliche Hörer benötigen keine Arbeitsfreigabe.

| Deutsches Kästchen | Technischer Schlüssel | Gibt ausschließlich frei |
| --- | --- | --- |
| Sendeplan verwalten | `scheduleEdit` | Sendungen und ihre Änderungsbelege. |
| Homepage pflegen | `homepageEdit` | Seitentexte und Inhalte; keine Teamprofile oder Chartverwaltung. |
| Teamprofile pflegen | `teamProfilesEdit` | Öffentliche Teamangaben und Fotos; keine Aufnahme oder Entfernung von Moderatoren. |
| Hörercharts verwalten | `chartsManage` | Auswertungen sowie Ein- und Ausblenden der Hörercharts. |
| Musikbestand nutzen | `musicUse` | Gemeinsame Musik synchronisieren, bereitstellen und herunterladen; keine fremden Zugänge oder verbindlichen Bibliotheksvorgaben. |
| Live Studio nutzen | `djBroadcast` | Sendung und persönliche Übergabe mit eingerichtetem DJ-Zugang; Wunschaktionen brauchen zusätzlich die bestätigte aktuelle Knuddels-Moderation. |

Keine Sammelrollen und keine automatischen Abhängigkeiten zwischen diesen sechs Kästchen. **Arbeitszugang aktiv** pausiert ausschließlich die zugeordneten Arbeitsfreigaben und erhält deren Auswahl. Die gewöhnliche Höreranmeldung bleibt bestehen. Ausschließlich die feste Kontoinhaberschaft vergibt Rechte, legt Konten an, verwaltet fremde Sendezugänge und Knuddels-Zuordnungen sowie die native Moderatorenaufnahme. Die Bibliotheksleitung bleibt unveränderlich derselben Kontoinhaberschaft vorbehalten; ihre Befugnisse sind kein vergebbares Kästchen.

`accountPermissions/{uid}` ist für Functions, Firestore und Storage maßgeblich. `version`, positive `revision` und `enabled` werden geprüft. Ein altes Musikrollenfeld allein gewährt keine Rechte. Die sechs gespeicherten Flags können weder Verwaltungsbefugnisse noch Bibliotheksleitung erzeugen. `ownerProtected` ist ein ausschließlich serverseitig angelegtes, geschütztes Merkmal. Die unveränderliche Verwaltungsbindung liegt in `permissionManagement/config`; keine App-Operation überträgt sie. Bisherige Musikprofile bleiben nur als kompatible Anzeige für installierte Clients erhalten. Vorhandene UID, Passwörter, Musik, Zugänge und Knuddels-Secrets bleiben bestehen.

Private interne Kontonamen liegen getrennt unter `permissionManagement/private/accountNames/{uid}`. Nur das Verwaltungskonto kann sie über den geschützten HTTP-Endpunkt lesen und ändern, auch von einem anderen PC. Sie werden weder Auth-Anzeigenamen noch öffentlichen Teamprofilen oder normalen Rechteantworten hinzugefügt. Die frühere lokale Namensdatei wird ausschließlich beim zugehörigen Verwaltungskonto übernommen; eine bewusst geleerte Beschriftung wird nicht aus alten lokalen Daten wiederhergestellt.

Speichern prüft Rechte- und Namensrevision atomar; konkurrierende Änderungen werden nicht überschrieben. Die Verwaltung zeigt die letzten Änderungen. Neue Freigaben werden serverseitig bei jedem geschützten Vorgang gelesen; die Homepage aktualisiert ihre Oberfläche zusätzlich über das eigene Rechtesignal. Gespeicherte externe Sendeserver-Passwörter werden durch einen Firebase-Rechteentzug nicht beim Sendeserver geändert.

Die führende Rechteprüfung liegt in `functions/permissions.js`; `node project/tools/prepare-permissions.cjs` erzeugt die identischen lokalen Auslieferungskopien der beiden weiteren Codebases. Der gemeinsame Helfer `functions/command-status.js` vereinheitlicht interne Ergebnis- und Quittungsauswertung. Knuddels-Endpunkte, Signaturen, bestehende Timer und API-Grenzen bleiben erhalten.


## Abschlussprüfung der zentralen Verwaltung

Die Migration hat genau zwei bisherige E-Mail-Konten und beide privaten Kontonamen unter Erhalt ihrer vorhandenen Freigaben übernommen. Alle weiteren Konten erhalten keine ungefragten Arbeitsrechte. Die 28 aktiven Functions, bereitgestellte Homepage und die Regelquellen wurden nach der Veröffentlichung erneut abgeglichen. Der geschützte Produktionscheck mit bestehender persönlicher Sitzung bestand 18 positive und negative Zugriffsprüfungen; sein einziges kurzlebiges anonymes Testkonto wurde anschließend wieder entfernt. Persönliche Musikdateien wurden dabei nicht verändert.

389 Programmprüfungen der Musikredaktion, 36 Studio-Prüfsuiten, 216 Backendprüfungen, 136 Radio-Regelprüfungen, 38 simulierte Cloud-Regelprüfungen, 20 Metadaten-Regelprüfungen und 33 gezielte Browserprüfungen waren erfolgreich. Zusätzlich bestanden echte SDK-/Browserprüfungen gegen die isolierten Firebase-Emulatoren einschließlich Neustart und Sichtbarkeitswechsel. Die 21 bewusst übersprungenen Browserfälle betreffen die bestehende Beschränkung redaktioneller Schreibbedienung auf PC-Browser. Die persönlichen Installationen stimmen in 567 beziehungsweise 37 auszuliefernden Dateien mit den geprüften Paketen überein. Die installierte Musikredaktion zeigt die zentralen Rechte und meldet den unveränderten Bestand von 1.050 Titeln ohne erneuten Audio-Upload oder -Download.


## Bereinigungsstand und verbleibende Aufgaben

Diese Repository-Dokumentation ersetzt die frühere persönliche Erinnerungsdatei `MischWerk-Firebase-Funktionsbereinigung.json`. Die Programme und Firebase lesen diese Desktop-Datei nicht. Sie kann entfernt werden; für Einrichtung, Betrieb und weitere Pflege wird sie nicht benötigt. Maßgeblich sind die hier beschriebenen Quellen und Verträge.

Die drei alten Desktop-Functions, der nicht mehr genutzte Encoder-Schreibweg und die überholte Studio-Backendkopie sind entfernt. Die gemeinsame interne Status-/Quittungsauswertung und die zentrale Rechteprüfung sind umgesetzt. Alle sechs Wunschaktionen sind vom Nutzer ausdrücklich als live abgenommen bestätigt. Bibliotheksleitung, exklusive Rechteverwaltung und private Kontonamen sind in den vorstehenden Abschnitten festgehalten.

Folgende ähnlich benannten Schnittstellen bleiben fachlich sinnvoll getrennt:

| Bestehende Schnittstellen | Grund für den Erhalt |
| --- | --- |
| `getPublicSchedule` und `getPublicScheduleHttp` | Geschützter Callable mit App Check beziehungsweise bestehender öffentlicher HTTP-/Hosting-Vertrag. |
| `getWishboxStatus` und `getPublicStationState` | Wunschbox-Freigabe beziehungsweise öffentlicher Sender-/Titelfallback; unterschiedliche Antwortverträge. |
| `getWishStatus` und privater Listener auf `users/{uid}/wishStatuses` | Android-Callable beziehungsweise geschützter Web-Listener auf dasselbe Statusschema; keine zweite Wunschqueue. |
| `getScheduleChangeStatus` und `getModeratorChangeStatus` | Unterschiedliche Fachvorgänge und Zugriffsprüfungen; gemeinsame Ergebnisbildung in `functions/command-status.js`. |
| Aktuelle Hörercharts, Monatsauswertung, Monatsliste und Monatsabschluss | Unterschiedliche Aufgaben; gleiche Modellregeln innerhalb derselben Bewertungslogik. |
| Cloud-Functions-, Cloud-Run- und Hosting-Adresse einer Function | Mehrere Zugangsadressen derselben bereitgestellten Funktion, keine zusätzlichen Fachfunktionen. |

Verbleibend oder gesondert zu behandeln:

- **GitHub:** Die erneute Starter-/v1.0-Auslieferung umfasst alle beschriebenen Folgeänderungen. Je Repository bleibt genau ein Starter ohne Vorgänger. Neue EXEs beziehungsweise signierte App-/Watch-APKs werden am selben Versions-Tag aus der erfolgreichen CI übernommen und mit dist/ sowie den persönlichen Releases-Ablagen abgeglichen. Öffentliche CI und die anschließende private Sichtbarkeit werden abschließend direkt bei GitHub geprüft.
- **Knuddels-Takt und Sendeplan-Vorladen:** Die gewünschte kürzere Antwortzeit und mindestens 21 Tage vorgeladener Sendeplan sind ein separater Folgeauftrag. Sie werden hier nicht als umgesetzt behauptet. Bestehende native Grenzen, ein Publisher-Timer, höchstens eine gleichzeitige Anfrage, Signaturvertrag und Secretwerte bleiben erhalten.
- **Musikabgleich abgeschlossen:** Die Musikredaktion verwendet eine direkte geschützte Firestore-Änderungsverbindung und gebündelte lokale Ereignisse statt Minutenscans. Nach 402 Programmprüfungen, 65 Sekunden nachgewiesener Ruhe und echten Stream-/Regelprüfungen ist die persönliche Installation aktualisiert; 589 Paketdateien wurden bytegleich verglichen. Der vorhandene Bestand bleibt bei 1.050 Titeln ohne neue Audioübertragung. Es gibt keine zusätzliche Function und keine Änderung des Knuddels-Vertrags. Ablauf und Wiederholungsprüfungen stehen im Musikredaktions-Repository unter `project/docs/GEMEINSAME-MUSIK.md` und `project/docs/ENTWICKLUNG.md`.

## Lokaler Musikrechtevertrag vom 15. November 2026

Dieser jüngere Nutzerentscheid ersetzt die vorstehenden historischen Beschreibungen pauschaler Musikrechte und exklusiver Metadatenhoheit. Jedes gültig eingerichtete aktive Arbeitskonto darf gemeinsame Musik empfangen und herunterladen. Drei neue unabhängige Freigaben werden ausschließlich in MischWerk Verwaltung vergeben: musicPublish (neue Titel), musicMetadataEdit (Titel, Tags und Ramp) sowie musicAudioEdit (bestehende Tonaufnahmen). Fehlende neue Flags bleiben aus; keine automatische Ableitung aus früherem musicUse, DJ-Freigaben oder Rollen. Die fünf übrigen Fachrechte bleiben erhalten. Nur die feste Inhaberbindung erlaubt gemeinsame Löschungen.

Der DJ arbeitet ohne zusätzliche Auswahl, Freigabedialoge oder Berechtigungsanzeigen lokal weiter. Das Backend entscheidet im Hintergrund, welche Änderungen automatisch gemeinsam übernommen werden. Private lokale Änderungen bleiben geschützt. Absichtlich fehlende gemeinsame Rechte sind kein lokaler Arbeitsfehler; echte technische Fehler oder Konflikte werden nicht als erfolgreiche Verteilung ausgegeben.

Der neue transaktionale Schreibendpunkt syncSharedMusic verwendet denselben Katalog und getrennte Inhaltsprüfungen einschließlich kleiner Tag-/Ramp-Patches. Er ist produktiv aktiv. Die restriktiven Regeln und die Verwaltungsantwort mit acht Fachrechten wurden nach gemeinsamer Prüfung und ausdrücklicher Bereitschaft des passenden Redaktionsclients umgestellt. Direkte Katalogwrites können die Inhaltsprüfung nicht umgehen. Die führende Beschreibung liegt im Radio-Repository unter project/docs/MUSIC_PERMISSIONS.md. Regelkopien bleiben identisch. Der erneute schreibfreie Cloudabgleich bestätigt zwei unveränderte Rechtezuordnungen, 1.059 Katalogdokumente, 1.055 Musikobjekte und unverändertes Hosting. Die bisherigen datierten Bereitstellungsnachweise bleiben historische Nachweise ihrer jeweiligen Stände. Der anschließend beauftragte serverseitige AcoustID-Lookup ist eine getrennte Folgearbeit und durch diese Musikrechte-Abnahme noch nicht als fertig bestätigt.

## Getrennte serverseitige AcoustID-Erweiterung vom 16. November 2026

Nach vollständigem Abschluss der Musikrechtephase wurde ausschließlich `lookupMusicFingerprint` ergänzt. Alle bisherigen 30 Functions und die Regeln blieben unverändert. Der gemeinsame Anwendungsschlüssel ist nach einer minimalen Anbieterprobe in Secret Manager geschützt hinterlegt; die Quelldatei blieb erhalten. Nur die serverseitige Laufzeit erhält den Wert. Der Client verwendet seine vorhandene Anmeldung, berechnet Chromaprint lokal und prüft die Antwortbindung sowie die unveränderte lokale Datei. Keine eigene Registrierung oder Schlüsselpflege je DJ und keine neuen Rechtekästchen. Die Grundfähigkeit eines gültigen aktiven Arbeitskontos genügt, auch ganz ohne gemeinsame Musik-Schreibrechte.

Eine zentrale transaktionale Lease begrenzt alle DJs zusammen auf einen laufenden Anbieteraufruf und mindestens 400 ms Pause nach dessen Abschluss. Anbieterabstand, Abbruch, zehn Sekunden Timeout und 1-MiB-Antwortgrenze sind geprüft. Der neue Dienst hat höchstens eine Instanz, Parallelität 1 und keine Mindestinstanz. Die bestehende Firebase-Abrechnung wurde nicht umgestellt; zusätzliche Aufrufe und Datenbankzugriffe bleiben nutzungsabhängig. Es wurde kein AcoustID-Abonnement eingerichtet. Einzelheiten und Grenzen stehen im Radio-Repository unter `project/docs/ACOUSTID_ACCESS.md`.

Die beiden C#-Testprofile bestätigen erlaubten Zugriff ohne Schreibflags sowie Ablehnung eines pausierten Kontos, Drosselung und Abbruch. Ein echter produktiver Adapteraufruf mit synthetischem lokalem Prüfton bestätigt Anmeldung, lokale Fingerprintbildung und Antwort-/Dateibindung ohne Audioübertragung oder Rohkey im Client. Null Treffer für den Prüfton sind kein Beleg einer verbesserten Aufnahmezuordnungsqualität. Der normale Proxy-Client ist getrennt vom bereits abgeschlossenen Rechteinstaller persönlich installiert und bytegleich geprüft; alle 1055 vorhandenen Musikdateien sind unverändert. Der anschließende echte Musikvergleich deckte zwei inzwischen produktiv korrigierte Backend-Formatfehler auf: die Formularcodierung der Metadatenauswahl und dezimale Aufnahmedauern. 74 Backendtests und eine positive Anbieterreferenz mit zwei nutzbaren Aufnahmen sichern die Korrektur ab. Der wiederholte Vergleich mit acht identischen nativen Fingerprints bestätigt im C#-Adapter jeweils genau dieselben Aufnahme-IDs wie im Picard-Direktadapter; alle sechs positiven Proben behalten Bruchsekunden. Quelldateien und Arbeitskopien blieben unverändert. Alle übrigen 30 Functions und Geschäftsdaten blieben beim gezielten Lookup-Update unverändert. Ramp-Produktfunktion und Recherchequalität behalten ihre eigenen Abnahmen.


## Offene Genres seit dem 16. November 2026

Der Nutzer hat die bisherige Zulassung von 29 Genres ausdrücklich aufgehoben. Genrebezeichnungen sind offene Angaben; eine Vorschlagsliste darf ihre Zulassung nicht begrenzen. Vorhandene unbekannte und mehrere Genres bleiben sichtbar, unverändert und synchronisierbar. Anzeige und Filter dürfen keine persönliche MP3-Datei allein zum Lesen umschreiben. Freie Eingabe bestätigt externe Stimmungs- oder Werbetags nicht automatisch als Genre. Fehlendes oder unsicheres Jahr und Genre dürfen offen bleiben; eine sichere Titel-/Interpretenkorrektur bleibt unabhängig davon möglich. Bestehende Bestätigungen und manuelle Korrekturen bleiben geschützt.

Der führende kleine `setTags`-Validator akzeptiert produktiv ein leeres Array zum ausdrücklichen Leeren oder beliebige nichtleere Genrestrings mit jeweils höchstens 4096 UTF-16-Zeichen innerhalb von insgesamt 16384 UTF-8-Bytes für das Tagobjekt. Keine inhaltliche Liste, automatische Umbenennung oder neue Ein-Genre-Grenze. Vollständige Taghüllen akzeptierten bereits beliebige String-Genres. Die gezielte Aktualisierung betraf ausschließlich `syncSharedMusic`; die übrigen 30 Functions einschließlich AcoustID, Regeln, Rechtezuordnungen, Hosting und Musikbestände sind im erneuten Vorher-/Nachher-Abgleich unverändert. Writer-Quellarchiv mit allen 17 Laufzeit-/Paketdateien geprüft; 75 Backendtests und 151 echte Auth-/Firestore-/Storage-Prüfungen bestanden, einschließlich bisher ausgeschlossener und mehrerer Unicode-Genrewerte bei unverändertem Audio und Cover. Redaktion und Studio betreuen die dazugehörigen Parser-, Anzeige-, Filter- und gemeinsamen Clientprüfungen. Keine Datenmigration, neuen Rechte oder Veröffentlichung; alle drei Windows-Produkte bleiben Version 1.0. Führender Vertrag: `project/docs/MUSIC_PERMISSIONS.md` im Radio-Repository.
