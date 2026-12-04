# Hall of Games – Bug-Empfänger

Kurzanleitung für den sicheren Empfang von Bugmeldungen auf dem PC des Maintainers.

| Zielordner | Ablage neuer Meldungen |
| --- | --- |
| `%USERPROFILE%\Desktop\Hall of Games Bug-Meldungen` | Unterordner `Bugmeldungen` |

## So funktioniert der Empfang

1. **Empfänger läuft automatisch:** Der PC-Abruf startet nach jeder Windows-Anmeldung im Hintergrund.
2. **Verbindung bleibt eingerichtet:** Die Cloud-Adresse und der App-Schlüssel sind fest in Hall of Games hinterlegt. Du musst nichts kopieren oder eintragen.
3. **Neue Meldungen ansehen:** Öffne den Ordner **Bugmeldungen**. Jede Meldung liegt dort als einzelne JSON-Datei; ein angehängtes Bild ist darin enthalten und liegt zusätzlich als Bilddatei gleichen Namens daneben.
4. **Alte Meldungen:** Eine Meldung verschwindet aus der HOG-Verwaltung, sobald das Cloud-Postfach sie angenommen hat. Ist der PC aus, holt er sie nach dem nächsten Start ab.

## Beim PC-Neustart

Du musst nichts neu eintragen: Das Cloud-Bugpostfach hat eine feste HTTPS-Adresse. Nach der Windows-Anmeldung startet der lokale Abruf automatisch und holt neue Meldungen ab. War der PC aus, bleiben Meldungen sicher im Cloud-Postfach und werden nach dem nächsten Start abgeholt.

## Ordnerübersicht

| Ordner | Inhalt |
| --- | --- |
| Verbindung | Lokale Empfänger-Konfiguration – nicht weitergeben |
| Bugmeldungen | Neue Bugmeldungen als einzelne JSON-Dateien, optional mit Bildanhang |
| Protokolle | Technische Start- und Fehlerprotokolle |

## Wichtig

Erst wenn der PC den Empfang mit Erfolg bestätigt, verschwindet die Meldung aus der App. Ist der PC oder die Verbindung nicht erreichbar, bleibt sie in der Warteschlange und wird später erneut versucht.
