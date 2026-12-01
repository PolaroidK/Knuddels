# Gemeinsame Fensteraufteilung der Homepage

## Werkhallen-Design ab 15. November 2026

Web, Smartphone und Wear übernehmen die Gestaltung der nativen Knuddels-Userapp
0.1.445 / Build 445 (Designstand im Referenzcommit `8b0bdf42`). Die folgenden
Festlegungen ersetzen die älteren Gestaltungsbeschreibungen dieser Datei.
Technische Datenquellen, Authentisierung, Audioinstanzen, Wunschstatus und
Revisionsverträge bleiben erhalten. App und Wear behalten Version 1.0 / Build 1.

Die Radiofläche zeigt statische Graphitpaneele auf `#141414`, feine Metallkanten
und eine glatte Playfassung ohne wiederholte Vinylrillen. Genau zwei vollständige
Goldlinien tragen längliche Champagnerreflexe im 18-Sekunden-Zyklus, um neun
Sekunden versetzt. Beide Glanzkerne bleiben während des gesamten Zyklus auf ihren
Linien sichtbar. Web misst Text- und Bedienrechtecke; Smartphone berücksichtigt
die gemessenen Titel-, Timer-, Steuerungs- und eigenen Wunschflächen. Lage und
Länge der Segmente passen sich den freien Materialflächen an. Schmale Ansichten
reservieren dafür einen kleinen Materialrand. Der normale Android-Player bleibt
höchstens 100 dp hoch. Auf Wear liegen zwei kurze Diagonalen in den freien seitlichen
Flächen oberhalb der Titelanzeige, innerhalb des runden Bildschirms. Die
Goldreflexe bleiben unabhängig vom Wiedergabestatus. Bei reduzierter Bewegung
stehen sie still; nativ gilt das zusätzlich im Energiesparmodus. Ambient bleibt
schwarz und ohne interaktive oder dekorative Animation.

Der an tatsächliche Wiedergabe gebundene RGB-Rand verwendet zwölf Farbstationen.
Smartphone und Web behalten 42 Sekunden, Wear seinen gedämpften 48-Sekunden-Zyklus.
Stop, Nachladen und Fehler entfernen den Wiedergabeschein weiterhin unmittelbar.
Menüs verwenden Outfit, goldene Überschriften, ruhige Graphitflächen und kleinere
Radien. Native Player-, Überschriften- und Inhaltsflächen teilen dieselben
Außenkanten. 12 dp Innenabstand und eine einheitliche Paneelneigung vermeiden
versetzte Text- und Materialkanten zwischen übereinanderstehenden Bereichen. Die eigenständige Startbühne und ihre redaktionellen Inhalte bleiben erhalten.

Im Web sitzt Play ab 1200 Pixeln horizontal mittig zwischen Musik und Sendung;
die Logos stehen symmetrisch außen. Der Lautstärkeregler liegt auf allen Breiten
waagerecht unter der Sendung. Die zusätzlichen Sendeplan-/Wunschboxaktionen im
Player sind entfernt. Beide Ziele bleiben in der oberen Navigation erreichbar.
Der Wunschboxreiter zeigt bei geschlossenem oder unbekanntem Status ein Schloss,
bei frischem offenen Status das Notensymbol. Die bestehende Zugangssperre bleibt
wirksam. Android behält seinen vorhandenen Symbolwechsel, den kompakten
horizontalen Player, den Informationsdialog und den Timer.

`viewport-layout.css` liefert weiterhin die gemeinsame Maßeinheit aus tatsächlicher
Browserbreite und -höhe. Das abschließende `workshop-layout.css` verwendet diese
Einheit auch für Logos, Playtaste, Schriften, Abstände und Wunschstatus. Mehr Fläche
vergrößert die Darstellung; schmale Fenster wechseln in die kompakte Anordnung.
Größenänderungen erhalten Playerinstanz, Daten, Fokus und offene Entwürfe.
Material und Lichtgeometrie passen sich ohne neue Medienabrufe oder Datentimer an.

Aktuelle Ansichten: [Web-Player mit zwei Goldreflexen](screenshots/web/workshop-gold-1920.png),
[Android-Historie](screenshots/android/android-player.png) und
[Wear-Player](screenshots/wear/wear-buffering.png).

Vorschau und lokale Hosting-Dateien sind gemeinsam angepasst. Diese Quelländerung
führt kein Hosting-, Functions- oder Regeldeployment aus. Die vorherigen
Veröffentlichungsnachweise weiter unten gelten für ihren damaligen Stand.

Der anschließende Strukturauftrag erhält diese Gestaltung unverändert.
`hosting/templates/` enthält die fachlichen HTML-Bereiche; `homepage.css` die zuvor
eingebetteten Basisstile. `homepage-entry.js` verbindet die getrennten Komponenten
für Navigation, Player, Lauftext, Sendeplan, Historie, Stationskontext und Konto.
Die vorhandenen Fachereignisse, Datenquellen und Abrufintervalle bleiben erhalten.
Der statisch erzeugte Einstieg vermeidet zusätzliche Laufzeitabrufe für Vorlagen.
Der Pflegeweg steht unter [Hosting](../firebase/hosting/HOSTING.md).


## Sendeplan: Wochenfenster und Abrufe ab 13. November 2026

Die lokale Homepage lädt zuerst die gewählte Woche und danach sequenziell die
fehlenden Nachbarwochen vor. Das Fenster umfasst die vorige, aktuelle und nächste
Berliner Kalenderwoche, insgesamt 21 Tage. Tageswechsel und Wiederöffnung nutzen
den vorhandenen Bestand; normale gleichzeitige Anforderungen teilen denselben
laufenden Wochenabruf.

Die sichtbare Woche wird frühestens nach 60 Sekunden erneut vollständig über
`getPublicSchedule({week})` gelesen. Andere vorgeladene Wochen werden erst bei
ihrer Auswahl und abgelaufener Frist neu geprüft. Auch fehlgeschlagene Abrufe
halten diese Frist ein; die ausdrückliche Wiederholen-Aktion darf sofort prüfen.
Ausgeblendete Seiten pausieren die Hintergrundprüfung. Die Teamprüfung behält
ihren bisherigen unabhängigen Takt.

Nach eigener bestätigter Speicherung wird sofort nachgeladen. Läuft bereits ein
Abruf, folgt danach eine neue Bestätigung. Beim Verschieben einer Sendung werden
Quell- und Zielwoche anhand des bestehenden `movedToWeek`-Ergebnisses aktualisiert.
Unveränderte Einträge behalten DOM-Zeilen, Fokus und Scrollposition; Fehler
entfernen den vorhandenen Plan nicht.

Ein lokaler Kalendervergleich erkennt den Berliner Wochenwechsel ohne zusätzliche
Datenabfrage. Zwei weiterhin gültige Wochen werden wiederverwendet, der alte Rand
wird entfernt und der neue Rand vorgeladen. Eine noch zulässige Tagesauswahl bleibt
erhalten; eine aus dem Fenster gefallene Auswahl wechselt auf den heutigen Tag.
Seitenende verwirft ausstehende Zustellungen und den Lesecache; Wiederöffnung
bestätigt das neue Fenster.

Die Gegenfälle stehen in `project/tools/web-tests/schedule-cache.spec.cjs` und
laufen mit `npm --prefix project/tools run test:web`. Sie prüfen Abrufzahlen,
gleichzeitige Anforderungen, eigene Speicherung, Wochenwechsel, beide
Zeitumstellungen, Fehler, Fokus, Scrollposition und Seiten-Lifecycle mit
synthetischen Daten auf Desktop und Smartphone. Nach der lokalen Abnahme wurde
die Korrektur am 14. November 2026 auf ausdrücklichen Folgeauftrag in die
Hosting-Ausgabe übernommen und als Version `684f81057fc7f53f` veröffentlicht.
Android, Knuddels und Firebase-Verträge bleiben unverändert. Der Live-Nachweis
steht unter [Hosting](../firebase/hosting/HOSTING.md).

Abnahme dieser lokalen Korrektur: 175 Browserfälle bestanden, 45 gemäß den
vorhandenen Plattform- und Aufnahmebedingungen übersprungen. Die neuen
Sendeplanfälle bestanden mit 18 Ausführungen auf Desktop und Smartphone;
redaktionelle Speicherbedienung bleibt auf den Desktop begrenzt. Die abschließende
Struktur-, Ressourcen-, Syntax- und gemeinsame Sendeplandarstellungsprüfung
bestand ebenfalls.

## Verfügbare Browserfläche ab 12. November 2026

Die gemeinsame Seitenbreite ist nicht mehr auf 1380 Pixel begrenzt. Player und
Inhalt nutzen die verfügbare Browserbreite mit proportionalen Außenabständen.
Eine gemeinsame CSS-Maßeinheit wächst sowohl bei zusätzlicher Breite als auch
bei zusätzlicher Höhe; die horizontale Einpassung begrenzt sie bei schmalen,
sehr hohen Fenstern. Sie steuert Schrift, Navigation, Player, Profilkarten,
Profilfenster und Formularbedienung. Mehr Fläche vergrößert damit auch die
Darstellung. Inhaltslisten nutzen die verfügbare Breite; Teamkarten behalten eine
proportional mitwachsende, ausgewogene Breite. Lesetexte behalten sinnvolle Zeilenlängen.

Die abschließend geladene `viewport-layout.css` führt die gemeinsame Geometrie.
Ihre Inhaltskennung in `index.html` wird bei Änderungen erneuert. Der Titel-Fit
berücksichtigt auch Höhenänderungen des Browserfensters; Wiedergabe, Datenquellen,
offene Entwürfe und Navigation werden beim Vergrößern nicht neu gestartet.
Hoch- und Querformate bleiben in Karten und Profilfenstern vollständig sichtbar.

Die Startbühne berechnet ihren Platz mit `start-page-layout.js` aus den tatsächlich
gemessenen Höhen von Kopfzeile, Player einschließlich Informationstext sowie
Innenabständen und Platz für die Kontoleiste. Feste Abzüge von 420/500 Pixeln
entfallen. Das vollständige Motiv passt proportional in den verbleibenden Raum.
Nur wenn der normale Starttext dort ebenfalls nicht hineinpasst, verkleinert sich
seine Schrift bis zur lesbaren Untergrenze. Lange redaktionelle Texte und sichtbare
Pflegeformulare dürfen weiterhin den Dokumentlauf verlängern; Inhalte werden
nicht abgeschnitten oder durch eine Scrollsperre versteckt. Fensterwechsel,
Schriftladen, Kontoleiste und geänderte Texte lösen die Berechnung erneut aus.
Die zusätzliche Regression prüft Besucher, angemeldetes Konto und Vorschau mit
Informationstext bis 5120 × 2160 und 2160 × 3840 sowie langen lesbaren Inhalt.

Der am 28. November 2026 veröffentlichte Stand begrenzt das Bühnenmotiv bei kurzen Fenstern auf
die verbleibende Höhe und verringert ungenutzte Abstände. Der Weihnachtsplayer
nutzt bei mittlerer Breite eine flache Zeile. Die untere Weihnachtsdekoration liegt
hinter dem Inhalt und verlängert kurze Unterseiten nicht um einen eigenen Block.
Bei viel Inhalt oder sehr kleinen Fenstern bleibt der Dokumentlauf erhalten.

Isolierte Größenprüfung: `fluid-layout.spec.cjs` prüft alle sechs Besucherseiten
von 1440 × 900 über QHD, Ultrawide und 4K bis 5120 × 1440, einschließlich
zusätzlicher Höhe bei gleicher Breite, zusätzlicher Breite bei gleicher Höhe
und Rückkehr zum Ausgangsfenster. Die vorhandene Matrix prüft weiterhin kleine
Browserflächen ab 320 Pixeln. Diese Vorgabe ersetzt die älteren festen
Breiten- und Größenbegrenzungen in den folgenden historischen Beschreibungen.

Aktuelle Aufnahmen mit synthetischen Daten:

- [Startseite bei 4K](screenshots/web/fluid-start-3840x2160.png)
- [Mitwachsende Teamkarten bei 4K](screenshots/web/fluid-team-3840x2160.png)

Aufnahmeweg aus dem Repository-Stamm in PowerShell:

```powershell
$env:CAPTURE_WEB_SCREENSHOTS = 'true'
npm --prefix project/tools run test:web -- fluid-layout.spec.cjs --project=desktop
```

Die Aufnahmen entstehen unter `build/android-radio/web-screenshots/`. Nur die oben verlinkten
geprüften Ergebnisse werden nach `project/docs/screenshots/web/` übernommen.

## Gemeinsame helle Bühne ab 11. November 2026

Homepage und Android verwenden die unveränderte helle PNG aus
`project/assets/backgrounds/homepage-stage-mobile-readable.png`. Die technischen
Webkopien heißen `assets/homepage-stage-readable.png`; Android behält seine
bestehende Ressourcen-ID. Dunkle Originale und die Herkunft der Ableitung bleiben
unter `project/assets/` erhalten.

Am PC stehen Text und Bühne auf gemeinsamer Mittelachse nebeneinander (senkrecht
zentriert, Nutzerentscheid 29.11.2026), unter 1001 Pixeln untereinander. Die übrigen
fünf Seiten teilen ihre gemeinsame Startkante unter dem Player. Die Layoutdatei besitzt eine inhaltsbezogene URL,
damit eine im Browser zwischengespeicherte alte Hintergrundpositionierung nicht
mit der neuen Bühne kombiniert wird.
Das Bild behält sein Seitenverhältnis; lange Texte dürfen den Dokumentlauf
verlängern. Kurze Standardtexte bleiben in den geprüften PC-Fenstern von
1024 × 768 bis 1920 × 1080 ohne unnötigen Seitenlauf. Android misst Überschrift,
Einleitung und optionale Begrüßung mit ihrer natürlichen Höhe und gleicht freien
Platz um die proportionale Bühne aus. Bei langen Inhalten wächst der gemeinsame
Scrollbereich. Die bestehenden Firebase-Texte, Callables und Inhaltsrevisionen
bleiben unverändert.

Die Bildanpassung wurde auf ausdrücklichen Nutzerauftrag auf Firebase Hosting
veröffentlicht. 140 isolierte Browserfälle bestanden, 30 gerätebezogene Fälle
wurden planmäßig übersprungen. Alle 45 öffentlich ausgelieferten Dateien stimmen
per SHA-256 mit der geprüften lokalen Hosting-Ausgabe überein; die private lokale
Konfiguration liefert HTTP 404. Die Live-Bühne wurde zusätzlich in einem
Desktop- und Mobilbrowser mit 1609 × 977 Originalpixeln und ohne horizontalen
Seitenüberlauf geprüft. Dies ist eine Bild-/Layoutprüfung, keine erneute
Live-Abnahme redaktioneller Schreibvorgänge. Es wurden ausschließlich Hosting-Dateien
bereitgestellt, keine Functions oder Regeln.

## Redaktion am PC

Der veröffentlichte Stand platziert die inhaltsbreite Bearbeitungsleiste neben dem
Schriftzug in der Kopfzeile. Sie wächst mit den aktuell benötigten Aktionen;
bei begrenzter Breite weicht die Navigation aus.
Seitentexte bleiben im Originalsatz editierbar, Profil- und Sendungsformulare
öffnen im zugehörigen Seitenbereich. Das Kontopanel schließt nach bestätigten
Serverrechten; erneutes Öffnen zeigt Begrüßung, Rolle und Abmelden.

Der eigene Hauptreiter „Auswertung“ erscheint ausschließlich für den bestätigten
Admin. Monatswahl, Bericht und CSV liegen auf dieser eigenen Seite; die
öffentliche Songbewertung bleibt unter „Chartstürmer“. Bei Abmeldung verschwindet
der Reiter samt geladenen Auswertungsdaten. Seine Navigation passt sich auch
mittleren Fensterbreiten an.

Redaktionelle Änderungen erfolgen ausschließlich im PC-Browser mit Maus oder
Trackpad. Touch-Browser bleiben in der Ansicht, einschließlich vorhandener
Admin-Sitzungen. Auf dem Handy bleiben die öffentlichen Besucherfunktionen und
die berechtigte, lesende Monatsauswertung nutzbar. Die Details stehen in
[HOMEPAGE_CONTENT.md](HOMEPAGE_CONTENT.md). Dieser Stand wurde am
11. November 2026 auf ausdrücklichen Nutzerauftrag als Hosting-Version
`4871bd75321ff418` veröffentlicht. Die lokale Quelle und die zur Veröffentlichung
bestimmte Ausgabe bleiben getrennt.

## Öffentliche Seiten

Die erste sichtbare Navigation berücksichtigt bereits die frisch bestätigte
Chartfreigabe. Der Reiter wird nicht nachträglich in die fertige Navigation
eingeschoben. Änderungen des bestehenden Sichtbarkeitsdokuments kommen im
Firebase-Modus per Listener, zwischen lokalen Fenstern zusätzlich über den
bestätigten Browsercache; der bisherige Abgleich bleibt als Rückfallweg.
Ein gesperrter Chartbereich führt Besucher zurück zur Startseite. Der Admin
behält seinen bestehenden Pflegezugang. Diese lokale Umsetzung ist für die
spätere Hostingausgabe vorbereitet, aber noch nicht dorthin kopiert.

Nach Nutzerentscheidung vom 10. November 2026 ist die linksbündige Startseite die
Gestaltungsvorlage: Team, Wunschbox, Sendeplan, Historie und Hörercharts verwenden linksbündige
Überschriften, Einleitungen und Inhaltsblöcke innerhalb der bestehenden gemeinsamen
Seitenbreite. Team, Wunschbox, Historie, Sendeplan und Hörercharts kombinieren
links den Einleitungstext mit ihren Inhalten rechts. Diese Aufteilung und Optik
ist der verbindliche Standard für weitere Homepagebereiche: eine längere
Fraunces-Überschrift, ein kurzer Untertitel, großzügiger Spaltenabstand und
dezente Trenner statt zusätzlicher großer Außenkarten. Unter 1001 Pixeln stehen
Einleitung und Inhalt untereinander. Die bestehende Fensterbreite bleibt erhalten.
Profilfenster bleiben als Dialoge vor der
Seite positioniert. Die Anpassung betrifft ausschließlich die lokale Vorschau.

Der Sendeplan verwendet die längere Überschrift „Dein Sendeplan für die ganze
Woche.“. Wie bei der Historie steht die Einleitung links, die Programmliste
rechts. Wochen- und Tagesauswahl stehen mit 22 Pixel Abstand über den Sendungen;
bei genügend Platz nebeneinander, sonst untereinander. Jede Sendung kombiniert
den Titel in kräftiger Schrift mit der Moderation darunter. Die Uhrzeit steht
daneben rechtsbündig in Gold. Dezente Linien trennen die Einträge ohne große
Außenkarte. Ein fehlendes Thema wird als „Live-Sendung“ angezeigt. Auf schmalen
Geräten folgt der gesamte Programmteil unter der Einleitung. Titel verwenden
20 beziehungsweise mobil 18 Pixel, Moderation und Uhrzeit 16 Pixel. Datenquelle,
Tages-/Wochenwechsel und Redaktionsrechte bleiben erhalten.

Die Spaltenköpfe von Sendeplan und Historie übernehmen die Typografie der
Monatszeile bei den Chartstürmern: Outfit, 16 Pixel, Stärke 650 und denselben
Goldton `var(--gold)`. Beide Listen sind auf 660 Pixel begrenzt und verwenden
24 Pixel horizontalen Innenabstand, auf Handys 12 Pixel. Die Uhrzeit bleibt
rechtsbündig mit ausreichend reservierter Breite; Köpfe und Inhalte behalten
dieselben Spaltenkanten. Dadurch stehen die Beschriftungen näher zusammen und
heben sich klarer vom Eintragsinhalt ab.

Die Sendezeiten und „Ganztägig“ verwenden den hellen Textton `var(--text)`.
Gold bleibt den Spaltenüberschriften vorbehalten, damit Uhrzeiten und Köpfe
visuell voneinander getrennt sind.

Die Wunschbox zeigt links „Welcher Song darf’s für dich sein?“ und darunter
„Dein Musikwunsch direkt ins Studio.“. Das Formular rechts ist höchstens 700
Pixel breit. „Interpret und Titel“ und „Dein Name (optional)“ stehen auf Desktop
nebeneinander, auf Handys untereinander. Hinweise und Versandknopf folgen direkt;
der Status steht darunter mit einem dezenten oberen Trenner. Kurze Desktopfenster
verwenden kompaktere Abstände. Die Wunschbox hat keine innere Scrollfläche;
normale Inhalte passen auch mit aktivem Lauftext bei 1440 × 650 Pixeln ohne
Seitenlauf. Auf schmalen Geräten bleibt erforderlicher Dokumentlauf möglich.
Öffnungsstatus, Sperre, Datenquelle und Versandwege ändern sich dadurch nicht.

Die Titelhistorie zeigt zunächst die fünf neuesten Titel. „Mehr sehen“ erweitert
auf höchstens zehn; „Weniger sehen“ stellt wieder fünf dar. Diese Auswahl bleibt
bei Aktualisierungen und beim Reiterwechsel erhalten. Bei höchstens fünf
vorhandenen Meldungen wird kein Erweiterungsknopf angeboten. Ladefehler erhalten
die zuletzt geladene Liste. Die Uhrzeit wird ohne Datum als `HH:mm` in
`Europe/Berlin` dargestellt; das `time`-Element enthält weiterhin den vollständigen
Zeitpunkt.

Die Historie verwendet die Überschrift „Welcher Song war das gerade?“ mit dem
Untertitel „Die letzten Songs aus unserem Programm – zum Wiederfinden und
Weiterentdecken.“. Auf Desktop steht der Text links und die Musikliste rechts;
auf Handys folgen die Songs darunter. Die zugängliche HTML-Tabelle hat zwei
Spalten: Titel in kräftiger Schrift und Interpret direkt darunter sowie eine
schmale, rechtsbündige Uhrzeitspalte. Dezente Zeilentrenner, großzügige Abstände
und ein zurückhaltender Goldakzent am neuesten Song strukturieren die Liste.
Die Tabelle erhält keine eigene Scrollfläche. „Mehr sehen“ verlängert die ganze
Seite; Kopfzeile, Player und Historie bewegen sich gemeinsam beim Scrollen.
Auch in kurzen Fenstern bleiben alle Zeilen in normaler Seitengröße erreichbar.
Beim Wechsel auf einen anderen Reiter bleibt derselbe Dokumentfluss erhalten. Titel verwenden 20 Pixel auf Desktop und 18 Pixel auf Handys;
Interpret und Uhrzeit bleiben bei 16 Pixeln. Kurze Desktopfenster verkleinern
diese Schrift nicht.
„Aktualisiert um …“ steht rechtsbündig in derselben unteren Leiste wie der
Erweiterungsknopf links.

Alle sechs Besucherseiten verwenden denselben Inhaltseinstieg aus
`hosting/preview/viewport-layout.css`. Der Abstand unter dem Player wird aus der
Fensterhöhe abgeleitet und beträgt in normalen großen Fenstern bis zu 126 Pixel.
Die Startseite ist die Referenz; beim Reiterwechsel bleibt die erste Titelkante
auf derselben Höhe. In flachen Fenstern sinkt der Abstand bis 28 Pixel, auf
Handys beträgt er 40 Pixel. Ein bei reduzierter Bewegung mehrzeiliger Lauftext
wird anhand seiner tatsächlichen Höhe berücksichtigt. Überschriften verwenden
Fraunces, abgestimmte Schriftgrößen und ausgeglichene Umbrüche (`text-wrap: balance`).
Die vorhandenen Texte und die Admin-Textpflege bleiben erhalten.

`body` und `main` verwenden einen begrenzten flexiblen Dokumentfluss. Alle Seiten
verlängern bei Bedarf das ganze Dokument; es gibt keine wechselnden inneren
Scrollflächen für Seiteninhalte. `html` reserviert mit `scrollbar-gutter: stable`
dauerhaft denselben Scrollleistenraum. Navigation, Player und Inhaltskante bleiben
auch beim Erweitern der Historie sowie beim Öffnen und Schließen eines Profils
seitlich stehen. Die vorhandene Bühnenillustration bleibt erhalten.

Die Teamseite folgt jetzt auch in ihrer Anordnung der Historie: Überschrift
links, Karten rechts, unter 1001 Pixeln beides untereinander. Ein oder zwei
Profile erhalten die breiteren Karten; größere Teams verwenden bis zu drei
kompakte Spalten. Zwei normale Profile passen auch mit aktivem Informationstext
in große Fenster. Weitere Mitglieder und Adminformulare verlängern die ganze
Seite, ohne eine innere Scrollfläche für die Teamauswahl einzuführen. Lange
geöffnete Profile behalten ihren eigenen Dialog-Scrollbereich mit erreichbarem X.

Auf kleineren Fenstern bleibt der natürliche Seitenlauf erhalten. Überschriften,
Abstände und Teamkarten berücksichtigen weiterhin die verfügbare Höhe. Die zwei
normalen Teamkarten passen unter anderem in 1440 × 650, 1366 × 768,
1440 × 900 und 1920 × 1080 Pixel. Mittlere Fenster wie 1024 × 768 Pixel dürfen mit
dem neuen responsiven Player erforderlichen Dokumentlauf verwenden. Ihre kleinen Bilder behalten ein proportionales
Seitenverhältnis; kurze Desktopfenster verwenden kompaktere Vorschaubilder.
Geöffnete Profile zeigen weiterhin das vollständige Bild.

Nach Nutzerentscheidung vom 11. November 2026 entfällt in der lokalen Vorschau
das kleine Radio-Emblem unten rechts samt leerem Fußbereich. `Strg + ^` öffnet
und schließt stattdessen das vorhandene seitliche Konto-/Anmeldepanel, auch wenn
der Fokus bereits in einem Anmeldefeld liegt. Die physische Taste `Backquote`
erhält den Zugang bei deutscher Dead-Key-Meldung. Gedrückthalten schaltet nur
einmal um; andere Modifikatortasten und laufende Texteingabekomposition lösen
den Shortcut nicht aus. Schließen per X, Escape und Hintergrund bleibt erhalten;
der Fokus kehrt zum vorherigen Seitenelement zurück. Das geschlossene Panel ist
inert. Logos im Player und im Panel bleiben erhalten. Anmeldung und
serverseitige Rechte ändern sich nicht. Seit dem gesondert beauftragten
Hosting-Update vom 11. November 2026 ist dieser Zugang auch öffentlich aktiv.

Das Umschalten der Seiten erhält dieselbe Playerinstanz. Lange Formulare und
längere Texte bleiben auch auf kleinen Geräten vollständig erreichbar.

Prüfung des lokalen Shortcut-Zugangs am 11. November 2026: `check` besteht
einschließlich Struktur, Syntax und 13 gemeinsamer Sendeplanfälle. `capture:web`
besteht mit 121 Browsertests und drei begründet übersprungenen Fällen; die
synthetischen Desktop-/Mobil-Aufnahmen sind erneuert. Öffnen, erneutes Schließen
aus dem Passwortfeld, Tastenwiederholung, Dead-Key-Meldung, Escape, Fokus und
erhaltene Eingaben sind geprüft. Bei dieser lokalen Vorbereitung waren alle 42
Dateien unter `hosting/public/` gegen den Ausgangsstand bytegleich; dieser
Vorbereitungsschritt enthielt kein Deployment.

Der anschließende ausdrückliche Veröffentlichungsauftrag aktualisierte nur
`index.html` und `viewport-layout.css` im Hosting. Der eigene Aufnahmelauf unter
Node.js 22 bestand erneut mit 121 Fällen und drei begründet übersprungenen
Fällen. Die veröffentlichte Version `e947f6143d212da7` wurde im normalen
In-App-Browser geprüft: Öffnen per Strg + ^, erneutes Schließen aus dem
Passwortfeld, kein Ecksymbol und geschlossener Drawer inert. Alle 41 öffentlich
ausgelieferten Dateien stimmen per SHA-256 mit der geprüften Ausgabe überein.
Der private lokale Firebase-Zugang bleibt ausgeschlossen und liefert öffentlich
HTTP 404. Functions, Regeln und redaktionelle
Daten wurden nicht verändert.

## Webplayer nach der nativen Vorlage – 10. November 2026

Führende Referenz ist der lokale native Player unter `MischWerk/PROJEKT/app/www/`
(am Abgleich gelesener Git-Stand `8bb16ef`), insbesondere `markup.js`, `radio.css`,
`metadata-layout.css`, `radio-actions.css`, `radio-responsive.css`,
`radio-surface.css`, `ticker.css` und `updates.js`. Die drei vorhandenen
`radio-harmonie-*.png` wurden visuell verglichen. Die separate Knuddels-Website
und deren horizontale Lautstärkeüberschreibung sind keine Vorlage. HostFrame-,
K3- und Höhensteuerungssonderwege werden nicht in den Browser übertragen.

`player-native.css` enthält die Browsergestaltung: schwarze Vinylrillen,
80-Pixel-Playtaste mit 32-Pixel-Symbol (mobil 72/28), Logo, zentrierter Songbereich,
Thema und Moderation, öffentliche Aktionen und abschließendes Radio-Emblem.
Der Sendeplan bleibt funktionierend; es gibt weder „In Kürze“ noch einen
Moderationsbutton. Ab 1200 Pixeln steht die Lautstärke vertikal beim Thema:
Prozentwert oben, Regler mittig, Mute unten. Kleinere Ansichten verwenden den
horizontalen Regler. Die sichtbare Spur ist vier Pixel breit, die Bedienfläche
mindestens 44 Pixel. Mute, Tastatur und Touch behalten die tatsächliche Audiolautstärke.

Die unveränderte native Farbfolge läuft in 42 Sekunden mit Kartenkante, Kern-,
Nah-, Mittel- und Fernschatten sowie innerem Lichtschein. Die Playtaste erhält den
nativen Goldschein. Der Glow folgt ausschließlich tatsächlicher Wiedergabe;
Verbinden, Nachladen, Stop und Fehler schalten ihn aus. Reduzierte Bewegung nutzt
statisches Eisblau. Es gibt keine zusätzliche sichtbare Verbindungs-/Nachladezeile;
notwendige Wiedergabefehler bleiben sichtbar. Navigation und reine Datenwechsel
bedienen weder Audioquelle noch Wiedergabestart.

Rote Moderation verlangt gemeinsam einen frischen Senderstatus, `onAir`, einen
frisch bestätigten Sendemodus `live` und einen echten Namen. Dann steht dort
„Es moderiert …“. AutoDJ zeigt neutral „MischWerk am Pult“. Wiedergabe allein,
fehlende, widersprüchliche, zu weit zukünftige oder veraltete Daten erzeugen
keine rote Live-Moderation. Aktualität wird auch zwischen Netzwerkabrufen geprüft.

Der getrennte Sendeserverabruf `whoIsLive.php` bestätigt AutoDJ auch dann,
wenn der Studiozustand fehlt oder abgelaufen ist. Die Homepage liest ihn sofort
und alle 15 Sekunden ohne überlappende Anfragen; nach spätestens 45 Sekunden
ohne frische Bestätigung entfällt dieser Nachweis. Bei bestätigtem AutoDJ steht
weiterhin „MischWerk am Pult“. Aktuelle Studio-DJs behalten Vorrang;
Thema, Wunschbox und Moderationsrechte werden aus dem Sendeservertext nicht
abgeleitet. Synthetische Aufnahmen:
[Desktop](screenshots/web/player-autodj-desktop.png) und
[Mobil](screenshots/web/player-autodj-mobile.png), erzeugt mit
`CAPTURE_WEB_SCREENSHOTS=true` und dem Browserfall „Bestätigter AutoDJ“ in
`player-native.spec.cjs`. Die Korrektur ist seit 18. November 2026 als Hosting-Version
`b3f800f81323a98f` einschließlich der anschließenden Cachekorrektur veröffentlicht
und auf Desktop sowie im Handyformat live geprüft. Inhaltskennungen am Einstieg
und Stationsmodul umgehen alte Browserkopien; HTML, JavaScript und CSS werden
vor erneuter Verwendung mit dem Server abgeglichen.

Sendeplan und Wunschbox stehen nebeneinander und sind im rechten Bedienbereich
zwischen Trenner und Radio-Emblem zentriert. Die Textblöcke stehen direkt neben
ihren Icons und werden als Einheit mittig im Button ausgerichtet: bei aktiver
Wunschbox nur „Wunschbox“, sonst gemeinsam mit „Deaktiviert“ oder „Status fehlt“.
Die Zusatzzeile gehört zum normalen Textfluss und wird nicht unter die Mitte
geschoben. Buttonhöhe und übriger Player bleiben beim Statuswechsel stabil.
Die Prüfung vom 11. November 2026 vergleicht Textblock-, Icon- und Buttonmitte
bei 320 bis 1920 Pixeln für aktiv, deaktiviert und unbekannten Status. Abweichung
höchstens ein Pixel; Playergeometrie vor und nach den Wechseln unverändert.
Struktur-/Syntaxprüfung und der vollständige Browserlauf bestanden mit 119
erfolgreichen und drei planmäßig übersprungenen Fällen. Alle 46 isolierten
Aufnahmen wurden erneuert. Auf kleineren Geräten rückt die Gruppe in eine eigene
Zeile. Der eigene Wunschbereich besitzt auf jeder Breite einen fest reservierten
kompakten Streifen unter den Schaltflächen und verschiebt sie bei Statuswechseln nicht.
`own-wish.js` liest ausschließlich die zehn neuesten vorhandenen Statusdokumente
unter `users/{angemeldeteUid}/wishStatuses`, sortiert nach `createdAt`; angezeigt
wird der neueste noch aktive eigene Wunsch. Es gibt keine neue Queue, keine
Schreibrechte und keinen zusätzlichen Callable. Kontoänderungen trennen den
Listener und entfernen alte Anzeigen sofort. Ältere Statusantworten verdrängen
keinen neueren Stand; bei Lesefehlern wird keine Position als bestätigt angezeigt.
Status und positive Position stammen aus den authentifizierten eigenen Daten.
**Offene Vertragsgrenze:** Die vorhandenen Dienste speichern in diesen Dokumenten
bislang keinen Songtext. Daher bleibt der Titel ohne solchen bestätigten Text
unsichtbar; er wird weder aus dem öffentlichen Player übernommen noch lokal
erraten. Die optionale Anzeige eines tatsächlich gelieferten `text`-Feldes ist
vorbereitet, ändert jedoch keinen Firebase-Vertrag und wird nicht bereitgestellt.

## Ruhige Team- und Sendeplandaten

Beide Bereiche werden bereits beim Start vorgeladen. Bestätigte Teamdaten und
Wochenstände bleiben im laufenden Browser erhalten und sind beim Wiederöffnen
sofort sichtbar. Folgeabrufe laufen seriell im Hintergrund; Revisionen dürfen
nur vorwärtsgehen. Unveränderte Daten ersetzen keine Karten, Bilder oder
Sendeplanzeilen. Teamänderungen verwenden stabile Karten nach Profil-ID;
Bildflächen bleiben reserviert. Offene Profil-/Redaktionsentwürfe und Tages-/
Wochenauswahl bleiben erhalten.

Erste Abrufe ohne bestätigten Stand zeigen ruhige Platzhalterflächen mit
`aria-busy`, ohne aufblitzende Ladezeile. Erst eine erfolgreiche Antwort kann
fachlich leere Daten bestätigen. Fehler erhalten vorhandene Inhalte und bieten
„Erneut versuchen“. Rückmeldungen haben einen reservierten Bereich unter den
Daten. Ganztägige Einträge und ganztägige AutoDJ-Lücken heißen „Ganztägig“;
echte Zeiträume einschließlich Mitternachtsgrenzen bleiben Zeiträume. In der
öffentlichen Bewertungsliste entfallen die vermeintlichen Platznummern.
Ungewählte Sterne sind heller, unterscheiden sich aber weiterhin von Wertung,
Hover/Fokus und tatsächlich gesperrter Bedienung. Monatsplatzierungen im
Adminbericht bleiben erhalten.

## Lokale Prüfung

Die Größenprüfung in `project/tools/web-tests/homepage.spec.cjs` prüft alle fünf
Seiten bei 1920 × 1080, 1440 × 900, 1366 × 768, 1024 × 768 und 1440 × 650 Pixel.
Alle fünf Seiten mit synthetischen Standardinhalten passen bei den beiden großen
Fenstergrößen ohne Seiten- oder Inhaltslauf; die fünf normalen
Historieneinträge bleiben vollständig sichtbar. Bei den kleineren Desktopgrößen
behält die Historie ihre lesbare Schrift und darf die ganze Seite verlängern.
Eine eigene Scrollfläche in der Liste entsteht dabei nicht. Die Wunschbox passt auch bei
1440 × 650 Pixeln mit aktivem Lauftext ohne Inhaltslauf. Bei kurzen
Desktopfenstern stehen die beiden Wunschboxfelder nebeneinander, sofern die
Breite reicht. Zwei normale Teamkarten passen auch dort
ohne Inhaltslauf. Eine gesonderte Prüfung erhält lange Historientexte und prüft
den letzten Eintrag, die gemeinsame untere Leiste und den normalen Seitenlauf
ohne innere Tabellenscrollfläche. Der Rückwechsel auf Start stellt dessen
gemeinsame Einstiegskante wieder her.

Die bestehenden Prüfungen für 50 Teammitglieder, schmale Mobilgeräte, Querformat,
Bildwahl und Tastaturbedienung bleiben aktiv. Eine Browsergrößenprüfung ist keine
Hardwareabnahme für alle Browser oder Geräte. Die Tests verwenden isolierte
Daten und blockieren nicht erwartete externe Abrufe.

## Aktuelle Titel statt Historienverzögerung

`player-title-fit.js` passt ausschließlich die Darstellung der Metadaten an.
Die Playergeometrie und Lautstärkeposition bleiben bei Titelwechseln stabil.
Songtitel verwenden Outfit mit regulär 26 Pixeln (mobil 24), Interpreten 17 Pixel.
Die Schrift passt sich bis 18 beziehungsweise 15 Pixel an. Kontrollierte Umbrüche
nutzen begrenzte Textbereiche. Extremtexte bleiben vollständig im DOM, im
Textvorschauattribut und in einem mit Tastatur erreichbaren Text-Scrollbereich;
es gibt keine stille inhaltliche Kürzung. Eine Rundungstoleranz von einem Pixel
verhindert, dass Browser-Glyphenüberhänge die Schrift unnötig verkleinern.
Kurze Texte erhalten wieder ihre normale Schriftgröße. Fenstergrößenwechsel
und geladene lokale Schriften lösen eine erneute Anpassung aus. Die Statistik
erscheint weiterhin sofort; der Abruf erhält keine zusätzliche Wartezeit.

Die lesende Prüfung vom 10. November 2026 lieferte im öffentlichen Firebase-Status
keinen gültigen Encoder-Titel (`currentSong`/`currentArtist`: `null`, Zeitstempel
`0`). Deshalb hatte die Vorschau tatsächlich die im Fünfsekundentakt geladene
Historie angezeigt. Das widersprach der Trennung von aktuellem Titel und Historie.

Nach dem Nutzerauftrag mit `Senderstatistik_Songdaten_Prompt.md` verwendet die
lokale Homepage für Titel und Interpret jetzt ausschließlich
`https://mischwerk.sp.radio.fm/statistics?json=1`. Die vorherige Firebase-Priorität
und der zwischenzeitliche `currentSong.txt`-Abruf sind dort ersetzt. Android,
Functions und produktives Hosting werden in diesem Auftrag nicht geändert.
Die vorhandene Android-Validierung sowie `MischWerk/PROJEKT/app/www/js/radio/api.js`
wurden nur gelesen. Die direkte Statistik wurde mit HTTP 200,
`application/json` und CORS `*` bestätigt. Zusatzparameter wie `_mw` führen an
diesem Host zu HTTP 404 und werden deshalb ausdrücklich nicht angehängt.

`live-track-statistics.js` startet sofort und fragt alle 1000 Millisekunden ohne
Wartefenster oder Entprellung ab. Antworten erscheinen unmittelbar nach ihrer
Prüfung. Abrufe verwenden HTTPS, `no-store`, keine Cookies, zehn Sekunden Timeout
und überlappen sich nicht. Im unsichtbaren, nicht abspielenden Tab ruhen sie;
beim Sichtbarwerden wird sofort aktualisiert. Browserseitige Drosselung und
serverseitige Veröffentlichung sind keine künstlich hinzugefügte Verzögerung.

Stream-ID `1`, Pfad `/stream`, Server `https://mischwerk.spcast.eu`, Statuswerte
`0`/`1`, Anzahl aktiver Streams und eindeutige Zuordnung müssen zusammenpassen.
Aktiv ist der Haupt- oder Backupstream. `songtitle` wird nur am ersten ` - `
getrennt; weitere Bindestriche bleiben erhalten. Ohne vollständige Aufteilung
wird der gesamte Songtext als Titel und kein Interpret angezeigt. Fehlende,
widersprüchliche, leere, überlange und mehrzeilige Daten sowie `Unknown` bedeuten
„Titel derzeit nicht verfügbar“. Eine fremde Firebase-Meldung überschreibt die
Anzeige nicht mehr. Die Statistik liefert keinen DJ; Moderation, Thema und
Wunschbox bleiben beim bestehenden Knuddels-/Firebase-Statusweg. Die Historie
bleibt ebenfalls unabhängig und schreibt den aktuellen Titel nicht um.

`current-statistics.spec.cjs` prüft den sofortigen Abruf, die Grenze bei exakt
1000 Millisekunden, ausbleibende Cookies und Cachenutzung, Streamidentität,
Mehrdeutigkeiten, Statuswidersprüche, Backupbetrieb, Titelaufteilung, Erholung
nach Fehlern, Firebase-Unabhängigkeit und den Zehn-Sekunden-Timeout.
Normale Prüfungen verwenden nur synthetische Daten. Ein getrennter lesender Lauf mit echter Statistik startet kein Audio und misst deshalb keine Audio-Synchronität.
Dieser Chromium-Lauf vom 10. November 2026 beobachtete nach 195 Statistikantworten
den echten Wechsel von „Cher – Believe“ zu „Pitbull feat. Ke$ha – Timber“.
Die angezeigten Felder entsprachen der neuen Statistikantwort im selben
Abrufzyklus. Alle 59 aktiven Browserfälle bestanden; drei doppelte Größenmatrizen
werden im Mobilprojekt weiterhin planmäßig übersprungen.

Der seitliche Versatz wurde am 9. November 2026 mit aktivem langem Informationstext
und eingeschalteten Animationen reproduziert: Bei 1920 Pixel Fensterbreite wuchs
das Dokument vor der Korrektur auf 7660 Pixel. Die Regression prüft alle fünf
Seiten mit normaler und reduzierter Bewegung auf Desktop, Smartphone und Tablet.
Sie kontrolliert Dokumentbreite, Main-Breite, Playerkanten und den zentrierten
Seitenkopf. Die ersten Layoutprüfungen mit leerem Lauftext beziehungsweise
reduzierter Bewegung hatten diesen Fehler nicht abgedeckt.

Nach der Breitenkorrektur am lokalen Arbeitsstand: 33 Browserprüfungen mit
Node.js 22.23.4 bestanden; drei bereits im Desktop-Projekt ausgeführte Prüfungen
werden im Mobilprojekt planmäßig übersprungen. Struktur- und Syntaxprüfung
(43 Dateien) bestanden. Alle 18 Aufnahmen wurden erneuert; die Startansicht mit
aktivem Informationstext wurde zusätzlich visuell geprüft. Das ist kein neuer
Commit, GitHub-Lauf oder Deployment. Die automatisierten Prüfungen verwenden
weiterhin synthetische Daten; die folgende direkte Chrome-Prüfung ist davon getrennt.

## Direkte Chrome-Prüfung am 9. November 2026

Nach Verbindung der Browsererweiterung wurde die tatsächlich geöffnete lokale
Vorschau im persönlichen Chrome-Fenster bei 1920 × 855 Pixeln geprüft. Start,
Team, Sendeplan und Historie bleiben zentriert: Dokument- und Fensterbreite sind
jeweils 1920 Pixel, die äußere Dokumenthöhe bleibt 855 Pixel. Der Seitenkopf hat
links und rechts je 270 Pixel Abstand. Der laufende öffentliche Informationstext
vergrößert die Seite nicht. Die Lautstärkeanzeige bleibt einzeilig.

Im damaligen Prüfstand wurde das Radio-Emblem nach Nutzerkorrektur wieder auf die vereinbarte feste
Position und Größe gesetzt: 60 × 60 Pixel Schaltfläche, 48 × 48 Pixel Bild,
je 10 Pixel zum rechten und unteren Fensterrand. Ein Klick öffnet das Seitenpanel;
Schließen führt wieder zur Seite zurück. Die Größen-/Breitenprüfungen sichern
diese Maße auf allen fünf Seiten auch für kurze Fenster ab. Die spätere
Nutzerentscheidung vom 11. November 2026 ersetzt diesen Zugang in der lokalen
Vorschau durch den oben beschriebenen Shortcut.

Teamprofil geöffnet und mit X geschlossen: vollständiges Bild, lesbarer Text,
Fokus zurück auf die ausgewählte Karte. In der begrenzten Desktopdarstellung
reserviert das Profil keine zusätzliche äußere Scrollbarbreite; der Seitenkopf
bleibt auch bei geöffnetem Profil an derselben Stelle. Die zehn Titel der
Historie bleiben erreichbar; bei dieser Fensterhöhe und sichtbarem Informationstext
scrollt die Titelzeilenliste intern. Die Wunschbox war frisch als geschlossen
gemeldet und korrekt gesperrt; ihre offene Ansicht wurde hier nicht live geprüft.
Audio, Anmeldung, Wunschversand und Profilpflege wurden nicht ausgelöst.

Die versionierten
Vorschauaufnahmen verwenden weiterhin ausschließlich synthetische Daten.

`npm --prefix project/tools run capture:web` erzeugt den vollständigen Satz von
36 echten Vorschauaufnahmen einschließlich eingeklappter und erweiterter Historie
und der Hörercharts mit öffentlicher Bewertung, Adminauswertung und Sichtbarkeitsschalter.
Desktopaufnahmen zeigen das Fenster bei 1440 × 900
Pixeln; mobile Aufnahmen verwenden 390 × 844 Pixel und dürfen den tatsächlichen
Seitenlauf zeigen. Der bisherige Satz wird erst nach vollständigem Erfolg
ersetzt. Ablauf und Ausgaben stehen in [BUILD_RELEASE.md](BUILD_RELEASE.md).
Die zusätzlichen Lauftextaufnahmen zeigen die Startseite bei 1920 × 920 Pixeln
und auf dem Smartphone, jeweils mit synthetischem langem Informationstext.

## Besucheransicht ohne interne Hinweise

Seit dem 10. November 2026 zeigt auch die lokale Besucheransicht keine
Vorschau-, Entwurfs- oder Technikhinweise mehr. Die Zusatzzeile über dem Player
und der lokale Speicherhinweis der Chartstürmer sind entfernt. Die
Seitenbeschreibung und der zugängliche Playername entsprechen der Besucheransicht.
Play/Pause und der echte Wiedergabe-Glow geben die Rückmeldung für Verbinden,
Wiedergabe und Nachladen. Sichtbare Zusatzzeilen dafür entfallen nach der neuen
Freigabe; notwendige Fehlermeldungen bleiben erhalten und werden nicht durch
Senderstatusabrufe überschrieben.

Die Wunschbox nennt Öffnung, Wunschstatus und erforderliche Bedienhinweise ohne
Firebase-, Knuddels- oder Authentisierungsdetails. Ihr lokaler Versand bleibt
gesperrt. Chartstürmer zeigen bei fehlender Verbindung eine verständliche
Fehlermeldung mit Wiederholmöglichkeit. Interne Hinweise im Redaktionsbereich
bleiben erhalten. Diese Änderung betrifft ausschließlich die lokale Weboberfläche;
Hosting und Firebase-Dienste werden dafür nicht bereitgestellt.

Die vorhandenen Browserprüfungen kontrollieren alle sechs Besucherseiten,
ein geöffnetes Teamprofil und fehlende Verbindungen. Der dokumentierte
Aufnahmeweg erneuert danach den vollständigen synthetischen Bildsatz.
Vor dem nativen Playerumbau bestanden am 10. November 2026 97 Browserfälle auf Desktop
und Smartphone; drei ausschließlich für Desktop vorgesehene Fälle waren auf
Smartphones planmäßig übersprungen. Struktur- und Syntaxprüfung bestanden.
Alle 30 Aufnahmen wurden erneuert; Start auf Desktop und Wunschbox auf dem
Smartphone wurden anschließend visuell geprüft. Es gab kein Deployment.

Der zusätzliche native Playerabgleich umfasst Team-/Sendeplanaktualisierung,
Scrollbarwechsel, lange Texte, eigene Wunschzustände, echte Touchereignisse,
Tastatur und reduzierte Bewegung. Der echte
SDK-Abgleich gegen isolierte Auth-/Firestore-/Functions-/Storage-Emulatoren
umfasste: eigene Statussammlung mit Position,
fehlendem Songtext und stabiler Geometrie, Rollen, Profilbilder, Textpflege,
Offline/Wiederverbindung sowie Export/Import und Neustart. Die Referenzdateien,
Android und produktives Hosting wurden nicht bearbeitet oder veröffentlicht.

Abschluss am lokalen Stand vom 10. November 2026: 109 Browserfälle bestanden,
drei planmäßig übersprungen; die ergänzte Prüfung unbekannter eigener
Wunschzustände bestand anschließend auf Desktop und Touchansicht. Struktur,
generierte Verträge und Syntax bestanden. Alle 36 Aufnahmen wurden erneuert;
Seitenüberschriften und breite, mittlere sowie schmale Playeransichten wurden
visuell mit der nativen Vorlage verglichen. Die SDK-Prüfung bestand samt
Neustart. Das sind Chromium- und Firebase-Emulatornachweise, keine echte
Audioausgabe oder native Knuddels-/Android-Geräteabnahme. Hosting blieb unverändert.

## Vorschauaufnahmen

| Seite | Desktop | Smartphone |
| --- | --- | --- |
| Start | [Ansicht](screenshots/web/desktop.png) | [Ansicht](screenshots/web/mobile.png) |
| Team | [Ansicht](screenshots/web/team-desktop-overview.png) | [Ansicht](screenshots/web/team-mobile-overview.png) |
| Wunschbox | [Ansicht](screenshots/web/wunschbox-desktop.png) | [Ansicht](screenshots/web/wunschbox-mobile.png) |
| Sendeplan | [Ansicht](screenshots/web/sendeplan-desktop.png) | [Ansicht](screenshots/web/sendeplan-mobile.png) |
| Historie | [Ansicht](screenshots/web/historie-desktop.png) | [Ansicht](screenshots/web/historie-mobile.png) |
| Historie, erweitert | [Ansicht](screenshots/web/historie-desktop-expanded.png) | [Ansicht](screenshots/web/historie-mobile-expanded.png) |
| Hörercharts | [Ansicht](screenshots/web/charts-desktop.png) | [Ansicht](screenshots/web/charts-mobile.png) |
| Hörercharts, Sichtbarkeit | [Ansicht](screenshots/web/charts-desktop-settings.png) | Pflege nur im Desktop-Browser |
| Monatsauswertung | [Ansicht](screenshots/web/charts-desktop-admin.png) | [Ansicht](screenshots/web/charts-mobile-admin.png) |
| Start mit Informationstext | [Ansicht](screenshots/web/start-desktop-ticker.png) | [Ansicht](screenshots/web/start-mobile-ticker.png) |

Native Playeransichten: [breit](screenshots/web/player-native-1920.png),
[mittel](screenshots/web/player-native-1280.png),
[schmal](screenshots/web/player-native-390.png),
[lange Metadaten](screenshots/web/player-native-long.png).
Erster Abruf ohne Daten: [Team](screenshots/web/team-desktop-loading.png) und
[Sendeplan](screenshots/web/sendeplan-desktop-loading.png).

Die Oberfläche bleibt unter `hosting/preview/`; `hosting/public/`, Knuddels,
Android-Oberfläche und Releases werden dadurch nicht veröffentlicht. Die separat
beauftragte Aktivierung der Hörercharts-Functions und ihr gemeinsamer Web-/App-
Vertrag stehen in [HOMEPAGE_CHARTS.md](HOMEPAGE_CHARTS.md).
