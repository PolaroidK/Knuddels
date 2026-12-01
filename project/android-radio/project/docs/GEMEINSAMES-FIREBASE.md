# Gemeinsames Firebase für MischWerk

## Projekt und beteiligte Bereiche

| Einstellung | Gemeinsamer Wert |
| --- | --- |
| Firebase-/Google-Cloud-Projekt-ID | `radio-mischwerk` |
| Projektnummer | `164723186428` |
| Firestore-Datenbank | `(default)` |
| Storage-Bucket | `radio-mischwerk.firebasestorage.app` |
| Functions-Region | `europe-west3` |
| Firebase-Konsole | [radio-mischwerk](https://console.firebase.google.com/project/radio-mischwerk/overview) |
| Homepage | [radio-mischwerk.de](https://radio-mischwerk.de/); `radio-mischwerk.web.app` bleibt die Hosting-Adresse |

Alle Programme nutzen ausschließlich `radio-mischwerk`. Die beteiligten Bereiche liegen im gemeinsamen Repository: `project/android-radio` (Android, Wear, Homepage und Backend), `project/live-studio`, `project/musikredaktion` und `project/verwaltung`. Die Knuddels-UserApp in `project/mischwerk` verwendet ihren signierten Statuskanal.

Einzige führende Quelle für Firestore- und Storage-Regeln, Indizes, Functions und Hosting ist `project/android-radio/project/firebase`; nur von dort wird auf ausdrücklichen Auftrag bereitgestellt. Dort sind vier Codebases registriert: `default` aus `functions/`, `station-read` aus `functions-read/`, `knuddels-relay` aus `functions-publish/` und `desktop-admin` aus `functions-desktop/`. Die anderen Bereiche enthalten nur Clientcode und prüfen gegen genau diese Dateien; sie halten keine eigenen Kopien. Bereitstellungen immer gezielt ausführen; Regeln, Hosting und fremde Functions nicht beiläufig ersetzen. Geheimnisse, private Schlüssel, Sitzungstokens und Kontopasswörter gehören nicht in diese Übersicht.

Diese Übersicht beschreibt den Quellstand. Welche Version tatsächlich bereitgestellt ist, belegt ausschließlich ein Abgleich mit dem Projekt.

## Vorhandene Funktionen und ihre Nutzung

| Funktion | Art / Codebase | Nutzung |
| --- | --- | --- |
| `submitWish` | Callable / `default` | Android und Web reichen Wünsche ein; Annahme direkt und atomar in der zentralen Studioqueue, mit bekannter Herkunft und optionalem Namen. |
| `getScheduleEditorAccess` | Callable / `default` | Android-/Web-Sendeplanredaktion prüft die zentrale Berechtigung. |
| `getModeratorEditorAccess` | Callable / `default` | Web prüft die freigegebenen Redaktionsbereiche (Seiten, Team, Gestaltung, Charts) und die Kontoinhaberschaft. |
| `submitEditorialDraft` | Callable / `default` | Seiten-, Sendeplan- und Teamentwürfe zur Freigabe einreichen. |
| `reviewEditorialDraft` | Callable / `default` | Berechtigte entscheiden über eingereichte Entwürfe. |
| `listEditorialDrafts` | Callable / `default` | Entwurfsübersicht für Konten mit passenden Redaktions- oder Entwurfsrechten. |
| `submitScheduleChange` | Callable / `default` | Android und Web speichern berechtigte Sendeplanänderungen. |
| `getScheduleChangeStatus` | Callable / `default` | Android und Web klären den gespeicherten Status derselben Änderung. |
| `submitModeratorChange` | Callable / `default` | Web pflegt Teamprofile. Die alten Nickaufträge `add`/`remove` weist der Dienst bei Studioautorität ab. |
| `getModeratorChangeStatus` | Callable / `default` | Web prüft das Ergebnis einer Profilspeicherung. |
| `savePageContent` | Callable / `default` | Web-Redaktion speichert berechtigte Homepage-Inhalte mit Revisionen. |
| `setSeasonalAppearance` | Callable / `default` | Gemeinsame Gestaltung für Homepage und Android umschalten (`designManage`). |
| `getRecentSongRatings` | Callable / `default` | Android und Web lesen die aktuellen Hörercharts. |
| `getSongRatingSettings` | Callable / `default` | Android und Web lesen die Sichtbarkeit der Hörercharts. |
| `setSongRatingVisibility` | Callable / `default` | Konten mit `chartsManage` ändern die Sichtbarkeit. |
| `submitSongRating` | Callable / `default` | Android und Web geben Stimmen ab oder nehmen sie zurück. |
| `getSongRatingMonths` | Callable / `default` | Web liest vorhandene Chartmonate (`chartsView`). |
| `getMonthlySongRatings` | Callable / `default` | Web liest die zugehörigen Monatsauswertungen (`chartsView`). |
| `closeSongRatingMonths` | Scheduler / `default` | Serverseitiger Monatsabschluss, jeweils am Monatsersten um 00:00 Uhr in `Europe/Berlin`; kein Clientaufruf. |
| `cleanUnusedListenerAccounts` | Privater Scheduler / `default` | Täglich um 03:20 Uhr in `Europe/Berlin`: datenlose, seit 30 Tagen ungenutzte Gastkonten bereinigen. |
| `getPublicPageContent` | Callable / `station-read` | Android und Web lesen öffentliche Seiteninhalte. |
| `getPublicStationState` | HTTP / `station-read` | Öffentlicher Status-/Titelfallback für Android und Web; Hosting-Pfad `/api/station-state`. |
| `getPublicScheduleHttp` | HTTP / `station-read` | Öffentlicher Sendeplan als JSON; Hosting-Pfad `/api/public-schedule`. |
| `getPublicSchedule` | Callable / `station-read` | Android und Web lesen den öffentlichen Sendeplan. |
| `getPublicTeam` | Callable / `station-read` | Android und Web lesen das öffentliche Team. |
| `getWishboxStatus` | Callable / `station-read` | Android und Web prüfen den frischen Öffnungsstatus der Wunschbox. |
| `getWishStatus` | Callable / `station-read` | Android und Web lesen ausschließlich den eigenen Wunschstatus. |
| `publishKnuddelsState` | Signierter HTTP-POST / `knuddels-relay` | Knuddels-Statuskanal über `/api/publishKnuddelsState`, Vertrag V2; der frühere Vertrag V1 bleibt nur als Kompatibilitätsweg. |
| `studioBroadcastAction` | Authentifizierter HTTP-POST / `knuddels-relay` | Sendungsführung, Übergabe und Wunschboxauswahl des Live Studios. |
| `studioWishAction` | Authentifizierter HTTP-POST / `knuddels-relay` | Wunschqueue V2 mit drei Aktionen sowie die geschützte DJ-Nick-Zuordnung. |
| `forwardLiveStudioWishes` | Firestore-Trigger / `knuddels-relay` | Verarbeitet die frühere `liveStudioWishOutbox/{eventId}` im selben Projekt; bei Studioautorität ohne Wirkung. |
| `createMusikredaktionAccount` | Authentifizierter HTTP-POST / `desktop-admin` | Nur die feste Kontoinhaberschaft darf E-Mail-Konten anlegen. Neue Konten erhalten keine ungefragten Arbeitsrechte und erscheinen sofort zur Zuordnung. Kein Callable. |
| `manageAccountPermissions` | Authentifizierter HTTP-POST / `desktop-admin` | Eigene Freigaben lesen; ausschließlich die feste Kontoinhaberschaft darf alle E-Mail-Konten, private Namen und Verlauf lesen sowie Freigaben und private Namen speichern. |
| `syncSharedMusic` | Authentifizierter HTTP-POST / `desktop-admin` | Transaktionaler Writer für neue Titel, getrennte Musikdaten-/Audioänderungen, kleine Tag-/Ramp-Patches und die ausschließlich dem Inhaber erlaubten Löschvermerke. Kein Callable und keine zweite Bibliothek. |
| `lookupMusicFingerprint` | Authentifizierter HTTP-POST / `desktop-admin` | Gemeinsamer serverseitiger AcoustID-Anwendungszugang für aktive Arbeitskonten, unabhängig von den drei gemeinsamen Schreibrechten. Keine Schlüsselweitergabe, Audiodateien oder Submits. |
| `listDjAccounts` | Authentifizierter HTTP-POST / `desktop-admin` | Live Studio lädt die berechtigt sichtbaren DJ-Konten für seine Übergabe. Kein Callable. |

Folgende ähnlich benannten Schnittstellen bleiben fachlich sinnvoll getrennt:

| Bestehende Schnittstellen | Grund für den Erhalt |
| --- | --- |
| `getPublicSchedule` und `getPublicScheduleHttp` | Geschützter Callable mit App Check beziehungsweise bestehender öffentlicher HTTP-/Hosting-Vertrag. |
| `getWishboxStatus` und `getPublicStationState` | Wunschbox-Freigabe beziehungsweise öffentlicher Sender-/Titelfallback; unterschiedliche Antwortverträge. |
| `getWishStatus` und privater Listener auf `users/{uid}/wishStatuses` | Kanonischer Abruf beziehungsweise geschütztes Änderungssignal auf dasselbe Statusschema; keine zweite Wunschqueue. |
| `getScheduleChangeStatus` und `getModeratorChangeStatus` | Unterschiedliche Fachvorgänge und Zugriffsprüfungen; gemeinsame Ergebnisbildung in `functions/command-status.js`. |
| Aktuelle Hörercharts, Monatsauswertung, Monatsliste und Monatsabschluss | Unterschiedliche Aufgaben; gleiche Modellregeln innerhalb derselben Bewertungslogik. |
| Cloud-Functions-, Cloud-Run- und Hosting-Adresse einer Function | Mehrere Zugangsadressen derselben bereitgestellten Funktion, keine zusätzlichen Fachfunktionen. |

## Gemeinsamer Weihnachtsmodus für Website und Android

Der Reiter „Designs“ in der Web-Hauptnavigation steuert mit dem Schalter „Weihnachtsmodus“ Homepage und Android-App gemeinsam. Er ist nach der Anmeldung mit dem Recht `designManage` sichtbar. Das öffentliche Dokument `appearanceSettings/current` enthält `appearance` mit `standard` oder `christmas`. Es darf ohne Anmeldung einzeln gelesen werden. Clients dürfen es nicht direkt schreiben. Fehlende oder unbekannte Werte ergeben die Standardoptik.

Die Callable `setSeasonalAppearance` prüft App Check, eine bestätigte E-Mail und transaktional `designManage`. Homepage- oder Sendeplanrechte genügen nicht. Knuddels verwaltet seine Gestaltung separat.

## Hörerkennungen und Aufbewahrung

Web und Android erzeugen beim Start, Radiohören und öffentlichen Lesen keine Gastkennung. Erst eigene Wünsche und Bewertungen benötigen die gespeicherte Firebase-Sitzung. Browser-Neuladen und Android-Prozessneustarts verwenden sie wieder; gleichzeitige Web-Anmeldungen sind gebündelt. App Check und die Eigentumsprüfung privater Daten bleiben erhalten. Eine unbrauchbar gewordene Gastanmeldung kann vor einer neuen Aktion ersetzt werden, E-Mail-Konten bleiben geschützt.

Die private tägliche Wartung verwendet 30 Tage ohne Anmeldung oder Token-Erneuerung. Profile, unbekannte Nutzer-Unterordner, Rechte, Wunschbesitz und gespeicherte Bewertungsquittungen schützen vor Kontolöschung. Abgeschlossene abgelaufene Wunschstatus-/Besitzerzuordnungen werden vor einem Eingriff gemeinsam geprüft; bestehende TTL-Regeln bleiben aktiv. Die dafür benötigte aufsteigende Ablaufindexierung steht in der führenden `firestore.indexes.json`. Vollständiger Fachvertrag: [HOERERKENNUNGEN.md](HOERERKENNUNGEN.md).

## Direkte Firebase-Datenwege und Rechte

Die Anmeldung erfolgt über Firebase Authentication. Eine gewöhnliche Radio-Anmeldung vergibt keine Desktop-Verwaltungsrolle. Öffentliche Radio-Projektionen, private Benutzerstatus und redaktionelle Rechte bleiben getrennt.

Die Musikredaktion liest den geschützten gemeinsamen Katalog `musikredaktion_catalog` und die Musikobjekte unter `musikredaktion_downloads/`. Direkte Katalogschreibvorgänge sind gesperrt; gemeinsame Änderungen laufen über `syncSharedMusic`. Metadatenänderungen werden separat übertragen; ein vollständiger Audioersatz ist für tatsächlich geänderte Audiodaten vorgesehen. Titelkennungen und Cloud-Objektzuordnung bleiben erhalten. Weitere Musik-Anwendungsdaten behalten ihre geschützten Pfade.

Live Studio verwendet geschützte private Profile und DJ-Zugänge unter `users/{uid}/profiles/` sowie für Sendungsführung und Wunschqueue die Vertragsschnittstellen V2. Die früheren Projektionen `liveStudioWishes` mit `liveStudioWishSync/current` und der frühere Übergabestand `djHandovers` sind bei Studioautorität für Wunschlesen beziehungsweise neue Schreibvorgänge gesperrt. Die Audiobibliothek des Studios bleibt der ausgewählte lokale Musik-/Jingle-Bestand.

## Sendungsführung, Wünsche und DJ-Nick

Firebase führt Sendung, Thema, Wunschbox, Übergabe und die kanonische Wunschqueue (`authority=studio`, Originalmigration abgeschlossen am 17. November 2026). Führender Fachvertrag: [STUDIO-SENDUNGSVERTRAG.md](STUDIO-SENDUNGSVERTRAG.md); privater Ablauf: [STUDIO-BETREIBERABLAUF.md](STUDIO-BETREIBERABLAUF.md). Die weiterhin geprüften Felder der früheren Wunschregie und die Nick-Zuordnung beschreibt [STUDIO-WUNSCHREGIE.md](STUDIO-WUNSCHREGIE.md).

Web und Android reichen über `submitWish` direkt in dieselbe zentrale Queue ein. `origin` und optionaler Anzeigename bleiben Anzeigedaten und vergeben keine Identität oder Rechte. Regulär gibt es genau drei Wunschaktionen: Annehmen, Vorbereitung und Gespielt.

Den Knuddels-Nick eines DJ-Kontos pflegt ausschließlich die feste Kontoinhaberschaft in MischWerk Verwaltung über `setDjKnuddelsLink`.

Aktuelle Titel sind davon getrennt: Knuddels und Homepage beziehen sie vom Sendeserver (Homepage `statistics?json=1`), Android verwendet die öffentliche Titelprojektion und ersatzweise die Streamstatistik. `publishCurrentTrack` ist seit 13. November 2026 stillgelegt und wird nicht erneut exportiert; die öffentlichen Statusfelder bleiben für installierte Clients erhalten. Die Jingle-Anonymisierung und der DJ-Name werden vom Live Studio vor der Metadatenübermittlung erzeugt.

Der Knuddels-Kanal behält den nativen 20-Sekunden-Timer, höchstens eine HTTP-Anfrage gleichzeitig, keinen rekursiven Folge-POST und den eigenen Antwortschutz von 32768 UTF-16-Zeichen und UTF-8-Bytes; dies ist keine behauptete offizielle Plattformquote.

## Zentrale Berechtigungen mit einzelnen Fachrechten

Maßgeblich ist ausschließlich `CATALOG` in [permissions.js](../firebase/functions/permissions.js). Alle Rechte werden einzeln ohne Sammelrollen und ohne automatische Abhängigkeiten vergeben:

| Bereich | Schlüssel |
| --- | --- |
| Sendeplan | `scheduleEdit`, `scheduleOwnEdit`, `scheduleDraft`, `scheduleOwnDraft` |
| Seitentexte bearbeiten | `pageStartEdit`, `pageTeamEdit`, `pageWishEdit`, `pageScheduleEdit`, `pageHistoryEdit`, `pageChartsEdit` |
| Seitentexte als Entwurf | `pageStartDraft`, `pageTeamDraft`, `pageWishDraft`, `pageScheduleDraft`, `pageHistoryDraft`, `pageChartsDraft` |
| Gestaltung | `designManage` |
| Teamprofile | `teamProfilesEdit`, `teamOwnEdit`, `teamDraft`, `teamOwnDraft` |
| Hörercharts | `chartsView` (Auswertung und Export), `chartsManage` (Sichtbarkeit) |
| Gemeinsame Musik | `musicPublish`, `musicMetadataEdit`, `musicAudioEdit` |
| Live Studio | `djBroadcast` |

`homepageEdit` bleibt Sammelschlüssel für ältere Clients und entspricht den sechs Seitentext-Bearbeitungsrechten; im Rechteschema 3 ist er kein eigenes Kästchen. `musicUse` ist die abgeleitete Grundfähigkeit jedes aktiven Arbeitskontos und kein Kästchen; `musicManage` und `libraryAuthority` entstehen ausschließlich aus der festen Kontoinhaberschaft. Ein fehlender Schlüssel bedeutet `false`.

Die Vergabe erfolgt in MischWerk Verwaltung für alle Firebase-Konten mit E-Mail-Adresse, einschließlich noch unzugeordneter und gesperrter Konten. Gewöhnliche Hörer benötigen keine Arbeitsfreigabe. **Arbeitszugang aktiv** pausiert ausschließlich die zugeordneten Arbeitsfreigaben und erhält deren Auswahl; die gewöhnliche Höreranmeldung bleibt bestehen. Ausschließlich die feste Kontoinhaberschaft vergibt Rechte, legt Konten an, verwaltet fremde Sendezugänge und Knuddels-Zuordnungen; die Bibliotheksleitung bleibt ihr vorbehalten. Diese Befugnisse sind kein vergebbares Kästchen und können weder übertragen noch pausiert werden.

`accountPermissions/{uid}` ist für Functions, Firestore und Storage maßgeblich. `version`, positive `revision` und `enabled` werden geprüft. Ein altes Rollenfeld allein gewährt keine Rechte. `ownerProtected` ist ein ausschließlich serverseitig angelegtes, geschütztes Merkmal. Die unveränderliche Verwaltungsbindung liegt in `permissionManagement/config`; keine App-Operation überträgt sie. Bisherige Musikprofile bleiben nur als kompatible Anzeige für installierte Clients erhalten.

Private interne Kontonamen liegen getrennt unter `permissionManagement/private/accountNames/{uid}`. Nur das Verwaltungskonto kann sie über den geschützten HTTP-Endpunkt lesen und ändern, auch von einem anderen PC. Sie werden weder Auth-Anzeigenamen noch öffentlichen Teamprofilen oder normalen Rechteantworten hinzugefügt.

Speichern prüft Rechte- und Namensrevision atomar; konkurrierende Änderungen werden nicht überschrieben. Kontenliste und Speichern verlangen Rechteschema 3; ältere Programme erhalten `client_update_required`. Die Verwaltung zeigt die letzten Änderungen. Neue Freigaben werden serverseitig bei jedem geschützten Vorgang gelesen; die Homepage aktualisiert ihre Oberfläche zusätzlich über das eigene Rechtesignal. Gespeicherte externe Sendeserver-Passwörter werden durch einen Firebase-Rechteentzug nicht beim Sendeserver geändert.

Die führende Rechteprüfung liegt in `functions/permissions.js`; `node project/tools/prepare-permissions.cjs` erzeugt die identischen Auslieferungskopien der weiteren Codebases. Der gemeinsame Helfer `functions/command-status.js` vereinheitlicht interne Ergebnis- und Quittungsauswertung.

## Musikrechte

Jedes gültig eingerichtete aktive Arbeitskonto darf gemeinsame Musik empfangen und herunterladen. Drei unabhängige Freigaben werden ausschließlich in MischWerk Verwaltung vergeben: `musicPublish` (neue Titel), `musicMetadataEdit` (Titel, Tags und Ramp) sowie `musicAudioEdit` (bestehende Tonaufnahmen). Es gibt keine automatische Ableitung aus früherem `musicUse`, DJ-Freigaben oder Rollen. Nur die feste Inhaberbindung erlaubt gemeinsame Löschungen.

Der DJ arbeitet ohne zusätzliche Auswahl, Freigabedialoge oder Berechtigungsanzeigen lokal weiter. Das Backend entscheidet im Hintergrund, welche Änderungen automatisch gemeinsam übernommen werden. Private lokale Änderungen bleiben geschützt. Absichtlich fehlende gemeinsame Rechte sind kein lokaler Arbeitsfehler; echte technische Fehler oder Konflikte werden nicht als erfolgreiche Verteilung ausgegeben. Führende Beschreibung: [MUSIKFREIGABEN.md](MUSIKFREIGABEN.md).

## Serverseitige AcoustID-Recherche

Der gemeinsame Anwendungsschlüssel liegt ausschließlich in Secret Manager; nur die serverseitige Laufzeit erhält den Wert. Der Client verwendet seine vorhandene Anmeldung, berechnet Chromaprint lokal und prüft die Antwortbindung sowie die unveränderte lokale Datei. Keine eigene Registrierung oder Schlüsselpflege je DJ und keine Rechtekästchen; ein aktives Arbeitskonto genügt.

Eine zentrale transaktionale Lease begrenzt alle DJs zusammen auf einen laufenden Anbieteraufruf und mindestens 400 ms Pause nach dessen Abschluss, mit zehn Sekunden Timeout und 1-MiB-Antwortgrenze. Der Dienst hat höchstens eine Instanz, Parallelität 1 und keine Mindestinstanz. Es ist kein AcoustID-Abonnement eingerichtet; zusätzliche Aufrufe und Datenbankzugriffe bleiben nutzungsabhängig. Einzelheiten und Grenzen: [ACOUSTID-ZUGANG.md](ACOUSTID-ZUGANG.md).

## Offene Genres

Genrebezeichnungen sind offene Angaben (Nutzerentscheid vom 16. November 2026); eine Vorschlagsliste darf ihre Zulassung nicht begrenzen. Vorhandene unbekannte und mehrere Genres bleiben sichtbar, unverändert und synchronisierbar. Anzeige und Filter dürfen keine persönliche MP3-Datei allein zum Lesen umschreiben. Freie Eingabe bestätigt externe Stimmungs- oder Werbetags nicht automatisch als Genre. Fehlendes oder unsicheres Jahr und Genre dürfen offen bleiben; eine sichere Titel-/Interpretenkorrektur bleibt unabhängig davon möglich. Bestehende Bestätigungen und manuelle Korrekturen bleiben geschützt.

Der führende kleine `setTags`-Validator akzeptiert ein leeres Array zum ausdrücklichen Leeren oder beliebige nichtleere Genrestrings mit jeweils höchstens 4096 UTF-16-Zeichen innerhalb von insgesamt 16384 UTF-8-Bytes für das Tagobjekt. Keine inhaltliche Liste, automatische Umbenennung oder Ein-Genre-Grenze.
