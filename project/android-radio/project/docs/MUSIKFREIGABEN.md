# Musikfreigaben und gemeinsamer Schreibvertrag

Führende Backendquellen, Regeln und koordinierte Bereitstellung liegen im Bereich android-radio. MischWerk Verwaltung vergibt die Rechte; die Musikredaktion wendet sie automatisch an und bearbeitet lokale Dateien und Ramp-Daten; Live Studio empfängt Ramp und Countdown. Bestehende Konten, Freigaben und Musikdateien werden nicht als Entwicklungsnebenwirkung verändert. Den serverseitigen AcoustID-Zugang beschreibt der getrennte [Lookup-Vertrag](ACOUSTID-ZUGANG.md).

## Fachlicher Vertrag

Ein aktives Arbeitskonto besitzt eine zentrale `accountPermissions/{uid}`-Zuordnung mit `version=1`, positiver `revision` und `enabled=true`. Ein bloß angemeldetes Hörer-/Gastkonto erhält dadurch keine Arbeitsfreigabe. Jedes aktive Arbeitskonto darf gemeinsame Musik empfangen und herunterladen, unabhängig von weiteren Fachrechten. Das zurückgegebene `musicUse` ist dafür abgeleitet; es ist kein Kästchen mehr.

| Zuweisbare Freigabe | Gemeinsame Wirkung |
| --- | --- |
| `musicPublish` | Neue Titel im gewählten Musikordner automatisch bereitstellen. |
| `musicMetadataEdit` | Titel, Interpret, Tags, Prüfstände und Ramp automatisch für alle pflegen. |
| `musicAudioEdit` | Die Tonaufnahme eines vorhandenen Titels ersetzen, etwa Schnitt oder Gain. |

Die übrigen Fachrechte bleiben unabhängig. Fehlende Flags sind **false**; weder `musicUse`, `djBroadcast` noch frühere Rollen vergeben sie. Neue Konten benötigen weiterhin eine ausdrücklich aktivierte Arbeitszuordnung. Die bestehende feste Kontoinhaberschaft besitzt sämtliche Befugnisse; Verwaltung und gemeinsame Löschung bleiben ihr vorbehalten. Die E-Mail ist keine neue Autorisierungsquelle.

Der DJ sieht keine zusätzlichen Schalter, Modi, Hinweise, Warnungen, Fehler oder Nur-lokal-Markierungen aufgrund fehlender gemeinsamer Rechte. Er arbeitet normal mit seinen Dateien. Ohne passende Freigabe bleibt das Ergebnis lokal; es wird weder hochgeladen noch als gemeinsame Metadatenänderung gesendet. Bei Freigabe erfolgt die Übernahme automatisch ohne Nachfrage. Das gilt auch bei nachträglichem Import über die bestehenden Redaktionswege, nicht für beliebige Dateien außerhalb des gewählten Musikordners.

Lokales Löschen eines anderen Kontos setzt keinen gemeinsamen Löschvermerk. Private lokale Änderungen bleiben bei Empfang neuer Cloudstände erhalten und dürfen nicht automatisch rückgängig gemacht werden. Eigene Dateiprüfsumme, übernommene Cloudfassung, private Abweichung und übernommene Ramp-Revision müssen im Client unterscheidbar sein. Rechte werden bei tatsächlichen Aktionen erneut ausgewertet; eine alte Uploadabsicht ist nach Rechtewechsel keine Freigabe. Ein zwischenzeitliches `permission_denied` wird im Client als ausschließlich lokale Arbeit behandelt. Echte Auth-, Datei-, Netz- und Konfliktfehler behalten ihre passende technische Behandlung. Erfolg wird nur nach bestätigter Speicherung angezeigt.

## Führende Quellen

- [permissions.js](../firebase/functions/permissions.js) und seine erzeugten Codebasekopien definieren den vergebbaren Rechtekatalog. `manageAccountPermissions` bleibt der bestehende Verwaltungsendpunkt mit getrennten Rechte-/Namensrevisionen.
- [shared-music.js](../firebase/functions-desktop/shared-music.js) prüft gemeinsame Schreibaktionen transaktional; [shared-music-contract.js](../firebase/functions-desktop/shared-music-contract.js) trennt Tag-/Rampdaten von Audiospur und Downloadobjekt.
- [shared-ramp.js](../firebase/functions-desktop/shared-ramp.js) prüft den abgestimmten Ramp-Datensatz; [shared-audio-identity.js](../firebase/functions-desktop/shared-audio-identity.js) berechnet bei fehlender kleiner Taghülle dieselbe MP3-Aufnahmeidentität.
- [shared-tags.js](../firebase/functions-desktop/shared-tags.js) prüft kleine Teiländerungen für Titel, Interpret, Genre, Jahr und den optional belegten Prüfstand. Genrewerte sind seit dem ausdrücklichen Nutzerentscheid vom 16. November 2026 offene Angaben; eine Vorschlagsliste begrenzt ihre Zulassung nicht.
- Firestore erlaubt direkte Kataloglesevorgänge aktiver Arbeitskonten, aber keine direkten Katalogwrites. Die JSON-Taghülle lässt sich in Rules nicht nach ihren semantischen Änderungen prüfen; dafür dient der eine geschützte Schreibendpunkt am **bestehenden** Katalog. Es gibt keine zweite Bibliothek oder Queue.
- Storage erlaubt nur passende neue Uploads. Hashpfade sind unveränderlich, auch gegenüber wiederholtem Upload auf denselben Pfad. Nur das Inhaberkonto entfernt Audioobjekte; die aktuell referenzierte Fassung eines nicht entfernten Titels bleibt geschützt.

## HTTP-Vertrag für den Redaktionsclient

`POST https://europe-west3-radio-mischwerk.cloudfunctions.net/syncSharedMusic`, `Authorization: Bearer <Firebase-ID-Token>`. Kein Callable-Envelope. Der Endpunkt prüft Tokenwiderruf und danach die aktuelle zentrale Zuordnung erneut in der Transaktion. Er verwendet dieselben Projekt-, Datenbank- und Katalogkennungen. Eingaben akzeptieren keine lokalen Pfade, Ownermerkmale oder frei gesetzten Löschfelder.

Jede Aktion enthält `operation`, `documentId` (ASCII, 1–128 Zeichen aus Buchstaben, Ziffern, `_`, `-`) und `expectedUpdateTime`. Letzteres ist der **vollständige** gelesene Firestore-`updateTime`-Zeitstempel einschließlich Nachkommastellen; für einen neuen Titel ist es `null`. Ein eigener PC-Zeitstempel ersetzt ihn nicht. Es wird keine zweite Katalogrevision eingeführt.

| Operation | Zusätzliche Eingabe | Prüfung |
| --- | --- | --- |
| `upsert` | `entry` | Neuer Titel: `musicPublish`. Vorhandener Titel: tatsächlich geänderte Daten erfordern `musicMetadataEdit` beziehungsweise `musicAudioEdit`. Gemischte Änderungen brauchen beide. |
| `setRamp` | `ramp` | Ausschließlich `musicMetadataEdit`, vorhandener nicht entfernter Titel, passende Audioidentität und fortgeschriebene Ramp-Revision. |
| `setTags` | `tags` | Ausschließlich `musicMetadataEdit`, vorhandener nicht entfernter Titel, passende Audioidentität und fortgeschriebene Tagrevision; kein Audio- oder Coverupload. |
| `remove` | keine | Aktuelle feste Inhaberbindung **und** geschützte Bibliotheksbefugnis. |

`upsert` darf zusätzlich auf Anfrage-Wurzelebene optional `audioState` mit genau `audioSha256` (kleingeschriebener MP3-Audiobytehash) und `gainRevision` (ganze Zahl 0 bis 2147483647) enthalten. Die Ausgabe speichert die getrennte Map `{ audioHashAlgorithm: "mp3-audiobounds-sha256-v1", audioSha256, gainRevision, downloadSha256 }` am Katalogeintrag. Jede tatsächliche Änderung dieses Audiozustands benötigt `musicAudioEdit`, bei einem neuen Titel `musicPublish`. Der Dienst prüft die Audiohashbindung; bei fehlender kleiner Taghülle wird die konkrete Aufnahme einmalig aus dem vorhandenen Objekt gelesen. So benötigt ein reiner Audioersatz bei zuvor fehlendem `Processing`-Stamp keine erfundenen oder privaten Titel-/Genreangaben. `Processing` darf null bleiben. Fehlender Audiozustand bedeutet unbekannt; 0 ist nur ein ausdrücklich bestätigter Gainstand. Metadatenpflege erhält einen bestehenden passenden Zustand, Audioersatz ohne passenden Nachweis übernimmt keinen veralteten Gainstand. Der Empfänger verwendet bei fehlendem vollständigem Processing-Stamp diese kleine gebundene Map.

`entry` enthält genau die folgenden acht **normalen JSON-Werte**, keine Firestore-REST-`stringValue`-Hüllen:

```json
{
  "title": "Prüftitel",
  "artist": "Testgenerator",
  "storageLocation": "musicLibrary",
  "downloadObject": "musikredaktion_downloads/titelkennung/<sha256>",
  "downloadSha256": "<64-stellige kleingeschriebene SHA-256>",
  "downloadFileName": "Prüftitel - Testgenerator.mp3",
  "downloadSize": 12345,
  "audioMetadata": "<bisheriges SharedAudioMetadata-JSON oder leere Zeichenkette>"
}
```

Die Platzhalter sind keine ausführbaren Beispieldaten. Feldgrenzen und gültige Speicherorte stehen in der führenden Validierung. `updatedAt`, `addedAt`, `metadataAuthority`, `removed`, `ramp`, `tags`, `audioState` und `audioIdentity` gehören nicht in `entry`. Der Dienst setzt Zeitstände und Bestätigung, erhält das bestehende Hinzufügedatum und schreibt mit Merge, sodass eine unabhängige Ramp und unbekannte vorhandene Felder erhalten bleiben. `metadataAuthority` bezeichnet künftig den gemeinsamen bestätigten Stand, keine exklusive Inhaberhoheit für Tags.

`audioMetadata` bleibt das kompatible JSON mit `Version=1`, `AudioHash`, `FileHash`, `FileSize`, `Prefix`, `Suffix` und optionalem `Processing`. Taghülle und übrige Bearbeitungsangaben gehören zur Musikdatenpflege. Audiospur, Objektverweis und abgeleitete Audiodaten wie Dauer/Kanalzahl/Gainstand gehören zum Audioersatz. Änderungen der resultierenden Dateiprüfsumme bei unveränderter Audiospur sind keine neue Audiofreigabe. Der erstmalige vollständige Processing-Stamp bei unverändertem AudioHash/Objekt ist eine Metadateninitialisierung. Seine physisch gemessenen Dauer-/Kanal-/Sampleratenwerte benötigen kein Audioänderungsrecht; GainRevision darf dabei nur 0 oder einen bereits an dieselbe Aufnahme gebundenen audioState-Wert übernehmen. Ein Wechsel zwischen vorhandener und fehlender Audioidentität braucht konservativ beide Rechte; ein Client darf fehlende Identität nicht als Nachweis gleicher Audiospur behandeln. Audioersatz allein erhält die vorhandenen gemeinsamen Tags; private Tagänderungen werden ohne zusätzliches Datenrecht nicht mitveröffentlicht. Der Dienst prüft die tatsächlichen Prefix-/Suffix-Bytes des neuen Storageobjekts an fester Generation: bei kleiner bekannter Hülle gegen die gemeinsame Hülle, ansonsten gegen die tatsächlichen Randtags der bisherigen Objektfassung. Ein längengebundener SHA-256 über Prefix und Suffix schützt auch große Cover. Abweichende Tags benötigen das Musikdatenrecht; nicht publizierte Objektfassungen sind für gewöhnliche Empfänger nicht lesbar. Kleine JSON-Taghüllen dürfen ausschließlich gültige unterstützte ID3-/APE-Randtags enthalten, keine eingeschleusten MPEG-Nutzdaten.

Neue Audiodaten werden zuvor auf den passenden unveränderlichen Storage-Hashpfad hochgeladen; der Dienst prüft Existenz, Größe, Inhaltstyp und Hashmetadatum vor der Referenzübernahme. Ein wiederholter Upload auf einen vorhandenen Hashpfad wird abgelehnt; nach Prüfung einer bereits vorhandenen passenden Fassung kann der Client diese wiederverwenden. Reine Tag- oder Ramp-Änderungen benötigen keinen Audio-Vollupload. Ein leerer Audioverweis darf einen vorhandenen Titel nicht indirekt für alle entfernen.

Erfolg: HTTP 200 mit `{ "saved": true, "documentId": "..." }`, bei identischer Wiederholung zusätzlich `unchanged=true`. Anschließend den bestätigten Katalogstand lesen beziehungsweise über den bestehenden Listener übernehmen; die Antwort behauptet keine neueste Dokumentversion nach weiteren konkurrierenden Änderungen. Direkte vollständige Dokumentersetzung bleibt gesperrt.

| Status / Fehlercode | Clientbehandlung |
| --- | --- |
| 403 `permission_denied` | Aktuelle Freigaben neu bewerten, Ergebnis lokal behalten; keine DJ-Berechtigungsanzeige und keine Fehlermeldung allein wegen fehlender gemeinsamer Rechte. |
| 409 `music_changed` / `ramp_changed` | Neueren gemeinsamen Stand lesen, lokale Fassung erhalten; nicht mit alter Version blind wiederholen. |
| 409 `audio_changed` | Analyse/Korrektur gehört zu anderer Audiofassung; lokale Arbeit erhalten, neu binden oder analysieren. |
| 409 `ramp_manual_protected` | Automatische Neuanalyse verdrängt keine manuelle Korrektur derselben Aufnahme. |
| 409 `tags_changed` | Neuere kleine Tagfassung beziehungsweise konkurrierende vollständige Taghülle lesen; lokale Fassung erhalten und keinen alten Patch blind wiederholen. |
| 409 `music_removed` | Löschvermerk erhalten; keine Wiederveröffentlichung alter lokaler Kopien. |
| 409 `audio_unavailable` | Audioübertragung beziehungsweise Objektprüfung ist noch nicht bestätigt; keine erfolgreiche Verteilung behaupten. |
| 400 `invalid_music` / `invalid_ramp` / `invalid_tags`, 401, 500 | Echten Format-, Authentisierungs- oder Dienstfehler behandeln; Rohdaten nicht ungefiltert anzeigen. |

## Kleiner Ramp-Patch

`ramp` ist genau die abgestimmte Schema-1-Map, inhaltlich identisch zum einzelnen TXXX-Textwert `MISCHWERK_RAMP`. Der führende Validator nennt alle 16 erlaubten Felder. `scope=shared`, `catalogId=documentId`, `audioHashAlgorithm=mp3-audiobounds-sha256-v1`; `audioSha256` bindet die konkrete MPEG-Nutzdatenfassung nach den festen V1-Grenzen von `SharedMp3Protocol.Bounds` der Musikredaktion. Grenzen: 8192 UTF-8-Bytes, Dauer bis 604800000 ms, positive Revision bis 2147483647, Ramp innerhalb Datei und Analyseumfang, passende Methode/Modell-/Herkunftskombinationen. Unbekannte Felder und doppelte Schlüssel werden abgelehnt. Null bedeutet unbekannt; 0 ist eine echte Marke am Anfang.

Der Dienst schreibt nur `ramp`, `updatedAt` und die kleine gebundene `audioIdentity`. Es gibt keinen vollständigen Taghüllen- oder Audioersatz. Vorhandene kleine Tagmetadaten liefern die Aufnahmeidentität. Fehlt sie etwa wegen großer Cover, liest der Dienst einmalig das bestehende Storageobjekt an seiner unveränderlichen Generation und berechnet dieselben MP3-Bytegrenzen ohne Dekodierung oder Upload. Die bestätigte Identität wird an den vorhandenen `downloadSha256` gebunden zwischengespeichert; ein späterer Audioersatz macht eine alte Bindung unbrauchbar. Unvollständige/fehlerhafte Lesevorgänge schreiben nichts.

Die erste gemeinsame Ramp hat Revision 1, jede folgende die bisherige plus 1. Die Firestore-Ausgangsversion muss ebenfalls passen. Identische Wiederholung bleibt idempotent; gleiche Revision mit anderem Inhalt ist ein Konflikt. Automatische Neuanalyse überschreibt keine `corrected`-Ramp derselben Aufnahme. Nach Audioersatz bleibt eine bisherige Ramp als veralteter Datensatz erhalten und darf wegen abweichendem Audiohash keinen gültigen Countdown liefern. Eine gezielte neue Analyse schreibt eine fortgeschriebene Revision.

Der empfangende Redaktionsclient prüft Audioidentität und private lokale Abweichungen, patcht ausschließlich den eigenen TXXX-Frame in einer geprüften temporären Dateifassung und erhält Cover/fremde Tags. Die gesonderte Ramp-Map ist dabei maßgeblich; eine ältere allgemeine Taghülle darf die gemeinsame Ramp nicht zurücksetzen. Eigene Watcherereignisse und geänderte lokale Dateiprüfsummen lösen keinen erneuten Audio-Vollupload aus. Das Manifest muss die übernommene gemeinsame Ramp getrennt von privaten lokalen Korrekturen halten. Die Clientintegration liegt im Bereich Musikredaktion.

## Kleiner Tag-Patch, auch bei großen vorhandenen Covern

`setTags` verwendet dieselbe Wurzel mit `operation`, `documentId` und vollständigem `expectedUpdateTime`. Das zusätzliche `tags` enthält genau `schema: 1`, `scope: "shared"`, `catalogId` gleich `documentId`, `audioHashAlgorithm: "mp3-audiobounds-sha256-v1"`, die kleingeschriebene `audioSha256`, positive `revision` bis 2147483647 und `values`. Der gesamte Datensatz ist auf 16384 UTF-8-Bytes begrenzt. Unbekannte Felder und doppelte Schlüssel bleiben gesperrt.

`values` ist eine nichtleere Teilmenge aus `title`, `artist`, `genres`, `year` und `metadataReviewed`. Titel und Interpret sind nichtleere Zeichenketten mit höchstens 4096 Zeichen. `genres` ist ein leeres Array zum ausdrücklichen Leeren oder enthält beliebige nichtleere Genrezeichenketten mit höchstens jeweils 4096 UTF-16-Zeichen. Mehrere vorhandene Werte werden unverändert erhalten; es gibt keine inhaltliche Zulassungsliste und keine automatische Umbenennung unbekannter Genres. Für das vollständige Tagobjekt gilt weiterhin die Grenze von 16384 UTF-8-Bytes. `year` ist eine ganze Zahl von 0 bis 9999; 0 bedeutet fehlendes Jahr. `metadataReviewed` wird nur bei belegtem Processing-Stand als Boolean geschickt. Fehlend oder null erhält eine vorhandene Bestätigung; ein ausschließlich aus null bestehender Patch ist ungültig. Eine Titel-/Interpretenkorrektur darf Jahr und Genre weglassen; vorhandene Werte und Prüfbestätigungen bleiben dabei erhalten. Es werden weder Album-/Coverdaten noch ein erfundener Prüfstand übertragen.

Der Server verschmilzt die mitgesendeten Werte mit dem bisherigen `tags.values`, schreibt die neue gebundene Map als Root-`tags` und hält mitgeführte Titel-/Interpretwerte zugleich in den Katalogfeldern konsistent. Erste Revision ist 1, jede tatsächliche folgende Speicherung verlangt die bisherige plus 1 und die vollständige Firestore-Ausgangsversion. Eine identische Wiederholung derselben Revision bleibt idempotent. Ein anderer Aufnahmehash, veraltete Revision oder ein Rechteentzug verhindert die Speicherung. Kleine beziehungsweise fehlende Taghüllen verwenden denselben unabhängig geprüften und zwischengespeicherten Aufnahmehash wie Ramp. Audio, Cover, fremde Tags, Gainstand und Root-Ramp bleiben unverändert.

Der Empfänger wendet die kleine Map nach der allgemeinen Taghülle und vor der unabhängigen Root-Ramp an. Er speichert ihren übernommenen Inhalt und ihre Revision getrennt; private Abweichungen bleiben geschützt. Ein reiner Audioersatz übernimmt weiter die tatsächliche bisherige gemeinsame Storagehülle, nicht lokale oder bereits als Root-Patch aufgetragene Tags. Der Server erhält die gemeinsamen `values` und bindet sie bei geändertem Audiohash mit erhöhter Tagrevision an die neue Aufnahme. Er erfindet weder Gainbestätigung noch eine neue gültige Ramp für die ersetzte Aufnahme.

Eine tatsächliche vollständige Taghülle kann den kleinen Datensatz ausdrücklich ersetzen: `upsert` akzeptiert dafür optional `retireTags: true` auf Wurzelebene. Erforderlich sind `musicMetadataEdit`, die passende Firestore-Version und nichtleere gültige `audioMetadata`. Der Server speichert die vollständige Fassung und setzt `tags` atomar auf null. Ohne diese ausdrückliche Ablösung führt eine widersprechende Titel-/Interpretangabe oder semantisch geänderte vollständige Taghülle zu `tags_changed`. Ein reiner Wechsel von Dateiname oder Ablage mit unveränderten Taginhalten und konsistenten Titel-/Interpretwerten bleibt ohne Ablösung möglich. Das ist kein sichtbarer Clientmodus und kein weiteres Recht.

## Kompatibilität und Prüfung

Kontenliste und Speichern der Rechte verlangen Rechteschema 3; ältere Verwaltungsprogramme erhalten HTTP 409 `client_update_required`. Musikclients mit direkten Katalogwrites sind nicht schreibkompatibel. Redaktionsclient, Function, Rechteauswertung und Regeln werden gemeinsam geprüft; kein isoliertes Regeldeployment und keine automatische Konten-/Rechtemigration. Vorhandene Daten bleiben lesbar, ihre Kennungen unverändert. Der Endpunkt gehört zur Codebase `desktop-admin`.

Lokale Prüfwege: `npm --prefix project/firebase/functions-desktop test`, `npm --prefix project/firebase/functions test`, `npm --prefix project/firebase/functions-publish test`, `npm --prefix project/tools run check` und unter Windows `./project/tools/Test-FirebaseRules.ps1`. Die Emulatorprüfung nutzt ausschließlich das Demo-Projekt sowie lokale Auth-, Firestore- und Storage-Emulatoren, prüft echte Transaktionen einschließlich konkurrierender Änderungen und trennt alle drei Musikrechte. Sie ist keine Produktions- oder Zwei-PC-Abnahme.

Der gemeinsame Vierer-Prüfstand startet über `project/tools/Start-MusicPermissionsIntegration.ps1`; `node project/tools/seed-music-permissions-integration.cjs` richtet einmalig sieben synthetische Konten ein und schreibt die lokale `build/android-radio/music-permissions-integration/connection.json`. Diese Datei enthält ausschließlich Emulatorzugänge und wird nicht veröffentlicht oder im Chat ausgegeben. Regeltests und gemeinsamer Prüfstand besitzen getrennte `TEMP`-/`TMP`-Verzeichnisse: Der Storage-Emulator verwendet einen gemeinsamen Blobpfad unter dem jeweiligen Betriebssystem-Tempordner, sodass getrennte Ports allein keine vollständige Isolation bieten. Der Integrationsstart isoliert zusätzlich `APPDATA` und Cloudzugänge. Ein vorhandener Firestore-Export kann mit `-ImportDirectory` eingelesen werden; `seed-music-permissions-integration.cjs --restore-auth` stellt danach ausschließlich die sieben bekannten synthetischen Auth-UIDs wieder her und verändert weder Firestore noch die Verbindungsdatei. Storageobjekte benötigen ihren eigenen bestätigten Export oder ihre bytegeprüfte synthetische Quelle.

Die Tagfälle prüfen große Hüllen, Audio-only-Neubindung, unabhängigen Gain-/Rampstand, konkurrierende Fassungen und die ausdrückliche vollständige Metadatenablösung. Ein synthetischer Ramp-Zeitpunkt prüft Synchronisation und Countdown, keine automatische Erkennungsqualität; eine Offline-Firebase-Anmeldung wird damit nicht belegt.

Das Werkzeug `project/tools/music-permissions-deployment.cjs` vergleicht Bestände schreibfrei mit einer gesicherten Ausgangslage. Seine Stufen sind an die Einführung im November 2026 mit 30 beziehungsweise 31 Functions gebunden und prüfen nicht den heutigen Bestand.

## Offene Genres

Nutzerentscheid vom 16. November 2026: Es gibt keine Genrezulassungsliste. Die oben beschriebenen offenen Genrestrings gelten auch für den kleinen `setTags`-Patch; vollständige Taghüllen waren bereits frei von einer solchen Liste. Bestehende Werte werden nicht migriert, umbenannt oder allein für die Anzeige in persönlichen MP3-Dateien umgeschrieben. Fehlende beziehungsweise unsichere Jahres-/Genreangaben dürfen offen bleiben. Eine sichere Titel-/Interpretenkorrektur bleibt davon unabhängig, vorhandene Bestätigungen und manuelle Korrekturen bleiben geschützt. Freitext ist keine automatische Bestätigung beliebiger externer Stimmungs- oder Werbetags als Genre.
