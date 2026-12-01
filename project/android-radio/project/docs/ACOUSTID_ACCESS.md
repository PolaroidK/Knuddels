# Gemeinsamer serverseitiger AcoustID-Zugang

Stand: 16. November 2026. Der ausdrücklich vom Nutzer bereitgestellte Anwendungsschlüssel ist mit einer öffentlichen Dokumentationsprobe als gültig bestätigt und als Version 1 von `ACOUSTID_APPLICATION_KEY` im bestehenden Secret Manager des Projekts `radio-mischwerk` übernommen. Die Originaldatei ist unverändert; keine zusätzliche lokale Klartextkopie wurde angelegt. Der neue Endpunkt ist produktiv bereitgestellt, sein vollständiges Quellarchiv ist geprüft. Der normale Redaktionsclient ist als getrennte Folgeausgabe persönlich installiert; Anmeldung, Einstellungen und bestehende Musikdateien sind erhalten.

## Nutzung und Zugriff

Ein einmaliger MischWerk-Anwendungszugang dient allen gültig eingerichteten aktiven Arbeitskonten. Maßgeblich ist die bestehende zentrale Zuordnung mit `version=1`, positiver `revision` und `enabled=true`; die Grundfähigkeit `musicUse` genügt. Keines der drei gemeinsamen Musik-Schreibrechte ist erforderlich. Hörer ohne Arbeitszuordnung, pausierte Konten und ungültige beziehungsweise widerrufene Anmeldungen werden abgewiesen. Es gibt kein neues Rechtekästchen und keinen Schlüssel-/Entwicklerdialog für DJs.

Die Redaktion berechnet Chromaprint lokal. Firebase empfängt nur Fingerprint, notwendige Dateidauer und Anfragekennung; ganze Audiodateien werden nicht übertragen. Der Anwendungsschlüssel bleibt im Backend. Ein persönlicher AcoustID-Submit-/Benutzerschlüssel und das Einreichen neuer Fingerprints sind nicht Bestandteil dieser Schnittstelle. Die [offizielle AcoustID-Dokumentation](https://acoustid.org/webservice) unterscheidet Anwendungs- und Benutzerschlüssel; sie beschreibt die kostenlose nichtkommerzielle Nutzung und höchstens drei Anfragen pro Sekunde.

## Bestehende Infrastruktur und führende Quellen

`lookupMusicFingerprint` gehört zur vorhandenen Codebase `desktop-admin` in `europe-west3`. Endpunkt:

`POST https://europe-west3-radio-mischwerk.cloudfunctions.net/lookupMusicFingerprint`

Authentisierung erfolgt wie bei den anderen Desktop-Endpunkten über `Authorization: Bearer <Firebase-ID-Token>`, mit Widerrufsprüfung. Dies ist kein Callable. Lesen der Arbeitsfreigabe und zentrale Aufrufbegrenzung laufen serverseitig. Die vorhandene Laufzeitidentität besitzt ausschließlich am neuen Secret die zusätzlich benötigte `roles/secretmanager.secretAccessor`-Bindung.

- [fingerprint-http.js](../firebase/functions-desktop/fingerprint-http.js): HTTP-, Authentisierungs-, Abbruch- und Fehlergrenze.
- [fingerprint-contract.js](../firebase/functions-desktop/fingerprint-contract.js): begrenzte Eingabe und Ausgabe der tatsächlichen Kandidaten.
- [fingerprint-lookup.js](../firebase/functions-desktop/fingerprint-lookup.js): ausschließlich AcoustID-Lookup, Zeit- und Antwortgrenzen, keine Schlüsselweitergabe.
- [fingerprint-lease.js](../firebase/functions-desktop/fingerprint-lease.js): gemeinsame transaktionale Begrenzung.
- [fingerprint-emulation.js](../firebase/functions-desktop/fingerprint-emulation.js): ausdrücklich isolierter Demo-/Loopback-Prüfweg.

## Vertrag

Die JSON-Anfrage enthält genau drei Felder:

| Feld | Bedeutung und Grenze |
| --- | --- |
| `requestId` | Konkrete UUID mit Bindestrichen. |
| `fingerprint` | Lokal erzeugter Chromaprint-Text, höchstens 131072 Base64URL-Zeichen; korrektes terminales Padding mit höchstens zwei `=` wird ebenfalls akzeptiert. |
| `duration` | Gerundete vollständige Dateidauer in ganzen Sekunden, 1 bis 604800; die lokale Analyseprobe kann kürzer sein. |

Unbekannte beziehungsweise doppelte JSON-Schlüssel und Audiodatenfelder sind ungültig. Die HTTP-Eingabe ist zusätzlich auf 200000 Bytes begrenzt. Der Dienst sendet einen HTTPS-POST ausschließlich an `https://api.acoustid.org/v2/lookup`. Der logische `meta`-Wert ist die Leerzeichenliste `recordings isrcs`; korrektes Formular-Encoding ergibt auf der Leitung `meta=recordings+isrcs`. Ein literales Plus im logischen Wert wäre falsch. Der Schlüssel steht im Formularinhalt, nicht in einer Anfrage-URL.

Erfolg enthält `status: "ok"`, `results`, die unveränderte `requestId` und `duration` sowie `fingerprintSha256` als kleingeschriebenen SHA-256 über die genaue gesendete UTF-8-Fingerprintzeichenkette. Erhalten bleiben Ergebnis-ID und Score, Recording-ID, vorhandene Titel-/Dauerwerte, Künstlernamen und -IDs sowie vorhandene ISRCs. Die Dauer einer Anbieteraufnahme darf endliche Bruchsekunden enthalten; allein die angefragte Dateidauer ist ganzzahlig. Fehlende Felder werden nicht erfunden. Überlange oder beschädigte Kandidatenantworten werden abgewiesen und nicht durch Kürzen scheinbar eindeutig gemacht.

Der Client prüft zusätzlich den ursprünglichen Dateihash vor/nach der Fingerprintbildung und vor Übernahme des Ergebnisses. Eine Antwortbindung bestätigt den technischen Auftrag, nicht die korrekte Zuordnung einer Musikaufnahme. Mehrere oder unsichere Treffer bleiben Kandidaten. Die synthetische produktive Probe ergab erwartungsgemäß null Treffer und belegt keine bessere Trefferquote.

| HTTP / `error.code` | Behandlung |
| --- | --- |
| 400 `invalid_lookup` | Ungültige Eingabe; keinen automatischen Wiederholungszyklus starten. |
| 401 `unauthenticated` | Bestehenden geschützten Anmeldeweg verwenden. |
| 403 `permission_denied` | Keine aktive Arbeitszuordnung; lokale Arbeit und andere erlaubte Quellen erhalten. |
| 429 `lookup_busy` | `error.retryAfterMs` und HTTP-`Retry-After` beachten; lokale Warteschlange pausiert begrenzt. |
| 499 `lookup_cancelled` | Lokaler Abbruch; Ergebnis verwerfen. |
| 502 `lookup_unavailable` | Keine gültige Anbieterantwort; keine Aufnahmebestätigung ableiten. |
| 503 `lookup_not_configured` / `lookup_unavailable` | Zugang oder Dienst vorübergehend nicht nutzbar; keine eigene DJ-Schlüsseleinrichtung verlangen. |
| 504 `lookup_timeout` | Zehn-Sekunden-Grenze für Anbieteranfrage einschließlich Antwortlesen. |
| 500 `internal` | Technischer Dienstfehler ohne Rohdaten oder Geheimnisse. |

Ein Clientabbruch beendet den laufenden Anbieterabruf. Anbieterfehler, URLs, Formulare, vollständige Fingerprints und Schlüsselwerte werden nicht als Fehlerantwort oder Diagnose ausgegeben. Anbieter- und Clientantworten sind auf 1 MiB begrenzt.

## Gemeinsame Grenzen und Verbrauch

Alle Konten teilen eine einzige transaktionale Lease unter dem ausschließlich serverseitig zugänglichen `musicResearchLimits/acoustidLookup`. Maximal ein Anbieteraufruf läuft gleichzeitig. Nach Abschluss gilt mindestens 400 ms Abstand; ein Anbieter-429 verlängert die gemeinsame Pause. Eine abgelaufene Lease ist nach 15 Sekunden übernehmbar; eine alte Freigabe kann keine neuere Lease löschen. Das überschreitet die gemeinsame AcoustID-Grenze von drei Anfragen/Sekunde nicht.

Produktiv bestätigt sind Node.js 22, höchstens eine Instanz mit Parallelität 1, keine Mindestinstanz, 256 MiB, eine CPU und 30 Sekunden Function-Laufzeit. Ein regulär abgeschlossener Lookup benötigt typischerweise vier Firestore-Dokumentlesevorgänge und zwei Schreibvorgänge für Freigabe/Lease; Transaktionswiederholungen können zusätzliche Zugriffe verursachen. Die Schlüsselverwendung erfolgt aus der injizierten Secret-Umgebung, nicht durch einen eigenen Secret-Manager-Abruf je Lookup.

Die vorhandenen Quoten von Cloud Run, Secret Manager und Firestore wurden schreibfrei vollständig paginiert gelesen. Quoten sind keine Verbrauchs- oder Kostenmessung. Es wurde kein AcoustID-Abonnement und kein neuer Firebase-Tarif eingerichtet. Die zusätzlichen serverlosen Aufrufe und Datenbankzugriffe bleiben nutzungsabhängiger Verbrauch im bestehenden Firebase-Projekt.

## Geschützte einmalige Einrichtung

Der Owner stellt die Datei außerhalb des Repositories bereit. Aus dem Repository-Stamm übernimmt `node project/tools/provision-acoustid.cjs install "<lokale Datei>"` genau diesen ausdrücklich gewählten Anwendungsschlüssel. Der Platzhalter muss ersetzt werden. `check` statt `install` prüft Quelle und Erreichbarkeit ohne neue Secret-Anlage. Pro Werkzeuglauf erfolgt genau eine Lookup-Probe mit dem öffentlichen Dokumentationsfingerprint, keine persönliche Musikübertragung. Die Datei wird als Daten gelesen und unverändert erhalten; Werte erscheinen weder als Befehlsargumente noch in Protokollen oder Prüfberichten. Eine vorhandene andere Anwendungsbindung wird nicht automatisch ersetzt.

Die gezielte Bereitstellung lautet aus `project/firebase/`: `node ../tools/node_modules/firebase-tools/lib/bin/firebase.js deploy --only functions:desktop-admin:lookupMusicFingerprint --project radio-mischwerk --non-interactive`. Reale Schlüssel gehören ausschließlich in Secret Manager; `.env*` und `.secret.local` werden aus dem Desktop-Quellarchiv ausgeschlossen. Bestehende individuelle DPAPI-Konfiguration bleibt erhalten und ersetzt die gemeinsame Einrichtung nicht.

## Nachweise und lokale Prüfung

Nach der Musikrechtephase waren 30 Functions aktiv, nach dem getrennten Vorher-/Nachher-Abgleich für den Lookup genau 31; dabei blieben alle bisherigen Aktualisierungszeiten, Regeln, Hosting, Zuordnungen und Musikobjekte unverändert. Das neue Archiv stimmt in allen 17 Laufzeit-/Paketdateien mit den Quellen überein und enthält keine lokale Schlüssel- oder Emulatorkonfiguration.

74 Desktop-Backendtests und 151 echte Auth-/Firestore-/Storage-Prüfungen bestanden. Der C#-Adapter wurde mit zwei getrennten Emulatorprofilen geprüft: aktives Konto ohne Schreibflags erfolgreich, pausiertes Konto gesperrt; außerdem echte Drosselung und Abbruch. Eine produktive C#-Probe verwendete eine synthetische lokale Aufnahme, den vorhandenen geschützten Account und echte lokale Chromaprint-Bildung; Anfragebindung, unveränderte Quelldatei und unveränderte persönliche Sitzung sind bestätigt.

Der anschließende Vergleich mit echter Musik deckte zwei korrigierte Formatfehler auf: ein fälschlich literales Plus in der Metadatenauswahl lieferte Trefferkennungen ohne Aufnahmeangaben; tatsächliche Aufnahmedauern mit Bruchsekunden wurden zu streng validiert. Formular- und Mehrkandidatentests mit Dezimalsekunden sichern beides ab. Die öffentliche Anbieterreferenz liefert mit dem vorhandenen Anwendungsschlüssel zwei tatsächlich nutzbare Aufnahmen und besteht dieselbe Antwortvalidierung. Ausschließlich der Lookup wurde danach aktualisiert; der erneute Quellarchiv-/Bestandsabgleich bestätigt unveränderte übrige 30 Functions und Geschäftsdaten.

Der wiederholte echte Vergleich mit acht identischen nativen Fingerprints bestätigt im normalen C#-Adapter für jede Probe exakt dieselbe Menge von Aufnahme-IDs wie im Picard-Direktadapter: 0, 11, 11, 45, 5, 0, 7 und 45 einzigartige Aufnahmen. Alle sechs positiven Proben erhalten die tatsächlichen Bruchsekunden. Originale und Arbeitskopien blieben unverändert. Das bestätigt die behobene Datenübertragung und Validierung; eine große Kandidatenmenge belegt allein keine eindeutige oder richtige automatische Songzuordnung.

Die persönliche Proxy-Clientausgabe wurde geprüft: alle 595 installierten Dateien stimmen, die 123 Profildateien waren vor dem Start unverändert, die Anmeldung wurde wiederhergestellt und 1055 Musikdateien blieben bytegleich. Der anschließende Abgleich übertrug keine Audiodaten. Der Installer hat SHA-256 `876a0a3e70e33865e282110e0926499bf2e2808f8736b766820731cdb2d10750`. Die reine kompatible Backendkorrektur erfordert keinen erneuten Clientinstaller.

Für den wiederholbaren lokalen Lookup-Prüfweg zuerst `node project/tools/fingerprint-fixture.cjs` starten, dann den isolierten Viererstack mit `project/tools/Start-MusicPermissionsIntegration.ps1 -FingerprintFixture`. Der Schalter erzeugt ausschließlich klar synthetische, ignorierte lokale Overrides und erhält abweichende vorhandene Konfiguration. Der Demo-Code verwendet nur den ausdrücklich gewählten Loopback-Dienst; ohne passende Demo-Konfiguration erfolgen keine externen Lookups. Der Prüfdienst auf `127.0.0.1:19699` bietet einmalige Modi über `/control` und reine Zähler/Startzeiten über `/stats`. Er ersetzt weder eine echte Anbieterprobe noch die getrennte Aufnahme-/Trefferqualitätsprüfung.
