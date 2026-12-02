MischWerk Musikredaktion 1.2

MischWerk Musikredaktion verbindet den gemeinsamen Musikbestand mit Download,
Aufbereitung und lokalem Musikschnitt in einer Windows-Anwendung. Die Produktversion
ist **1.2**; Produktkennung, Einstellungen und Musik bleiben erhalten.

Der Release gehört zum Tag **musikredaktion/v1.2** im gemeinsamen Repository
`Knuddels`. Der Tag löst ausschließlich Build, Prüfung und
Veröffentlichung dieses Bereichs über die Monorepo-CI
`.github/workflows/musikredaktion-ci.yml` aus; die Repositorysichtbarkeit bleibt privat.

Neu in 1.2: Der gemeinsame Musikkatalog liegt dauerhaft in einer lokalen
SQLite-Datenbank. Nach dem Programmstart, einer Offlinezeit oder einer
Verbindungsunterbrechung werden nur die seitdem geänderten Titel aus Firebase
nachgeholt; eine Zählprüfung erkennt fehlende Einträge und führt dann zum
vollständigen Abgleich. **Synchronisieren** fragt den Katalog weiterhin
vollständig ab; täglich geschieht das automatisch beim nächsten Abgleich.
Anzeige und Suche halten keine MP3-Tag-Hüllen mehr im Arbeitsspeicher; sie
werden nur für tatsächlich übernommene oder veröffentlichte Titel geladen.
Automatische Neuversuche enden nicht mehr in einer endlosen Schleife,
dauerhafte Fehler bleiben unter **Offene Abgleiche** sichtbar, und entfernte
Titel werden im Cloud-Speicher nur einmal aufgeräumt. Ein begrenztes lokales
Messprotokoll zählt die Cloudzugriffe je Abgleich.

Fehlerprotokolle sind begrenzt: ein Protokoll je Lauf mit den letzten
200 Einzelmeldungen, aufbewahrt werden die neuesten 50 Läufe. Ältere eigene
Protokolle werden im Hintergrund entfernt.

In der **Aufbereitung** bestätigt ein vollständig erfolgreicher Lauf seine
Angaben automatisch. Bereits fertige, unveränderte Dateistände werden ohne
erneute Recherche oder Audiobearbeitung übernommen. Nach einer Korrektur ist
der Titel wieder offen; erst erneutes erfolgreiches **Bereinigen** erzeugt
wieder den Status **Fertig** und die dauerhafte Bestätigung. Offene Angaben
und Fehler bleiben zur Prüfung stehen.

Manuell bearbeitete Titel, Interpreten, Genres und Jahre bleiben beim
**Bereinigen** vor Online-Ersatz geschützt, auch beim erneuten Einlesen und
Wiederholen. Offene Tabelleneditoren werden vor dem Start übernommen.
Genrebezeichnungen wie **Pop-Rock** und **Dance-Electro-Pop** bleiben erhalten;
HTML-Zeichenreferenzen und äußerer Leerraum werden bereinigt. Bewusst geleertes
Genre oder Jahr werden nicht erneut online gesetzt. Der Status nennt fehlende
Angaben ausdrücklich, auch bei zusätzlich offener Namensprüfung. Nachgestellte
ID3v2.4-Tags lösen keinen falschen Audiospurfehler mehr aus; tatsächliche
Audioänderungen werden weiterhin zurückgewiesen.

Lokal entfernte Cloud-Titel lassen sich über **Alle auswählen** und
**Auswahl herunterladen** gezielt wiederherstellen. Eine aktive Suche begrenzt
die Gesamtauswahl auf ihre Treffer. **Synchronisieren** stellt alle fehlenden
Cloud-Titel ausdrücklich wieder her; Hintergrundläufe respektieren lokale
Entfernungen weiterhin. Die neuesten Cloud-Tags und Prüfbestätigungen werden
auch beim erneuten Download übernommen.

**Auswahl herunterladen** prüft unveränderte Nachbartitel nicht erneut
vollständig. Reine Dateiumbenennungen, Unterordnerwechsel und geänderte
Groß-/Kleinschreibung erreichen vorhandene Empfänger ohne Audioübertragung.
Belegte Ziele und gesperrte Dateien bleiben geschützt; Titelkennungen, Tags,
Prüfbestätigungen und Ramp-Marken bleiben erhalten.

**Offene Abgleiche** zeigt alle betroffenen Titel mit vollständiger Ursache
und relativer Datei dauerhaft an. Die Liste bleibt nach einem Neustart erhalten.
Einzelne oder alle offenen Vorgänge können gezielt wiederholt werden;
ungewählte Fehler werden nicht fälschlich als erledigt angezeigt.

**Pause**, **Fortsetzen** und **Abbrechen** steuern den Cloudabgleich an
sicheren Titelgrenzen. Bis zu drei bereits laufende Titel werden noch vollständig
bestätigt. Pause erhält offene Wünsche auch nach einem Neustart; Abbrechen
verwirft die offenen Wünsche und hält die Automatik an. Lokale Änderungen
während einer Pause werden beim Fortsetzen berücksichtigt, auch mit erhaltenem
Dateidatum. Neue oder korrigierte Tags und Ramp-Marken mit dem passenden
Musikdatenrecht erreichen auch bereits vorhandene Titel anderer Redaktionen
automatisch, ohne erneute Auswahl oder Audioübertragung.

Der gemeinsame Musikabgleich überträgt bis zu drei unabhängige Dateien
gleichzeitig, beim Hochladen und Herunterladen. Gleiche Titelkennungen und
kollidierende Empfangsziele bleiben nacheinander geschützt. Neue Titel benötigen
keinen absichtlich fehlschlagenden Katalogversuch; erfolgreiche Bestätigungen
werden einmal gelesen. Offene Veröffentlichungen behalten ihre Kennung auch
nach Abbruch, Neustart oder einer Änderung während der Serverbestätigung.
Downloadgröße, Prüfsumme, lokale Änderungen und serverseitige Versions- und
Rechteprüfung bleiben verbindlich.

Automatische Abgleiche prüfen bekannte unveränderte Dateien nicht erneut inhaltlich.
Fehlerwiederholungen wählen nur offene Änderungen; temporäre Aufbereitungsdateien
gehören weder zum gemeinsamen Musikbestand noch zur Bibliotheksprüfung. Eine
ausdrückliche Synchronisierung bleibt als vollständige Inhaltsprüfung verfügbar.
Nach einem kontrolliert geleerten Katalog veröffentlicht die Hauptbibliothek ihre
bekannten Originale unter denselben Titelkennungen erneut. Prüfbestätigungen,
bereits erfolgter Gain und Ramp-Marken bleiben dabei erhalten, einschließlich
bestätigter MP3s mit großen Covern.

Neue MP3-Kopien werden zusätzlich anhand ihrer MPEG-Nutzdaten ohne Gainbits
verglichen, auch nach der Bereinigung. Eindeutige Dubletten kommen in den
Papierkorb; die bestätigte vorhandene Fassung und ihre Kennung bleiben bestehen.
Bereits veröffentlichte zusätzliche Kennungen kann die Bibliotheksleitung über
den geschützten Entfernungsvorgang samt Storage-Fassung aufräumen. Abweichende
Audiofassungen, manuelle Angaben und gleichzeitige Änderungen bleiben geschützt.

Der aktuelle gemeinsame Cloudstand aktualisiert auch die veralteten Angaben
bereits vorhandener und früher bestätigter Bibliotheken. Unveränderte alte
Kopien schreiben keine alten Daten zurück, auch mit allen Musikfreigaben.
Frühere Originaldownloads werden selbst ohne lokales Manifest sicher erkannt.
Gleichzeitige tatsächliche Bearbeitungen bleiben über die Ausgangsversion
geschützt; private Dateien werden nicht pauschal ersetzt.

Die **Bibliotheksprüfung** ist ein eigener Reiter zwischen **Herunterladen** und
**Aufbereitung**. Bereits bestätigte Dateistände werden ohne erneute Recherche
übernommen. Nur neue und offene Titel bleiben in der Arbeitsliste; jede
Bestätigung senkt den offenen Zähler. Bei null offenen Titeln entfällt die
zusätzliche Statuszeile und der Reitername steht mittig. Fortschritt und Pause
bleiben nach Neustarts erhalten. Automatische und manuelle Ramp-Marken erhalten
vorhandene Bestätigungen, Gainstände und Jahresbelege.

Alle Titellisten sind durchgängig scrollbar und für große Bestände virtualisiert.
Abwechselnde Zeilenfarben und mittige vertikale Ausrichtung erleichtern die
Übersicht. Hintergrundänderungen erhalten Auswahl und Scrollposition.

Musikabgleich, Dateiüberwachung und Aufbereitung erledigen Datei- und
Rechenarbeit im Hintergrund. Unveränderte Bearbeitungsstände werden nicht
fortlaufend neu geschrieben. Ordnerwechsel warten auf eine bestätigte
Speicherung; beschädigte Einstellungen halten den Abgleich sichtbar an.

Ausgewählte erreichbare Videos werden unabhängig von YouTube-Kategorien
angenommen. Fehlende Angaben bleiben für die Aufbereitung offen. Hinzufügen,
Übernehmen und erneutes Einreihen starten keine Übertragung. Erst **Downloads
starten** lädt die dann wartenden Aufträge; später hinzugefügte Titel benötigen
einen weiteren Start. Doppelklick auf das einzelne Linkfeld öffnet ein eigenes
Mehrfachlinkfenster. Entfernen aus der Liste löscht keine Musikdateien.
Die Ausgabe bleibt MP3 mit **320 kbit/s**, ohne Gain.

Die Aufbereitung schützt bereits bestätigte Angaben, freie Genres, Mehrfachwerte
und manuelle Jahre. Die Recherche nutzt Chromaprint, den authentifizierten
gemeinsamen AcoustID-Zugang und passende MusicBrainz-Aufnahmen. Eindeutig belegte
Schreibweisen und vertauschte Titel-/Künstlerangaben werden in Tags und Dateinamen
übernommen. Vollständige Treffer gelten auch bei fehlgeschlagenen Zusatzabfragen
als geprüft; unsichere Angaben bleiben konkret erkennbar. Gemeinsame Bestätigungen
benötigen keinen erneuten Audio-Upload. Eine fehlende Ramp blockiert sie nicht.

Ramp wird lokal mit mitgelieferter Modellruntime analysiert; Vorhören und
manuelle Korrektur bleiben möglich. Unsichere Ergebnisse erzeugen keinen
Countdown. Herkunft und erforderliche Lizenzhinweise werden mitgeliefert.

Der Musikschnitt liest lange Tonspuren aus temporärer Ablage in begrenzten
Fenstern. Hörproben und bewusste Auswahl der Randschnitte bleiben erforderlich.
Gesang, Rap und der musikalische Kern bleiben geschützt. Aufbereitung und
Musikschnitt können ihre Quellen nach dem dokumentierten Vertrag ersetzen;
es wird keine Originalsicherung angelegt.

Suchfeld und Musikordner besitzen eindeutige Automation-Namen. Bei kleinen
verfügbaren Höhen bleiben alle Navigationsknöpfe erreichbar; dafür verkleinert
sich das Seitenleistenlogo. Status und einzelnes Linkfeld sind zentriert.

Der gemeinsame Prüfweg umfasst die synthetischen Fach- und
Oberflächenprüfungen und die separate Oberflächenabnahme, einschließlich
manueller Tag-Eingaben, erneutem Bereinigen, 2.001 fertiger Titel und strengem
Audioschutz bei ID3-Endtags. Die Monorepo-CI prüft außerdem echte lokale Firestore-Regeln und den
gRPC-Änderungsstream, 65 Sekunden ohne periodischen Neuabgleich, Paketinhalt,
native Werkzeuge sowie Erstinstallation, Update vom bisher veröffentlichten
Installer, wiederholtes Update und Deinstallation. UI-Automation und Layoutsimulationen
sind keine vollständige hörbare Bildschirmleser-Abnahme.
Auf CI-Rechnern ohne Audioausgabegerät werden Dekodierung, Fehlerbehandlung,
Dateiaustausch während des Vorhörens und Stopp mit kontrollierter Audioausgabe
geprüft. Fehlende physische Audioausgabe bleibt als Abnahmegrenze ausgewiesen.

Ausgeliefert wird genau **MischWerk-Musikredaktion-Setup-1.2.exe** für Windows
x64, auf bestätigte Projektentscheidung ohne Authenticode-Signatur. Laufzeit,
Analysemodelle, Audiowerkzeuge und die vier öffentlichen Clientfelder für die
direkte Anmeldung sind enthalten. Konten, DJ-Zugänge und Berechtigungen bleiben
in der eigenständigen MischWerk Verwaltung. Einstellungen, bestehende Anmeldung
und Musik werden erhalten.

Der Release enthält genau die Setup-EXE aus dem vollständig erfolgreichen
Tag-Lauf desselben Commits. Bei beauftragter persönlicher Auslieferung müssen
GitHub-Download und persönliche Releases-Ablage per SHA-256 übereinstimmen.
