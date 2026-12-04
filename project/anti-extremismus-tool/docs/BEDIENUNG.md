# Bedienung und Hilfe

## Prüfen und lesen

Die vier Bereiche Chattext, AET, Fachbegriffe und Einordnung gehören zusammen. AET kennzeichnet das Ergebnis als JA, NEIN oder PRÜFEN. Die Einordnung zeigt gefundene Auslöser, Regelbegründung, Kontextsignale und gegebenenfalls die hinterlegte Katalogstufe. Bei unbekanntem Text wird nicht automatisch Entwarnung gegeben.

Bis zu 200.000 Zeichen können auf einmal geprüft werden. Strg+Enter startet die Prüfung; Leeren entfernt Text und Ergebnis aus der Ansicht. Bei einer geänderten Eingabe wird ein vorheriges Ergebnis verworfen. Die laufende Prüfung sperrt ihre Eingaben kurzzeitig. Zu langsame Suchmuster oder beschädigtes eigenes Wissen liefern eine Fehlermeldung statt eines Teilergebnisses.

## Fenster, F7 und Infobereich

Solange AET läuft, öffnet F7 das Fenster. Ist die Taste bereits durch ein anderes Programm belegt, steht ein Hinweis im Status. Dann über das Infobereichssymbol oder das Startmenü öffnen. Ein Zweitstart verwendet die vorhandene Instanz derselben Datenablage.

Das Schließen des Fensters lässt das Programm im Infobereich aktiv. Beenden im Fenster oder Infobereich beendet es vollständig. Den optionalen Windows-Anmeldestart richtet das Setup ein, wenn es mit `msiexec /i AntiExtremismusTool-<Version>.msi AUTOSTART=1` gestartet wird; `AUTOSTART=0` schaltet ihn wieder aus. Ohne Angabe bleibt ein vorhandener Anmeldestart erhalten. Die Anmeldestart-Aufgabe heißt `de.solvex.antiextremismustool`; das Setup übernimmt dabei die frühere Aufgabe `AntiExtremismusTool (AET)`. Die Deinstallation entfernt die AET-Aufgabe und die Startmenüverknüpfung, erhält aber das eigene Wissen.

## Eigenes Wissen

Wissen hinzufügen öffnet eine eigene Ansicht im gleichen Design. Auslöser, Titel und Fachbegriff sind erforderlich. Die Voreinstellung sucht den Wortlaut mit dem bestehenden Normalisierungs- und Wortgrenzenverfahren; Großschreibung und Akzente werden dabei vereinheitlicht. Für ein reguläres Suchmuster die Wortlaut-Auswahl ausschalten. Die Einordnungsstufe und AET-Relevanz bewusst wählen; nur bestätigte Projektentscheidungen hinterlegen.

Wissen verwalten zeigt ausschließlich die eigenen Regeln. Eine Entfernung verlangt eine gesonderte Bestätigung. Neu einlesen lädt einen zwischenzeitlich geänderten Dateistand. Escape oder Abbrechen schließen eine Eingabeansicht ohne Speichern. Während einer eigenen Wissensansicht ist die dahinterliegende Hauptansicht gesperrt.

Die Datei `%LOCALAPPDATA%\de.solvex.antiextremismustool\eigenes-wissen.json` ist kein Chatarchiv. Bei einem Lesefehler bleibt sie erhalten. Vor einer manuellen Reparatur eine eigene Kopie sichern. Veraltete Editoren schließen und neu einlesen, wenn AET einen zwischenzeitlichen Dateitausch meldet.

## Datenübernahme

Existiert noch keine Wissensdatei unter `%LOCALAPPDATA%\de.solvex.antiextremismustool`, übernimmt AET den Bestand des neuesten früheren Ordners (`AntiExtremismusTool`, dann `AntiExtremisTool`, dann `Knuddels-Aussage` unter `%LOCALAPPDATA%`) nach Validierung bytegleich. Erst wenn die neue Datei vollständig geschrieben ist, wird die alte Datei gelöscht und der frühere Ordner entfernt, sofern er danach leer ist; fremde Dateien darin und ältere Ordner bleiben unverändert. Lässt sich die alte Datei nicht entfernen, bleibt sie erhalten und die Statuszeile meldet es. Ein vorhandener neuer Bestand hat Vorrang; beide Bestände werden nicht automatisch vermischt. Eine defekte Altdatei wird nicht als leeres Wissen übernommen. Persönliche, ignorierte Konfigurationen im Quellordner werden nicht verwendet oder verändert.

Für Hilfe im privaten Issue-Tracker Programmversion, erwartetes und tatsächliches Verhalten sowie einen künstlichen Beispieltext angeben.
