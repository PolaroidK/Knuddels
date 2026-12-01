# Teamseite der Homepage

Die Webpflege unterstützt Absätze, Fett/Kursiv und flache
Listen in Vorstellung und Musik. Die strukturierten Felder `aboutContent`/`musicContent`
erhalten abgeleitete Klartexte für ältere Clients. Der gemeinsame Revisionszähler
steht im [Inhaltsvertrag](HOMEPAGE-INHALTE.md). Die bestehende Bildpflege bleibt
erhalten; keine zweite Teamliste wird eingeführt.

Der Desktop-Starter `Open-HomepagePreview.ps1` öffnet die
lokale Chrome-Seite mit `?firebase=live`. Teamprofile und Sendepläne stammen
dabei aus demselben Firebase-Projekt wie Android. „Mitglied 1“ und „Mitglied 2“
sind der bearbeitbare gemeinsame Startstand. Mit `-Demo` beziehungsweise der
Adresse ohne `?firebase=live` bleiben die folgenden isolierten Ansichtsbeispiele
für Layoutprüfungen verfügbar. Echte Pflege erfolgt ausschließlich nach Anmeldung
mit einem Konto, dem die Teamprofilrechte zentral zugewiesen sind.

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

Die große Überschrift lautet im Ausgangstext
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
die Browserfreigabe für GET/HEAD von `https://radio-mischwerk.de`,
`https://radio-mischwerk.web.app` und `https://radio-mischwerk.firebaseapp.com` und die lokale Vorschau unter
`http://127.0.0.1:18765` beziehungsweise `http://localhost:18765`.
Schreibrechte und Storage-Regeln bleiben davon unberührt. Ohne diese Freigabe lassen
sich Bilder anzeigen, aber nicht im Canvas bearbeiten. Der Editor lädt das Bild mit CORS und erneuertem Cache als
kurzlebige Objekt-URL; diese wird nach dem Dekodieren freigegeben. Vorgehen nach
der [Firebase-Dokumentation](https://firebase.google.com/docs/storage/web/download-files#cors_configuration).
Gezielte Konfiguration, nur auf Auftrag, aus der Bereichswurzel `project/android-radio`:

```powershell
gcloud storage buckets update gs://radio-mischwerk.firebasestorage.app --cors-file=project/firebase/storage-cors.json
```

Synthetische Regressionen prüfen CORS, Profilwechsel und Fehlerfälle.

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
Die gemeinsame Höhenaufteilung der Seiten steht in
[HOMEPAGE-LAYOUT.md](HOMEPAGE-LAYOUT.md); zwei normale Teamkarten benötigen auch
bei üblichen kleineren Desktopfenstern keinen Scrolllauf.

## Isolierte Demo öffnen und pflegen

Aus der Bereichswurzel `project/android-radio`:

```powershell
node project/tools/serve-web.cjs
```

Die isolierte Demo liegt unter <http://127.0.0.1:18765/preview/#team>. Zur Pflege
Strg + ^ drücken und „Adminansicht ansehen“ wählen. Das Kontopanel schließt
automatisch. Auf der Teamseite „Bearbeiten“ und die gewünschte Karte wählen.
Das Profilformular erscheint direkt im rechten Seitenbereich. Die
„Sendeplan-Redaktion ansehen“-Ansicht zeigt ausschließlich die Sendeplanpflege;
„Nicht berechtigt“ blendet die
Pflege aus. Die Schalter simulieren
nur die lokale Ansicht und melden niemanden bei Firebase an.

Im echten Firebase-Modus entscheiden ausschließlich die zentral vergebenen Rechte:
`teamProfilesEdit` für alle Profile, `teamOwnEdit` für das eigene zugeordnete Profil,
`teamDraft` und `teamOwnDraft` für Entwürfe zur Freigabe. Die E-Mail-Bestätigung
bleibt erforderlich; Teamrechte verändern nicht den Sendeplan.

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
JPEG und WebP bis 20 MB (20 × 1024 × 1024 Byte) und 16 Megapixel. Weitere Grenzen: höchstens 50 Mitglieder
entsprechend dem bestehenden Teamvertrag, 50 Zeichen für Namen, acht Funktionen
mit je 40 Zeichen, 1200 Zeichen Vorstellung und 300 Zeichen Musik. Der verfügbare
Browserspeicher begrenzt zusätzlich die Gesamtmenge eigener Fotos.

Außerhalb von Loopback-/Dateiadressen sind Beispieldaten und lokale Speicherung
gesperrt. Dort verwendet die Seite ausschließlich Firebase. Der explizite lokale
Modus `?firebase=emulator#team` verbindet dieselbe Oberfläche mit den isolierten
Auth-, Functions-, Firestore- und Storage-Emulatoren. Normale Vorschauwerte werden
niemals automatisch hochgeladen. Die Vorschau befüllt `hosting/public/` nicht und
veröffentlicht nichts.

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
Die früheren Operationen `add`/`remove` für echte Knuddels-Nicks weist der Dienst bei
Studioautorität mit `failed-precondition` ab. Bei Profiloperationen bezeichnet `expectedRevision` die separate
`profileRevision`. Nur bestätigte Konten mit `teamProfilesEdit` beziehungsweise
`teamOwnEdit` für das eigene Profil dürfen schreiben. Konten ohne diese Rechte,
anonyme und unbestätigte Konten werden vor jedem Bild- oder
Firestore-Schreibvorgang abgewiesen. App Check bleibt für sämtliche Callables aktiv.

`getPublicTeam` liefert zusätzlich `profiles`, `profileRevision` und `contentRevision`.
Die bisherigen `moderators: [{nick}]` und `revision` bleiben unverändert. Öffentliche
Profile stehen ausschließlich in `profiles`; Profil- und Inhaltsrevision sind
Pflichtfelder. Ein leeres Array bleibt leer. Profilrevisionen
verhindern, dass ein älterer Browserentwurf neuere Daten überschreibt. Bei Konflikt
bleibt der Entwurf erhalten; „Änderungen verwerfen“ lädt bewusst neu.

Speicherungen verwenden eine stabile Auftragskennung. Dieselbe Kennung mit gleichem
Inhalt ist idempotent; abweichender Inhalt wird abgewiesen. Die bestehende private
Sammlung `moderatorChanges` speichert dafür eine abgeschlossene Profilquittung,
`moderatorCommandOwners` den Besitzer. Es entsteht kein `moderatorCommands`-Eintrag
und kein neuer Knuddels-Auftrag. `getModeratorChangeStatus` kann diese abgeschlossenen
Profilquittungen ebenfalls lesen. Private Pfade, Konto- und Auftragsdaten werden
von `getPublicTeam` nicht ausgegeben.

Neue Fotos werden bis 20 MB und 16 Megapixel akzeptiert, serverseitig mit Sharp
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
[ENTWICKLUNG.md](ENTWICKLUNG.md#firebase-und-web-isoliert-prüfen).

### Echter Admin-Zugang aus der lokalen Vorschau

`http://127.0.0.1:18765/preview/?firebase=live#team` verwendet das echte
Firebase-Projekt. Über Strg + ^ meldet sich ein berechtigtes Konto an. Nach bestätigten Serverrechten schließt das
Kontopanel automatisch. Auf der Teamseite „Bearbeiten“ und eine Karte wählen.
Name, Funktionen,
Geschlecht, Texte und Foto werden nach bestätigter Callable-Antwort im echten
Firebase-Stand gespeichert. Lokale Beispieldaten und Emulatorprofile werden niemals automatisch übernommen.

Start: `project/tools/Open-HomepagePreview.ps1 -LiveTeam`; mit `-CheckOnly` bleibt
Chrome geschlossen. Die normale Verknüpfung verwendet ebenfalls Firebase;
`-Demo` öffnet die unabhängige Layoutvorschau. Der lokale Echtzugang blendet die simulierten
Rollenansichten aus und benennt in der Pflege die dauerhafte Firebase-Speicherung.

Für den lokalen Browserzugriff dient ein eigener App-Check-Debugzugang der
Radio-Web-App. Die private Freigabe liegt ausschließlich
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
App Check bleibt für die Callables erzwungen. Die reCAPTCHA-Domainfreigabe enthält
kein `localhost`. Nicht mehr benötigte lokale
Freigaben lassen sich in Firebase App Check unter „Lokale Homepage-Teamverwaltung“
widerrufen. Hintergrund:
[Firebase App Check für lokale Webentwicklung](https://firebase.google.com/docs/app-check/web/debug-provider).

### Produktiver Bildspeicher

Einrichtung vom 9. November 2026:

- Cloud Storage for Firebase API ist aktiviert; verwendet wird der bestehende
  Abrechnungsanschluss des Radio-Projekts.
- Der mit Firebase verknüpfte Standardbucket heißt
  `radio-mischwerk.firebasestorage.app` und liegt in `EUROPE-WEST3` (Frankfurt),
  passend zu Firestore und Functions.
- Einheitliche IAM-Zugriffssteuerung ist aktiviert; öffentliche IAM-Freigaben sind
  durch Public Access Prevention gesperrt. Es gibt keine `allUsers`- oder
  `allAuthenticatedUsers`-Freigabe am Bucket.
- Die Functions-Laufzeit besitzt
  `roles/storage.objectUser` am Bucket mit der Bedingung
  `resource.name.startsWith("projects/_/buckets/radio-mischwerk.firebasestorage.app/objects/team-profiles/")`.
  Diese Berechtigung gilt ausschließlich für Teamfoto-Objekte.
- Die führenden `storage.rules` sperren direkte Browser-Schreibrechte und allgemeine
  Dateiabrufe für Teamfotos. Der einzelne Foto-Downloadtoken gibt nur das jeweilige
  öffentliche Profilbild frei.

Die Berechtigungsdefinition für `roles/storage.objectUser` deckt Erstellen, Lesen,
Ändern und Entfernen ab.

## Prüfung und Aufnahmen

Die Befehle und Umgebung stehen in [VORSCHAU.md](VORSCHAU.md). Der
isolierte Headless-Chromium nutzt ausschließlich synthetische Daten; externe
Abrufe werden abgefangen beziehungsweise gesperrt. `capture:web` erzeugt alle
Aufnahmen erst unter `build/android-radio/web-screenshots/` und ersetzt den bisherigen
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
nachgewiesen.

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
