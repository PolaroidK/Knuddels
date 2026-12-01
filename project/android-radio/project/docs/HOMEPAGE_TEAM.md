# Teamseite in der lokalen Vorschau

Die lokale Webpflege unterstützt zusätzlich Absätze, Fett/Kursiv und flache
Listen in Vorstellung und Musik. Optionale `aboutContent`-/`musicContent`-Felder
erhalten Klartexte für ältere Clients. Der gemeinsame Revisionszähler und
die dafür bereitgestellten Firebase-Erweiterungen
stehen im [Inhaltsvertrag](HOMEPAGE_CONTENT.md). Die bestehende Bildpflege bleibt
erhalten; keine zweite Teamliste wird eingeführt.

Aktueller Standard: Der Desktop-Starter `Open-HomepagePreview.ps1` öffnet die
lokale Chrome-Seite mit `?firebase=live`. Teamprofile und Sendepläne stammen
dabei aus demselben Firebase-Projekt wie Android. Auf ausdrücklichen Nutzerwunsch
wurden „Mitglied 1“ und „Mitglied 2“ als bearbeitbare Startprofile übernommen.
Die Homepage selbst wurde nicht veröffentlicht. Mit `-Demo` beziehungsweise der
Adresse ohne `?firebase=live` bleiben die folgenden isolierten Ansichtsbeispiele
für Layoutprüfungen verfügbar. Echte Pflege erfolgt ausschließlich nach Anmeldung
mit dem freigegebenen Admin-Konto.

Die Teamseite unter `project/firebase/hosting/preview/` zeigt kompakte Karten
mit Bild, Name, Funktionen und „Profil ansehen“. Die gesamte Karte öffnet das
Profil über der abgedunkelten Seite. X, Escape oder ein Klick außerhalb schließen
es. Die Auswahl, ihre Scrollposition und der bestehende Player bleiben erhalten.
Auf der Karte, in der Bildpflege und im geöffneten Profil bleibt das ganze Bild
sichtbar: Quer- und Hochformate werden mittig und proportional eingepasst;
freie Ränder zeigen den jeweiligen Karten-/Profilhintergrund. Die Webkarten
verwenden eine quadratische Bildfläche und eine mitwachsende Breitenbegrenzung,
damit Hochformate nicht in sehr breiten, flachen Streifen stehen. Auch in flachen
Fenstern wird nichts abgeschnitten; die Teamseite darf dafür länger werden.
Unter „Bild ausrichten“ lassen sich Größe und Position bei Bedarf anpassen.
„Ganzes Bild“ setzt die Vorschau auf das vollständig sichtbare Foto zurück.
„Ausrichtung übernehmen“ übernimmt das Ergebnis zunächst nur in den Entwurf;
erst „Profil speichern“ speichert es über die bestehende Profil-Function.
Das ausgerichtete WebP enthält dieselbe 3:2-Bildfläche für alle Clients.
Es gibt keine zusätzlichen Profilfelder oder gespeicherten Originalkopien.
Vorhandene Fotos werden durch die Darstellungsänderung nicht neu gespeichert.
Lange Profile scrollen innerhalb des Fensters; das X bleibt außerhalb dieses
Scrollbereichs. Der Fokus bleibt im geöffneten Profil und kehrt zur Karte zurück.

Die große Überschrift lautet seit der Nutzeranpassung vom 10. November 2026
„Wir sind das Team hinter dem Sound.“. Der kurze Untertitel lautet
„Mit Leidenschaft für Musik und einem offenen Ohr für euch.“ und verwendet
dieselbe Typografie und denselben Abstand wie die Historie.
Wie bei der Historie steht die Überschrift auf großen Fenstern links und die
Teamauswahl rechts, auf schmalen Geräten untereinander. Die Auswahl besitzt
keinen eigenen Scrollbereich: Zusätzliche Karten und lange Pflegeformulare
verlängern die gesamte Seite. Vollständige Fotos behalten ihre sinnvolle Bildhöhe;
sie werden nicht auf den Rest der Fensterhöhe zusammengedrückt. Das geöffnete
Profilfenster behält für lange Vorstellungen seinen eigenen Scrollbereich.

Für die Bildausrichtung gespeicherter Fotos enthält `project/firebase/storage-cors.json`
die Browserfreigabe für GET/HEAD von `https://radio-mischwerk.web.app` und
`https://radio-mischwerk.firebaseapp.com` und die lokale Vorschau unter
`http://127.0.0.1:18765` beziehungsweise `http://localhost:18765`.
Sie wurde am 12. November auf dem
bestehenden Bucket gesetzt; Schreibrechte und Storage-Regeln bleiben unverändert.
Ein leerer CORS-Stand erlaubte zuvor das Anzeigen, verhinderte jedoch die
Canvas-Bearbeitung. Der Editor lädt das Bild mit CORS und erneuertem Cache als
kurzlebige Objekt-URL; diese wird nach dem Dekodieren freigegeben. Vorgehen nach
der [Firebase-Dokumentation](https://firebase.google.com/docs/storage/web/download-files#cors_configuration).
Gezielte Konfiguration aus dem Repository-Stamm:

```powershell
gcloud storage buckets update gs://radio-mischwerk.firebasestorage.app --cors-file=project/firebase/storage-cors.json
```

Beide vorhandenen Fotos wurden auf beiden Webadressen im isolierten Browser
geladen, dekodiert und im Canvas exportiert, ohne Profile zu verändern oder
Fotos lokal zu speichern. Synthetische Regressionen prüfen zusätzlich CORS,
Profilwechsel und Fehlerfälle.
Ein oder zwei Mitglieder nutzen die verfügbare rechte Inhaltsspalte. Karten,
Schrift und Profilfenster wachsen mit zusätzlicher Browserbreite oder -höhe.
In flacheren Desktopfenstern werden die Vorschaubilder niedriger, bleiben aber
vollständig eingepasst. Ab drei Mitgliedern richtet sich die Spaltenzahl nach
dem verfügbaren Platz. Neue Mitglieder werden in zusätzliche Zeilen umgebrochen. Auf schmalen
Handys gibt es eine, ab 360 Pixeln zwei Karten nebeneinander; größere Flächen
nehmen weitere Karten auf. Die Vorgabe „Lerne uns kennen – öffne ein Profil“ wird
nicht angezeigt. Die Kartenaktion bleibt erhalten.
Die zusätzliche „Radio MischWerk“-Zeile über den Inhaltsüberschriften entfällt
auf Start-, Team- und Wunschboxseite; der Markenname bleibt im Seitenkopf.
Die Player-Lautstärke hält Zahl und Prozentzeichen auch bei 100 % in einer Zeile;
der Wert wird im flexiblen Reglerbereich nicht zusammengedrückt.
Die gemeinsame Höhenaufteilung für alle fünf Seiten steht in
[HOMEPAGE_LAYOUT.md](HOMEPAGE_LAYOUT.md); zwei normale Teamkarten benötigen auch
bei üblichen kleineren Desktopfenstern keinen Scrolllauf.

## Isolierte Demo öffnen und pflegen

Aus dem Repository-Stamm:

```powershell
node project/tools/serve-web.cjs
```

Die isolierte Demo liegt unter <http://127.0.0.1:18765/preview/#team>. Zur Pflege
Strg + ^ drücken und „Adminansicht ansehen“ wählen. Das Kontopanel schließt
automatisch. Auf der Teamseite „Bearbeiten“ und die gewünschte Karte wählen.
Das Profilformular erscheint direkt im rechten Seitenbereich. Die
„Sendeplan-Redaktion ansehen“-Ansicht zeigt ausschließlich die Sendeplanpflege;
Teamprofile bleiben dem Admin vorbehalten. „Nicht berechtigt“ blendet die
Pflege aus. Die Schalter simulieren
nur die lokale Ansicht und melden niemanden bei Firebase an.

Nach Nutzerentscheidung vom 9. November 2026 gilt: Admin behält Vollzugriff;
Sendeplan-Redaktion erhält ausschließlich Sendeplanzugriff. Die bestehenden
UID-Zuordnungen in Firebase wurden lesend abgeglichen, nicht neu angelegt.
Die Functions begrenzen Team-/Moderatorenänderungen und deren Auftragsstatus
auf Admin. Beide Konten sind inzwischen per Link bestätigt; die anschließende
lesende Firebase-Prüfung vom 9. November 2026 ergab jeweils `emailVerified: true`.
Die Profil-Functions und ihre Zugriffseinschränkung wurden am 10. November 2026
gezielt bereitgestellt. Die gestaltete Homepage bleibt unveröffentlicht.

Die Desktop-Verknüpfung „Radio MischWerk Homepage-Vorschau.lnk“ verwendet
`project/tools/Open-HomepagePreview.ps1`. Der Starter prüft den Server gegen die
aktuelle HTML-Datei und den CSS-Inhaltstyp, startet ihn bei Bedarf unsichtbar und
öffnet die Vorschau in Chrome über HTTP. Ein bereits passender Server wird
wiederverwendet. Ein fremder Dienst auf Port 18765 wird nicht beendet. Die
Startprüfung ist mit `-CheckOnly` ohne Öffnen eines Browserfensters möglich.
Ausgaben bleiben unter `build/android-radio/homepage-preview/`. Eine direkt per `file://`
geöffnete HTML-Datei ist wegen der ES-Module kein vollständiger Vorschauweg.

Mitglied auswählen oder hinzufügen; Name, Funktionen, Geschlecht, Vorstellung,
Musik und optional ein Bild bearbeiten, anschließend „Profil speichern“ wählen.
Funktionen sind freie Texte, mehrere pro Person sind möglich. Inhaber, Moderator
und Redakteur sind Vorschläge; gespeicherte neue Funktionen werden ebenfalls
vorgeschlagen. Sie sind öffentliche Teamfunktionen und vergeben keine Rechte.
Entfernen eines Mitglieds benötigt eine Bestätigung am Formular.

„Weiblich“ oder „Männlich“ bestimmt das automatische Vorschaubild, wenn kein
eigenes Bild hinterlegt ist. „Nicht angegeben“ verwendet die neutrale Version.
Die Bildvorschau reagiert unmittelbar auf die Auswahl; die öffentliche Karte
übernimmt die Änderung beim Speichern. Ein eigenes Foto hat Vorrang. Nach dessen
Entfernen erscheint wieder die gewählte Geschlechtsvorschau. Leere Profiltexte
erzeugen keine leeren Abschnitte. Bildfehler greifen auf das passende Ersatzbild
zurück.

Die Bildausrichtung wird mit Hoch- und Querformaten, Größen-/Positionsänderungen,
bewusster Übernahme und Speicherung, Ladefehlern sowie verspäteten Bildantworten
nach einem Profilwechsel in `team-photo.spec.cjs` geprüft. Eine synthetische
[Aufnahme der Bildpflege](screenshots/web/team-photo-desktop-alignment.png)
zeigt die Bedienelemente. Wiederholbarer Aufnahmeweg in PowerShell:

```powershell
$env:CAPTURE_WEB_SCREENSHOTS = 'true'
npm --prefix project/tools run test:web -- team-photo.spec.cjs
```

Die Aufnahmen entstehen unter `build/android-radio/web-screenshots/`; nur das geprüfte oben
verlinkte Ergebnis wird nach `project/docs/screenshots/web/` übernommen.

## Daten und Grenzen

`team-preview-data.js` besitzt die einzigen lokalen Beispieldaten. Es startet
mit „Mitglied 1“ und „Mitglied 2“, ohne reale Personen zu behaupten. Der versionierte
Stand liegt im Browserspeicher der Vorschauadresse unter
`radio-mischwerk.team-preview.v1`. Das sind lokale Ansichtsbeispiele, kein zweiter
produktiver Teamstand. Port- oder Browserwechsel übernimmt diese Daten nicht.
Ein Speicherausfall zeigt eine Fehlermeldung; die öffentliche Auswahl wird dann
nicht als gespeichert aktualisiert. Änderungen aus einem zweiten Tab aktualisieren
die Auswahl, überschreiben aber keinen offenen Bearbeitungsentwurf. Bei Konflikten
ist vor erneutem Speichern ein bewusstes Verwerfen und Neuladen nötig.

Ein Profil besitzt `id`, `nick`, `functions[]`, `gender` (`female`, `male` oder
`unspecified`), `about`, `music` und optional `photo`. Ohne eigenes Bild bleibt
`photo` leer, damit der Ersatzbildwechsel dauerhaft funktioniert. Anzeigen werden
als Text über DOM-APIs gesetzt, nicht als HTML. Fotos bleiben lokal als Daten-URL;
es gibt keinen Upload oder zusätzlichen Backend-Endpunkt. Zulässig sind PNG,
JPEG und WebP bis 20 MB (20 × 1024 × 1024 Byte) und 16 Megapixel im lokal vorbereiteten Stand. Weitere Grenzen: höchstens 50 Mitglieder
entsprechend dem bestehenden Teamvertrag, 50 Zeichen für Namen, acht Funktionen
mit je 40 Zeichen, 1200 Zeichen Vorstellung und 300 Zeichen Musik. Der verfügbare
Browserspeicher begrenzt zusätzlich die Gesamtmenge eigener Fotos.

Außerhalb von Loopback-/Dateiadressen sind Beispieldaten und lokale Speicherung
gesperrt. Dort verwendet die Seite ausschließlich Firebase. Der explizite lokale
Modus `?firebase=emulator#team` verbindet dieselbe Oberfläche mit den isolierten
Auth-, Functions-, Firestore- und Storage-Emulatoren. Normale Vorschauwerte werden
niemals automatisch hochgeladen. Die vorhandene Knuddels-Nickpflege bleibt
getrennt erhalten. `hosting/public/` wird nicht befüllt; es erfolgt kein Deployment.

## Dauerhafte Firebase-Profile und Admin-Pflege

`editorialTeam/current` bleibt die führende Quelle. Das Dokument enthält zusätzlich
`profiles[]` und `profileRevision`. Ein Profil besitzt die oben genannten öffentlichen
Felder und intern `photoPath`; `photo` enthält bei einem eigenen Bild den öffentlichen
Storage-Downloadlink. `moderators[]`, `revision`, Knuddels-Syncdaten und laufende
Nickaufträge werden durch Profilpflege nicht verändert. Auch spätere Nickänderungen
erhalten die Profile durch zusammenführende Firestore-Schreibvorgänge.

Der bestehende Callable `submitModeratorChange` erhält zwei konkrete Operationen:

| Operation | Daten neben `commandId`, `operation`, `expectedRevision` | Verhalten |
| --- | --- | --- |
| `saveProfile` | `profile: {id,nick,functions,gender,about,music,photo}` | Einzelnes Profil erstellen oder bearbeiten |
| `removeProfile` | `profileId` | Einzelnes Profil und sein Foto entfernen |

`nick` ist im Profil der öffentliche Anzeigename. Er vergibt keine Knuddels-Rechte.
Die Operationen `add`/`remove` für echte Knuddels-Nicks und ihr bisheriger Vertrag
bleiben erhalten. Bei Profiloperationen bezeichnet `expectedRevision` die separate
`profileRevision`, bei Nickoperationen weiterhin die Nicklistenrevision. Nur eine
bestätigte, serverseitig erlaubte Admin-UID darf Profile schreiben. Sendeplanrolle,
unbekannte UID, anonyme und unbestätigte Konten werden vor jedem Bild- oder
Firestore-Schreibvorgang abgewiesen. App Check bleibt für sämtliche Callables aktiv.

`getPublicTeam` liefert zusätzlich `profiles` und `profileRevision`. Die bisherigen
`moderators: [{nick}]` und `revision` bleiben unverändert. Wenn `profiles` bisher
fehlt, werden bestehende Nicks als normale Profile mit stabilen, aus dem Nick
abgeleiteten IDs gelesen. Beim ersten Speichern wird dieser Altstand vollständig
in `profiles` übernommen. Ein explizites leeres Array bleibt leer. Profilrevisionen
verhindern, dass ein älterer Browserentwurf neuere Daten überschreibt. Bei Konflikt
bleibt der Entwurf erhalten; „Änderungen verwerfen“ lädt bewusst neu.

Speicherungen verwenden eine stabile Auftragskennung. Dieselbe Kennung mit gleichem
Inhalt ist idempotent; abweichender Inhalt wird abgewiesen. Die bestehende private
Sammlung `moderatorChanges` speichert dafür eine abgeschlossene Profilquittung,
`moderatorCommandOwners` den Besitzer. Es entsteht kein `moderatorCommands`-Eintrag
und kein neuer Knuddels-Auftrag. `getModeratorChangeStatus` kann diese abgeschlossenen
Profilquittungen ebenfalls lesen. Private Pfade, Konto- und Auftragsdaten werden
von `getPublicTeam` nicht ausgegeben.

Im lokal vorbereiteten Stand werden neue Fotos bis 20 MB und 16 Megapixel akzeptiert, serverseitig mit Sharp
vollständig dekodiert, auf höchstens 1200 × 1200 Pixel eingepasst und ohne
Metadaten als einzelnes WebP gespeichert. SVG, Animationen, beschädigte Daten,
falscher Bildtyp und fremde Bild-URLs werden abgewiesen. Nur das unveränderte eigene
Bild darf beim Bearbeiten übernommen werden. Leeres `photo` entfernt ein eigenes
Bild und aktiviert wieder das geschlechtsabhängige Ersatzbild. Direkter
Firestorezugriff und direkte Storage-Uploads sind gesperrt; nur einzelne
absichtlich öffentliche Bild-Downloadlinks werden ausgeliefert.

Der Upload wird vor der Firestoretransaktion bereitgestellt. Bei bestätigtem
Abbruch wird diese neue Datei gelöscht. Nach bestätigtem Speichern wird das
ersetzte Bild entfernt. Bei einer verlorenen Transaktionsantwort wird zuerst die
Quittung nachgelesen; ein möglicherweise bereits referenziertes Bild wird niemals
blind gelöscht. Bei einem Prozessabsturz zwischen Upload und Speicherung oder
einem nicht aufklärbaren Netzausfall kann eine verwaiste Datei verbleiben.
Das ist eine bekannte Grenze ohne automatische zusätzliche Cleanup-Function.
Fehlgeschlagene Löschungen alter Fotos werden ohne Bild-/Kontodaten protokolliert
und bei Wiederholung desselben Auftrags erneut versucht.

Die Oberfläche zeigt erst nach Callable-Quittung und erneutem Lesen „Profil
gespeichert“. Bei bestätigter Speicherung und fehlgeschlagenem Nachladen benennt
sie beides ausdrücklich. Wiederholen verwendet bei unverändertem Entwurf dieselbe
Auftragskennung. Ein normales Neuladen oder ein unabhängiger Browser liest den
Firebase-Stand, keine lokale Profilkopie.

Die isolierte Prüfung und ihr Aufnahmeweg stehen in
[BUILD_RELEASE.md](BUILD_RELEASE.md#firebase-und-web-isoliert-prüfen).
Die zuständigen Profil-Functions sind seit dem 10. November 2026 bereitgestellt.
Die Homepage-Veröffentlichung bleibt außerhalb des Auftrags. Der Bildspeicher
wurde mit dem vorherigen ausdrücklichen Einrichtungsauftrag produktiv vorbereitet.

### Echter Admin-Zugang aus der lokalen Vorschau

`http://127.0.0.1:18765/preview/?firebase=live#team` verwendet das echte
Firebase-Projekt. Über Strg + ^ meldet sich der Admin mit
seinem bestehenden Konto an. Nach bestätigten Serverrechten schließt das
Kontopanel automatisch. Auf der Teamseite „Bearbeiten“ und eine Karte wählen.
Name, Funktionen,
Geschlecht, Texte und Foto werden nach bestätigter Callable-Antwort im echten
Firebase-Stand gespeichert. Die produktive Liste war beim ersten Abruf leer;
lokale Beispieldaten und Emulatorprofile werden niemals automatisch übernommen.

Start: `project/tools/Open-HomepagePreview.ps1 -LiveTeam`; mit `-CheckOnly` bleibt
Chrome geschlossen. Die normale Verknüpfung verwendet ebenfalls Firebase;
`-Demo` öffnet die unabhängige Layoutvorschau. Der lokale Echtzugang blendet die simulierten
Rollenansichten aus und benennt in der Pflege die dauerhafte Firebase-Speicherung.

Für den lokalen Browserzugriff wurde ein eigener App-Check-Debugzugang der bereits
vorhandenen Radio-Web-App registriert. Die private Freigabe liegt ausschließlich
unter `%LOCALAPPDATA%/RadioMischWerk/homepage-preview/app-check.json`, außerhalb
des Repositorys, mit Dateirechten für den aktuellen Windows-Benutzer und SYSTEM.
Der lokale Server liefert sie nur als nicht zwischenspeicherbares ES-Modul an
dieselbe Loopback-Origin aus. Fremde Hosts, fremde Origins und fremde
Netzwerkadressen erhalten HTTP 403. Die Freigabe wird nicht in Quellcode, Berichte,
Aufnahmen oder die Hosting-Ausgabe kopiert und vergibt selbst keine Adminrechte.
Das private Modul wird nur im ausdrücklichen lokalen Echtmodus geladen.

`configure-live-team-preview.cjs` registriert die Freigabe einmalig über die
bestehende Firebase-CLI-Anmeldung und prüft sie bei weiteren Starts. Der Webclient
tauscht sie direkt an der offiziellen App-Check-API gegen einen kurzlebigen Token;
es gibt keinen zusätzlichen Cloud-Proxy und keine neue Callable Function.
App Check bleibt für die bereitgestellten Callables erzwungen. Die reCAPTCHA-
Domainfreigabe wurde nicht um `localhost` erweitert. Nicht mehr benötigte lokale
Freigaben lassen sich in Firebase App Check unter „Lokale Homepage-Teamverwaltung“
widerrufen. Hintergrund:
[Firebase App Check für lokale Webentwicklung](https://firebase.google.com/docs/app-check/web/debug-provider).

Bereitgestellt wurden ausschließlich `getModeratorEditorAccess`,
`submitModeratorChange`, `getModeratorChangeStatus` aus `default` sowie
`getPublicTeam` aus `station-read`, jeweils in `europe-west3` mit Node 22.
Alle vier Functions sind ACTIVE und verwenden den eingerichteten Radio-Bucket.
Alle anderen Functions hatten unveränderte Updatezeiten. Die Hosting-Release-ID
blieb unverändert; die letzte Hosting-Veröffentlichung ist weiterhin vom
5. November 2026.

Live-Prüfung vom 10. November 2026: privater App-Check-Austausch HTTP 200,
Teamabruf mit gültigem App Check HTTP 200 einschließlich der neuen Profilfelder,
Schreibversuch ohne Nutzeranmeldung HTTP 401 und Teamabruf ohne App Check HTTP 401.
Dabei wurden keine Profile geschrieben und keine Nutzerkonten verändert.
142 Backendtests, vier lokale Konfigurations-/Originprüfungen sowie 49
Browserprüfungen bestanden; drei doppelte Desktopprüfungen wurden wie vorgesehen
übersprungen. Die Browserprüfung nutzt synthetische Daten, einschließlich Admin-
und Sendeplanansicht im lokalen Echtmodus. Die tatsächliche Anmeldung und erste
Profiländerung mit dem persönlichen Admin-Konto erfolgt durch den Kontoinhaber.

### Produktiver Bildspeicher

Am 9. November 2026 eingerichtet und unabhängig geprüft:

- Cloud Storage for Firebase API ist aktiviert. Der bestehende Abrechnungsanschluss
  des Radio-Projekts wurde verwendet; es wurde keine neue Abrechnung eingerichtet.
- Der mit Firebase verknüpfte Standardbucket heißt
  `radio-mischwerk.firebasestorage.app` und liegt in `EUROPE-WEST3` (Frankfurt),
  passend zu Firestore und Functions.
- Einheitliche IAM-Zugriffssteuerung ist aktiviert; öffentliche IAM-Freigaben sind
  durch Public Access Prevention gesperrt. Es gibt keine `allUsers`- oder
  `allAuthenticatedUsers`-Freigabe am Bucket.
- Die bereits verwendete Functions-Laufzeit erhielt zusätzlich
  `roles/storage.objectUser` am Bucket mit der Bedingung
  `resource.name.startsWith("projects/_/buckets/radio-mischwerk.firebasestorage.app/objects/team-profiles/")`.
  Die neue Berechtigung gilt ausschließlich für Teamfoto-Objekte. Bestehende
  Projektrollen und andere Dienste wurden nicht umgestellt.
- Ausschließlich die lokale `storage.rules` wurde mit `--only storage` veröffentlicht.
  Der unabhängig zurückgelesene aktive Regelstand stimmt mit der lokalen Datei
  überein. Direkte Browser-Schreibrechte und allgemeine Dateiabrufe bleiben gesperrt.
  Der einzelne Foto-Downloadtoken gibt weiterhin nur das jeweilige öffentliche
  Profilbild frei.
- Ein ausdrücklich beauftragter Cloud-Speichertest mit einem synthetischen
  4-×-4-Pixel-WebP bestätigte Upload (HTTP 200), bytegleichen Bildabruf mit gültigem
  Downloadtoken (HTTP 200) sowie Abweisung ohne oder mit falschem Token (je HTTP 403).
  Die Testdatei wurde anschließend mit ihrer konkreten Generation wieder entfernt.
  Es wurden keine Teamprofile oder echten Konten für diesen Test verändert.

Die Berechtigungsdefinition für `roles/storage.objectUser` deckt Erstellen, Lesen,
Ändern und Entfernen ab. Der echte spätere Functions-zu-Bucket-Weg wird erst mit der
noch ausstehenden Profil-Functions-Bereitstellung vollständig abgenommen; der
jetzige Cloud-Test verwendete den angemeldeten administrativen Einrichtungszugang.
Alle vorhandenen Functions hatten nach der Einrichtung unveränderte Updatezeiten.
Die letzte Hosting-Veröffentlichung blieb vom 5. November 2026; die Homepage wurde
nicht veröffentlicht.

## Prüfung und Aufnahmen

Nach der Rollenänderung: 32 Tests in der Default-Codebase, 15 in `station-read`
und 77 im Knuddels-Relay bestanden, jeweils mit Node.js 22.23.4. Die lokale
Firestore-/Auth-Emulatorprüfung bestand mit 106 Tests unter dem vorhandenen
Node.js 24 und Android-Studio-JDK; sie verwendete ausschließlich das Demo-Projekt.
35 Browserprüfungen einschließlich des Zugriffsvergleichs Admin/Sendeplanrolle
bestanden mit Node.js 22.23.4; drei mehrfach abgedeckte Desktopprüfungen werden
im Mobilprojekt planmäßig übersprungen. Alle 18 synthetischen Aufnahmen wurden
erneuert. Die gemeinsamen Fixtures ersetzen ausschließlich echte UID-Werte durch
synthetische Kennungen; Rollenbezeichnungen und der serverseitige Prüfcode
bleiben unter Test unverändert.

Am 9. November 2026 auf dem lokalen Arbeitsstand geprüft: Strukturprüfung und
Syntaxprüfung (43 Dateien) bestanden; `capture:web` mit Node.js 22.23.4 und
Playwright/Chromium bestand nach der gemeinsamen Layoutanpassung mit 29 Tests.
Die drei bereits ausgeführten Desktop-Größen-/Inhaltsprüfungen werden im zweiten
Projekt planmäßig übersprungen. Der vollständige Bildsatz umfasst inzwischen 18 PNGs;
die aktuelle Lauftext-Regression ist in [HOMEPAGE_LAYOUT.md](HOMEPAGE_LAYOUT.md) beschrieben. Alle Aufnahmen
wurden vollständig erzeugt. Auswahl, Profil und Pflege wurden zusätzlich
anhand der echten Aufnahmen visuell kontrolliert. Der Stand ist lokal und
nicht einem neuen Commit oder GitHub-Lauf zugeordnet.

Die Befehle und Umgebung stehen in [BUILD_RELEASE.md](BUILD_RELEASE.md). Der
isolierte Headless-Chromium nutzt ausschließlich synthetische Daten; externe
Abrufe werden abgefangen beziehungsweise gesperrt. `capture:web` erzeugt alle
18 Aufnahmen erst unter `build/android-radio/web-screenshots/` und ersetzt den bisherigen
Bildsatz erst nach erfolgreichen Prüfungen und PNG-Kontrollen. Auch die
Pflegeaufnahmen verwenden ausschließlich lokale Beispieldaten.

- [Desktop-Auswahl](screenshots/web/team-desktop-overview.png)
- [Desktop-Profil](screenshots/web/team-desktop-profile.png)
- [Desktop-Pflege](screenshots/web/team-desktop-editor.png)
- [Smartphone-Auswahl](screenshots/web/team-mobile-overview.png)
- [Smartphone-Profil](screenshots/web/team-mobile-profile.png)
- [Tablet-Auswahl](screenshots/web/team-tablet-overview.png)
- [Tablet-Profil](screenshots/web/team-tablet-profile.png)

Das sind Browseransichten, keine Hardwareabnahme für Safari, iOS oder Android.
Echte Audioausgabe, produktive Anmeldung und Live-Speicherung werden damit nicht
nachgewiesen. APKs, Release-Version und sonstige lokale Arbeit bleiben außerhalb
dieser Änderung.

## Generierte Ersatzbilder

Die drei Dateien `team-profile-placeholder.png`, `team-profile-male.png` und
`team-profile-female.png` liegen unter `hosting/preview/assets/`. Sie wurden mit
dem integrierten Imagegen-Werkzeug erzeugt. Die beiden Varianten bearbeiten nur
die Silhouette der neutralen Quelle; sie stellen keine realen Teammitglieder dar.
Das vorhandene Markenlogo wurde nicht bearbeitet. Verwendete Prompts:

**Neutrale Quelle:**

> Use case: stylized-concept. Asset type: neutral team profile placeholder thumbnail for the existing Radio MischWerk website. Generate a wide landscape 3:2 editorial studio image, showing a single gender-neutral anonymous head-and-shoulders silhouette wearing over-ear headphones centered in a dark recording studio. Face completely in shadow with no facial features; simple hairless or hoodless head shape, not a realistic person. Warm muted gold rim light #e6c77b outlines the shoulders and headphones, black and charcoal #141414 studio background, subtle blurred mixing desk in the distance, a professional studio microphone at the right edge. Elegant, understated music-radio brand mood, cinematic photographic lighting, no neon, no text, no lettering, no logos, no watermark. Keep the silhouette in central 60 percent of frame so it crops well on compact cards and larger profile dialogs. This is clearly an anonymous placeholder, not a fabricated portrait of a team member.

**Männliche Variante:**

> Use case: precise-object-edit. Edit this anonymous Radio MischWerk studio placeholder into a MALE profile placeholder. Keep landscape 3:2 composition, black and warm muted gold #e6c77b palette, studio microphone at right and blurred mixing desk, headphone design and lighting the same. Change only the anonymous head-and-shoulders silhouette: clearly masculine adult silhouette with short hair, subtly angular jaw and shoulders, headphones. Face remains completely black and featureless with no identity or facial details. Restrained fine gold rim lighting along hair, ears and shoulders. Keep head centered so image crops well. No text, no logo, no watermark.

**Weibliche Variante:**

> Use case: precise-object-edit. Edit this anonymous Radio MischWerk studio placeholder into a FEMALE profile placeholder. Keep landscape 3:2 composition, black and warm muted gold #e6c77b palette, studio microphone at right and blurred mixing desk, headphone design and lighting the same. Change only the anonymous head-and-shoulders silhouette: clearly feminine adult silhouette with a neat high bun or ponytail and a few shoulder-length hair strands outlined in gold, wearing the same headphones. Face remains completely black and featureless with no identity or facial details. Restrained fine gold rim lighting along hair and shoulders. Keep head centered so image crops well. No text, no logo, no watermark.
