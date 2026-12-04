# Ramp-Analyse der Musikredaktion

Wie die Musikredaktion Ramp-Marken erzeugt und prüft. Datenformat, Aufnahmebindung, Revisionen und Vorrang regelt der gemeinsame [Ramp-Datenvertrag](../../docs/RAMP-DATENVERTRAG.md); dieses Dokument ergänzt ihn nur um das Analyseverfahren.

## Verfahren

Die Analyse steckt in [SeparatedRampAnalyzer](../src/MusikSchnitt/Ramp/SeparatedRampAnalyzer.cs) und trägt die Kennung `htdemucs-yamnet-naudio`, Analyseversion `conservative-v1`, Gewichts-SHA-256 `8726e21a993978c7ba086d3872e7608d7d5bfca646ca4aca459ffda844faa8b4`. Die Versionskennung bindet zusätzlich YAMNet, Decoder und die fest validierte Entscheidung.

1. **Dekodieren:** NAudio liest höchstens die ersten 120 Sekunden als Stereo mit 44,1 kHz. Die NAudio-Dateiuhr stimmt mit der Decoderbasis des Live Studios überein; es gibt keinen Cue-In, keine Fades und keinen pauschalen MP3-Delay-Abzug. Titel unter einer Sekunde oder über sieben Tagen sowie mehr als zwei Kanäle werden abgewiesen.
2. **Stimme trennen:** Ein eigener Prozess der mitgelieferten Runtime (`SeparateVocals.py`) trennt mit HTDemucs die Gesangsspur ab – isoliert gestartet, zwei CPU-Threads, niedrige Priorität, sechs Minuten Zeitgrenze. Temporäre Dateien liegen unter `%TEMP%\MischWerk\Ramp` und werden danach entfernt; die Musikdatei bleibt unverändert.
3. **Stimmeinsatz bestimmen:** Die Gesangsspur wird auf Mono mit 16 kHz umgerechnet und von YAMNet in überlappenden Fenstern von 0,96 Sekunden mit 0,48 Sekunden Schritt bewertet. Die Entscheidung trifft [VocalOnsetProbe.Evaluate](../src/MusikSchnitt/Ramp/VocalOnsetProbe.cs): Das erste Fenster mit Stimmwert ab 0,25 ist der Kandidat. Nur wenn auch das folgende Fenster mindestens 0,25 erreicht und eines der beiden mindestens 0,55, gilt der Einsatz als stabil; sonst bleibt er `uncertain`. Ein früher schwacher Stimmhinweis verhindert so eine fälschlich später angesetzte sichere Ramp.
4. **Ergebnis:** Ein stabiler Kandidat wird als `estimated` mit 960 ms Unsicherheit gespeichert. Ohne Stimmwert im untersuchten Abschnitt lautet der Zustand `not-detected-in-scan`; das beweist keinen vollständig instrumentalen Titel. Zu kurze Analysen ergeben `unavailable`.

`VocalOnsetProbe.AnalyzeAsync` und `AnalyzeCanonicalAsync` sind zusätzlich ein lesender Messweg ohne Stimmtrennung für Vergleichsprüfungen; sie schreiben weder Tags noch Firebase. YAMNet-Werte sind unkalibrierte Klassenwerte und keine Trefferwahrscheinlichkeiten.

## Warteschlange und Bedienung

Die Warteschlange (`RampAnalysisQueue`) führt eine Analyse gleichzeitig aus und pausiert bei zu wenig freiem Arbeitsspeicher. Lange Modellarbeit hält keine Musikabgleich-Sperre; erst die überprüfte Tagübernahme erhält kurz die gemeinsame Dateisperre. Pausieren erhält offene Arbeit; nach Neustart werden nur fehlende oder veraltete Analysen erneut eingereiht.

Die Ramp-Ansicht bietet Suche, Statusfilter, virtualisierte Scrollliste, Vorhören, Positionsregler und manuelle Millisekundenmarke. Vorhören hält eine private temporäre Kopie offen. Manuelle Marken (`corrected`) prüfen die unveränderte Audioidentität und bleiben gegen späte automatische Ergebnisse geschützt. Nach reinen parallelen Tagänderungen kann das bestehende Modellergebnis ohne zweite Analyse auf die aktuelle Hülle übertragen werden.

Externe Ramp-Datenbanken werden nicht abgefragt; es werden keine Musikdateien hochgeladen.

## Runtime und Lizenz

Die private eingebettete Runtime wird mit Manifest, unveränderten Herstellerlizenzen und vollständigem Dateihashinventar vorbereitet. Demucs-Quellcode und Gewichte sind lizenzseitig getrennt: Der Nutzer hat die erlaubte Mitlieferung der konkret verwendeten Gewichte nach eigener Recherche ausdrücklich auch für Demucs bestätigt. Daraus wird keine pauschale MIT-Gewichtslizenz oder allgemeine Rechtsfreigabe für fremde Anwendungen abgeleitet.

## Grenzen

Die Schätzung ist bewusst konservativ und keine allgemeine Erkennungsquote für den gesamten Bestand. Referenzprüfungen mit öffentlich annotierten Aufnahmen bleiben ausschließlich im ignorierten `build/`; Audiodateien, Annotationen und persönliche Prüflisten werden nicht mitgeliefert. Instrumentale Aufnahmen, Rap, leise Einsätze und lange Intros können unsicher bleiben und lassen sich jederzeit manuell korrigieren.
