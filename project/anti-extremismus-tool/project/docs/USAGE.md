# Bedienung und Hilfe

## Prüfen und lesen

Die vier Bereiche Chattext, AET, Fachbegriffe und Einordnung gehören zusammen. AET kennzeichnet das Ergebnis als JA, NEIN oder PRÜFEN. Die Einordnung zeigt gefundene Auslöser, Regelbegründung, Kontextsignale und gegebenenfalls die hinterlegte Katalogstufe. Bei unbekanntem Text wird nicht automatisch Entwarnung gegeben.

Bis zu 200.000 Zeichen können auf einmal geprüft werden. Strg+Enter startet die Prüfung; Leeren entfernt Text und Ergebnis aus der Ansicht. Bei einer geänderten Eingabe wird ein vorheriges Ergebnis verworfen. Die laufende Prüfung sperrt ihre Eingaben kurzzeitig. Zu langsame Suchmuster oder beschädigtes eigenes Wissen liefern eine Fehlermeldung statt eines Teilergebnisses.

## Fenster, F7 und Infobereich

Solange AET läuft, öffnet F7 das Fenster. Ist die Taste bereits durch ein anderes Programm belegt, steht ein Hinweis im Status. Dann über das Infobereichssymbol oder das Startmenü öffnen. Ein Zweitstart verwendet die vorhandene Instanz derselben Datenablage.

Das Schließen des Fensters lässt das Programm im Infobereich aktiv. Beenden im Fenster oder Infobereich beendet es vollständig. Den optionalen Windows-Anmeldestart im Setup auswählen; eine erneute Setup-Ausführung kann ihn wieder ausschalten. Die Deinstallation entfernt die AET-Aufgabe und Programmverknüpfungen, erhält aber das eigene Wissen.

## Eigenes Wissen

Wissen hinzufügen öffnet eine eigene Ansicht im gleichen Design. Auslöser, Titel und Fachbegriff sind erforderlich. Die Voreinstellung sucht den Wortlaut mit dem bestehenden Normalisierungs- und Wortgrenzenverfahren; Großschreibung und Akzente werden dabei vereinheitlicht. Für ein reguläres Suchmuster die Wortlaut-Auswahl ausschalten. Die Einordnungsstufe und AET-Relevanz bewusst wählen; nur bestätigte Projektentscheidungen hinterlegen.

Wissen verwalten zeigt ausschließlich die eigenen Regeln. Eine Entfernung verlangt eine gesonderte Bestätigung. Neu einlesen lädt einen zwischenzeitlich geänderten Dateistand. Escape oder Abbrechen schließen eine Eingabeansicht ohne Speichern. Während einer eigenen Wissensansicht ist die dahinterliegende Hauptansicht gesperrt.

Die Datei `%LOCALAPPDATA%\AntiExtremismusTool\eigenes-wissen.json` ist kein Chatarchiv. Bei einem Lesefehler bleibt sie erhalten. Vor einer manuellen Reparatur eine eigene Kopie sichern. Veraltete Editoren schließen und neu einlesen, wenn AET einen zwischenzeitlichen Dateitausch meldet.

## Datenübernahme

Existiert noch keine neue Wissensdatei, kann AET den vorhandenen Bestand aus `%LOCALAPPDATA%\Knuddels-Aussage\eigenes-wissen.json` nach Validierung bytegleich übernehmen. Die alte Datei bleibt unverändert. Ein vorhandener neuer Bestand hat Vorrang; beide Bestände werden nicht automatisch vermischt. Eine defekte Altdatei wird nicht als leeres Wissen übernommen. Persönliche, ignorierte Konfigurationen im Quellordner werden nicht verwendet oder verändert.

Für Hilfe im privaten Issue-Tracker Programmversion, erwartetes und tatsächliches Verhalten sowie einen künstlichen Beispieltext angeben.
