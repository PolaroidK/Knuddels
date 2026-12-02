# Gemeinsame Seitentexte und formatierte Teamprofile

Gemeinsamer Vertrag für Homepage und Android. Den nativen Datenweg beschreibt
[ANDROID-INHALTSABGLEICH.md](ANDROID-INHALTSABGLEICH.md). Der öffentliche Webreiter
der Charts heißt **Chartstürmer**, seine Überschrift **Ab in die Charts**. Schlüssel
`hoerercharts`, Daten und Callable-Namen bleiben erhalten. Das vorhandene SVG-System
zeichnet die freigegebene aufsteigende Linie mit Rücksetzer und offener Pfeilspitze;
es wird keine neue Iconbibliothek geladen.

## Pflege im Web

Der Redaktionsmodus bietet bestätigten Konten mit dem jeweiligen Seitenrecht
direkte Textpflege an den tatsächlichen Überschriften und Einleitungen.
Strg + physische Backquote-Taste (deutsche ^-Taste) öffnet das Kontopanel.
Nach bestätigten Serverrechten schließt es sich automatisch. Wieder geöffnet
zeigt es Begrüßung, Rolle und Abmelden; das Anmeldeformular bleibt verborgen.
Jedes Konto sieht nur die Bereiche seiner zentralen Rechte.

Nach Nutzerentscheidung ist die redaktionelle Schreibbedienung
auf PC-Browser mit Maus oder Trackpad begrenzt. Touch-Browser zeigen keine
Bearbeitungsleiste, Profil-/Sendungsformulare oder Sichtbarkeitsschalter; auch
ein berechtigtes Konto aktiviert dort keine Schreibbedienung.
Die berechtigte Monatsauswertung bleibt lesbar. Normale Besucherfunktionen wie
Songbewertungen bleiben auf dem Handy weiterhin bedienbar. Das bestehende
serverseitige Rechtemodell wird dadurch nicht verändert.

Berechtigte Personen erhalten direkte Aktionen am jeweiligen
Inhalt: Seitentexte werden über „Seitentexte bearbeiten“ geöffnet, Teamkarten
führen direkt zur Profilpflege, und im Sendeplan stehen „Sendung hinzufügen“
und „Bearbeiten“ unmittelbar am Plan beziehungsweise am Eintrag. Team- und
Sendeplanpflege aktivieren die Seitentextbearbeitung nicht nebenbei. Die Leiste
am Kopf zeigt bei Bedarf Vorschau, Speichern, Verwerfen und offene Entwürfe.
Die Vorschau zeigt den Entwurf
im tatsächlichen Layout, ohne Speicherung. Eigene Entwürfe bleiben je Seite
bei Navigation und Hintergrundabrufen erhalten. Start ergänzt Begrüßungsüberschrift
und Begrüßungstext unterhalb der vorhandenen Bühne. Dieser zusätzliche Bereich
beginnt leer und unsichtbar. Bestehende Texte bleiben Ausgangsinhalt, nicht
automatisch gespeicherte Firebase-Daten. Texte in Aufnahmen sind synthetisch.

Die saubere Besuchervorschau blendet auch die Bearbeitungsleiste und sämtliche
Bearbeitungsmarkierungen aus. Escape führt zum erhaltenen Entwurf zurück.
„Profilvorschau“ öffnet den echten Profildialog; dessen Schließen kehrt zur Pflege
zurück. Die Entwurfsübersicht erreicht offene Seiten, Profile und Sendungen auch
nach einem Seiten- oder Auswahlwechsel. Angefangene neue Funktionen bleiben dabei
erhalten. Hintergrunddaten überschreiben keine eigenen offenen Eingaben.

Nur ausdrückliches Speichern schreibt Daten. Während Speichern oder Verwerfen
laufen, bleiben konkurrierende Aktionen gesperrt. Verwerfen liest den bestätigten
Stand neu; schlägt dieser Abruf fehl, bleibt der Entwurf bestehen. Auch eine
verlorene Speicherantwort erhält den unveränderten Auftrag für einen erneuten
Versuch ohne doppelte Anlage. Vor Abmelden oder Rollenwechsel mit offenen
Entwürfen wird nachgefragt. Beim Neuladen oder Schließen nutzt die Seite die
native Browserwarnung; erzwungenes Beenden oder ein Prozessabsturz lässt sich
damit nicht absichern. Entwürfe werden nicht automatisch dauerhaft gespeichert.

Formatierungsbuttons bieten Absatz, Fett, Kursiv, Aufzählung und nummerierte
Liste; Überschriften und kurze Einleitungen bleiben Klartext. Die öffentliche
Ansicht anderer Besucher aktualisiert sich unabhängig vom offenen Entwurf. Externe Änderungen
überschreiben den Entwurf nicht; veraltetes Speichern erzeugt einen Konflikt.
Bei unklarem Netzergebnis wiederholt derselbe unveränderte Entwurf denselben
Auftrag. Erfolg folgt erst auf bestätigte Speicherung und erneutes Lesen.

Die Rechte kommen ausschließlich aus `accountPermissions` (je Seite ein
Bearbeitungs- und ein Entwurfsrecht); Sendeplanrechte erlauben keine Textpflege.
Entwürfe ohne Bearbeitungsrecht werden zur Freigabe eingereicht. Rollenschalter simulieren
nur die isolierte Demo. `?firebase=live` verwendet echte Firebase-Daten. Die aktuellen Vorschautexte dienen als bearbeitbarer
Startstand; der zusätzliche Begrüßungsbereich bleibt zunächst leer. Erst ein
bewusster Speichervorgang legt das betreffende Seitendokument an. Vorhandene
Inhalte werden nicht automatisch ersetzt.

Teamkarten öffnen im Bearbeitungsmodus das passende Profil im rechten
Seitenbereich. Profilwechsel erhalten eigene ungespeicherte Entwürfe. Die
Profilvorschau verwendet das vorhandene Besucherdialogfenster. Der Sendeplan öffnet
sein Formular an der gewählten Sendung oder über „Sendung hinzufügen“.
Die Vorschau projiziert offene Sendungsentwürfe ausschließlich im Browser.

Nach bestätigtem Chartrecht erscheint oben in der Hauptnavigation der
eigene Reiter „Auswertung“. Dort liegen Monatswahl, Bericht, CSV-Export und
der bestehende gemeinsame Sichtbarkeitsschalter. Der Bericht steht nicht mehr
unter den öffentlichen Songbewertungen. Besucher und Konten ohne Chartrecht sehen
den Reiter nicht; direkte Navigation zeigt ihnen die Startseite. Abmelden
entfernt Bericht, Monatsauswahl und Exportdaten aus der Oberfläche.

Die Monatsauswahl besitzt schon vor dem Öffnen einen laufenden Monat in
Europe/Berlin. Nach bestätigtem Auswertungsrecht werden Monatsliste und aktueller
Bericht parallel vorgeladen. Der Bericht wartet nicht auf die Monatsliste;
deren spätere Antwort erhält die getroffene Auswahl. Andere Konten lösen keine
Auswertungsabrufe aus. Abmelden verwirft die privaten Berichtsdaten und sperrt
verspätete Antworten. Unter dem Sichtbarkeitsschalter steht kein zusätzlicher
Erklärungstext.

## Anmeldung und Kaltstart

`getScheduleEditorAccess` und `getModeratorEditorAccess` skalieren wie alle
anderen Callables auf null (Kostenentscheid vom 2. Dezember 2026; er ersetzt die
bisher bereitgehaltene Instanz je Funktion vom 11. November 2026). Die Einstellung
steht im Quellcode; sie wird erst mit der nächsten beauftragten Bereitstellung der
Codebase `default` wirksam. Die zwei getrennten Callables werden weiterhin parallel
aufgerufen; es gibt keine künstliche Wartezeit.

Der erste Aufruf nach einer Ruhepause enthält einen Kaltstart von üblicherweise
einigen Sekunden. Er bleibt deutlich unter der Funktionsfrist von 15 Sekunden und
unter der Android-Frist von 15 Sekunden je Callable; weitere Aufrufe derselben
Instanz sind wieder schnell. Zuvor kosteten die zwei dauerhaft bereitgehaltenen
Instanzen zusammen rund 9,50 € im Monat (Abrechnung November 2026); die
Firebase-Dokumentation nennt für 256 MiB mit einer CPU ungefähr 8 US-Dollar pro
Monat und Instanz als Richtwert. Siehe
[Firebase: Mindestinstanzen](https://firebase.google.com/docs/functions/manage-functions#keep_a_minimum_number_of_instances_warm).
Die konkrete Abrechnung hängt vom tatsächlichen Betrieb ab.

## Vorschau und Veröffentlichung

Die normale Vorschau kopiert oder veröffentlicht nichts automatisch. Vorbereitung,
Bereitstellung und Live-Abgleich sind in
[hosting/HOSTING.md](../firebase/hosting/HOSTING.md#bereitstellung-ausschließlich-auf-auftrag)
dokumentiert.

## Gemeinsamer Sendeplan aus Firebase und JSON

Die normale Desktopverknüpfung öffnet `?firebase=live`. Ausdrückliches Speichern
bestätigt unmittelbar den gültigen gemeinsamen Firebase-Plan. Der bestehende
Callable `submitScheduleChange` prüft weiterhin Rechte und Firebase-Revision;
er benötigt keine Knuddels-Revision und erzeugt keine neuen Transportaufträge.
Der vorhandene JSON-Endpunkt `/api/public-schedule?week=YYYY-MM-DD` und die
Lese-Callables liefern daraus denselben vollständigen Plan einschließlich AutoDJ.
Der nächste Abruf enthält Änderungen und Löschungen. Entwürfe und reine
Bearbeitervorschau schreiben weiterhin nichts.

Plan und privater Speicherbeleg unter `scheduleChanges/{commandId}` werden
atomar geschrieben. Die Eigentümerzuordnung bleibt in `scheduleCommandOwners`.
Antworten enthalten `saved:true`, `state:"applied"`, `delivery:"public-json"`,
`commandId`, `firebaseRevision` und `replayed`; beim Wochenwechsel zusätzlich
Zielwoche, Zielrevision und neue Eintragskennung. `applied` bezeichnet die
bestätigte Firebase-Speicherung, keine native Knuddels-Übernahme.
Der vorhandene Status-Callable liest diese Belege sowie historische Aufträge.
Wiederholungen behalten denselben Beleg, konkurrierende Revisionen ergeben
weiterhin einen Konflikt. Löschen benötigt nur ID und Revision, auch wenn ein
alter Eintrag leere Pflichtfelder hat. Gelöschte IDs werden nicht wiederverwendet.

Eine Verschiebung schreibt beide Wochen in einer Transaktion. Automatische
Lücken ergeben sich beim nächsten Lesen aus dem neuen Plan, ohne zusätzliche
redaktionelle Datensätze. Betroffene alte Übermittlungen werden beendet;
verspätete Altquittungen dürfen den bestätigten JSON-Stand nicht verändern.
Der signierte Knuddels-Kanal bleibt davon unberührt. Die ausdrücklich isolierte Demo und Emulatoren sind getrennt
von echten Firebase-Inhalten.

Die Prüfungen decken direkte Speicherung, Revisionskonflikte, Wiederholung,
Wochenwechsel, Löschen und AutoDJ-Rückfall ab. Der Emulatorlauf vergleicht zusätzlich
die öffentliche HTTP-JSON mit der Callable-Antwort und prüft tatsächlich
konkurrierende Transaktionen.

Unter „Ab in die Charts“ stehen die freigegebenen Absätze über Lieblingslieder
und die monatlichen Hörercharts. Die bisherige Frage bleibt darunter erhalten.
Öffentliche Ansichten zeigen keinen Hinweis auf Firebase oder technische
Speicherdetails. Auch die isolierte Demo verwendet die Besucheransicht ohne
Technikhinweise; Hinweise zum Testbestand bleiben im Redaktionsbereich.

## Firebase-Vertrag für Web und Android

Alle Callables liegen in `europe-west3` und erzwingen App Check. Öffentliches Lesen
benötigt kein Konto. Schreiben erfordert ein bestätigtes Konto mit dem jeweiligen
zentralen Recht (Seite: `page…Edit`, Profile: `teamProfilesEdit` oder für das eigene
Profil `teamOwnEdit`). Die führende Teamliste bleibt `editorialTeam/current`; Bilder verwenden
weiterhin den bestehenden Storageweg. Keine zweite Teamliste oder neue Queue.

| Schnittstelle | Anfrage | Antwort |
| --- | --- | --- |
| `getPublicPageContent`, `station-read` | `{pageId}` | `pageId`, `schemaVersion:1`, `revision`, `heading`, `intro`; Start zusätzlich `welcomeHeading`, `welcomeContent` |
| `savePageContent`, `default` | `{commandId,pageId,expectedRevision,content}` | `{saved:true,pageId,revision,replayed}` |
| `getPublicTeam`, bestehend | `{}` | Bisheriger Vertrag plus `contentRevision`; Profile mit `aboutContent`/`musicContent` |
| `submitModeratorChange`, bestehend | Bisherige `saveProfile`-/`removeProfile`-Anfrage | Bisherige bestätigte Profilrevision; Team und Änderungssignal werden atomar geändert |

Seitenkennungen: `start`, `team`, `wunschbox`, `sendeplan`, `historie`,
`hoerercharts`. `content` enthält `schemaVersion:1`, `heading`, `intro`; nur
Start außerdem `welcomeHeading` und `welcomeContent`. Speicherung:
`editorialContent/{pageId}` einschließlich Revision und interner Änderungszeit.
Öffentliche Antworten wählen die erlaubten Felder aus, ohne Kontodaten oder
Auftragsbelege. `editorialContentCommands/{commandId}` bleibt privat.

Jede beabsichtigte Änderung erhält eine neue UUID. Erwartete Revision, Eigentümer
und kanonischer Inhalt werden geprüft. Identische Wiederholungen quittieren den
früheren Auftrag mit `replayed:true`, ohne neuere Inhalte oder das Signal
zurückzusetzen. Andere Nutzlast unter derselben UUID ergibt `already-exists`,
eine veraltete Revision `aborted`, ungültiges Format `invalid-argument` und ein
widersprüchlicher Datenstand `failed-precondition`. Inhalt, Beleg und Signal
ändern sich in derselben Transaktion. Ein fehlendes Dokument liefert Defaults
mit Revision null ohne Schreibvorgang. Vorhandene Firebase-Inhalte werden nie
automatisch durch Ausgangs- oder Demoänderungen überschrieben.

## Begrenztes Inhaltsformat

Führende Quelle: `project/firebase/functions/content-contract.js`.
`node project/tools/prepare-page-content.cjs` erzeugt die Read-/Browserfassungen;
`npm --prefix project/tools run check` prüft deren Bytegleichheit mit der Quelle.
Servervalidierung und Webrenderer verwenden denselben Vertrag:

```json
{"version":1,"blocks":[
  {"type":"paragraph","runs":[{"text":"Musik verbindet.","strong":true,"em":true}]},
  {"type":"bulletList","items":[{"runs":[{"text":"Pop"}]}]},
  {"type":"orderedList","items":[{"runs":[{"text":"Rock"}]}]}
]}
```

Nur diese Blocktypen, flache Listen und Textabschnitte mit optionalen booleschen
`strong`/`em` sind zulässig. Kein HTML, CSS, Bild, Linkziel, Skript oder
verschachtelter Listenknoten gehört zum Format. Der Renderer erzeugt feste
Elemente und Textknoten. Einfügen filtert auf unterstützte Formatierung und
entfernt Bild-, Skript- und Styleelemente. JSON ist der Datenvertrag, kein
Eingabekonzept für Redakteure.

Grenzen in UTF-16-Zeichen einschließlich Klartext-Trennzeilen: 160 je Überschrift,
500 je Einleitung, 6000 für Begrüßung, 1200 für Vorstellung und 300 für Musik.
Formatierung umgeht diese Grenzen nicht. Strukturgrenzen beschränken zusätzlich
Blöcke, Abschnitte und Listenpunkte. Alte gültige Klartexte bleiben als
unformatierte Absätze einschließlich Zeilenumbrüchen lesbar.

`aboutContent`/`musicContent` sind in Speicheranfragen optional, im gespeicherten
öffentlichen Profil aber vorhanden. Der Server
leitet `about`/`music` automatisch daraus ab. Eine alte Anfrage ohne strukturierte
Felder erhält vorhandene Formatierung bei unverändertem Klartext. Geänderter
Klartext ersetzt sie durch unformatierte Absätze. Die Klartexte sind keine
separat gepflegte Wahrheit. Fotoverarbeitung, IDs, Funktionen, Geschlecht und
Profilrevision bleiben erhalten; Profilpflege erzeugt keine Knuddels-Aufträge.

## Aktualität

Nur das bekannte Dokument `publicContent/revisions` ist direkt öffentlich lesbar:

```json
{"schemaVersion":1,"pages":{"start":1,"team":0,"wunschbox":0,"sendeplan":0,"historie":0,"hoerercharts":0},"team":4}
```

`pages.team` bezeichnet die Seitentexte, der unabhängige Zähler `team` die
Teamdaten. Dieser ist nicht mit Knuddels- oder Profilrevision gleichzusetzen.
Profil-/Fotoänderung, Bildentfernung und Profillöschung erhöhen ihn atomar.
Die Teamantwort enthält denselben Wert als `contentRevision`. Sammlung, andere
Dokumente und sämtliche Client-Schreibzugriffe bleiben gesperrt.

Web beobachtet das Signal sichtbar per Firestore-Listener und lädt Inhalte
weiter über die Callables. Aktive Seite und ausgewählter Redaktionsbereich
werden abgeglichen; Teamänderungen laden `getPublicTeam`. Nur neuere Revisionen
übernehmen. Neue Signale während eines Abrufs lösen danach einen weiteren Abruf
aus. Fehler leeren keine bestätigten Inhalte. Validierte öffentliche Seitentexte
werden mit nach Demo/Firebase/Emulator getrenntem Cache erhalten; Teamdaten
bleiben während eines Ausfalls in der geöffneten Ansicht stehen.

Start, Wiederöffnung und Wiederverbindung gleichen frisch ab. Ausblenden meldet
den Listener ab. Bei Fehlern wird er neu verbunden; ein Abgleich alle zehn
Sekunden bleibt während sichtbarer Oberfläche als Rückfallweg aktiv. Abnahmeziel
für geöffnete verbundene Ansichten: neue Texte binnen fünf Sekunden nach
bestätigtem Speichern. Bilddownload wird davon getrennt betrachtet.

Android verwendet dasselbe Signal und dieselben Callables.
Die App rendert das JSON nativ mit eigenen Größen, Abständen und Umbrüchen;
Web-HTML/CSS wird nicht übertragen. Ältere Clients können weiter die abgeleiteten
Klartexte lesen. Inhaltsänderungen benötigen kein App-Update. Einzelheiten und
Prüfgrenzen stehen in [ANDROID-INHALTSABGLEICH.md](ANDROID-INHALTSABGLEICH.md) und
[ENTWICKLUNG.md](ENTWICKLUNG.md). Es gibt keinen Zugriff auf private Dokumente zur
Cacheumgehung.

## Prüfung

Der Touch-Browsertest prüft ausdrücklich, dass auch mit bestätigten Rechten keine
redaktionelle Schreibbedienung erscheint und ausgelöste Formularereignisse nichts
speichern. Der SDK-Rundlauf gegen die isolierten Firebase-Emulatoren umfasst Profile,
Bilder, zwei Sitzungen, Revisionskonflikt, Offline/Wiederverbindung und Export/Import
mit Neustart.

Aus der Bereichswurzel `project/android-radio`:

```powershell
npm --prefix project/tools run check
npm --prefix project/firebase/functions test
npm --prefix project/firebase/functions-read test
npm --prefix project/firebase/functions-publish test
npm --prefix project/tools run test:content
npm --prefix project/tools run capture:web
npm --prefix project/tools run test:rules
npm --prefix project/tools run test:team-firebase
```

Emulatoren benötigen Node 22 und JDK 21 oder neuer. Unter Windows wird das
vorhandene Android-Studio-JBR über `JAVA_HOME` und dessen `bin` im `PATH`
verwendet. Browserprüfungen und Aufnahmen laufen headless mit synthetischen
Daten. Der Team-Prüfweg verwendet ausschließlich `demo-radio-mischwerk-team`:
Auth 19109, Functions 15101, Firestore 18109, Storage 19199. Der SDK-Netzwerktest
nach Offline/Wiederverbindung bekommt einen synthetischen Pixel statt eines
externen Aufrufs. Export/Import und Neustart prüfen erneut Profil und Foto.

Lokale Ergebnisse sind von GitHub-CI und produktiven Deployments getrennt zu beurteilen.
