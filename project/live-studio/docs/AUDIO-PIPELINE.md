# Audioverarbeitung und Messungen

Die Sprach- und Ducking-Messwerte stammen aus synthetischen Signalen und lokalen Prüfwegen; externe SPCast-Messungen sind nicht Teil dieser Werte. Musik und Jingles werden mit Originalpegel übernommen; die folgenden Sprachvergleichsmessungen verwenden einen fest skalierten synthetischen Musikpegel und bedeuten keine automatische Titelnormalisierung im Produkt.

## Mikrofon und Sprechtaste

Das gewählte Eingabegerät und die WebRTC-APM bleiben geöffnet. Nur ein Geräte- oder Profilwechsel, das Entfernen der Geräteauswahl und das Programmende schließen die Aufnahme. Die Sprechtaste schaltet ein Gate mit 10 ms Einschalt- und 100 ms Ausschaltzeit. Ein Test mit dem echten Standardgerät bestätigte drei Gate-Zyklen bei genau einem Capture-Start; es wurde keine Aufnahme gespeichert.

Die Aufnahme verwendet eine Vorgabe von 20 ms und bevorzugt den optionalen WASAPI-Modus mit kurzer Latenz. Die Abhöre verwendet 50 ms im gemeinsam genutzten Windows-Modus mit automatischem Routing zum Standardgerät. Die Mikrofonpuffer sind auf 80 ms begrenzt. Diese Vorgaben sind keine zugesicherte Gesamtlatenz des Geräts oder Hörerstreams. `MicrophoneMixInput` liest den Mikrofon-Abhör- und Sendeweg vor jedem gemeinsamen Mischblock aus. Die Musikabsenkung wird am ersten nicht stillen Mikrofonsample dieses Blocks geplant, bevor Decks und Jingles gemischt werden. Der Tastendruck allein senkt die Musik nicht ab. Nach dem ersten Sprachsignal bleibt die Absenkung bis zum Loslassen aktiv; die Stimme erhält keinen zusätzlichen Wartepuffer.

## Abhöre und Sendetakt

`AudioRenderLoop` berechnet beide Mischungen in 10-ms-Blöcken anhand einer eigenen monotonen Uhr. Der Sendekanal erhält seine Daten unabhängig von WASAPI. `AudioMonitorOutput` bekommt nur eine gepufferte Kopie der Abhörmischung. Fehlende Geräte, langsame Initialisierung oder ein gestoppter Wiedergabetreiber beeinflussen den Audiotakt nicht. Die Abhöre verwendet das Standardgeräte-Routing und versucht nach einem Fehler erneut zu öffnen. Sie spielt nach einer längeren Unterbrechung keine alte Musik aus dem Puffer nach. Die Oberfläche zeigt währenddessen einen kurzen Verbindungshinweis.

Der .NET-Funktionstest `AudioEngineTests.Abhoergeraete` verwendet den tatsächlichen Audioprozess mit austauschbarem Ausgabegerät: Start ohne Gerät, drei Ausfälle, Wiederverbindung und eine unveränderte PCM-Quellverbindung werden geprüft. Das echte Windows-Standardgerät wird zusätzlich mit Stille geöffnet; Systemeinstellungen werden nicht verändert. Im kontrollierten Ausfalllauf blieb der PCM-Pegel bei rund 0,07071 RMS, die längste zusammenhängende Nullfolge bei 0,023 ms und die größte Paketpause unter 20 ms. Physisches Abziehen von Geräten und ein externer Sender waren nicht Teil dieser Prüfung. Die verwendete Routing-API ist in der [NAudio-Dokumentation](https://github.com/naudio/NAudio/blob/v3.3.0/Docs/WasapiPlayer.md) beschrieben.

Die APM arbeitet mit 48-kHz-Mono in 10-ms-Blöcken. Außerhalb des geöffneten Gates bleiben APM und Lautheitsregelung eingefroren; Pegel und Rauschboden werden weiter gemessen. Der Rauschboden verwendet den leisesten Block in einem zeitbasierten 2-s-Fenster und startet bei −60 dBFS. Er bleibt als letzter Messwert erhalten, wenn das Fenster abläuft. Während der Sprechtaste werden nur Blöcke ohne erkannte Sprache und außerhalb der Haltezeit nachgeführt; ein niedrigerer Pegel wird schnell, ein höherer langsam übernommen. Die Öffnungsschwelle liegt 12 dB über dem Rauschboden, ist im üblichen Bereich auf −60 bis −45 dBFS begrenzt und darf bei lautem Rauschboden nicht darunter liegen. Die Sprachöffnung verlangt zusätzlich mindestens 12 dB Abstand zum Rauschboden. Konstantes breitbandiges Raumrauschen bleibt so auch bei −40 dBFS geschlossen, während leise Sprache bei −40 dBFS RMS nach der Lautheitsregelung ihren Zielpegel erreicht. Nach 200 ms Haltezeit läuft ein 20-ms-Ausklang aus, statt den Ausgang hart abzuschneiden. Eingangs-RMS und Ausgangs-Kurzzeitlautheit werden zusätzlich zu den Spitzen angezeigt. Die sichtbare Lautheitsmessung läuft unabhängig von der eingefrorenen Regelstufe weiter.

Der Regler „Geräuschunterdrückung“ speichert `off`, `medium` oder `strong` lokal und im Cloudprofil. Ältere lokale und Cloudprofile ohne dieses Feld erhalten „Mittel“. Im Profil „Sendestimme“ verwendet „Mittel“ die hohe WebRTC-APM-Rauschunterdrückung; „Stark“ verwendet ebenfalls High, ergänzt aber die nachgeschaltete Impulsdämpfung stärker. „Aus“ deaktiviert die APM-Rauschunterdrückung und die Impulsdämpfung. Die adaptive Sprachschwelle und Sprachbandprüfung halten die Pegelautomatik unterhalb des Sprachpegels eingefroren. Der Expander mit 5 ms Attack und 150 ms Release interpoliert seine Hüllkurve pro Sample. Einzelne breitbandige Impulse werden vor und nach der APM-Stufe erkannt.

Der verwendete SoundFlow-Wrapper erwartet für `targetLevelDbfs` negative Werte von −31 bis 0; −6 ist dort gültig. AGC1 und AGC2 bleiben im Produkt deaktiviert. Eine zusätzliche AGC2 brachte im Vergleich mit derselben nachgeschalteten Lautheitsregelung keinen Pegelvorteil: −18,33 LUFS. Eine einzige Regelstufe vermeidet gegeneinander arbeitende Automatiken.

Nach der APM folgen ein Sprachkompressor mit 3:1 und −24-dBFS-Schwelle, 6 dB Makeup, eine K-gewichtete Lautheitsregelung auf −18 LUFS und ein Limiter bei −3 dBFS. Die Eingangs-Feinabstimmung wirkt vor dieser Stufe. Geprüfte Einstellungen von 50, 150 und 200 % lieferten stationär −18,32 bis −18,34 LUFS. Die gleichleistende Mono-Verteilung auf Stereo vermeidet einen zusätzlichen Lautheitsanstieg um 3 dB.

## Musik, Jingles und Ducking

Die Musikabsenkung verwendet dB mit 80 ms Attack und 600 ms Release im Audio-Thread; Vorgabe ist −14 dB. Musik und Jingles verwenden dieselbe Hüllkurve. Der alte Reglerwert 0,45 wird nach seiner Reglerposition auf −14 dB migriert; dies ist bewusst stärker als die frühere lineare 45-%-Absenkung. Neue Einstellungen speichern `duckingDb`, alte lokale und Cloudprofile bleiben lesbar.

Der .NET-Funktionstest `AudioEngineTests.Mikrofontakt` prüft den tatsächlichen Mikrofon-Mischpfad mit künstlicher Sprache, mehreren Tastendruckpositionen und zusätzlich 300 ms künstlicher Eingangsverzögerung. Der native Vergleich verwendet WASAPI und den echten PCM-Sendeabzweig bei stummer Abhöre, ohne echtes Mikrofon oder externen Server. Die gemessene erste Pegelabsenkung um mehr als 1 % folgte dem ersten nicht stillen Sprachsample um rund 0,50 ms; dies ist die Messschwelle innerhalb der 80-ms-Rampe. Alte und neue Konfiguration werden verglichen. Separat werden Tasten ohne Sprache, Loslassen vor Sprachbeginn, Sprechpausen, Rückkehr auf Originalpegel, wiederholte Tastendrücke und übereinstimmende Abhör-/Sendesamples geprüft. Die zusätzliche Eingangsverzögerung ist ein kontrollierter Testfall, keine Messung am persönlichen Mikrofon des Nutzers.

Der gemeinsame FFmpeg-Sendelimiter verwendet weiterhin −1 dBFS Ausgangsgrenze, jetzt mit 250 ms Release. Lokale Deckregler und Stummschaltung ändern ausschließlich die Abhörmischung. Im Test blieben die tatsächlich abgegriffenen PCM-Sendedaten bei 20 % beziehungsweise stummem lokalen Ausgang identisch.

## Titelanalyse und Überblendung

Jede bestätigte Live-Anmeldung aktiviert Auto-DJ. Bei leerer Warteschlange verlangt der Renderer vor Titelvorbereitung und Verbindungsaufbau die Entscheidung „Abbrechen“ oder „Trotzdem live gehen“. Nach einem bewusst leeren Start bleibt Auto-DJ aktiv und übernimmt später eingereihte Titel beziehungsweise Playlists einschließlich der Vorbereitung des freien Decks. Ohne geladenes Vorgängerdeck wird der erste Titel über den nativen sofortigen Deckwechsel gestartet. Bereits laufende Musik wird ohne erneuten Start übernommen; Wiederverbindungen erhalten den bestehenden Ablauf. Die frühere abschaltbare Live-Start-Einstellung entfällt auch in lokalen und neuen Cloudprofilen.

Beim Live-Start werden lokaler Audioeingang und Encoder vor der Icecast-Anmeldung gestartet. Encoderbytes werden bis zur Handshakeannahme verworfen. Der Renderer lädt den ersten Titel, setzt Cue-In und startet die bevorzugte Analyse parallel zum Handshake. Die Analyse darf höchstens 1,5 s ab Start abgewartet werden; danach wird mit 100 % Originalpegel abgespielt. Ein späteres Ergebnis verändert den Pegel des Titels nicht. Der Titel startet unmittelbar nach Annahme ohne zusätzliche feste Stream-Absenkung. Startklick, Handshake, erstes Encoderbyte und erster nicht stiller PCM-Block werden zeitlich protokolliert.

Der Bibliotheks-Worker stellt zuerst den Katalog bereit und analysiert anschließend Dateien lokal mit FFmpeg. Die ersten Warteschlangentitel und geladene Titel erhalten Priorität. ReplayGain-Tags und die EBU-R128-Analyse bleiben als Metadaten verfügbar. Sie bestimmen keinen Wiedergabepegel; Musik und Jingles werden unabhängig von diesen Werten mit Faktor 1 übernommen. Unveränderte Dateien verwenden den Cache anhand von Größe, Änderungs- und Erstellungszeit. Auch ohne abgeschlossene Analyse gilt sofort der Originalpegel. Alte gespeicherte Normalisierungswerte und verspätete Analysebefehle bewirken keine Pegeländerung.

Randstille wird unter −55 dBFS mit mindestens 80 ms erkannt; 20 ms Sicherheitsabstand bewahren den hörbaren Beginn und Ausklang. Innere Pausen werden nicht entfernt. Vollständig stille Dateien bleiben abspielbar und werden nicht hochverstärkt. Auch gegenphasige Stereodateien werden korrekt erkannt.

Beim Auto-DJ-Start durch Live-Schalten beträgt der zusätzliche Stream-Gain sofort 0 dB (100 % Originalpegel) und bleibt bis zum Titelwechsel konstant. Die Musikabsenkung bei gedrückter Sprechtaste bleibt als eigene Ducking-Automation wirksam. Bereits in der Warteschlange wird der erste Titel vorrangig analysiert; Cue-Punkte und Übergangsplanung nutzen diese Ergebnisse weiterhin. Der Sendelimiter begrenzt übersteuernde Spitzen. Die öffentliche SPCast-Vorgabe verwendet MP3 mit 320 kbit/s, 44,1 kHz und Stereo, entsprechend dem geprüften Anbieter-AutoDJ.

Analyseversion 2 bestätigt natürliche Blenden anhand eines Pegelunterschieds von mindestens 6 dB und eines überwiegend gleichgerichteten Pegelverlaufs. Die Paarung aus Ausklang und Einstieg bestimmt die Übergangszeit unterhalb der eingestellten Obergrenze; Standard sind 3 s. Harte Enden erhalten keine vorzeitige Überlappung. Im Test ergaben sich 0 s für einen harten Schluss und rund 3,0 s für die Paarung aus sanftem Einstieg und längerem Ausklang. Ohne fertige Analyse bleibt eine kurze 0,2-s-Sicherheitsblende. Die alte 8-s-Vorgabe wird einmalig auf 3 s umgestellt; andere gespeicherte Werte bleiben erhalten. Alte Analysen werden im Hintergrund erneuert, während Tags und Titel im Cache erhalten bleiben. Das ist eine Signalanalyse, keine Erkennung von Gesang, Beats oder musikalischen Phrasen. Pegelabhängige Mixpunkte finden sich als Vergleich auch im [RadioBOSS-Handbuch](https://manual.djsoft.net/radioboss/en/crossfades.htm).

Der Renderer plant den Übergang bis zu 0,5 s vorab mit Ausgangsdeck, Eingangsdeck, Zielposition, Dauer und Cue-Punkten. Der Audioprozess setzt den Start samplegenau um; das vorbereitete Deck wird davor nicht vorgespult. Er begrenzt die Dauer erneut anhand der tatsächlichen Restzeit. Normale Blenden verwenden pro Sample `cos(p·π/2)` beziehungsweise `sin(p·π/2)`. Bereits natürlich aus- beziehungsweise einblendende Aufnahmen erhalten keine zweite lange Gain-Rampe; eine kurze 5-ms-Einschaltkante verhindert Klicks. Abhör- und Sendemischung verwenden denselben Sample-Zeitstand. Ein Ende-Ereignis beendet die Übergangsanzeige und löst das Nachladen aus. Das Fenster darf verborgen sein; `backgroundThrottling` ist ausgeschaltet.

Für jeden Titelwechsel schreibt der Renderer Planzeit, tatsächlichen Start und Ende der Überblendung ins Protokoll. Die native PCM-Prüfung misst zusammenhängende stille Abschnitte zwischen hörbaren Blöcken und verlangt weniger als 100 ms.

## Streamtitel und Source-Metadaten

Der native Audioprozess liefert PCM an den bestehenden FFmpeg-MP3-Encoder. `src/broadcast.js` überträgt dessen MP3-Ausgabe über Icecast `PUT … HTTP/1.1`. MP3 enthält auf diesem Weg keine dynamischen Ogg-Tags. Titelwechsel verwenden deshalb die vorgesehene Source-Metadatenfunktion desselben Sendeservers: `/admin/metadata` mit `mode=updinfo`, dem tatsächlich verbundenen `mount`, `song` und ausdrücklich `charset=UTF-8`. Dafür werden dieselben persönlichen Source-Zugangsdaten wie für die Audioverbindung verwendet. Dieser zusätzliche Protokollaufruf ist keine History-API und schreibt weder nach Firebase noch nach Knuddels.

Musik wird als `Interpret - Titel` übertragen, ohne angehängte Stationswerbung. Bei fehlendem Interpret oder Titel bleibt der vorhandene Teil erhalten; ohne verwertbare Angaben gilt die Moderatorenanzeige. Intro, Outro und Jingles übertragen `<DJ-Name> - Live bei Radio MischWerk` mit dem Namen des verbundenen Sendekontos. Damit zeigen Homepage und Radioanzeige den DJ als Interpret und die neutrale Live-Anzeige als Titel; Jingle-Dateinamen, Intro und Outro werden nicht veröffentlicht. Ohne verfügbaren DJ-Namen steht im Interpretenfeld der bekannte Sendername. Die unabhängige Streambeschreibung bleibt `Live mit <Benutzername>`. Steuerzeichen werden entfernt; maximal 256 Unicode-Zeichen werden ohne zerschnittene Zeichenpaare übernommen. Der aktuelle Titel wird bei Wiedergabe-/Titelwechseln ausgewählt; das Vorladen allein veröffentlicht keinen zukünftigen Titel.

Die Sendesitzung serialisiert Metadatenanfragen und unterdrückt bestätigte Duplikate. HTTP 2xx allein zählt nicht als Bestätigung: Die Antwort muss die erfolgreiche Icecast-Übernahme beziehungsweise `OK` bestätigen; auch die bekannte Icecast-2.5-Antwort „Mountpoint will not accept URL updates“ mit `return=1` gilt als Fehler. Antworten sind auf 16 KiB und insgesamt sechs Sekunden begrenzt; Antwortinhalte und persönliche Verbindungsdaten erscheinen nicht in Fehlermeldungen. Nach einem Fehler bleibt eine sichtbare Meldung unter der Sendesteuerung erhalten und nach 15 Sekunden wird der aktuelle Titel erneut versucht. Die Musik läuft dabei weiter. Eine erfolgreiche Bestätigung entfernt den Hinweis.

Beim Trennen oder Wiederverbinden werden alte Metadatenanfragen abgebrochen und verspätete Ergebnisse verworfen. Die neue Verbindung erhält ihren aktuellen Titel erneut, auch wenn er gegenüber der vorherigen Verbindung unverändert ist. Intern gilt ein Titel erst nach Serverbestätigung als übertragen; diese Bestätigung beschreibt den Source-Mountpoint.

Die vorhandene Konfiguration genügt: öffentliche SPCast-Servergrunddaten sowie persönliche Moderator-ID, Benutzername und Passwort. Aus der ID entsteht weiterhin `/djxx`; ein Hauptzugang oder eine zusätzliche History-URL ist nicht erforderlich. Die Anbieterfunktion für Titelanzeige und Historie ist beim Auto-DJ belegt. Für eine kontrollierte Abnahme von MischWerk im freigegebenen Sendefenster:

1. Mit dem eigenen Moderatorenzugang verbinden und einen Musiktitel mit bekannten Tags abspielen.
2. Die aktuelle Titelausgabe von SPCast mit `Interpret - Titel` vergleichen, dann zu einem zweiten Titel wechseln. Falls die Transkoder-Ausgabe verwendet wird, den tatsächlich aktiven DJ-Mountpoint prüfen; `/dj50` ist ein Moderatorenzugang und kein Anlass, den persönlichen Mountpoint umzuschreiben.
3. Beide Titel in „Heute gespielt“ prüfen. Intro/Outro dürfen dort nicht mit privaten Jingle-Dateinamen erscheinen. Eine abgewiesene Titelübertragung muss im Programm sichtbar sein.

Im Entwicklungstest werden dafür ausschließlich synthetische Titel und Loopback verwendet. `tests/funktionen/sendung/sendung.test.js` prüft Formatierung, UTF-8-Parameter, Duplikate, leere Werte, Fehlerantworten, Zeitüberschreitung und Abbruch. Die Studio-Simulation (`tests/funktionen/oberflaeche/`) prüft Titelrückwechsel, automatische Wiederholung, sichtbaren Fehler bei 1120 × 760 Pixeln und verspätete Antworten nach Wiederverbindung. `tests/funktionen/sendung/icecast-laufzeit.test.js` prüft `/dj50`, Titel mit Umlauten/Sonderzeichen in Serverstatus und echten ICY-Hörermetadaten sowie erneute Titelübernahme nach Serverneustart. Dessen isolierter Windows-Testmount verwendet explizit UTF-8, weil der Windows-Testserver seinen voreingestellten Alias `ISO8859-1` nicht auflösen kann. Das verändert keine produktive Serverkonfiguration. Der Pakettest prüft zusätzlich die wirkliche Kette von Renderer, Preload und IPC bis zur Source-Metadatenanfrage mit Musik und geschützten Jingle-Namen.

Protokollquellen: [Icecast-Metadatenfunktion](https://www.icecast.org/docs/icecast-latest/admin_interface/), [Icecast-Zeichensatzkonfiguration](https://www.icecast.org/docs/icecast-latest/config_file/), [SPCast-Metadatenformat](https://www.spcast.eu/faq/allgemein/metdaten-richtig-formatieren/) und [SPCast-Moderator-Mountpoints](https://www.spcast.eu/faq/allgemein/was-sind-mountpoints-und-wie-funktioniert-die-hoerzeitbegrenzung/).

## Gemessene Ergebnisse

Die native Überblendungsprüfung deckt ausdrücklich ab, dass ein zuvor ausgeblendetes Deck beim erneuten Start hörbar startet und nicht stumm bleibt; dafür wird der Deckname vor dem atomaren Zurücksetzen verglichen.

Sprachsignal: amplitudenmoduliertes, auf Sprachfrequenzen begrenztes Rauschen. Musik: lautes Testsignal mit −9 dBFS RMS, vor der Mischung normalisiert. Der vollständige Prüflauf umfasst APM, Sprachstufe, Resampling, Gate, Musikabsenkung, tatsächlichen PCM-Sendeabzweig und denselben FFmpeg-Limiter wie die Anwendung.

| Messung | Ergebnis | Prüfgrenze |
| --- | ---: | ---: |
| Sprache nach FFmpeg, stationär | −18,5 LUFS | −18 ± 1,5 LUFS |
| Sprache in den ersten 2 s | −17,7 LUFS | maximal 3 dB unter stationärem Pegel |
| Sprache in den ersten 100 ms nach Öffnen der Sprechtaste | −12,52 LUFS | nicht unter −28 LUFS |
| Sprache über abgesenkter Musik | +10,01 dB | mindestens +6 dB |
| Musikabsenkung | −14,00 dB | −14 ± 0,2 dB |
| Sprachspitze vor Stereo-Verteilung | −3,00 dBFS | höchstens −3 dBFS |
| Spitze des fertigen Test-Sendemixes | −5,42 dBFS | höchstens −1 dBFS |
| Drift der Sprachregelung im Leerlauf | 0,00 dB | höchstens 0,001 dB |
| Raumrauschen im Leerlauf, Eingang −45 dBFS | −240 dBFS (Nullausgang) | höchstens −70 dBFS |
| Dauerrauschen im Leerlauf, Eingang −40 dBFS RMS | −240 dBFS (Nullausgang) | höchstens −65 dBFS |
| Erster Tastendruck nach 2 s Rauschmessung, Raumrauschen −45 dBFS plus Tastaturklicks | −240 dBFS vor Sprachbeginn | höchstens −70 dBFS |
| Erste 100 ms Sprache nach diesem Tastendruck | −12,44 LUFS | mindestens −28 LUFS |
| Sprechtaste 10 s gehalten, Pausen bei −45 und −40 dBFS plus Klicks, Messung ab 300 ms nach Phasenende | −240 dBFS (Nullausgang) | höchstens −70 dBFS |
| Rauschboden nach diesen 10 s, Eingangsrauschen −45 dBFS | −49,81 dBFS | bleibt über −60 dBFS |
| Rauschboden nach diesen 10 s, Eingangsrauschen −40 dBFS | −46,34 dBFS | bleibt über −60 dBFS |
| Rauschbodenänderung bei 3 s durchgehender Sprache | 0,00 dB | Sprache hebt den Rauschboden nicht an |
| Sprache während der 10-s-Prüfung, erste 100 ms | mindestens −16,41 LUFS | mindestens −28 LUFS |
| Impulsdämpfung bei synthetischem 1-ms-Tastaturklick | 25,85 dB | mindestens 15 dB |
| Größter benachbarter Sample-Schritt der Expander-Hüllkurve oberhalb −26 dB Gain | 0,63 dB | höchstens 1 dB |
| Sprachpegeländerung mit zugemischtem Raumrauschen | +0,05 dB | höchstens ±1 dB |
| Leise Sprache, Eingang −40 dBFS RMS, geregelter Pegel gegenüber −30 dBFS Referenz | −0,21 dB | höchstens ±1 dB |
| Leise Sprache in den ersten 100 ms | −12,56 LUFS | mindestens −28 LUFS |
| Erster 2-s-Sprachabschnitt nach Verarbeitungsstart | −17,27 LUFS | höchstens 3 dB unter stationär |
| Sprache in den ersten 100 ms nach Sprechtastenstart | −12,52 LUFS | nicht unter −28 LUFS |
| Lokale Geräuschunterdrückungswerte | Aus / Mittel / Stark | genau drei auswählbare Stufen |
| Native Überblendung im verborgenen Fenster | 1.000,004 ms | 1.000 ± 10 ms |
| Summenpegel während dieser Überblendung | unter 0,001 dB Abweichung | höchstens ±1,5 dB |
| Zusätzlicher Stream-Gain beim Live-Start | 0,00 dB vom ersten Messpunkt an | Originalpegel ohne feste Absenkung |
| Zusätzlicher Stream-Gain bis zum Titelwechsel | 0,00 dB Abweichung im Lauf über 20 Titel | konstant |
| Lokale Abhörlautstärke und Stummschaltung | beeinflussen die PCM-Sendedaten nicht | getrennte Regler |
| Startklick bis Deck-Start, kein Analyseergebnis (180 ms simulierte Analysewartezeit) | 187,8 ms | Handshake startet vor Analyseabschluss |
| Startklick bis Deck-Start, Analyse beim Laden verfügbar | 0,2 ms | Handshake startet vor Analyseabschluss |

Die beiden Live-Startzeiten stammen aus dem Studio-Laufzeittest mit simuliertem Handshake und erfassen den ersten Deck-Startbefehl; sie sind keine Messung eines externen Sendeservers oder des tatsächlichen Hörwegs. Im Betrieb liefert `[Sendediagnose]` zusätzlich die gemessene Zeit vom Startklick und von der Handshakeannahme bis zum ersten nicht stillen PCM-Block. Die kurzen Testantworten prüfen die parallele Ausführung; ein ausbleibendes Analyseergebnis wird nach spätestens 1,5 s mit unverändertem Originalpegel beendet.

Die Summenpegelprüfung verwendet zwei unabhängige, gleich laute Träger. Bei echter Musik hängen Momentanpegel zusätzlich von Inhalt und Korrelation ab; die Sendebegrenzung bleibt aktiv.

Relevante Prüfungen: der .NET-Grundtest `SendemixGrundtest` (`pwsh ../tools/dotnet-tests/Test-Stufen.ps1 -Bereich live-studio -Stufe 2`), in `tests/funktionen/autodj/` `audioanalyse.test.js`, `audiobruecke.test.js`, `native-blende.test.js` und `laufzeit.test.js` sowie die Studio-Simulation in `tests/funktionen/oberflaeche/`. Der Auto-DJ-Laufzeittest durchlief jeweils 20 stille Titel mit 19 nativen Übergängen mit und ohne Überblendung; Queue-Reihenfolge und Warten auf Nachschub blieben erhalten.
