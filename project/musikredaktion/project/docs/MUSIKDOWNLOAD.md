# Musik herunterladen

Der Bereich liegt nach **Musikbestand** und vor **Aufbereitung**. Er ist für alle angemeldeten Musikrollen verfügbar. Die native WPF-Ansicht verwendet MischWerk-Farben, Schriften und ein eigenes Download-Symbol. Das Tonspur-Repository bleibt unverändert; die benötigte Anwendungslogik wurde mit ihrer MIT-Lizenz in ein unabhängiges MischWerk-Modul übernommen und angepasst.

## Bedienung

1. Einen öffentlichen YouTube-Video-, YouTube-Music-Album-, Playlist- oder Mix-Link eingeben und **Links hinzufügen** wählen. Für mehrere Links per Doppelklick das eigene Fenster öffnen und dort bis zu 100 Links zeilenweise einfügen. **Aus Zwischenablage hinzufügen** öffnet bei mehreren Links ebenfalls dieses Fenster. Einzelne ungültige Links halten die übrigen nicht auf; normalisierte doppelte Links werden einmal übernommen.
2. Ein einzelner Musiktitel erscheint in der Warteschlange. Bei Sammlungen öffnet sich **Titelauswahl**. Gewünschte Titel beziehungsweise **Alle** auswählen und **Titel übernehmen** wählen. Mehrere Sammlungen werden in einer gemeinsamen Auswahl zusammengeführt. Die Übernahme startet noch keinen Download.
3. Unter **Downloads** ausdrücklich **Downloads starten** wählen. Die Playlist-Titel werden nacheinander geprüft und geladen; es muss nicht zuerst die gesamte Sammlung geprüft werden. Technisch nicht verfügbare oder fehlgeschlagene Titel bleiben als Fehler sichtbar und blockieren die übrigen nicht. **Pause** erhält den laufenden Auftrag zum Fortsetzen; **Abbrechen** beendet den aktuellen Auftrag beziehungsweise das Einlesen von Links. **Erneut versuchen** reiht fehlgeschlagene oder abgebrochene Aufträge erneut ein; erst **Downloads starten** beginnt den neuen Versuch. Auch während einer laufenden Übertragung hinzugefügte Titel warten auf einen weiteren ausdrücklichen Start.
4. Vollständig gespeicherte Musik wird über die gemeinsame Synchronisierung veröffentlicht. Neue Downloads erscheinen in **Aufbereitung → Zu prüfende Titel**; bereits geprüfte Musik bleibt dort ausgeblendet. Offene Angaben werden in der Aufbereitung bearbeitet.

Die Warteschlange bleibt pro Konto lokal gespeichert. Nach einem Neustart warten offene Aufträge auf **Fortsetzen**; fertige Einträge erscheinen nicht wieder. **Fertige entfernen** räumt abgeschlossene Einträge bereits während der Sitzung aus der Liste. Dabei bleiben alle Musikdateien sowie offene, pausierte, abgebrochene und fehlgeschlagene Aufträge erhalten. Die Warteschlange und die Titelauswahl sind durchgängig scrollbar. Nur sichtbare Zeilen werden dargestellt; Aktionen und Überschriften bleiben auch bei 960 × 560 Pixeln fest erreichbar. Technische Erklärblöcke und der frühere Reiter „Details“ entfallen.

Ein einzelner Link kommt in das einzeilige, vertikal zentrierte Eingabefeld. **Doppelklick** öffnet ein eigenes Fenster für mehrere Links, jeweils einer pro Zeile. **Übernehmen** fügt sie zur Liste hinzu; **Abbrechen** verändert nichts. Enthält die Zwischenablage mehrere Links, öffnet die Zwischenablage-Schaltfläche ebenfalls dieses Fenster. **Auswahl entfernen** sortiert markierte Aufträge aus, ohne Musikdateien zu löschen.

![Eigenes Fenster für mehrere Links, einer pro Zeile](screenshots/musikredaktion-mehrere-links.png)

## Feste Ausgabe

- **MP3 mit 320 kbit/s**, ohne Qualitätsauswahl.
- Ziel ist ausschließlich der konfigurierte MischWerk-Musikordner, standardmäßig `%USERPROFILE%\Music`. Ein anderer Ordner wird zentral in den Einstellungen gewählt. Während eines laufenden Abrufs oder einer Musikprüfung ist der Ordnerwechsel gesperrt.
- Dateinamen: **Titel - Interpret.mp3**. Ungültige Windows-Zeichen werden ersetzt, vorhandene Dateien bleiben erhalten; Kollisionen erhalten einen Nummernzusatz.
- Titel und eindeutig gelesener Interpret werden als MP3-Tags geschrieben. Bei offenem Interpreten enthält die Datei zunächst nur den Titel und heißt Titel.mp3; sie bleibt zur Aufbereitung offen. Gelieferte gültige Genrebezeichnungen bleiben frei erhalten, einschließlich mehrerer strukturierter Werte und ihrer Satzzeichen. Fehlendes Genre bleibt leer. Album-, Cover-, Kommentar-, Encoder- und ReplayGain-Tags werden bei neuen Downloads nicht übernommen; vorhandene Musikdateien werden dabei nicht bearbeitet.
- Strukturierte Songdaten haben Vorrang vor dem Videotitel. HTML-Zeichen, überflüssige Leerzeichen und eindeutige Videozusätze werden bereinigt; Fassungen wie „Radio Edit“ oder „Live“ und echte Künstlernamen bleiben erhalten. Unbelegte automatische Umbenennungen oder erfundene Schreibweisen werden nicht eingesetzt.
- Keine Gain-Berechnung, Lautstärkefilter oder zusätzliche Aufbereitung im Download-Modul. Der Encoder prüft Lesbarkeit, Dauer, MP3-Stream, 320 kbit/s und Musik-Tags. Weitere Bereinigung gehört in **Aufbereitung**, Randschnitte in **Musik schneiden**.
- Audio-Zwischenstände liegen im lokalen Download-Zustand außerhalb des Musikordners. Erst nach erfolgreicher Prüfung wird die fertige Datei über eine temporäre, vom Bestandsabgleich ausgeschlossene Datei atomar veröffentlicht. Vorhandene Musik wird nie überschrieben.

Bereits erfolgreich geladene, unveränderte Dateien können anhand ihres SHA-256-Werts wiederverwendet werden. Lokale Bearbeitungen werden erkannt. Die Wiedererkennung ist an das MischWerk-Ausgabeprofil gebunden; Tonspur-Dateien mit Gain oder anderem Ausgabeprofil werden nicht übernommen. Wiederhergestellte Aufträge verwenden immer den aktuell eingestellten Musikordner.

## Aufbau und Werkzeuge

`project/MusikDownload/` enthält die angepasste Logik: URL-Erkennung, Musikprüfung, Album-/Playlistabruf, Downloader, Encoder, Persistenz und Warteschlange. `MusikDownloadView` bindet diese Funktionen direkt in MischWerk ein. Im normalen Programm sind keine Beispielaufträge vorhanden.

Die unabhängigen Programme yt-dlp, FFmpeg/ffprobe und Deno werden mitinstalliert. `project/MusikDownload/tools-manifest.json` legt Versionen, Bezugsadressen, Archivprüfsummen und die SHA-256-Werte aller Werkzeugdateien fest. Der Build-Helfer `project/scripts/fetch_download_tools.py` verwendet ausschließlich `build/musikredaktion/` im Repository-Stamm für Werkzeuge und Zwischendateien, prüft die Dateien bei jedem Build und lädt fehlende Werkzeuge anhand dieses Manifests nach. Ein vorhandenes Tonspur-Verzeichnis wird dafür nicht benötigt. Lizenztexte sowie Bezugs- und Quellhinweise werden unter `Lizenzen/MusikDownload/` mitinstalliert.

Private Inhalte, Kontologin bei YouTube, laufende Livestreams und das Aufteilen nach Kapiteln gehören nicht zum Umfang. Feste Sammlungen sind auf 1.000 Einträge begrenzt. Automatische YouTube-Mixe liefern eine aktuelle Auswahl von höchstens 100 Titeln; das Startvideo bleibt im Link erhalten. Ein Mix kann sich bei späteren Abrufen ändern. Die ausdrückliche Auswahl entscheidet; eine fehlende oder abweichende YouTube-Kategorie und fehlende Song-Tags führen nicht zur Ablehnung. Strukturierte Angaben oder ein lesbarer Titel wie Künstler - Titel liefern die Namen. Ein beliebiger Uploadkanal wird nicht als Interpret erfunden; unklare Angaben bleiben leer und gehören in die Aufbereitung. Eine akustische Klassifikation wird beim Download nicht ausgeführt. Änderungen beim Anbieter können eine Programmaktualisierung erforderlich machen.

## Prüfung

Der reguläre Prüfweg verwendet synthetische Metadaten, simulierte Übertragungen und selbst erzeugte Audiosignale. Er prüft unter anderem tatsächliche 320-kbit/s-Kodierung, Pegelerhalt bei leisen und lauten Quellen, erlaubte Tags und Genres, Annahme ohne Kategoriefilter, atomare Veröffentlichung, Kollisionen, Wiedererkennung, Pause, Wiederherstellung, Wiederholen, festen Zielordner und automatische Übergabe an den simulierten gemeinsamen Cloud-Bestand.

```powershell
dotnet run --project project/MischWerk.Musikredaktion.Tests --configuration Release -- --download
```

Online-Prüfungen laufen ausschließlich getrennt mit einem ausdrücklich übergebenen eigenen oder freigegebenen Link:

```powershell
dotnet run --project project/MischWerk.Musikredaktion.Tests --configuration Release -- --download-online --url '<freigegebener Musiklink>'
# Nur die echte Titelauswahl eines ausdrücklich übergebenen Playlist-/Mix-Links prüfen:
dotnet run --project project/MischWerk.Musikredaktion.Tests --configuration Release -- --playlist-online --url '<freigegebener Playlist-Link>'
```

Am 9. November 2026 bestand zusätzlich ein echter Live-Abruf eines öffentlich vom Künstler freigegebenen Titels. Geprüft wurden Kodierung, Tags, Genre-Begrenzung und Dateiname. Die Datei und ihr Quellverweis liegen ausschließlich im ignorierten Prüfbereich unter `build/musikredaktion/`; keine Übernahme in persönliche Musikordner und keine produktive Cloud-Veröffentlichung. Der normale Prüflauf enthält keinen echten Video-Link.

Die isolierten Layout-Aufrufe bleiben für die Gestaltung verfügbar:

```powershell
dotnet run --project project/MischWerk.Musikredaktion.Tests --configuration Release -- --download-vorschau
./project/scripts/Capture-Screenshots.ps1
```

Die Mehrfachlink-Aufnahme entsteht im isolierten Aufruf `--download` unter `build/musikredaktion/musikredaktion-regression/<ID>/download-mehrere-links.png`; die geprüfte Aufnahme wird nach `project/docs/screenshots/musikredaktion-mehrere-links.png` übernommen. Sie verwendet ausschließlich synthetische Video-IDs.
