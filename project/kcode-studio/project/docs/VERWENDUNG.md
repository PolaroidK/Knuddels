# KCode Studio verwenden

## Formatieren

Der obere Bereich enthält den unformatiert dargestellten Eingabetext.
Formatierungen bleiben im zugrunde liegenden Dokument erhalten und erscheinen
in Vorschau und Ausgabe. Text markieren und per Rechtsklick formatieren.
Ohne passende Auswahl sind bestimmte Aktionen nicht verfügbar.

Das Menü bietet benannte Farben, eigene RGB-Farben, Regenbogen, Größen,
Fett, Kursiv, Ausrichtung, Umbrüche, Zurücksetzen, Maskierung und Links.
Bot-/UserApp-Komponenten stehen ausschließlich in den entsprechenden Zielen
zur Verfügung. Nicht erlaubte Optionen werden deaktiviert.
**Gleiche Formatierung im ganzen Text ersetzen** ändert passende Stellen anhand
einer markierten Beispielstelle. Ein Zielwechsel behält das Quelldokument bei.

**Regenbogen-Umlauf für Auswahl …** verteilt die Farben Zeichen für Zeichen über
die ganze Markierung. Der Farbverlauf läuft über Wörter und Zeilen hinweg.
Leerzeichen, Umbrüche und Roh-KCode bleiben erhalten.
Fett, Kursiv, Farbe und Schriftgröße lassen sich auf derselben Markierung
kombinieren. Fett und Kursiv werden bei einer gemischten Markierung für den
gesamten markierten Text eingeschaltet. Ein erneuter Klick schaltet das jeweilige
Format aus. Links und andere Roh-KCode-Bausteine behalten ihre Syntax.

Für **MyChannel-Thema** stehen **Klein (11)**, **Groß (20)** und
**Sehr groß (26)** bereit. Andere formatierbare Ziele bieten auch
**Eigene Größe …**. Wildspace begrenzt die Schriftgröße in Vorschau und
KCode-Ausgabe auf 30.
Die [Support-Matrix](../KCODE-SUPPORT-MATRIX.md) enthält die vollständigen Regeln.

## Einfügen und Import

**KCode beim Einfügen automatisch erkennen** ist standardmäßig aktiv.
Erkannter KCode wird als bearbeitbarer Text mit gespeicherten Formatierungen
importiert. Das gilt auch für gepaarte Fett- oder Kursivmarkierungen ohne
Farb- oder Größenkennung, etwa `_Fett_` und `"Kursiv"`. Gerade
Anführungszeichen können dieselbe Form wie eine Kursivmarkierung haben. Für
wörtliches Einfügen lässt sich die automatische Erkennung ausschalten.

Unbekannte KCode-Konstrukte bleiben intern als Roh-KCode erhalten. Die Ausgabe
und Vorschau richten sich dennoch nach dem Zielprofil: nicht unterstützte
Komponenten werden ausgelassen, nicht unterstützte Links auf ihren Text
reduziert. Zurückwechseln stellt das ursprüngliche Quelldokument wieder dar.
Unter **Unbestätigt (Community-Wissen)** angebotene Bausteine sind keine
behauptete Zusage ihrer tatsächlichen Unterstützung durch Knuddels.

## Zeilenumbrüche und MyChannel

| Ziel | Ausgabe eines Zeilenumbruchs |
| --- | --- |
| Channel, K3, Wildspace | `#` |
| Bot- und UserApp-Nachricht | `°#°` |
| MyChannel-Thema, Zusatzinfo, Makro, Webseite/Forum | Echter Zeilenumbruch |

Thema und Zusatzinfo behalten auch Leerzeilen und Umschalt+Enter bei.
Der Zeichenzähler berücksichtigt erzeugte Formatierungszeichen und zählt
einen Zeilenumbruch als ein Zeichen. Bei Überschreiten von 250 beziehungsweise
2.000 Zeichen erscheint ein Hinweis; die Ausgabe wird nicht gekürzt.
Bei MyChannel-Makros trennt jede Zeile eine mögliche Makroantwort.

`#CHANNELNAME` kann in Thema und Zusatzinfo direkt eingegeben oder über
**Verlinkung → Channel verlinken (#CHANNELNAME)** eingefügt werden.
Beim Import bleibt die Raute in diesen beiden Profilen als Channelverweis
erhalten. Interne Channels und andere Zielkontexte sind dafür unbestätigt.

## Kopieren, PNG und Arbeitsstand

**KCode kopieren** setzt die aktuelle Ausgabe in die Windows-Zwischenablage.
**Vorschau als PNG** fragt nach einem Speicherort und exportiert die gesamte
Vorschau einschließlich der nicht im sichtbaren Ausschnitt stehenden Zeilen.
Das Bild ersetzt kein bearbeitbares KCode-Dokument.

Die Anwendung besitzt keine automatische Dokumentablage und keine nötige
Startkonfiguration. Vor dem Schließen den KCode kopieren und extern speichern,
wenn er erhalten bleiben soll. Der Editor sendet selbst nichts an Knuddels;
die Ausgabe wird vom Nutzer in das Ziel eingefügt.

Zurück zum [Überblick](../../UEBERBLICK.md).
