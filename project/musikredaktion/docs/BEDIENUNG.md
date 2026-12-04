# Bedienung der Musikredaktion

Anmeldung, Programmstart und Aufbereitung aus Sicht der Anwender. Gemeinsame Musik,
Musikschnitt und Musikdownload beschreiben [Gemeinsame Musik](GEMEINSAME-MUSIK.md),
[Musikschnitt](MUSIKSCHNITT.md) und [Musikdownload](MUSIKDOWNLOAD.md).

## Anmeldung, Tray und Windows-Start

Der aktuelle Installer enthält die öffentlichen Client-Verbindungsdaten des bestehenden MischWerk-Firebase-Projekts. Auch auf einem neuen PC erscheint die Anmeldung direkt im Programm, ohne manuelle Konfigurationsdatei. Nutzer melden sich mit ihrem freigeschalteten Konto und Passwort an; neue Mitglieder werden in **MischWerk Verwaltung** angelegt. Passwort-Zurücksetzen ist im Anmeldefenster verfügbar. Konten, Passwörter und Sitzungen werden niemals mit dem Installer verteilt. Vorhandene lokale Verbindungseinstellungen behalten bei Updates Vorrang.

Nach der ersten erfolgreichen Anmeldung bleibt die Sitzung auf diesem
Windows-Konto gespeichert. Die App schützt das Refresh-Token mit der
Windows-Benutzerverschlüsselung. Dein Passwort wird nicht gespeichert.
Beim nächsten Start erneuert die App die Anmeldung und lädt deine aktuelle
Rolle vom Server. Ein vorübergehender Verbindungsfehler löscht die Sitzung nicht.

**X** blendet das Hauptfenster aus. Die App arbeitet im Infobereich der
Windows-Taskleiste weiter; gegebenenfalls liegt ihr Symbol unter dem Pfeil
für ausgeblendete Symbole. Ein Doppelklick oder **Öffnen** im Kontextmenü
bringt das Fenster zurück. **Beenden** beendet die App vollständig und
erhält die Anmeldung. **Abmelden** im Hauptfenster entfernt die gespeicherte
Sitzung und öffnet die Anmeldung.

Nach der Anmeldung ist **Mit Windows starten** automatisch eingeschaltet.
Im Tray-Kontextmenü lässt sich der Autostart aus- und wieder einschalten.
Beim Windows-Start läuft die App zunächst im Hintergrund. Ein erneuter
Programmstart öffnet die laufende Instanz.

Die Anwendung wird über den Windows-Installer eingerichtet. Nach der Anmeldung öffnet sich für alle Musikrollen **Frisch hinzugefügt**. Der gemeinsame Musikordner ist standardmäßig `%USERPROFILE%\Music`; eine andere Auswahl bleibt unter **Einstellungen → Musikordner** gespeichert. Frühere Desktop-Ablagen werden nicht automatisch übernommen. [Gemeinsamer Musikordner](GEMEINSAME-MUSIK.md).

## Aufbereitung

> Aktueller gemeinsamer Musikablauf: Aktive Arbeitskonten können die Aufbereitung nutzen. MP3-Dateien werden aus dem eingestellten Musikordner geladen (Standard `%USERPROFILE%\Music`). Die gemeinsame Verteilung folgt automatisch den zentralen Musikfreigaben; private Bearbeitungen bleiben erhalten. Es gibt keinen getrennten redaktionellen Eingang mehr.


**Aufbereitung** steht allen angemeldeten Musikrollen zur Verfügung und lädt MP3-Dateien aus dem eingestellten Musikordner. Weitere Dateien lassen sich gezielt hinzufügen. Die Bereinigung überschreibt die Quelldatei am selben Speicherort; bei einer Namensanpassung erhält sie dort den bereinigten Dateinamen. Es wird keine Originalsicherung angelegt. Geänderte Dateien im gemeinsamen Musikordner werden automatisch synchronisiert.

Die Online-Recherche ist immer aktiv und kann nicht ausgeschaltet werden. Gain
mit festem Zielpegel von 89,0 dB ist immer Bestandteil der Bereinigung.
Der lokale Verarbeitungsstand und Zwischenspeicher liegen unter
`%LOCALAPPDATA%\de.solvex.musikredaktion\Aufbereitung`. Der hashgebundene Bearbeitungsstand und ausdrücklich bestätigte Angaben werden zusätzlich mit dem gemeinsamen Titel gespeichert und auf anderen PCs übernommen.

### Der erste Lauf

Die Arbeitsliste **Zu prüfende Titel** zeigt automatisch ausschließlich ungeprüfte MP3-Dateien aus dem eingestellten Musikordner, neue Einträge zuerst. Bereits bestätigte Titel bleiben auch nach Neustart und Synchronisierung ausgeblendet. **Bereinigen** arbeitet ausschließlich mit dieser Arbeitsliste.

Über **+** nach Titel oder Künstler im vorhandenen Musikbestand suchen und die gewünschten Titel gezielt erneut hinzufügen. Die Suche verändert weder Dateien noch den gespeicherten Prüfstand. Weitere Dateien per Drag-and-drop hinzufügen: Sie werden zuerst ohne Überschreiben in den Musikordner kopiert, gezielt in die Arbeitsliste aufgenommen und automatisch synchronisiert. Auch eine bereits vorhandene geprüfte MP3 lässt sich so erneut hinzufügen.
Titel, Interpret und Genre lassen sich direkt in der Tabelle bearbeiten; für das Jahr gibt es eine Auswahl. Eine geänderte Vorschau schreibt noch keine MP3 um.

Manuell bearbeitete Felder haben beim anschließenden **Bereinigen** Vorrang vor Online-Treffern. Das gilt auch nach erneutem Einlesen oder **Erneut versuchen**. Der noch offene Tabelleneditor wird vor dem Start übernommen. Bewusst geleertes Genre oder Jahr bleiben leer; die Recherche ergänzt weiterhin andere, nicht manuell bearbeitete Angaben.

**Bereinigen** prüft Titel, Interpret, Rechtschreibung, Genre, genaues Jahr und
die Fassung in einem gemeinsamen Ablauf. Dazu fordert die App neue passende
Katalogtreffer an und wiederholt vorübergehend ausgelastete Anfragen. Es gibt
keine zusätzliche Recherche-Schaltfläche.

Eindeutig belegte Korrekturen werden zusammen mit den übrigen gewünschten
Angaben in die tatsächlichen MP3-Tags geschrieben. Titel und Interpret
bestimmen auch den bereinigten Dateinamen. Bei einer eindeutigen Zuordnung
können Großschreibung, offizielle Schreibweisen und einzelne Buchstabenfehler
korrigiert werden. Mehrdeutige Titel und andere Live-, Remix- oder sonstige
Fassungen werden nicht als sichere Korrektur übernommen.

Die Tabelle zeigt Titel, Interpret, Genre, Jahr und Status. Titel, Interpret und besonders Status teilen sich den freien Platz; Genre erhält mehr Breite, Jahr bleibt kompakt. An den sichtbar getrennten Grenzen der Spaltenüberschriften lassen sich die Breiten wie in einer Windows-Tabelle mit der Maus ändern. Bei manueller Überbreite lässt sich die Tabelle horizontal verschieben. Alle Überschriften sind bündig zu ihren Zelltexten ausgerichtet. Lange Angaben bleiben mit `…` gekürzt und vollständig im Tooltip lesbar.

Dateiname und Recherche sind Zusatzinformationen zum ausgewählten Titel unterhalb der Tabelle. Der vollständige Recherchehinweis folgt automatisch der Auswahl und wird bei neuen Ergebnissen aktualisiert. Ein solcher
Hinweis erklärt die gefundene Quelle oder eine unsichere Zuordnung. Bleibt
die Zuordnung offen, nennt der Status **Namen und Fassung prüfen** beziehungsweise zusätzlich die fehlenden Metadaten statt
eines uneingeschränkten Fertig-Status. Gültige Genrebezeichnungen sind frei. Vorhandene Mehrfachwerte und ausdrücklich manuell gewählte Werte bleiben geschützt, auch nach erneutem Einlesen. Die Recherche ergänzt nur fehlende Genres und ordnet freie Stilnamen keinem vermeintlichen Hauptgenre zu.

### Geprüfte Angaben bestätigen

Beim **Bereinigen** lässt die App auffällige Audiodateien zusätzlich vollständig durch FFmpeg prüfen. Bestätigt diese unabhängige Prüfung einen Audiofehler, verschiebt sie die unveränderte geprüfte Dateifassung aus dem Musikordner in den Windows-Papierkorb und entfernt sie aus der offenen Arbeitsliste. Die Statusmeldung nennt die Anzahl; die Diagnose hält die betroffenen Dateien fest. Fehlende Angaben, Tagfehler allein, Dateisperren, ein fehlendes Prüfwerkzeug und Abbruch führen nicht zum Aussortieren.

Laufstand und Dateizuordnungen speichern Musikpfade relativ zum gewählten Musikordner. Nach einem Ordnerwechsel bleiben sie unter dem neuen Stamm auflösbar. Bekannte Umbenennungen werden dauerhaft nachgeführt; externe Umbenennungen werden bei fehlendem Pfad über Datei-ID und Prüfsumme beziehungsweise eine eindeutige bytegleiche Datei gesucht. Ähnliche Namen allein reichen nicht. Bestehende absolute Laufstände bleiben lesbar.

Über **Prüfgrund** lässt sich die Arbeitsliste bündeln: **Namen/Fassung – sonst vollständig**, **Genre oder Jahr fehlen**, **Titel oder Interpret fehlen** sowie **Verarbeitungsfehler**. Die erste Gruppe enthält nur Titel mit ausgefülltem Genre und Jahr, deren Namen oder konkrete Fassung noch geprüft werden sollen. Fehlende Angaben sind rot hervorgehoben; leere Namen zeigen ausdrücklich **Fehlt**.

Die Häkchen links markieren Titel für eine gemeinsame Bestätigung. **Alle auswählen** erfasst sämtliche Titel der aktuellen Gruppe einschließlich der nicht sichtbaren Scrollzeilen. Einzelne Häkchen lassen sich wieder entfernen. Beim Gruppenwechsel wird die Auswahl aufgehoben; es werden keine unsichtbar markierten Titel mitbestätigt. Der Knopf nennt die Anzahl, etwa **469 Titel bestätigen**. Ohne Häkchen bleibt die Einzelbestätigung des gerade ausgewählten Titels möglich.

![469 synthetische Titel nach Prüfgrund gemeinsam bestätigen](screenshots/musikredaktion-mehrfachbestaetigung.png)

![Fehlende Angaben in synthetischen Titeln sind rot markiert](screenshots/musikredaktion-fehlende-angaben.png)

Diese echten WPF-Aufnahmen entstehen mit `dotnet run --project tests/MischWerk.Musikredaktion.Tests -c Release -- --aufbereitung-fenster` im isolierten Verzeichnis `build/musikredaktion/musikredaktion-regression/<Laufkennung>` als `aufbereitung-mehrfachbestaetigung.png` und `aufbereitung-fehlende-angaben.png`. Alle Titel und MP3-Dateien werden künstlich erzeugt; persönliche Musik wird dafür nicht gelesen.

Die Sammelbestätigung speichert die angezeigten Angaben ohne neue Recherche und ohne Gain. Erfolgreiche Titel werden dauerhaft bestätigt und verschwinden aus der offenen Liste. Fehler blockieren die übrigen Titel nicht und bleiben unbestätigt. **Abbrechen** hält den Vorgang an; bereits abgeschlossene Bestätigungen bleiben erhalten und übrige Titel offen. Die Auswahl nach Prüfgrund betrifft die Anzeige und die Bestätigung; **Bereinigen** verarbeitet weiterhin die gesamte Arbeitsliste.

Sobald die Aufbereitung den Status **Fertig** erreicht, werden die Angaben automatisch dauerhaft bestätigt. Eine Korrektur öffnet den Titel wieder. Erst das erneute erfolgreiche Bereinigen setzt den Status wieder auf **Fertig** und bestätigt die Angaben automatisch. Der Titel verschwindet aus der offenen Arbeitsliste und der Bibliotheksprüfung. Ein zusätzlicher Klick ist nicht erforderlich. Bereits fertige, unveränderte Dateien werden beim Einlesen anhand ihres gespeicherten Bearbeitungsstands ebenso übernommen, ohne erneute Recherche, Gain oder Änderung der MP3. Offene Angaben, unklare Zuordnungen und fehlgeschlagene Teilschritte werden nicht automatisch bestätigt. Über **+** können bestätigte Titel weiterhin gezielt erneut hinzugefügt werden.

Den Titel auswählen, Titel und Interpret bearbeiten sowie Genre und gegebenenfalls Jahr setzen. **Angaben bestätigen** schreibt diese Angaben direkt in die MP3 und entfernt den Titel anschließend aus der Arbeitsliste. Unbekanntes Genre oder Jahr dürfen bewusst leer bleiben. Diese Aktion wendet keinen erneuten Gain an. Die Bestätigung bleibt nach einem Neustart und auf anderen Konten erhalten. Für späteren Gain oder weitere Änderungen den Titel über **+** gezielt wieder hinzufügen.

Eine spätere Änderung in den Eingabefeldern wird erneut bestätigt. Automatische Recherche öffnet bestätigte Angaben nicht wieder. Gemeinsame Änderungen benötigen die zentrale Musikdatenfreigabe. Private lokale Abweichungen werden nicht automatisch überschrieben. Bei unveränderter Audiospur werden nur die Tags und der Prüfstand abgeglichen; die anderen Konten erhalten die tatsächlichen neuen MP3-Tags ohne erneuten Audio-Download.

Bei noch offenen Angaben läuft die Online-Recherche während der Bereinigung automatisch. Bereits erledigter Gain wird anhand des gemeinsamen Bearbeitungsstands nicht erneut angewendet. **Bereinigen** führt die anstehenden Schritte aus und überschreibt die Quelldatei. Ein Klick auf eine Spaltenüberschrift
sortiert; bei Status erscheinen offene Fehler beziehungsweise „Name prüfen“ zuerst.
**Erneut versuchen** liest betroffene Dateien erneut ein und
führt die Bereinigung weiter. Noch nicht erfolgreich übermittelte Dateien
werden erneut gesendet; bereits erfolgreiche Übermittlungen werden nicht
dupliziert und Gain wird auf fertige Dateien nicht erneut angewendet.

### Was sich an einer Datei ändert

- **Tags:** Titel, Interpret, freie Genrewerte und das belegte Jahr werden gezielt aktualisiert. Cover, Album, Kommentare und weitere nicht bearbeitete Tags bleiben erhalten. Mehrere Genres werden bei tatsächlichen Schreibänderungen im eindeutigen ID3v2.4-Format gespeichert; reine Anzeige konvertiert keine Dateien.
- **Jahr:** Ein vorhandenes Jahr wird gegen die passende Aufnahme geprüft und
  bei sicherem Beleg korrigiert. Das gilt für fehlerhaft zu frühe Jahre ebenso
  wie für spätere Wiederveröffentlichungsjahre. Manuell gewählte Jahre bleiben
  erhalten. Fehlende Jahre werden nur mit sicherem Online-Beleg ergänzt.
- **Name:** Sichere Namen werden `Titel - Interpret.mp3`. Namenskollisionen
  erhalten eine Nummer; vorhandene Zieldateien werden nicht überschrieben.
- **Gain:** Klassisches ReplayGain mit Ziel 89,0 dB, MP3-Pegelstufen und
  Clipping-Schutz. Dabei werden nur vorgesehene Pegelfelder und nötige
  MPEG-Prüfsummen verändert; der übrige MP3-Nutzdatenvergleich bleibt streng.

Es findet keine Neukodierung, Formatumwandlung oder Kürzung statt. Bei **Name
prüfen** bleiben vorhandene Tags und Dateiname erhalten; Gain wird unabhängig
versucht. Ein Gain-Fehler verhindert sichere andere Schritte nicht. Ergebnis
und Fehler stehen beim jeweiligen Titel.

### Genre und Jahr

Genre ist ein freies Textfeld. Gültige Bezeichnungen außerhalb der bisherigen Vorschläge bleiben erhalten, ebenso mehrere bereits gespeicherte Genrewerte. Bindestriche wie in **Pop-Rock** oder **Dance-Electro-Pop**, Schrägstriche und Kommas bleiben erhalten. Ein unverändert bestätigter Anzeigetext fasst vorhandene Mehrfachwerte nicht zusammen. HTML-Zeichenreferenzen werden dekodiert und äußerer Leerraum entfernt. Genre darf leer bleiben.

Das Jahr lässt sich einzeln von 1900 bis 2099 auswählen. Ohne vorhandenes oder
zuverlässig belegtes Jahr bleibt das Feld leer; die Online-Suche erfindet keinen
Wert.

Fehlende Genres erscheinen als **Fehlt**, fehlende Jahreszahlen als **Unbekannt**.
Eine abgeschlossene Audiobearbeitung mit fehlenden Angaben zeigt beispielsweise
**Bereinigt · Genre und Jahr fehlen**. Ein erneuter Klick auf **Bereinigen**
versucht nicht manuell geleerte Angaben nochmals zu recherchieren. Ohne belastbaren
Treffer bleiben sie offen. Sind zusätzlich Namen oder Fassung noch nicht sicher zugeordnet, nennt der Status beides, etwa **Bereinigt · Genre und Jahr fehlen · Namen prüfen**. Sind Genre und Jahr vorhanden, lautet der offene Hinweis **Bereinigt · Namen und Fassung prüfen**. „Bereinigt“ bestätigt die ausgeführten Dateischritte; erst „Fertig“ bestätigt auch die vollständigen Angaben.

Die Recherche korrigiert eindeutig zugeordnete Schreibfehler und vertauschte
Titel-/Künstlerfelder automatisch. Fehlende lyrische Titelzusätze wie
„(Who Loves Me)“ können aus dem passenden Katalogtreffer ergänzt werden.
Live-, Remix- und andere Fassungen sowie sämtliche Mitwirkenden werden gesondert abgeglichen. Fingerabdruck, Namen, Fassung und passende Laufzeit begründen die Zuordnung. Mehrere MusicBrainz-Kennungen im selben AcoustID-Treffer sind keine voneinander unabhängigen Quellen. Mehrdeutige Treffer bleiben zur Prüfung offen.

Vorhandene gültige Genre-Tags bleiben erhalten. MusicBrainz kann Genreangaben einer passend zugeordneten Aufnahme ergänzen; allgemeine Stimmungs- oder Werbetags gelten nicht als Genrebeleg. Widersprüchliche mögliche Veröffentlichungsjahre bleiben offen. Die Recherche nimmt weder das häufigste noch einfach das früheste Datum. Manuell bestätigte Jahre bleiben geschützt. Ungeprüfte zukünftige Dateijahre werden nicht als belegtes Rechercheergebnis ausgegeben.

### Online und persönliche Daten

Lokaler Chromaprint-Fingerabdruck und MusicBrainz-Textsuche starten parallel mit zwölf Sekunden Recherchebudget pro Titel. Passende AcoustID-Kandidaten werden anhand von Namen, Fassung, Laufzeit und Fingerabdruck bewertet; anschließend werden gezielt Angaben der passenden MusicBrainz-Aufnahme gelesen. Kurzzeitige Ausfälle werden begrenzt wiederholt. Fehlende Quellenbelege bleiben offen und sperren sichere lokale Arbeit nicht.

Titel, Künstler und Laufzeit gehen an MusicBrainz. Nur der lokal berechnete Fingerabdruck und die notwendige Dauer gehen mit der bestehenden Anmeldung an den zentralen Suchdienst und von dort an AcoustID. Audiodateien und Hörproben werden nicht übertragen. Der Anwendungsschlüssel bleibt auf dem Server; beim DJ ist keine Einrichtung erforderlich. Es gibt keinen öffentlichen Fingerprint-Submit. Die früheren Apple-/iTunes-, Deezer- und Google-Recherchen einschließlich ihrer automatischen Ausweichwege sind entfernt. Vorhandene private Konfigurationsdateien werden durch das Update nicht gelöscht oder ausgelesen.

### Neue und offene Titel in der Bibliothek prüfen

Die **Bibliotheksprüfung** liegt in der linken Navigation zwischen **Herunterladen** und **Aufbereitung** und verwendet direkt die Hauptansicht. Sie ergänzt neu hinzugekommene Dateien zum gespeicherten Bestand. Bestehende hashgebundene Bestätigungen werden übernommen und ohne neue Recherche aus der offenen Liste entfernt. Der Hintergrundlauf zeigt offene Angaben; **Pausieren** beendet laufende Recherche, **Fortsetzen** setzt die offenen Aufträge fort. Der Fortschritt bleibt konten- und ordnerbezogen nach einem Neustart erhalten. Beim Wechsel in einen anderen Bereich läuft die Prüfung im Hintergrund weiter.

Sichere Namenskorrekturen sowie belegte fehlende Angaben werden einzeln über die normale Aufbereitung gespeichert. Fehlendes Genre oder Jahr blockieren sichere Namen nicht. Bestehende Genres und manuelle Jahre werden bei abweichenden Vorschlägen erhalten; die Ergebnisdetails zeigen den offenen Unterschied. **In Aufbereitung öffnen** ermöglicht die gezielte Nacharbeit. **Offene erneut prüfen** startet einen ausdrücklichen neuen Versuch. Quellenfehler werden von fehlenden Treffern unterschieden und höchstens dreimal mit Pausen versucht.

Die Anzeige nennt ausschließlich die verbleibenden offenen Titel. Bei 3.055 Titeln und 1.054 Bestätigungen sind das 2.001 offene Titel; nach 22 weiteren Bestätigungen bleiben 1.979. Andere Konten übernehmen gemeinsame Bestätigungen. Eine fehlende Ramp blockiert die Metadatenübertragung nicht.

Dieser Lauf wendet keinen Gain an. Er erhält die Audiospur, Cover, Album und weitere Tags. Ändert sich eine Datei während der Recherche, wird ihr aktueller Stand erneut geprüft. Ein anderer Musikordner beendet zunächst die alte Hintergrundarbeit. Reine Tagkorrekturen verwenden dieselbe Titelkennung und benötigen keine erneute Audioübertragung.

Vollständig neu bestätigte Titel heißen **Geprüft** beziehungsweise **Korrigiert**. Fehlgeschlagene zusätzliche Suchwege ändern daran nichts und lösen keine erneute Abfrage aus. Das gilt auch beim Fortsetzen älterer Laufstände. Bei Teilerfolgen nennt der kurze Status den verbliebenen Prüfpunkt, etwa **Jahr prüfen** oder **Genre prüfen**; bereits erfolgreich ergänzte Werte bleiben erhalten. Die Details unterscheiden neue Belege, vorhandene unbestätigte Werte, abweichende Vorschläge und vorübergehende Quellenfehler.

Verarbeitungsstand und Zwischenspeicher liegen unter
`%LOCALAPPDATA%\de.solvex.musikredaktion\Aufbereitung`. Diagnoseberichte pro Lauf stehen dort
unter `Diagnose`. Bei Fehlermeldungen App-Version und Schritte angeben und
persönliche Dateinamen oder Zugangsdaten vor dem Weitergeben von Berichten entfernen.

Weitere Hilfe gibt es über **Hilfe** in der App und den
[privaten Issue-Tracker](https://github.com/PolaroidK/Knuddels/issues).

Titellisten sind durchgängig scrollbar; die Überschriften und Aktionen bleiben sichtbar. Auch bei mehreren Tausend Titeln werden nur die benötigten Zeilen dargestellt. Suche und Filter gelten für die gesamte Liste, eintreffende Hintergrundergebnisse erhalten Auswahl und Scrollposition.
