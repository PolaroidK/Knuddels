# Gemeinsamer Ramp-Datenvertrag, Schema 1

Bereichsübergreifender Vertrag für die Ramp-Marke, also den ersten Gesangs- beziehungsweise Stimmeinsatz eines Titels. Er gilt gleichermaßen für alle Beteiligten:

| Rolle | Bereich und Umsetzung |
| --- | --- |
| Erzeuger | Musikredaktion: Analyse, manuelle Korrektur, Dateitag und Abgleich ([RampMetadata.cs](../musikredaktion/project/MusikSchnitt/Ramp/RampMetadata.cs), [RampTagCodec.cs](../musikredaktion/project/MischWerk.Musikredaktion/Services/RampTagCodec.cs)) |
| Server | Gemeinsames Firebase-Backend: Prüfung und Speicherung im Katalog ([shared-ramp.js](../android-radio/project/firebase/functions-desktop/shared-ramp.js), [shared-music.js](../android-radio/project/firebase/functions-desktop/shared-music.js)) |
| Leser | Live Studio: Dateitag lesen, Aufnahmebindung prüfen, Countdown je Deck ([ramp-contract.js](../live-studio/project/src/ramp-contract.js), [ramp-metadata.js](../live-studio/project/src/ramp-metadata.js)) |

Die Testvektoren [ramp-v1.examples.json](../contracts/ramp-v1.examples.json) gehören zu diesem Vertrag und werden von allen drei Seiten geprüft. Eine Änderung des Vertrags ändert diese Datei, alle drei Prüfungen und dieses Dokument gemeinsam. Bereichseigene Einzelheiten stehen getrennt: Analyseverfahren in [RAMP-ANALYSE.md](../musikredaktion/project/docs/RAMP-ANALYSE.md), Anzeige im Studio in [RAMP-STUDIO.md](../live-studio/project/docs/RAMP-STUDIO.md).

## Aufnahme und Zeitbasis

Ramp ist der erste relevante Gesangs-/Stimmeinsatz in der konkreten Aufnahme. Titel, Interpret, PC-Ordner, Dateiname und Dateigröße sind keine Aufnahmeidentität. Die bestehende Katalogkennung bleibt erhalten. Zusätzlich bindet `audioSha256` an die konkreten MP3-Nutzdaten; andere Edits, Remixe oder Encodierungen werden nicht anhand gleicher Namen zusammengelegt.

`audioHashAlgorithm` ist exakt `mp3-audiobounds-sha256-v1`: SHA-256, kleingeschriebene 64-stellige Hexdarstellung, über das halboffene Byteintervall `[Start, End)` aus [SharedMp3Protocol.Bounds](../musikredaktion/project/MischWerk.Musikredaktion/Services/SharedMp3Protocol.cs). Das ist derselbe Algorithmus wie [SharedAudioMetadata.AudioIdentity](../musikredaktion/project/MischWerk.Musikredaktion/Services/SharedAudioMetadata.cs), kein neu erfundener Fingerabdruck. Die veröffentlichten V1-Grenzen bleiben fest: Verbesserungen des lokalen Audioprüfvergleichs in `Mp3Frames.AudioBounds` ändern diese gemeinsame Kennung nicht. Insbesondere zählt V1 weitere führende ID3-Blöcke und ID3v2.4-Endtags konservativ zum Hashintervall; die lokale Prüfung der tatsächlichen MPEG-Daten erkennt sie weiterhin als Metadaten.

1. Ein führender ID3-Block beginnt mit `ID3`. Seine vier Größenbytes ab Byte 6 sind jeweils kleiner als 128 und ergeben eine synchsafe Größe. `Start = 10 + Größe + (Footerflag 0x10 ? 10 : 0)`. Ohne führenden ID3-Kopf ist Start 0. Die bisherige Implementierung verwendet dieses Verfahren für ID3v2.2/2.3/2.4; sie normalisiert oder rendert keine Tags für die Hashberechnung. Ungültige Größen werden verworfen.
2. Vom Dateiende werden wiederholt ID3v1-Blöcke (`TAG`, 128 Byte), unmittelbar davor gegebenenfalls erweiterte ID3v1-Blöcke (`TAG+`, 227 Byte) und APE-Blöcke entfernt. Ein APE-Footer beginnt 32 Byte vor dem aktuellen Ende mit `APETAGEX`; Größe ist UInt32 little endian ab Footerbyte 12, Headerflag UInt32 ab Byte 20. Gesamtlänge ist Größe plus 32 bei gesetztem `0x80000000`. Mindestgröße 32 und Grenzen werden geprüft. Danach beginnt dieselbe Endprüfung erneut.
3. Alle verbleibenden Bytes einschließlich MPEG-Headern, Xing/LAME-Informationen und etwaigen Fremd-/Paddingbytes innerhalb des Intervalls werden unverändert gehasht. ID3-Padding im führenden Tag wird ausgeschlossen. Andere unbekannte Tag-/Junkformate werden ausdrücklich nicht still normalisiert. Es erfolgt keine PCM-Dekodierung und kein Hash nur über erkannte MPEG-Frames. Zwei verschiedene Encodierungen derselben Musik erhalten daher konservativ unterschiedliche Identitäten.

`rampMs` ist eine ganze Anzahl Millisekunden ab Beginn der **dekodierten ursprünglichen Wiedergabe**, vor Cue-In, Fades und Überblendung. ID3-Bytes sind keine Audiozeit. Kanonisch ist die Dateiuhr von NAudio 3.3.0 `AudioFileReader`, wie im Studio. Der Redaktionsadapter liest denselben Reader, mischt Stereo mit 0,5/0,5 auf Mono und resampelt bei Bedarf mit `WdlResamplingSampleProvider` auf 16 kHz. Cue-In wird beim Countdown nicht noch einmal abgezogen. Die bisherige FFmpeg-Erprobung verwendet eine andere, lückenlos getrimmte Zeitbasis und darf nicht ohne passende Zuordnung als portable Ramp gelten.

Gemeinsame synthetische Referenz: `audioSha256=612e5231e1f4a946bfcd48a715619c5aa94b04f9ea71d7d85a088e3b590fd45e`, zwei Sekunden Stille vor Sinuston. Erster Sample über Betrag 0,01: Studio-NAudio 2039,2290249 ms; Redaktions-NAudio nach Mono/16-kHz-Resampling 2039,3125 ms; ursprünglicher FFmpeg-16-kHz-Pfad 2000,0625 ms. Damit ist der Unterschied real nachgewiesen und der neue Adapter an dieser Datei innerhalb 0,084 ms passend. Kein pauschaler 39-ms-Offset wird eingeführt. Zusätzliche Abtastraten/Encodierungen und Seek bleiben Teil der Erzeugerabnahme; eine einzelne Referenz ist keine allgemeine Präzisionsgarantie.

## Ein Datensatz und ein Dateitag

ID3v2-TXXX-Beschreibung: **`MISCHWERK_RAMP`**, exakt und großgeschrieben. Der einzelne Textwert ist das vollständige kompakte JSON unten. Kein zweites nacktes `MISCHWERK_RAMP_MS`-Feld erzeugen oder als Ersatz auswerten. Bestehende ID3-Version und fremde Frames erhalten; die Textcodierung des Frames muss zur ID3-Version passen (UTF-16 bei Bedarf für ältere Versionen, UTF-8 bei ID3v2.4). Mehrere gleichnamige Frames sind ein Konflikt, keine Aufforderung, zufällig den ersten zu verwenden.

Die syntaktischen [JSON-Testvektoren](../contracts/ramp-v1.examples.json) enthalten bekannte 18.400 ms, sofortigen Einsatz, unbekannt, unsicher, fehlenden Einsatz im Ausschnitt und manuelle Korrektur. Ihre Hashwerte sind künstliche Testwerte, keine Zuordnung zu realer Musik und kein Qualitätsnachweis für ein Modell.

| Feld | Vertrag |
| --- | --- |
| `schema` | Ganze Zahl 1; unbekannte Version wird nicht als gültige Ramp interpretiert. |
| `scope` | `shared` für gemeinsame Titel, `local` für ausschließlich lokale DJ-Titel. |
| `catalogId` | Bestehende Katalogkennung bei `shared` nach demselben Kennungsmuster; bei `local` null. Keine Pfade. |
| `audioHashAlgorithm`, `audioSha256` | Obige konkrete Aufnahmebindung; vor positiver Anzeige prüfen. |
| `state` | `estimated`, `corrected`, `candidate`, `uncertain`, `not-detected-in-scan` oder `unavailable`. |
| `rampMs` | Null oder ganze Zahl ab 0; höchstens `durationMs` und `analyzedUntilMs`. 0 bedeutet tatsächlich Stimme ab Beginn, niemals fehlende Analyse. |
| `durationMs` | Positive ganze Dateidauer in Millisekunden, höchstens 604800000. |
| `analyzedUntilMs` | Ganze Zahl 0 bis Dateidauer. Kein Treffer in einem begrenzten Ausschnitt sagt nichts über den übrigen Titel aus. |
| `uncertaintyMs` | Ganze Zahl von 0 bis `durationMs` bei vorhandener Marke, sonst null. Modellfenster und nachgewiesene Genauigkeit nicht verwechseln. |
| `method`, `analysisVersion` | Kennung nach `^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$` (kein `/`); für `unavailable` null. `corrected` verwendet `manual` und `manual-v1`. |
| `modelSha256` | Exakter Modellhash bei automatischen Ergebnissen; bei `unavailable` und manueller Korrektur null. Keine unkalibrierten Scores als Prozentgenauigkeit ausgeben. |
| `origin` | `automatic` oder `manual`. Nur `corrected` ist eine ausdrücklich manuelle Korrektur. |
| `revision` | Positive ganze Zahl bis 2147483647. Gemeinsam unter Firestore-Versionsvorbedingung fortschreiben; lokale Revisionsräume sind getrennt. |
| `updatedUtc` | UTC-Zeitstempel als ISO 8601 mit `Z` und höchstens sieben Nachkommastellen, Information, niemals alleiniger Konfliktentscheid. |

JSON ist höchstens 8192 UTF-8-Bytes groß. Doppelte Schlüssel, ungültige Werte und widersprüchliche Kombinationen werden abgelehnt. Unbekannte zusätzliche Felder benötigen zunächst eine abgestimmte Schemaerweiterung.

`estimated` besitzt Marke, automatische Herkunft und Verfahrens-/Modellversion. Studio kennzeichnet den Countdown als automatisch/ungefähr. `corrected` besitzt Marke und manuelle Herkunft. `candidate` und `uncertain` dürfen einen vorläufigen Zeitpunkt enthalten, erlauben aber **keinen positiven Countdown für freie Sprechzeit**. `not-detected-in-scan` und `unavailable` besitzen keine Marke. Bei `unavailable` sind auch Methode, Analyseversion und Modellhash null, der Analyseumfang ist 0. Für reine lokale Titel gilt dasselbe Schema und später dieselbe freigegebene Analysekomponente, kein unvereinbares Zweitverfahren.

## Führende Quelle, Revision und Vorrang

Führend ist das kleine **`ramp`-Mapfeld am bestehenden `musikredaktion_catalog/{catalogId}`**, inhaltlich derselbe Datensatz wie der Dateitag. Clients schreiben den Katalog nicht direkt; Änderungen laufen ausschließlich über die Function `syncSharedMusic` (Vorgang `setRamp`). Die vorhandene Katalogrevision (`updateTime`) ist die Schreibvorbedingung, und `revision` wird genau um 1 fortgeschrieben. Ein während der Analyse geänderter Audiohash oder Ramp-Stand verhindert ein veraltetes Überschreiben. Gleichzeitige unterschiedliche Änderungen werden als Konflikt erhalten, nicht anhand der PC-Uhr entschieden. Übrige Katalogänderungen werden zusammengeführt und lassen das `ramp`-Feld unberührt.

Vorrang zwischen zwei gültigen Angaben derselben Audiospur, in dieser Reihenfolge:

1. **Manuell schlägt automatisch:** Eine manuelle Korrektur (`origin` `manual`) wird nie durch eine automatische Analyse ersetzt, gleich ob die beiden Angaben `shared` oder `local` sind. Der Server lehnt eine automatische Angabe über einer gemeinsamen manuellen Korrektur ab (`ramp_manual_protected`).
2. **Gemeinsam vor lokal:** Sonst wird eine bestätigte gemeinsame Fassung einer eigenen lokalen Analyse vorgezogen.
3. **Neuere Revision vor älterer:** Innerhalb desselben Geltungsbereichs gilt die höhere Revision. Gleiche Revision mit abweichendem Inhalt ist ein Konflikt.

Ein geänderter Audiohash nach Schnitt, Gain oder anderer Aufnahme bedeutet veraltet und erneute Analyse; Titelgleichheit heilt diesen Zustand nicht. Ein fehlender oder ungültiger Tag ist unbekannt. Ein gültiger zuletzt synchronisierter Tag bleibt offline nutzbar, ist aber kein Nachweis für die aktuelle Cloud-Revision.

## Dateitag und lokaler Abgleich

Der Tag-Hüllenabgleich ([SharedAudioMetadata.cs](../musikredaktion/project/MischWerk.Musikredaktion/Services/SharedAudioMetadata.cs)) überträgt Prefix und Suffix zusammen bis 65536 Bytes als Katalogmetadaten. Größere Cover-Tags sind der Grund, Ramp nicht ausschließlich daran zu koppeln: Der gezielte Ramp-Abgleich ändert nur den eigenen TXXX-Frame und erhält fremde Tags. Audiospur, vorhandenes Storage-Objekt und Katalogkennung bleiben gleich; kein erneutes Kodieren und kein Vollupload für eine Ramp-Marke.

Das lokale [Manifest](../musikredaktion/project/MischWerk.Musikredaktion/Services/SharedMusicManifest.cs) hält lokale Dateiprüfsumme, übernommene zentrale Dateifassung und übernommene Ramp-Revision getrennt. Ein Ramp-Patch ändert die lokale Dateiprüfsumme und wird weder als neue Audiodatei noch als neue fremde Metadatenveröffentlichung zurückgesendet. Der Empfänger prüft die konkrete Audioidentität, arbeitet mit einer temporären lokalen Kopie, prüft vor dem Austausch erneut die unveränderte Ausgangsdatei und speichert neue lokale Prüfsumme und bestätigte zentrale Revision.

## Rechte

Empfang und Lesen haben alle aktiven Arbeitskonten. Gemeinsame Ramp-Änderungen verlangt das zentral vergebene Recht `musicMetadataEdit`; Grundlage ist der Rechtevertrag in [MUSIC_PERMISSIONS.md](../android-radio/project/docs/MUSIC_PERMISSIONS.md). Ohne passende Freigabe funktioniert die lokale Änderung normal und bleibt erhalten; die Oberfläche zeigt dafür keine Schalter oder Hinweise. Die technische Unterscheidung `shared`/`local` ist kein Bedienweg.
