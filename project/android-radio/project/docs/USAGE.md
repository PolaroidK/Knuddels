# Bedienung und Daten

Diese Anleitung beschreibt den aktuellen Stand 1.0 / Build 1 einschließlich der
Firebase-/Homepage-Anbindung. Er ersetzt die frühere Starter-Vorabversion.
Bereitstellungs- und Prüfstände der Gegenseite stehen getrennt in der
[Firebase-Anleitung](../FIREBASE_ANDROID_SETUP.md).

## Handy und Uhr

Der Stream läuft ausschließlich auf dem Smartphone oder Tablet. Die Watch-App
sendet Play-/Stoppbefehle über die Wear Data Layer und zeigt den vom Handy
übertragenen Zustand. Beide Geräte benötigen die passende App, dieselbe
Release-Signatur und Google Play-Dienste. Eine allein installierte Watch-App ist
kein eigenständiges Radio. Die Hauptseite zeigt das vollständige Vinyl sowie
Titel und Interpret; ohne Verbindung steht dort „Getrennt“. Wische nach links
zu Status, Programm und gegebenenfalls deinem zuletzt abgesendeten Wunsch.
Die Punkte unten zeigen die aktuelle Seite. Auf der Statusseite wird eine
fehlende Kopplung ausdrücklich als „Handy nicht verbunden“ angezeigt.

Die Player-Taste bleibt beim Verbinden oder Nachladen auf Stoppen, solange die
Wiedergabe gewünscht ist. Der Halo ist nur bei tatsächlicher Wiedergabe
aktiv. Pause über die Android-Mediensteuerung wirkt als vollständiger Stopp.
Nach dem Stopp kann die Medienkarte verschwinden; die App startet den Stream neu.

Der kompakte Player zeigt Vinyl und Play-/Stopptaste links, Titel und Interpret als gemeinsamen Lauftext in der Mitte und den Timer rechts. Lange Titel laufen innerhalb ihrer
Textfläche; kurze Titel stehen still. Tippe auf den Titelbereich, um den
vollständigen Titel, Interpret, Sendung und Moderation
zu lesen. Das Popup aktualisiert sich bei Titelwechseln und lässt sich über
X, „Schließen“, Zurück oder eine angeschlossene Escape-Taste schließen.
Wiedergabe und ein laufender Timer bleiben dabei unverändert.

Die Gerätetasten regeln die Medienlautstärke. In der App gibt es keinen
Lautstärkeregler und keine Stummschalttaste mehr; ihr interner Startpegel
beträgt 100 Prozent. Alte gespeicherte Absenkungen werden nicht übernommen.
Die optionale Timer-Ausblendung bleibt wirksam. Sendeplan und Wunschbox sind
über die untere Navigation erreichbar. Eine gesperrte Wunschbox zeigt dort
ein Schloss. Unter dem Player gibt es keine Verbindungs- oder Nachladezeilen.
Bei deaktivierten Animationen oder Energiesparmodus ist der
Leuchteffekt statisch. Die Titelhistorie zeigt zunächst fünf Senderangaben.
„Mehr sehen“ blendet bis zu zehn ein, „Weniger sehen“ klappt die Liste wieder
ein. Bei höchstens fünf Einträgen entfällt der Button. Uhrzeiten erscheinen ohne
Sekunden als `HH:mm`. Die App speichert kein
eigenes dauerhaftes Hörarchiv.

## Reiter und Hintergrundwiedergabe

Beim ersten Öffnen zeigt die App kurz die originale MischWerk-Bühne mit dem
bereits eingebetteten Logo und dem Schriftzug: 0,3 Sekunden einblenden, zwei
Sekunden vollständig zeigen und 0,3 Sekunden zur Bedienoberfläche überblenden.
Antippen überspringt jederzeit. Bei deaktivierten Animationen oder im
Energiesparmodus bleibt das Motiv dieselben 2,6 Sekunden statisch sichtbar
und kann ebenfalls übersprungen werden.
Das Bühnenmotiv ist Bestandteil der App und benötigt keinen Download.
Senderdaten, Team und Sendeplan werden währenddessen bereits vorbereitet.
Reiterwechsel, Rückkehr aus dem Hintergrund und ein Activity-Neuaufbau starten
keine weitere Markenanimation innerhalb desselben App-Prozesses.

Die fünf Plätze am unteren Bildschirmrand über der Android-Systemnavigation
führen zu Start, Das Team, Wunschbox, Sendeplan und Historie. Der letzte Platz
öffnet dauerhaft direkt die Historie. Die aktive Seite ist golden markiert.
Die Chartstürmer gehören zum Startbereich; bei ihrer Anzeige bleibt Start markiert.
Maus-Hover und langes Drücken
zeigen den Namen als Tooltip; Bedienungshilfen erhalten denselben zugänglichen Namen.
Bei geschlossener oder unbekannter Wunschbox zeigt ihr Icon ein Schloss und
öffnet keine Seite. Schließt die Box während der Eingabe oder wird ihr Status
ungültig, wechselt die App zurück zu Start. Der Tooltip nennt auch die Sperre.
Start zeigt das ganze Bühnenmotiv unter Überschrift und Einleitung, mit zwölf dp
Abstand. Es passt sich dem freien Platz an; lange Texte und große Schrift dürfen
scrollen. In flachem Querformat stehen Player und Seiteninhalt nebeneinander.
Bei sichtbaren Hörercharts steht direkt unter dem Player der goldene Button
„Chartstürmer“ mit aufsteigender Chartlinie. Ausgeblendete oder noch nicht
bestätigte Charts haben dort keinen Zugang; der Button samt Abstand entfällt.
Ein zusätzliches Auswahlmenü gibt es nicht.
Historie zeigt die zuletzt gespielten Titel.
System-Zurück führt von den anderen Seiten wieder zu Start.

Ein gestarteter Stream läuft beim Wechsel der Reiter und nach dem Wechsel auf
den Android-Startbildschirm weiter. Die Android-Mediensteuerung bietet die
Wiedergabesteuerung im Hintergrund; Stoppen in der App oder Pause über die
Mediensteuerung beendet den Stream. Texteingaben in der Wunschbox und
Scrollpositionen bleiben beim Reiterwechsel erhalten.

## Wunschbox

Die früheren Starter-APKs enthielten keine produktive Firebase-Konfiguration und konnten
keine echten Wünsche versenden. Der aktuelle Stand besitzt die
Firebase-Adapter und die getrennten Functions-Codebases. Ein echter Wunschversand
erfordert die passende Radio-Konfiguration und die eingerichtete Gegenseite. Eine
Google-Services-Datei aus einer anderen App ist kein passender Ersatz: Sie muss
für die Radio-Paket-ID `de.solvex.radiomischwerk` registriert sein.

Debug verwendet standardmäßig einen lokalen Fake mit künstlichen Zuständen.
Release verwendet bei passender Firebase-Konfiguration den Callable-Adapter,
ansonsten eine ausdrücklich konfigurierte HTTPS-Relay-Adresse; ohne beides
bleibt der Client nicht konfiguriert. Die frühere Starter-Ausgabe enthielt weder Firebase-
Projektkonfiguration noch eine Ersatzadresse. Die spätere Einrichtung steht in
[FIREBASE_ANDROID_SETUP.md](../FIREBASE_ANDROID_SETUP.md). Wünsche gelangen über
den signierten Knuddels-Statuskanal zur vorhandenen Queue; es gibt keinen
zusätzlichen WebHook und keine zweite Wunschliste.

## Daten und Netzwerk

Überschriften und Einleitungen aller sechs Seiten, die zusätzliche Begrüßung
und Teamprofile kommen aus derselben Quelle wie auf der Homepage. Bestätigte
Änderungen werden in der sichtbaren App automatisch übernommen; für spätere
Inhaltsänderungen ist kein neues App-Update nötig. Absätze, Fett/Kursiv sowie
Aufzählungen und nummerierte Listen bleiben erhalten. Offline bleiben die zuletzt
erfolgreich geladenen Inhalte sichtbar. Der [native Datenweg](ANDROID_CONTENT_SYNC.md)
beschreibt Quellen, Aktualisierung und getrennte Prüfungen.

In den Hörercharts lassen sich die zuletzt gespielten Songs mit einem bis fünf
Sternen bewerten. Erst nach der Serverbestätigung erscheint „gespeichert“.
Eine Änderung ersetzt die eigene Monatswertung; nach einem unklaren Ergebnis
verwendet „Erneut versuchen“ dieselbe Übermittlung. Die aktuelle Auswahl und
die eigenen Sterne kommen aus der gemeinsamen Firebase-API. Eine sichtbare
Registrierung ist nicht erforderlich; die App teilt ihre bestehende anonyme
Firebase-Sitzung mit der Wunschbox. Unterschiedliche anonyme Geräte und Browser
sind unterschiedliche Nutzerkennungen.

Unter einer eigenen Wertung bietet „Bewertung entfernen“ die vollständige
Rücknahme an. Während „Wird entfernt …“ bleiben die bisherigen Sterne stehen;
erst die Serverbestätigung leert sie. Bei einem unklaren Ergebnis lässt sich
derselbe Auftrag über „Erneut versuchen“ wiederholen. Die Rücknahme betrifft
die eigene Stimme im aktuellen Monat und einen noch auswählbaren Song.

Die zentrale Firebase-Einstellung „Hörercharts anzeigen“ wird im Vordergrund
regelmäßig alle fünf Sekunden erneut gelesen. Wird sie ausgeschaltet, schließt
sich eine geöffnete Hörercharts-Seite und der Startseitenbutton verschwindet.
Bei einer unbekannten Einstellung bleiben die Hörercharts ebenfalls gesperrt.
Der Desktop-Starter öffnet die Homepage-Vorschau standardmäßig im gemeinsamen
Firebase-Modus (`?firebase=live#hoerercharts`). Nur der ausdrücklich gewählte
Demo-Modus hat einen getrennten Testschalter.

Team und Sendeplan werden bereits beim App-Start geladen: die Teamliste sowie
die vorherige, aktuelle und nächste Woche. Beim Reiterwechsel bleibt der
geladene Stand sofort sichtbar. Die App speichert diese öffentlichen Daten
lokal und zeigt sie auch nach einem Neustart während der Aktualisierung an.
Ein Hinweis kennzeichnet gespeicherte Daten oder eine fehlgeschlagene
Aktualisierung. Ohne einen zuvor geladenen Stand benötigt der erste Abruf
weiterhin eine Netzwerkverbindung.

Die Teamseite zeigt wie die Homepage Profilkarten mit Bild, Name und Funktionen.
Antippen öffnet die Vorstellung und Musikvorlieben; Zurück oder „Schließen“
kehrt zur Auswahl zurück. Ein fehlendes oder nicht ladbares Foto verwendet
das passende Ersatzbild. Der Player läuft dabei weiter. Der Sendeplan bündelt
Sendung und Moderation in einer Spalte und zeigt rechts den Zeitraum.

Der isolierte Demo-Modus der Homepage-Vorschau besitzt eigene Ansichtsbeispiele
im Browser. Sie sind kein veröffentlichter Firebase-Stand. Für den optischen
Android-Abgleich gibt es einen ausdrücklich aktivierten Debug-Build aus
denselben Vorschauquellen; normale Builds lesen weiterhin Firebase. Details
stehen in [Build und Prüfung](BUILD_RELEASE.md).

Aktuelle Titel kommen bevorzugt aus Firebase. Fehlt dort ein gültiger Titel,
nutzt die App die vorhandenen aktuellen Streamdaten. Die Titelhistorie bleibt
eine eigene Ansicht und dient nicht als Ersatz für den aktuellen Titel.

Zum Radiohören ruft das Handy den HTTPS-Audiostream sowie öffentliche Sender-,
Titel- und Historienadressen ab. Dadurch erhält der jeweilige Dienst die üblichen
Verbindungsdaten. Lokale Wunsch-/Arbeitszustände liegen im privaten
App-Speicher. Die Wunschbox überträgt bei späterer Aktivierung den eingegebenen
Text und gegebenenfalls Anzeigenamen an den eingerichteten Dienst; Firebase-
Anmeldung und App Check sind nur mit entsprechender Projektkonfiguration aktiv.
Die Uhr erhält Wiedergabe- und Wunschstatus vom Handy.

## Probleme eingrenzen

- **Kein LIVE:** Internetverbindung, Senderverfügbarkeit und Geräte-/Playerlautstärke prüfen.
- **Keine Benachrichtigung:** Benachrichtigungsfreigabe der App prüfen; Audio kann trotzdem laufen.
- **Uhr ohne Verbindung:** Handy-App öffnen, Gerätekopplung und Google Play-Dienste prüfen.
- **APK lässt sich nicht aktualisieren:** Gerätetyp, Mindestversion und vorhandene Signatur vergleichen.
  Eine Deinstallation entfernt lokale App-Daten; diese nicht unbedacht als ersten Schritt verwenden.
- **Wunschbox nicht verfügbar:** Öffnungsstatus, Verbindung und bei eigenen Builds die Firebase-Einrichtung prüfen.

Fehler mit Gerät, Betriebssystem, Versionsname/Build und Schritten im
[Issue-Tracker](https://github.com/BerlinAlexK93/Android-Radio-MischWerk/issues) melden.
Die [Prüfprotokolle](REFERENCE.md) unterscheiden Emulatorprüfungen von noch
offenen Prüfungen mit echter Uhr, Bluetooth und hörbarer Ausgabe.

## Sendeplanpflege für die Redaktion

Im aktuellen Quellstand können die zwei vorhandenen Redaktionskonten Sendungen
in der App anlegen, bearbeiten und löschen. Der Bearbeitungsmodus lässt sich
unabhängig von der Anmeldung beenden. [Bedienung und Hinweise](ANDROID_SCHEDULE_EDITOR.md).
