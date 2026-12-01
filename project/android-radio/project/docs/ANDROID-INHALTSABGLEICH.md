# Gemeinsame Inhalte in Android

Android liest die vom Web gepflegten Inhalte aus derselben Firebase-Quelle.
Text- und Profiländerungen benötigen kein App-Update. Der führende Vertrag bleibt
[HOMEPAGE-INHALTE.md](HOMEPAGE-INHALTE.md), einschließlich
`project/firebase/functions/content-contract.js`; Team und Fotos sind zusätzlich
in [HOMEPAGE-TEAM.md](HOMEPAGE-TEAM.md) beschrieben. Dieser öffentliche Leseweg schreibt keine
redaktionellen Inhalte und initialisiert keine Firebase-Dokumente. Die getrennte
Android-Sendeplanredaktion ist in [ANDROID-SENDEPLANREDAKTION.md](ANDROID-SENDEPLANREDAKTION.md) beschrieben.

## Datenweg und Lebenszyklus

`FirebaseRadioPublicDataSource` verwendet App Check ohne Gastanmeldung für die bestehenden Callables in `europe-west3`:

- `getPublicPageContent({pageId})` für `start`, `team`, `wunschbox`, `sendeplan`,
  `historie` und `hoerercharts`;
- `getPublicTeam({})` einschließlich `contentRevision`, formatierter Texte und Fotos;
- unverändert `getPublicSchedule({week})` für die drei zulässigen Wochen.

Die sichtbare App beobachtet ausschließlich `publicContent/revisions` mit dem
Firestore-SDK. Seitenrevisionen und Teamzähler werden unabhängig behandelt;
`pages.team` ist keine Profilrevision. Signale umgehen die einminütige Teamfrische.
Weitere Signale während eines Abrufs führen danach zum erneuten Abgleich.
Anfragen desselben Inhalts werden zusammengeführt. Eine Antwort mit älterer
Revision kann einen neueren Stand weder anzeigen noch dauerhaft überschreiben.
Die übrigen Seiten können unabhängig von einem langsamen Abruf laden.

Start, Wiederöffnung und Wiederverbindung gleichen frisch ab. Ausblenden meldet
den Listener ab. Bei Fehlern verbindet Android nach fünf Sekunden neu und gleicht
sichtbar alle zehn Sekunden über die bestehenden Callables ab. Fehlgeschlagene
Abrufe eines angekündigten neueren Inhalts werden ebenfalls wiederholt.
Alle Einzelabrufe haben zehn Sekunden Timeout. Fehler leeren keine bestätigten
Inhalte. Redaktionelle Texte haben ausdrücklich keine 45-Sekunden-Ablauffrist.

Der öffentliche Cache unterstützt Formatversion 3 und liest ältere Versionen 1/2.
Formatierte Texte bleiben dabei erhalten. Seine Größe ist auf 8.388.608 UTF-16-
Zeichen JSON-Text begrenzt. Demo, Firebase-Projekt und Emulatorziele verwenden getrennte Namen;
unbekannte alte Quellzuordnungen werden nicht automatisch in einen anderen
Namensraum übernommen. Bestehende Dateien werden dabei nicht gelöscht.

## Native Darstellung

Alle sechs Seiten verwenden die gemeinsamen Überschriften und Einleitungen.
Mehrere Absätze bleiben erhalten. Die Startüberschrift ist ein vollständiger,
dynamischer Text und besteht nicht mehr aus fest verdrahteten Wortteilen.
Der zusätzliche Begrüßungsbereich bleibt bei leerem Inhalt unsichtbar.

Begrüßung und Teamprofile rendern das begrenzte JSON-Format nativ: Absätze,
Fett/Kursiv, Aufzählungen und nummerierte flache Listen. Unbekannte Strukturtypen,
ungültige Felder und überschrittene Vertragsgrenzen werden abgewiesen. HTML wird
nicht ausgeführt. Vorhandene gültige `about`-/`music`-Klartexte bleiben der
Absatzfallback, wenn strukturierte Felder fehlen. Ein geöffnetes Profil übernimmt
Änderungen; nach seiner Löschung schließt es sich und öffnet sich bei einer
späteren neuen Anlage derselben ID nicht von selbst wieder.

Die gemeinsame native Textdarstellung überspringt leere oder ausschließlich aus
Leerraum bestehende Absatzzeilen. Inhaltliche Absätze, Fett/Kursiv und Listen bleiben
erhalten; gespeicherte Teamdaten werden nicht geändert.
[Profil ohne Leerflächen](screenshots/android/profile-empty-paragraphs.png)
zeigt ausschließlich synthetische Inhalte. Aufnahme: `:feature:player-ui:connectedDebugAndroidTest`
mit `-Pandroid.testInstrumentationRunnerArguments.class=de.solvex.radiomischwerk.feature.playerui.ContentLayoutTest#emptyEditorialParagraphsDoNotCreateBlankProfileAreas`
und `-Pandroid.testInstrumentationRunnerArguments.captureScreenshots=true`.
Die Datei `screenshots/android-profile-empty-paragraphs.png` entsteht im externen
Dateiverzeichnis des Testpakets `de.solvex.radiomischwerk.feature.playerui.test`.
Für einen direkten `adb pull` die Instrumentierung bei installiertem Testpaket
ausführen; Gradle räumt das Testpaket nach dem Lauf auf.

Auch die eingeklappten Teamkarten zeigen das vollständige Foto mit `ContentScale.Fit`
auf einer quadratischen Bildfläche. Freie Flächen verwenden die Kartenfarbe.
Profilfenster bleiben vollständig und bei längeren Inhalten scrollbar.
`ContentLayoutTest` prüft in Hoch- und Querformat alle vier markierten Bildränder.

Auf Start folgen auf Überschrift und Einleitung zwölf dp Abstand und das ganze,
unveränderte Bühnenmotiv im Verhältnis 1609:977. Es wird proportional eingepasst,
nicht beschnitten oder mit einem zusätzlichen Logo überlagert. Die verbleibende
Höhe berücksichtigt den tatsächlichen Chart-Link, den festen Player, Hinweise
und die untere Navigation. Zuerst schrumpft das Bild bis zum Planungswert von
96 dp; lange Texte, Begrüßung, große Schrift oder geringe Höhe dürfen scrollen.
In flachem Querformat stehen Player und Seiteninhalt nebeneinander. Playknopf,
Timer und untere Navigation behalten ihre Bedienflächen. Der sichtbare native
Lautstärkeregler entfällt; die Gerätelautstärke bleibt zuständig.

Der Sendeplan hat eine kleinere Überschrift und nach Nutzerentscheidung vom
11. November 2026 nur eine Tageszeile mit vollständigem Datum. Die eigene
Wochenzeile entfällt. Tagespfeile bleiben 48 dp groß und wechseln über Sonntag
und Montag automatisch zur passenden Woche. Am ersten beziehungsweise letzten
Tag der drei zulässigen Wochen ist der jeweilige Pfeil deaktiviert. Tabellenhöhe und
Abstände richten sich nach dem Inhalt; lange und viele Einträge bleiben erreichbar.
Daten, zulässige Wochen und AutoDJ-Projektion werden nicht verändert.

Der öffentliche Charts-Zugang heißt **Chartstürmer**, die Überschrift kommt aus
dem Web und lautet standardmäßig **Ab in die Charts**. Das gemeinsame Symbol
zeichnet die freigegebene aufsteigende Chartlinie. Technischer Schlüssel und
Bewertungsverträge bleiben `hoerercharts`. Der bedingte Zugang auf Start und die
direkte Historie unten bleiben erhalten; es gibt kein zusätzliches Menü.

## Wunschbox und Startsequenz

Navigation und Formular verwenden denselben `WishStatusTracker.broadcastStatus`.
`WishRelayApi.observeStatus()` beobachtet bei Firebase `station/current` mit
Metadatenänderungen. Nur frische, serverbestätigte Daten können öffnen.
Cache-only, ausstehende lokale Schreibdaten, Fehler, ungültige Daten und Ablauf
sperren. Die bisherige 45-Sekunden-Grenze bleibt erhalten. Verbindungsfehler
werden mit fünf Sekunden Abstand erneut verbunden; Wiederöffnung verbindet frisch.
HTTPS und Fake behalten den begrenzten Zehn-Sekunden-Abfrageweg.

Das Formular startet bei geteiltem Status keine eigene Senderabfrage. Ein früherer
Wunsch wird unabhängig und mit begrenzter Abrufdauer geprüft. Eine `CLOSED`-
Versandablehnung sperrt sofort alle Verbraucher bis zur neuen Serverbestätigung.
Versand, Quittungen, Queue und Berechtigungen bleiben unverändert. Entfernte
Wunschbox-/Sendeplanaktionen werden nicht in den Player zurückgebracht.

Die lokale Startszene blendet 300 ms ein, bleibt 2000 ms vollständig sichtbar und
blendet 300 ms zur bereits gestarteten Oberfläche über. Ohne Animationen oder im
Energiesparmodus bleibt sie dieselben 2600 ms statisch sichtbar. Antippen überspringt
ohne Durchklick. Fortschritt und Abschluss gehören zum App-Prozess; Reiterwechsel,
Activity-Neuaufbau, Drehung und Rückkehr aus dem Hintergrund starten sie nicht neu.

## Prüfweg

Die Gradle-Prüfungen stehen in [ENTWICKLUNG.md](ENTWICKLUNG.md), der
unsichtbare Aufnahmeweg in [VORSCHAU.md](VORSCHAU.md). `PublicContentTest`, `WishStatusFlowTest`,
`SharedWishStatusTest`, `ContentLayoutTest` und `StartupPresentationTest` ergänzen
die bestehenden Navigations-, Audio-, Glow- und Bedientests.

Der SDK-Rundlauf `node project/tools/test-android-content.cjs` benötigt den
isolierten, unsichtbaren Handy-Emulator `emulator-5582` mit aktuellen App-/Test-APKs.
Er startet eigene Firebase-Emulatoren mit dem vorhandenen freigegebenen Demo-
Projekt `demo-radio-mischwerk-team`, ohne importierte Daten: Auth 19219,
Firestore 18219, Functions 15219 und Storage 19299. Er verwendet die echten
redaktionellen Callables, eine bereits geöffnete native Ansicht und synthetische
Inhalte. Textaktualisierung und tatsächlicher Fotoabruf werden getrennt gemessen.
Alle Ausgaben bleiben unter `build/android-radio/android-content-firebase/`.

Nur dieser explizite Debug-Prüfbuild verwendet `-Pfirebase.emulatorNetwork=true`.
Seine Netzkonfiguration erlaubt Klartext ausschließlich für die lokalen
Emulatoradressen; normale Debug-Builds und Releases erhalten diese Freigabe nicht.
Der optionale Foto-Adapter akzeptiert ausschließlich ein `demo-`-Projekt, einen
ausdrücklich angegebenen Loopback-Port, den zugehörigen Bucket und öffentliche
Teamfoto-Pfade. Er übersetzt die lokale Storageadresse für das Android-Gastsystem.
Im echten Datenweg bleibt die bestehende HTTPS-Foto-Allowlist unverändert.

Ein gesonderter, ausdrücklich gestarteter `androidContentLiveRead`-Test liest die
sechs produktiven Seitentexte, das Revisionssignal und Teamrevisionen. Er schreibt
keine echten Inhalte. Ein Live-Lesen ersetzt keinen Schreib-/Aktualisierungsnachweis.

## Native Darstellung der gemeinsamen Inhalte

Die Android-Gestaltung verwendet weiterhin die unveränderten Seitentexte und
strukturierten Profiltexte aus den gemeinsamen Schnittstellen. Schriftgrößen,
Umbruch und Abstände ändern keine gespeicherten Inhalte. Absätze, Listen sowie
fette und kursive Textstellen bleiben erhalten.

`RadioPageLayout` legt den gesamten Zwischenraum nach dem Player fest: 40 dp im
üblichen Hochformat, 48 dp bei mindestens 1000 dp Höhe, 56 dp bei ebenso hohen
Ansichten ab 600 dp Breite. Im flachen Querformat stehen Player und Inhalt mit
24 dp Abstand nebeneinander. Die Inhaltsreiter addieren keinen oberen Außenrand.
Die gemeinsame Einleitung verwendet 26/31 sp, auf breiten Ansichten 30/35 sp;
Einleitungen und Rich Text 16/24 sp. Bedeutungsvolle sekundäre Angaben erhalten
mindestens 14 sp. Bei Platzmangel scrollen Inhalte, statt die Schrift zu verkleinern.

Im Sendeplan stehen Zeit und Sendungsangaben ab 340 dp Inhaltsbreite nebeneinander;
bei weniger Platz oder Schriftfaktor über 1,25 stehen sie untereinander. Zeitwerte
behalten ihre Minuten. Die Historie nutzt denselben Seitenkopf und eine untergeordnete
16-sp-Tabellenbezeichnung. Nach Nutzerkorrektur vom 11. November 2026 stehen
Seitenkopf und Einleitung vollständig über „Zuletzt gespielt“. Sie scrollen
gemeinsam mit Tabellenköpfen, Songzeilen und Mehr-/Weniger-Aktion in einem
einzigen Bereich. Es gibt keinen separat begrenzten Einleitungstext.
Player und untere Navigation bleiben stehen.

Informations-, Timer- und Teamfenster verwenden denselben
`RadioContentDialog` mit 20-dp-Ecken, goldbrauner Kontur, 20-dp-Innenrand und
22/28-sp-Überschrift. Lange Inhalte scrollen; „Schließen“ bleibt außerhalb des
Scrollbereichs erreichbar. Das Teamprofil behält Bild, Name und formatierte Abschnitte.

Der Timerzugang rechts im kompakten Player hat eine mindestens 48 dp hohe Berührungsfläche
und 14-sp-Beschriftung. Bei großer Schrift stehen Symbol und Text untereinander.
Aktive Restzeit, Kontur und Zustandsbeschreibung unterscheiden den laufenden Timer
vom inaktiven Zugang. Im Dialog stehen gleichwertige Laufzeitflächen für 15, 30 und
60 Minuten, bei ausreichender Breite nebeneinander. Die tatsächlich konfigurierte
Laufzeit bleibt zusätzlich zur monotonen Frist gespeichert; Altstände ohne diese
Angabe bekommen keine geratene Auswahl. Wiederwahl der unveränderten aktiven Auswahl
und bloßes Schließen verlängern den Timer nicht. „Timer beenden“ ist eine eigene Aktion.

## Gemeinsamer Sendeplan: Zeitbedeutung und Darstellungsvertrag

Führend bleiben `date`, `start`, `end`, `timing` und das optionale `until` aus dem
bestehenden öffentlichen Firebase-Vertrag. `ScheduleDayRow` in `core:model`
erhält den Ursprungseintrag und seine Zeitart. Die native Oberfläche erzeugt
keine Ersatzdatenquelle. Kalender-Minuten liegen wie im Web auf der UTC-Achse
des ISO-Datums; sie dürfen hier nicht wie ein tatsächlicher Unix-Sendezeitpunkt
nach Berlin verschoben werden.

- „Ganztägig“ gilt ausschließlich für einen sichtbaren vollständigen Tag von
  Minute 0 bis 1440, wenn der Ursprung `timing: allDay` hat oder die Zeile eine
  echte vollständige AutoDJ-Lücke ist.
- Feste Zeiträume behalten ihre Minuten. Ein Ende vor dem Anfang reicht in den
  nächsten Kalendertag; ein Tagesausschnitt bis Mitternacht endet mit „00:00 Uhr“
  und wird nicht zu einem ganztägigen Eintrag.
- Offene Enden verwenden das bestätigte `until`, andernfalls die Tagesgrenze,
  und werden wie im aktuellen Web als sichtbarer Bereich dargestellt. Die
  ursprüngliche Zeitart `openEnd` bleibt erhalten; ein Bereich 0–1440 ist dadurch
  allein noch nicht ganztägig.
- `fixed` mit gleichem Start und Ende hat keine Dauer. Der Eintrag wird wie im
  Web nicht als Sendung umgedeutet. Eine daraus verbleibende AutoDJ-Lücke ist
  eine eigene Zeile ohne den ursprünglichen Eintrag.
- Bei Überlappung werden die sichtbaren Tagesbereiche wie in `dayTimeline`
  sortiert und beschnitten. AutoDJ-Lücken und die bestehende Wochenwahl bleiben
  erhalten. Gelieferte Sendungstexte und Moderationsnamen werden übernommen.

Die einzige gemeinsame Fallsammlung ist
`project/firebase/test-support/schedule-display.tsv`, Version 1. Ihre 13 Fälle
enthalten Zeitarten, Minuten, Mitternacht, offene Enden, Überlappung und die
Berliner Sommer-/Winterzeit-Kalendertage. `SchedulePresentationTest` liest genau
diese Datei und die tatsächlichen Android-Zeitressourcen. Der Bestandteil
`check-schedule-presentation.cjs` von `npm --prefix project/tools run check`
führt dieselben Fälle gegen `dayTimeline` und die tatsächliche Zeitformatierung
in der aktuellen Webvorschau aus. Änderungen am Webrenderer oder Vertrag, die
abweichen, führen zu einer fehlgeschlagenen Gegenprüfung. Es gibt keine separate
abgeschriebene JavaScript-Formatfunktion und keine automatische Änderung am Web.

## Playergeometrie und Chartstürmer

Der kompakte Player zeigt Vinyl mit Play-/Stopptaste, den antippbaren gemeinsamen
Lauftext aus Titel und Interpret sowie den Timer. `PlayerVinylAnchor` misst den
tatsächlichen Mittelpunkt der Play-/Stoppfläche und die belegten Flächen in der
Playerkarte; die Goldreflexe weichen ihnen aus. Vollständige Angaben stehen im
Informationsdialog mit Titel, Interpret, Sendung und Moderation. Der ausschließlich an
echte Wiedergabe gebundene 42-Sekunden-Glow bleibt erhalten.

Chartstürmer verwendet 22/28 sp für Songtitel und 16/23 sp für
Interpreten mit acht dp Abstand. Breite Ansichten stellen die Bewertung rechts,
schmale Ansichten oder große Schrift darunter dar. Die gemeinsame Goldleiste
verwendet fünf native 25-dp-Vektorsterne mit 1,65er Kontur und je 48-dp-Touchziel.
Ungewählte Sterne haben eine goldene Kontur; gewählte sind goldgefüllt. Die
bestätigte eigene Bewertung bleibt führend für Auswahl und Status. Hover
veröffentlicht keine Stimme, Speichern und Rücknahme behalten ihre bisherigen
Quittungs- und Fehlerzustände. Verborgene Aktionen belegen keine Zeile. Benötigte
Wiederholen-/Entfernen-Aktionen stehen außerhalb der Ausrichtung von Songtext
und sichtbarer Einheit aus Sternleiste und Hinweis.

## Bedienung bei schmalen Ansichten und großer Schrift

Schmale Chartzeilen richten Titel, Interpret, Goldleiste, bestätigten Status und
tatsächlich vorhandene Aktionen mittig aus. Lange Texte bleiben vollständig
umbrechbar; die breite Anordnung bleibt erhalten. Schriftgrößen, 48-dp-Sternziele,
Bewertungsquittungen und Rücknahme bleiben unverändert.

Die untere Navigation behält ihre fünf Symbole und die Startseitenzuordnung des
Chartstürmer-Zugangs. Lesbare Beschriftungen passen bei 320 dp Breite und großer
Schrift nicht in die Ziele; deshalb werden keine abgeschnittenen oder verkleinerten Untertitel ergänzt.
Normale Seitenwechsel erfolgen ohne Bestätigungseinblendung und ohne zusätzliche
Beschriftungen unter den Symbolen. Beim gesperrten Wunschziel wird weiterhin
geschlossen, unbekannt oder nicht aktuell erklärt. Der Zustand wird
auch beim Tippen erneut auf Aktualität geprüft. Das Wunschziel bleibt gesperrt;
Tooltips, Namen für Bedienungshilfen und die ausgewählte Seite bleiben erhalten.

Das regulär offene Wunschformular bleibt eine gesonderte Prüflücke, solange die echte
Wunschbox geschlossen ist; isolierte Formularfälle prüfen ergänzend ausschließlich
synthetische Wünsche gegen den Fake.
