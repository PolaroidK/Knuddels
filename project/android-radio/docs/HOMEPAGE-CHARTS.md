# Hörercharts: Bewertung und Monatsauswertung

Der öffentliche Webreiter heißt **Chartstürmer**, seine Überschrift „Ab in die
Charts“. Technische Kennungen wie `hoerercharts` und die Bewertungsverträge bleiben
erhalten. Homepage und Android verwenden dieselben Callables und denselben
Sichtbarkeitsschalter. In Android öffnet bei sichtbaren Hörercharts der Button
„Chartstürmer“ auf der Startseite die Liste; der letzte Navigationsplatz bleibt die
Historie. Android-Prüfwege stehen in [ENTWICKLUNG.md](ENTWICKLUNG.md).

## Bedienung

Die Gestaltung folgt Historie und Sendeplan: links die Einleitung, rechts eine
schmale Songliste mit Titel über Interpret und der Sternauswahl daneben.
Dezente Linien trennen die Einträge. Auf schmalen Geräten stehen Einleitung,
Liste und die Sterne je Song untereinander; alle zehn Songs bleiben über
normalen Seitenlauf erreichbar. Titel verwenden kräftiges Outfit mit 22 Pixeln
und hellem Weiß, auch auf schmalen Geräten. Interpreten stehen mit 16 Pixeln
in einem helleren Grauton und acht Pixeln Abstand direkt darunter. Der
Textbereich nutzt die verfügbare Breite und bricht lange Namen vollständig um;
die Sternflächen bleiben mindestens 44 × 44 Pixel groß. Diese Typografie gilt
ausschließlich für die Songzeilen bei Chartstürmer; der Player bleibt unverändert.

Die Sternauswahl ist die „Gemeinsame Goldleiste“. Alle fünf nativen Radiofelder liegen in einer abgerundeten Leiste
mit warmer Kontur und dunkler Materialwirkung passend zu den Playerbuttons.
Die SVG-Sterne sind 25 Pixel groß, mit Strichstärke 1,65; ihre unsichtbaren
Bedienflächen bleiben jeweils 44 × 44 Pixel. Ungewählte Sterne verwenden
goldene Konturen, gewählte Sterne eine kumulative Goldfüllung. Die gemeinsame
Leiste hat zwei Pixel vertikalen und acht Pixel horizontalen Innenabstand.
Beim Schweben hellt die Vorschau bis zum betreffenden Stern auf; die darunter
stehende Rückmeldung bleibt beim tatsächlichen eigenen Speicherzustand.
Touchberührung erzeugt keine hängenbleibende Mausvorschau. Reduzierte Bewegung
schaltet die kurzen Farb-/Füllübergänge aus; Tastaturfokus bleibt sichtbar.

Unter der Leiste steht „Noch nicht bewertet“ beziehungsweise „3 von 5 Sternen“.
Bestätigte eigene Wertungen werden goldfarben hervorgehoben. Versand, Rücknahme
und Fehler behalten ihre bisherigen Meldungen und sicheren Wiederholungen.
Unbewertete Normalzeilen enthalten keine leere Aktionsgruppe und keine pauschale
doppelte Hinweiszeile. Der Hinweis nutzt seine natürliche Zeilenhöhe. Sichtbare
Entfernen-Aktionen stehen kompakt neben dem Hinweis und behalten 44 Pixel
Bedienhöhe; Fehler mit Wiederholen nutzen nur bei Bedarf eine zusätzliche Zeile.
Normale breite Songzeilen sind etwa 120 Pixel hoch. Die sichtbaren Text- und
Bewertungsbereiche werden aneinander ausgerichtet. Lange Songtexte und echte
mehrzeilige Meldungen wachsen ohne Abschneiden mit; auf schmalen Geräten bleibt
die Bewertung unter dem Songtext. Die Optik erzeugt keine voreingestellten Stimmen und ändert
weder Datenquelle noch Reihenfolge, Monatsauswertung, Sichtbarkeit oder Firebase.

Synthetische Aufnahmen der Zustände, ohne echte Stimme:

| Zustand | Desktop | Smartphone |
| --- | --- | --- |
| Nicht bewertet | [Ansicht](screenshots/web/charts-desktop-rating-0.png) | [Ansicht](screenshots/web/charts-mobile-rating-0.png) |
| Drei Sterne | [Ansicht](screenshots/web/charts-desktop-rating-3.png) | [Ansicht](screenshots/web/charts-mobile-rating-3.png) |
| Fünf Sterne | [Ansicht](screenshots/web/charts-desktop-rating-5.png) | [Ansicht](screenshots/web/charts-mobile-rating-5.png) |
| Speicherung läuft | [Ansicht](screenshots/web/charts-desktop-rating-pending.png) | [Ansicht](screenshots/web/charts-mobile-rating-pending.png) |
| Fehler und Wiederholen | [Ansicht](screenshots/web/charts-desktop-rating-error.png) | [Ansicht](screenshots/web/charts-mobile-rating-error.png) |

Normale Desktopzeilen sind 120 Pixel hoch, die Hinweiszeile 17 Pixel; die versteckte
Aktionsgruppe belegt keinen Platz. Text- und sichtbarer Bewertungsbereich sind bis auf
höchstens einen Pixel zentriert; gewöhnliche Wertungs-/Speicherwechsel ändern die
Desktophöhe nicht. Auf schmalen Geräten dürfen sichtbare Aktionen ihren tatsächlichen
Touchplatz beanspruchen; mehrzeilige Fehler wachsen auf beiden Zielgrößen mit.

Im Reiter „Auswertung“ steht „Hörercharts anzeigen“. Ausschließlich bestätigte Konten
mit `chartsManage` dürfen die zentrale Firebase-Einstellung ändern. Ausgeschaltet
verschwindet der Reiter für Besucher der Homepage und der Button in Android; eine
geöffnete Chartsseite führt auf beiden Geräten zurück auf Start. Konten mit `chartsView`
behalten die Monatsauswertung. Bewertungen werden nicht gelöscht, die
gemeinsame Bewertungs-API läuft weiter. Android fragt `getSongRatingSettings`
im Vordergrund alle fünf Sekunden und beim erneuten Öffnen der App ab.
Der normale Desktop-Starter öffnet den gemeinsamen Firebase-Modus.
Nur `-Demo` beziehungsweise die Adresse ohne Firebase-Parameter steuert einen
isolierten Testbestand.
Der Zustand wird beim Laden, bei Rückkehr in den sichtbaren Tab und ansonsten
alle fünf Sekunden geprüft. Ein fehlgeschlagenes Speichern stellt den vorherigen
Schalterzustand wieder her und meldet keinen Erfolg. Der lokale Vorführweg
speichert seine eigene Einstellung im bisherigen lokalen Datenbestand; er
ändert keine produktive Firebase-Einstellung.

Die letzten zehn Meldungen der vorhandenen Titelhistorie liefern die bewertbaren
Songs. Mehrfach gespielte identische Songs erscheinen nur einmal in der Auswahl.
Es werden keine älteren Titel zum Auffüllen einer kurzen oder leeren Historie
erfunden. Jeder Song hat eine unabhängige Bewertung von einem bis fünf Sternen.
Beim Schweben über dem dritten Stern werden die ersten drei gefüllt; Verlassen
stellt die gespeicherte Wertung wieder her. Tastaturbedienung verwendet native
Radiogruppen. Erfolg erscheint erst nach bestätigter Speicherung.

Die Homepage lädt die Songliste bereits auf der Startseite im Hintergrund,
sobald der Sichtbarkeitsschalter gelesen und der Reiter freigegeben ist. Beim
Öffnen und erneuten Öffnen bleiben bestätigte Songs und eigene Sterne sichtbar;
die Aktualisierung läuft im Hintergrund und überlappt keinen laufenden Listenabruf.
Auf anderen Seiten wird die Liste nach diesem einmaligen Vorladen nicht weiter
abgefragt. Der Bestand bleibt ausschließlich im Arbeitsspeicher und wird bei
Kontowechsel oder Abmeldung verworfen; verspätete Listen- und Bewertungsantworten
des vorherigen Kontos werden ignoriert. Ein kalter oder langsamer erster
Firebase-Abruf kann weiterhin Wartezeit verursachen.

Eine Nutzerkennung hat je Song und Berliner Kalendermonat eine Stimme. Ändern
ersetzt die vorherigen Sterne und erhöht nicht die Stimmenanzahl. Ein erneut
gespielter Song zeigt die vorhandene eigene Wertung. Nach dem Monatswechsel
beginnt die eigene Wertung für denselben Song wieder bei null. Vergangene Monate
bleiben unveränderbar. Ein Serverabschluss friert nur die Monatsmetadaten ein;
die bereits aggregierten Songdokumente sind das Archiv, keine zweite Ergebnisquelle.

Die Auswertung bietet Monatswahl, Rangliste, Durchschnitt, Stimmenanzahl und
CSV-Export mit der Sternverteilung. Sortierung: Durchschnitt absteigend, danach
Stimmenanzahl, Interpret und Titel. Die sichtbare Stimmenanzahl gehört zur
Einordnung kleiner Stichproben. Der Export enthält UTF-8-BOM, Semikolontrennung
und Schutz vor Tabellenformeln in Songtexten. Konten ohne
`chartsView` haben keinen Firebase-Zugriff auf Monatslisten oder Auswertungen.

Bei einer eigenen Bewertung erscheint direkt unter den Sternen „Bewertung
entfernen“. Ein Klick nimmt sie ohne Bestätigungsdialog zurück. Während „Wird
entfernt …“ bleiben die zuletzt bestätigten Sterne sichtbar und die Bedienfelder
dieses Songs sind kurz gesperrt. Erst die erfolgreiche Serverantwort leert die
Auswahl und zeigt „Bewertung entfernt“; danach lassen sich sofort neue Sterne
vergeben. Die Schaltfläche verschwindet bei unbewerteten Songs. Andere Songs
bleiben unabhängig bedienbar. Tastaturbedienung bleibt möglich; nach erfolgreicher
Rücknahme geht ein sonst verlorener Fokus zur Sternauswahl desselben Songs.

Fehler melden keinen Entfernungserfolg. „Erneut versuchen“ sendet denselben
Auftrag mit derselben UUID, auch wenn nur die Antwort verloren ging. Bei einer
wiederholten Quittung wird die aktuelle eigene Wertung neu gelesen, damit eine
inzwischen erneut gesetzte Bewertung erhalten bleibt. Veraltete Listenantworten
dürfen erfolgreich entfernte Sterne nicht zurückbringen.

## Zwei ausdrücklich getrennte Vorschauwege

- `http://127.0.0.1:18765/preview/#hoerercharts`: isolierte lokale Daten. Der
  Vorschauserver speichert atomar unter `build/android-radio/listener-charts/state.json`;
  getrennte Browser auf diesem Rechner teilen dieselben lokalen Auswertungen.
  Ein HttpOnly-Cookie mit zufälliger Kennung unterscheidet Browser. Die bisherigen
  Vorschau-Rollenschalter zeigen die lokale Adminansicht; sie sind keine echte
  Firebase-Anmeldung. Lokale Aggregate enthalten keine echten Konten und sind
  ausschließlich über den an Loopback gebundenen Vorschauserver verfügbar.
- `http://127.0.0.1:18765/preview/?firebase=live#hoerercharts`: dieselbe lokale
  Oberfläche mit dem echten gemeinsamen Firebase-Datenbestand. Öffentliche
  Bewertungen verwenden Firebase Anonymous Auth und den vorhandenen lokalen
  App-Check-Zugang außerhalb des Repositorys. Auswertung und Sichtbarkeit verlangen
  bestätigte Konten mit den zentralen Chartrechten. Die
  Rollenschalter sind ausgeblendet. Dieser Modus schreibt echte Bewertungen;
  lokale Vorführstimmen werden niemals dorthin kopiert.

Start aus der Bereichswurzel `project/android-radio`:

```powershell
& tools/Open-HomepagePreview.ps1 -LiveCharts
```

Der Server prüft bei lokalen Bewertungsanfragen Host, Loopback-Adresse, Origin,
Anfragetyp und Größe. Seine Demo-Auswertungen sind kein produktiver
Berechtigungsdienst. Im echten Firebase-Modus werden ausschließlich die
serverseitig autorisierten Callables verwendet.

## Gemeinsamer Vertrag für Web und Android

Alle sechs Callables liegen in `europe-west3` und erzwingen App Check. Songliste und
Sichtbarkeit sind ohne Anmeldung lesbar; ohne Sitzung enthalten Songs ausschließlich
`stars: 0`. Für eigene Bewertungen genügt ein anonymes Firebase-Konto;
eine sichtbare Registrierung ist nicht erforderlich. Android verwendet dieselbe
Firebase-Projektkonfiguration, Auth- und App-Check-Verdrahtung wie die Wunschbox.
Es entsteht keine zweite App-Stimmensammlung.

| Callable | Anfrage | Ergebnis |
| --- | --- | --- |
| `getRecentSongRatings` | `{}` | `month`, `serverTime`, `songs[]` mit `id`, `artist`, `title`, `timestamp`, eigenen `stars` von 0 bis 5 |
| `submitSongRating` | `{commandId, month, songId, stars}` | `saved`, `month`, `songId`, `stars`, `replayed` |
| `getSongRatingMonths` | `{}`; `chartsView` | Monatskennungen `YYYY-MM`, neueste zuerst |
| `getMonthlySongRatings` | `{month}`; `chartsView` | `closed`, `closedAt`, `totalVotes`, `rows[]` mit Platz, Song, Durchschnitt, Stimmen und `counts[5]` |
| `getSongRatingSettings` | `{}`; ohne Anmeldung | `visible`; fehlendes Einstellungsdokument bedeutet `true` |
| `setSongRatingVisibility` | `{visible}`; `chartsManage` | `saved`, `visible`; ausschließlich echte boolesche Werte |

Die Sichtbarkeit liegt ausschließlich unter `listenerChartSettings/homepage`.
Der öffentliche Einzelabruf dieses Dokuments ist erlaubt; Listen und direkte
Schreibzugriffe sind gesperrt.

Ein Client übernimmt `songId` und `month` aus `getRecentSongRatings`; er berechnet
keine eigene Song-ID. `commandId` ist eine neue UUID pro beabsichtigter Änderung.
Bei unbekanntem Netzwerkergebnis wird derselbe Aufruf mit derselben UUID
wiederholt. Eine bereits quittierte ältere Wiederholung überschreibt keine
nachfolgende Bewertung. Der Server akzeptiert keine fremde Nutzerkennung,
Titeltexte oder Rollen aus einer Bewertungsanfrage. App und Browser mit derselben
angemeldeten Firebase-UID teilen eine Stimme. Unterschiedliche anonyme
Installationen besitzen unterschiedliche UIDs; das ist keine sichere
Identifizierung einer natürlichen Person.

Die atomare Firestore-Transaktion aktualisiert eigene Stimme, Songsumme,
Sternverteilung, Auftragsbeleg und Rate-Limit gemeinsam. Es sind 60 neue
Bewertungsänderungen je UID und Minute erlaubt; identische Wiederholungen
verbrauchen das Limit nicht erneut. Es gibt keine zusätzliche Wartezeit zwischen
normalen Bewertungen verschiedener Songs. Unbekannte Songs, andere Monate,
ungültige Sterne und zusätzliche Eingabefelder werden serverseitig abgewiesen.

### Eigene Bewertung zurücknehmen

`submitSongRating({commandId, month, songId, stars: 0})` nimmt die eigene Stimme
zurück. `1` bis `5` bleiben unverändert gültig. `0` bedeutet fehlende eigene
Wertung und ist keine Nullsterne-Stimme in der Auswertung. UID und Berechtigung
kommen weiterhin ausschließlich aus Firebase Auth; App Check bleibt erforderlich.

Der Client übernimmt `month` und `songId` aus `getRecentSongRatings` und erzeugt
eine neue UUID für die Rücknahme. Er zeigt zunächst den Speichervorgang und erst
nach bestätigtem `saved: true` den unbewerteten Zustand. Die Antwort bleibt
`{saved: true, month, songId, stars: 0, replayed: false}`. Bei unklarem
Netzergebnis wird exakt derselbe Auftrag wiederholt; dessen Bestätigung trägt
`replayed: true`. Das ist die Quittung des früheren Auftrags, kein neuer
Schreibvorgang und keine Aussage über inzwischen erneut gesetzte Sterne.
Eine verspätete Wiederholung darf deshalb im Client keine neuere erfolgreiche
Auswahl überschreiben; bei Bedarf `getRecentSongRatings({})` neu lesen.

Die Transaktion entfernt die private eigene Stimme und zieht sie genau einmal
von Anzahl, Sternsumme und Verteilung ab. Mit der letzten Stimme wird das leere
Songaggregat gelöscht, statt eine Zeile mit `votes: 0` oder ungültigem
Durchschnitt anzulegen. Monatsmetadaten und Wiederholungsbelege bleiben erhalten.
Ohne vorhandene eigene Stimme ist eine gültige Rücknahme ein bestätigter
Leerlauf. Fremde Stimmen, andere Songs und abgeschlossene Monate bleiben erhalten.
`getRecentSongRatings` liefert anschließend eigene `stars: 0`; erneutes Bewerten
ist mit einer neuen UUID möglich.

Die bestehenden Grenzen gelten auch für Rücknahmen: aktueller Berliner Monat,
offener Monatszustand und Song unter den letzten zehn gültigen Meldungen.
Ein bereits quittierter Auftrag lässt sich innerhalb des aktuellen Monats auch
nach Verlassen der Auswahl bestätigen, ohne ihn erneut anzuwenden. Nach dem
Monatswechsel wird auch eine alte Wiederholung abgewiesen; das Archiv bleibt
unverändert. Jede neue UUID verbraucht einen der 60 Aufträge je UID und Minute,
auch bei einer Rücknahme ohne vorhandene Stimme. Identische Wiederholungen
verbrauchen keinen weiteren Platz.

Fehlercodes bleiben: `unauthenticated` bei fehlender Authentisierung oder
App-Check-Prüfung, `invalid-argument` bei ungültigen Feldern oder Sternen außerhalb
`0..5`, `already-exists` bei anderer Nutzlast für eine bereits verwendete UUID,
`failed-precondition` bei Monats-/Auswahlkonflikt oder widersprüchlichen Daten,
`resource-exhausted` beim Rate-Limit sowie `unavailable` bei nicht erreichbarer
Historie. Eine fehlgeschlagene Transaktion bestätigt keine Speicherung und
hinterlässt keine teilweise gelöschte Stimme. Nicht angenommene Aufträge erhalten
keinen Erfolgsbeleg.

`listenerChartMonths/{YYYY-MM}` enthält den Monatszustand; `songs/`, `votes/` und
`commands/` darunter enthalten Aggregate, private Stimmzuordnung und
Wiederholungsbelege. `listenerChartLimits/` ist ebenfalls privat. Direkte
Firestore-Lese- und Schreibrechte bleiben für alle Clients gesperrt. Nur die
Callables verwenden vertrauenswürdigen Serverzugriff. Kontokennungen bleiben in
den privaten Pfaden beziehungsweise als Hash und werden nicht als Ergebnis
ausgegeben. Die Berechtigung kommt ausschließlich aus `accountPermissions`,
nicht aus Clientrollen oder E-Mail-Texten.

Der vorhandene Historienparser ist führend in `hosting/preview/history-data.mjs`.
`node tools/prepare-listener-charts.cjs` erzeugt daraus den paketierbaren
CommonJS-Parser für Functions. `npm --prefix tools run check` prüft die
Bytegleichheit der generierten Fassung. Monatsgrenzen, Songidentität und
Rangfolge liegen gemeinsam in `functions/song-rating-contract.js`; die lokale
Vorschau importiert diesen Vertrag, statt eine zweite Berechnung zu pflegen.

## Automatischer Abschluss

`closeSongRatingMonths` ist ein privater Scheduler-Endpunkt, kein Callable.
Der Cloud-Scheduler-Auftrag läuft mit `0 0 1 * *` in
`Europe/Berlin`, also am ersten Tag jedes Monats um 00:00 Uhr. Drei
Wiederholungen sind konfiguriert. Auch überlappende oder wiederholte Ausführungen
schließen einen Monat nur einmal. Die serverseitige Monatsgrenze verhindert
alte Stimmen unabhängig vom Zeitpunkt des Abschlussjobs. Eine Auswertungsabfrage kann
einen noch offenen vergangenen Monat ebenfalls idempotent abschließen.

Die reine lokale Vorschau prüft Monatsabschlüsse zusätzlich alle 30 Sekunden,
solange der Vorschauserver läuft, und holt sie beim nächsten Start nach. Der
produktive Firebase-Zeitplan benötigt dagegen keinen geöffneten Browser oder PC.
Knuddels, Wunschqueue, Titelanzeige und die separate Historie bleiben unverändert.

## Prüfung

```powershell
npm --prefix tools run check
npm --prefix tools test
node ../tools/test-runner.mjs android-radio --stufe funktionen  # im Ordner tools; enthält die Einheit charts
npm exec --yes --cache ../../build/android-radio/npm-cache --package=node@22 -- node tools/test-listener-charts-firebase.cjs
npm --prefix tools run capture:web
```

Die lokale Prüfung umfasst unabhängige Songs, Browser, Änderungen, verlorene
Antworten, Dateifehler, Neustart und einen tatsächlichen Timerabschluss ohne
Seitenaufruf. Die Firebase-Prüfung läuft ausschließlich im Projekt
`demo-radio-mischwerk-charts`, mit Auth 19209, Firestore 18209, Functions 15201,
Hub 14609, Logging 14709, Eventarc 19399 und Tasks 19599. Sie prüft unter anderem
gleichzeitige Web-/App-Stimmen, direkte Zugriffssperren, verifizierte Chartrechte
und echte Browserbedienung mit dem Firebase-SDK. JDK 21 wird unter Windows aus
dem vorhandenen Android-Studio-JBR gewählt. Emulatorbilder und Protokolle bleiben
intern unter `build/android-radio/charts-firebase/`.

Die synthetischen Aufnahmen werden erst nach vollständigem Browsererfolg ersetzt; die
Dateien heißen unter anderem `charts-{desktop,mobile}.png`,
`charts-{desktop,mobile}-admin.png` und `charts-desktop-settings.png`.

Die Emulatorprüfung umfasst fehlende und falsche Rechte, App Check, direkte
Zugriffssperren, Speichern und erneutes Laden des Schalters, unveränderte Stimmen beim
Ausblenden sowie Rücknahmen mehrerer und letzter Stimmen, gleichzeitige identische
Rücknahmen, spätere Wiederholungen nach erneuter Wertung, fremde Nutzerkennungen und
unveränderte Monatsarchive. Die Modellprüfung ergänzt Quellenwechsel, Berliner
Monatsgrenzen, Rate-Limits, widersprüchliche Aggregate und fehlgeschlagene
Schreibvorgänge. Eine Live-Abnahme echter Hörerbewertungen ist damit nicht behauptet.

Bei CLI-Aufrufen `FIREBASE_DEBUG_PATH` auf `build/android-radio/charts-firebase/`
setzen, damit keine Logdatei im Projektstamm entsteht.

## Hörerkennungen

Sichtbarkeit und Songliste sind ohne Auth-Konto lesbar; ohne Sitzung liefern Songs ausschließlich `stars: 0`. Erst die eigene Bewertung erzeugt bei Bedarf eine gespeicherte Gastkennung. Eigene Stimmen, Änderungen, Quittungen und Verwaltung bleiben geschützt. Der aktuelle Anmelde- und Bereinigungsvertrag steht in [HOERERKENNUNGEN.md](HOERERKENNUNGEN.md).
