# Sendungsführung und Wünsche über Firebase

Das Live Studio verwendet Vertrag 2. Drahtformat, Operationen, Fristen, Fehlercodes und Wunschaktionen legt allein der führende [Studio-Sendungsvertrag](../../android-radio/docs/STUDIO-SENDUNGSVERTRAG.md) fest; die synthetischen gemeinsamen Beispiele liegen unter [studio-v2.json](../../android-radio/firebase/test-support/studio-v2.json). Live Studio hält keine eigene Kopie davon. Backend, Rechte und Bereitstellung betreut ausschließlich der Bereich project/android-radio. Dieses Dokument beschreibt nur, wie das Studio den Vertrag umsetzt und bedient. Eine lokale Studio-Prüfung aktiviert keinen produktiven Datenweg.

## Sendung und Öffentlichkeit

Die Firebase-Anmeldung und das vollständige Konto-/Profilsystem werden vor Freigabe der Toolansicht geprüft. Währenddessen ist die Toolansicht verborgen und inert. Ein Fehler bleibt in der Anmeldung mit einer Wiederholungsmöglichkeit erreichbar; Mikrofonvorbereitung folgt erst nach Freigabe.

Vor dem regulären MischWerk-Sendestart reserviert der Hauptprozess eine private Sitzung. Er vergleicht das tatsächliche Encoderziel mit dem zentralen eigenen DJ-Zugang und bindet dessen Dokumentversion (`targetBindingRevision`). Unveränderte Zugangsdaten erzeugen keine neue Dokumentversion. Zusätzliche manuelle Streamprofile bleiben unabhängig und aktivieren keine öffentliche MischWerk-Sendung.

Während eines bewusst ausgelösten Starts erhält renewReservation die noch ungestartete Reservierung alle zehn Sekunden, auch bei längeren AutoDJ-Countdowns. Erst Source-Handshake und aktueller PCM-/MP3-Fortschritt bestätigen die öffentliche Sendung und öffnen die Wunschbox. Das freiwillige Thema wird ausschließlich über Firebase veröffentlicht; Titel- und Jingle-Metadaten des Audiostreams bleiben getrennt.

Vor dem Sourceaufbau wird die noch gültige Reservierung erneut serverseitig verlängert und damit die Zielbindung überprüft. Beim AutoDJ geschieht dies im Vorbereitungsfenster vor der zeitkritischen Anmeldung. Abgelaufene Reservierungen oder inzwischen geänderte zentrale Sendezugänge verhindern diesen Start.

Während der Sendung sind Thema und Wunschbox im Studio bedienbar. Bestätigter Zustand, ausstehende Änderung und Fehler bleiben unterscheidbar. Eine geschlossene Wunschbox sperrt neue Einreichungen, erhält aber die vorhandene Wunschliste und ihre Bearbeitung.

Der Wunschbox-Schalter im Crossfade-Stil steht oben in derselben Musikwünsche-Card, mit einer Trennlinie zur Liste. Er bleibt außerhalb des Listen-Scrollbereichs erreichbar und zeigt erst bestätigte Änderungen. Fehlende Bestätigung wird ausdrücklich als unbekannter Zustand angezeigt. Späte Antworten nach Unterbrechung oder Kontowechsel dürfen keine Freigabe wiederherstellen.

Das gespeicherte Vorbereitungsthema ist ein eigener lokaler Zustand. Ein offener Entwurf ersetzt es nicht. Erst die bestätigte Übernahme speichert die Auswahl; Neustart und Startabbruch erhalten sie. Die Sendethema-Card steht rechts neben den Decks über der Wunschbox. Der Stift bearbeitet das Thema direkt in dieser Card; die Sendevorbereitung enthält kein zweites Themenfeld. Alle drei Überschriften Sendethema, Wunschbox und Musikwünsche besitzen dieselbe Schriftgröße. OFFLINE/ON AIR steht ausschließlich oben im Kopfbereich. Nur ausstehende Bestätigung oder tatsächliche Probleme erzeugen einen zusätzlichen Hinweis bei der Wunschbox. Die Anzeige verwendet erst bei bestätigter Sendung das öffentlich bestätigte Thema; lange Themen werden mehrzeilig dargestellt und bleiben bei begrenzter Höhe zugänglich.

## Audiofortschritt und Unterbrechung

BroadcastSession beobachtet nach dem Source-Handshake vollständige PCM-Frames sowie MP3-Nutzbytes nach erfolgreichem lokalem Socket-Schreibabschluss; Stille zählt. Jede neue Source-Verbindung erhält eine neue Verbindungsgeneration. Rückstau bleibt im begrenzten Schreibpfad erhalten. Eine spätere Ablehnung nach 100 Continue entzieht die Bestätigung.

Die Lebenszeichen kommen aus dem Hauptprozess; Unterbrechungen meldet er mit suspend. Nach Fristablauf reserviert dieselbe laufende Audiositzung automatisch erneut, sofern aktuelle Rechte, gültiges Ziel und frischer Nutzfortschritt vorliegen. Eine andere gültige DJ-Sendung wird nicht übernommen; Decks, Encoder und Intro werden nicht neu gestartet. Audio läuft bei späterem Firebase-Ausfall unabhängig weiter. Ein lokaler Nachweis beweist keinen unabhängigen Anbieterempfang oder Hörbarkeit.

Reguläres Ende schließt die öffentliche Sitzung nach Outro und tatsächlichem Trennen. Sofortiges Ende trennt unmittelbar. Der Abbruch einer noch ungestarteten Reservierung erzeugt keine öffentliche Endeankündigung. Unklare Mutationen bleiben im privaten kontogebundenen Profil mit derselben Anfragekennung zur Belegabfrage vorgemerkt.

## DJ-Übergabe

Der nächste DJ bereitet sein Thema sowie optionale Jingles vor und nimmt das benannte Angebot an. Seine private Kandidatenreservierung erlaubt eine stumme Source-Verbindung; eigene Lebenszeichen verlängern ausschließlich diese Kandidatenreservierung. Der bisherige DJ bleibt bis zum alten Outro verantwortlich.

Nach altem Outro und Trennen überträgt Firebase Verantwortung, Thema und Wunschregie atomar. Die vorbereitete Wunschboxauswahl wird mit der bestätigten Übernahme atomar übernommen; eine ausgeschaltete Wunschbox öffnet sich auch vorübergehend nicht. Erst der bestätigte Transfer gibt das neue Intro frei; zusätzlich schützt der Hauptprozess das Entstummen. Bei unklarem Ausgang bleibt der Empfänger stumm und fragt denselben Transfer ab. Eine verspätete Antwort darf weder das Intro wiederholen noch alte Wiedergabe neu starten. Die zentrale Wunschliste bleibt erhalten; lokale Musikwarteschlangen bleiben je Konto getrennt.

## Bidirektionale Wunschregie

Firebase führt die einzige maßgebliche Wunschqueue. Knuddels liefert seine eigenen Hörerwünsche über den vorhandenen signierten Transport und liest bestätigten Status aus dessen Antwort. Studio benötigt weder Knuddels-Anmeldung noch Channelanwesenheit und sendet keine eigenen Knuddels-Nachrichten.

Der Abruf verwendet die revisionsgebundenen queuePage-Seiten des Vertrags. Alle fünf Sekunden läuft genau ein asynchroner Abgleich; ein bestätigtes unchanged erhält den lokalen Bestand, und erst ein vollständiger konsistenter Seitenlauf übernimmt einen neuen Token. Freigabe-/Identitätswechsel verwerfen Cache und Token einschließlich verspäteter Antworten. Ein Revisionskonflikt verwirft alle Teilseiten und beginnt den Abgleich neu. Erst der vollständige Stand ersetzt die Anzeige. Herkunft darf bei importierten Altbeständen unbekannt bleiben. Reihenfolge und absolute Plätze folgen der zentralen Ankunftsfolge; fehlende Einträge einer Teilseite sind kein Löschbefehl.

Nur die aktuell gültige eigene Live-Verantwortung erlaubt diesen privaten Abruf. Inaktive DJs und stumme Kandidaten zeigen einen neutralen inaktiven Zustand; Verlust oder Kontowechsel leert den privaten Cache. Es gibt keinen direkten Firestore-Ersatzabruf.

Ohne eigene bestätigte Sendung erfolgen weder Queueaufruf noch leere Belegabfrage. Ein vorhandener eigener Auftrag darf weiterhin über seine Kennung abgefragt werden. Fehlende Broadcast-Schnittstelle, nicht unterstützte Version oder älterer Statusvertrag ergeben eine neutrale Verfügbarkeitsmeldung. Echte Berechtigungsfehler bleiben Fehler. Das lokale Auftragsjournal bleibt erhalten; kein V1-Fallback, automatischer Neuversand oder erfundener Abschluss. Ein bestätigter Auftrag wird lokal erst nach dem vollständigen zulässigen Listenabgleich übernommen.

Die drei Vertragsaktionen accept, prepare und done erscheinen als „Annehmen“, „Vorbereitung“ und „Gespielt“ direkt mit Icons und sichtbaren Beschriftungen; es gibt kein Aktionsmenü, kein Sortieren und keinen Einfügeanker. Historisches playing wird als Vorbereitung angezeigt; discarded, entfernt oder abgelaufen erscheint nie als gespielt. Frühere defer-/playing-/discard-Belege bleiben lesbar, werden aber nicht erneut eingereicht oder in done umgedeutet. Aufnahmeauswahl, lokale Musikwarteschlange und Deck-Erkennung bleiben getrennt vom bestätigten Wunschstatus. Mehrere mögliche Aufnahmen werden nicht still zugeordnet.

Offene Aktionsbelege werden separat jede Sekunde geklärt; ohne offenen Auftrag erfolgt keine sekündliche zusätzliche Belegabfrage. Virtuelle Zeitprüfungen sind keine gemessene produktive Eingangslatenz.

Nach dauerhaftem Firebase-Commit und bestätigtem Listenabgleich wird eine gewählte Aufnahme genau einmal am Ende der lokalen Musikwarteschlange ergänzt. Reine Annahme ohne Aufnahme bleibt möglich. Rückmeldungen stehen beim betroffenen Wunsch; Verbindungsprobleme stehen separat. Ein lokaler Speicherfehler nimmt keinen Cloudcommit zurück, sondern erhält die Wiederaufnahme. Kontowechsel verwerfen vorige Oberflächenantworten.

## Prüfung und Grenzen

Lokale Prüfungen: `tests/funktionen/sendung/` (`sendefortschritt`, `studio-vertrag`, `wiederherstellung`, `studio-verfuegbarkeit`, `sendungsvorbereitung`), `tests/funktionen/wunschregie/wunschaktionen.test.js` sowie die echte isolierte Electron-Oberfläche in `tests/funktionen/oberflaeche/`. Der Studio-Vertragstest prüft unter anderem 270 Wünsche, vollständigen Neustart des Seitenabrufs nach Konflikt und die Klärung einer verlorenen Reservierungsantwort. `studio-verfuegbarkeit.test.cjs` prüft die tatsächlichen IPC-Handler mit synthetischer HTTP-Grenze, fehlende/ältere Schnittstellen, erhaltene Aufträge und verspätete Schalterantworten. Der Pakettest prüft diese HTTP-Gegenbeispiele im wirklichen Hauptprozess vor einem Sourceaufbau. Das sind lokale Prüfungen mit synthetischen Antworten, keine produktive Backendabnahme.

Die gemeinsame Integration wird über `tests/hilfen/studio-v2-integration.cjs` (Aufruf und Eingaben in [ENTWICKLUNG.md](ENTWICKLUNG.md#gemeinsamer-vertrag-2-pakettest)) mit führenden Fachhandlern, Auth-/Firestore-Emulatoren, isolierten Studio-Prozessen und lokalem Sendeserver geprüft. Die normalen UI- und Paketprüfungen decken die aktuelle Dreistufenbedienung, Kontentrennung, Quellenausfälle und verspätete Antworten ab. Ablage und Grenzen aktueller Prüfergebnisse beschreibt [ENTWICKLUNG.md](ENTWICKLUNG.md#grenzen-der-prüfungen); alte Einzelmessungen oder nicht mehr vorhandene build-Dateien sind kein aktueller Nachweis.

Der Handleradapter verwendet die führenden Fachhandler und echte lokale Auth-/Firestore-Dienste. Die deployte Functions-Middleware, App Check, echte Providerannahme und externe Hörbarkeit sind damit nicht abgenommen. Mikrofon und Anmeldung werden am isolierten Paketübergang synthetisch bereitgestellt, die Konto-ID-Tokens stammen aus dem Auth-Emulator. NAudio, FFmpeg, PCM und Source-Sockets laufen tatsächlich. Persönliche Profile, Musik, Installation und produktive Dienste bleiben unverändert. Bereitstellung, Installation und Veröffentlichung bleiben getrennte Aufträge.
