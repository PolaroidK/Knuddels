# Gemeinsame Seitentexte und formatierte Teamprofile

Stand: 11. November 2026. Der geprüfte Redaktionsstand ist nach ausdrücklicher
Freigabe auf Hosting-Version `4871bd75321ff418` veröffentlicht. Nach gesonderter
Freigabe wurden die vier Inhalts-Functions und die gezielte Firestore-Regel
bereitgestellt. Die Android-Unterstützung dieses
Formats und Revisionssignals ist inzwischen im aktuellen Quellstand umgesetzt;
der native Datenweg und seine Nachweise stehen in [ANDROID_CONTENT_SYNC.md](ANDROID_CONTENT_SYNC.md).
Bestehende bereitgestellte Team-, Sendeplan- und Bewertungsdienste bleiben davon
getrennt. Der öffentliche Webreiter heißt **Chartstürmer**, seine Überschrift
**Ab in die Charts**. Schlüssel `hoerercharts`, Daten und Callable-Namen bleiben
erhalten. Das vorhandene SVG-System zeichnet die freigegebene aufsteigende Linie
mit Rücksetzer und offener Pfeilspitze; es wird keine neue Iconbibliothek geladen.

## Pflege im Web

Der lokale Redaktionsmodus bietet ausschließlich dem bestätigten Admin
direkte Textpflege an den tatsächlichen Überschriften und Einleitungen.
Strg + physische Backquote-Taste (deutsche ^-Taste) öffnet das Kontopanel.
Nach bestätigten Serverrechten schließt es sich automatisch. Wieder geöffnet
zeigt es Begrüßung, Rolle und Abmelden; das Anmeldeformular bleibt verborgen.
Die beiden bestehenden Konten erhalten ihre persönliche Begrüßung. Konten,
UIDs und Rollen bleiben unverändert.

Nach der anschließenden Nutzerentscheidung bleibt redaktionelle Schreibbedienung
auf PC-Browser mit Maus oder Trackpad begrenzt. Touch-Browser zeigen keine
Bearbeitungsleiste, Profil-/Sendungsformulare oder Sichtbarkeitsschalter; auch
ein vorhandener Admin-Kontostatus aktiviert dort keine Schreibbedienung.
Die berechtigte Monatsauswertung bleibt lesbar. Normale Besucherfunktionen wie
Songbewertungen bleiben auf dem Handy weiterhin bedienbar. Das bestehende
serverseitige Rollenmodell wird dadurch nicht verändert.

Der am 28. November 2026 veröffentlichte Stand bietet berechtigten Personen direkte Aktionen am jeweiligen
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

Die Sendeplan-Redaktion erhält keine Textpflege. Rechte kommen ausschließlich
aus der bestehenden bestätigten Admin-UID-Allowlist. Rollenschalter simulieren
nur die isolierte Demo. `?firebase=live` verwendet echte Firebase-Daten und die
bereitgestellte Textpflege. Die aktuellen Vorschautexte dienen als bearbeitbarer
Startstand; der zusätzliche Begrüßungsbereich bleibt zunächst leer. Erst ein
bewusster Speichervorgang legt das betreffende Seitendokument an. Vorhandene
Inhalte werden nicht automatisch ersetzt. Die Kompatibilitätsprüfung für ältere
Teamdienste bleibt für verzögerte oder getrennte Bereitstellungen erhalten.

Teamkarten öffnen im Bearbeitungsmodus das passende Profil im rechten
Seitenbereich. Profilwechsel erhalten eigene ungespeicherte Entwürfe. Die
Profilvorschau verwendet das vorhandene Besucherdialogfenster. Die getrennte
Knuddels-Funktion legt nur einen Nick an; vorhandene Nicks bleiben hier lesbar,
Rechte und interne Pflege erfolgen weiterhin in Knuddels. Der Sendeplan öffnet
sein Formular an der gewählten Sendung oder über „Sendung hinzufügen“.
Die Vorschau projiziert offene Sendungsentwürfe ausschließlich im Browser.

Nach bestätigter Admin-Berechtigung erscheint oben in der Hauptnavigation der
eigene Reiter „Auswertung“. Dort liegen Monatswahl, Bericht, CSV-Export und
der bestehende gemeinsame Sichtbarkeitsschalter. Der Bericht steht nicht mehr
unter den öffentlichen Songbewertungen. Besucher und Sendeplan-Redaktion sehen
den Reiter nicht; direkte Navigation zeigt ihnen die Startseite. Abmelden
entfernt Bericht, Monatsauswahl und Exportdaten aus der Oberfläche.

Die Monatsauswahl besitzt schon vor dem Öffnen einen laufenden Monat in
Europe/Berlin. Nach bestätigtem Adminzugang werden Monatsliste und aktueller
Bericht parallel vorgeladen. Der Bericht wartet nicht auf die Monatsliste;
deren spätere Antwort erhält die getroffene Auswahl. Andere Rollen lösen keine
Auswertungsabrufe aus. Abmelden verwirft die privaten Berichtsdaten und sperrt
verspätete Antworten. Unter dem Sichtbarkeitsschalter steht kein zusätzlicher
Erklärungstext.

## Anmeldung ohne regulären Leerlauf-Kaltstart

Auf ausdrücklichen Nutzerauftrag vom 11. November 2026 bleiben
`getScheduleEditorAccess` und `getModeratorEditorAccess` mit jeweils
`minInstances: 1` bereit. Beide vorhandenen Functions wurden ausschließlich über
die Konfiguration aktualisiert; die wiederverwendeten Quellarchive sind per
SHA-256 bytegleich zum vorherigen Stand. Rollen, App Check, Auth und übrige
Functions bleiben unverändert. Die Einstellung steht auch im lokalen Quellcode,
damit spätere Bereitstellungen sie erhalten. Die zwei getrennten Callables werden
weiterhin parallel aufgerufen. Es gibt keine künstliche Wartezeit.

Vorher zeigten die Requestprotokolle ungefähr 1,6 bis 2,9 Sekunden für den
Kaltstart im Preflight und anschließend rund 0,2 Sekunden für den POST.
Nach der Änderung benötigte der gültige anonyme Prüfzugang einschließlich
Netzweg 221/223 Millisekunden für die Preflights und 307/289 Millisekunden für
die zwei parallelen POSTs. Er erhielt erwartungsgemäß keine Redaktionsrechte;
das kurzlebige Konto wurde entfernt. Dieser Nachweis misst die Berechtigungs-
Functions, nicht einen persönlichen Passwortlogin im Nutzerbrowser. Auth und
Netzwerk bleiben Teil der Anmeldung; zusätzliche Instanzen oder Plattformwechsel
können weiterhin Anlaufzeit benötigen.

Dauerhaft bereitgehaltene Instanzen verursachen auch im Leerlauf Kosten;
die Firebase-Dokumentation nennt für 256 MiB mit einer CPU und Parallelität
ungefähr 8 US-Dollar pro Monat und Instanz als Richtwert. Siehe
[Firebase: Mindestinstanzen](https://firebase.google.com/docs/functions/manage-functions#keep_a_minimum_number_of_instances_warm).
Die konkrete Abrechnung hängt vom tatsächlichen Betrieb ab. Hosting wurde nicht aktualisiert.

## Einmalige Bereinigung der Testauswertung

Der Nutzer erklärte den vorhandenen Novemberstand 2026 ausdrücklich zu Tests
und beauftragte seine Löschung. Der Abgleich bestätigte ausschließlich eine
Stimme mit vier Sternen für „Birds of a Feather“ von Billie Eilish.
Am 11. November wurden das Monatsdokument, ein Songaggregat, eine Stimme und
sechs zugehörige Auftragsbelege in einer Transaktion mit Versionsbedingungen
entfernt. Die Unterkollektionen und die Monatsliste wurden danach leer geprüft.
Sichtbarkeit, andere Inhalte und Hosting wurden nicht verändert; es gibt keinen
automatischen oder wiederkehrenden Reset.

Der geprüfte Umbau vom 11. November 2026 wurde aus `hosting/preview/` bewusst
nach `hosting/public/` übernommen und nach ausdrücklichem Nutzerauftrag
veröffentlicht. Die normale Vorschau kopiert oder veröffentlicht weiterhin
nichts automatisch. Bereitstellung und Live-Abgleich sind in
[hosting/HOSTING.md](../firebase/hosting/HOSTING.md#bereitstellung-ausschließlich-auf-auftrag)
dokumentiert.

## Gemeinsamer Sendeplan aus Firebase und JSON

Die normale Desktopverknüpfung öffnet `?firebase=live`. Ausdrückliches Speichern
bestätigt unmittelbar den gültigen gemeinsamen Firebase-Plan. Der bestehende
Callable `submitScheduleChange` prüft weiterhin Rollen und Firebase-Revision;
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
Die eigenständige Moderatoren-Nickpflege und der signierte Sender-/Wunschweg
bleiben erhalten. Die ausdrücklich isolierte Demo und Emulatoren sind getrennt
von echten Firebase-Inhalten.

Am 11. November lieferte der lesende Live-Abgleich mit gültigem Web- und
Android-App-Check-Zugang in allen 20 Anfragen dieselben Daten: zwei Profile,
sieben Sendeplaneinträge, sechs Seitentexte, Sichtbarkeit und zehn Songs.
Es wurden keine Inhalte oder Bewertungen geschrieben; das kurzlebige anonyme
Prüfkonto wurde entfernt.

Die frühere Sendeplan-Auftragsprüfung ist durch Prüfungen für direkte Speicherung,
Revisionskonflikte, Wiederholung, Wochenwechsel, Löschen und AutoDJ-Rückfall
ersetzt. Der reale Emulatorlauf vergleicht zusätzlich die öffentliche HTTP-JSON
mit der Callable-Antwort und prüft tatsächlich konkurrierende Transaktionen.

Unter „Ab in die Charts“ stehen die freigegebenen Absätze über Lieblingslieder
und die monatlichen Hörercharts. Die bisherige Frage bleibt darunter erhalten.
Öffentliche Ansichten zeigen keinen Hinweis auf Firebase oder technische
Speicherdetails. Auch die isolierte Demo verwendet die Besucheransicht ohne
Technikhinweise; Hinweise zum Testbestand bleiben im Adminbereich.

## Firebase-Vertrag für Web und Android

Alle Callables liegen in `europe-west3`, erzwingen App Check und Firebase Auth.
Öffentliches Lesen darf anonym erfolgen. Schreiben erfordert den bestätigten
Admin. Die führende Teamliste bleibt `editorialTeam/current`; Bilder verwenden
weiterhin den bestehenden Storageweg. Keine zweite Teamliste oder neue Queue.

| Schnittstelle | Anfrage | Antwort |
| --- | --- | --- |
| `getPublicPageContent`, `station-read` | `{pageId}` | `pageId`, `schemaVersion:1`, `revision`, `heading`, `intro`; Start zusätzlich `welcomeHeading`, `welcomeContent` |
| `savePageContent`, `default` | `{commandId,pageId,expectedRevision,content}` | `{saved:true,pageId,revision,replayed}` |
| `getPublicTeam`, bestehend | `{}` | Bisheriger Vertrag plus `contentRevision`; Profile optional mit `aboutContent`/`musicContent` |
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

`aboutContent`/`musicContent` sind additive optionale Profilfelder. Der Server
leitet `about`/`music` automatisch daraus ab. Eine alte Anfrage ohne strukturierte
Felder erhält vorhandene Formatierung bei unverändertem Klartext. Geänderter
Klartext ersetzt sie durch unformatierte Absätze. Die Klartexte sind keine
separat gepflegte Wahrheit. Fotoverarbeitung, IDs, Funktionen, Geschlecht und
Profilrevision bleiben erhalten; Profilpflege erzeugt keine Knuddels-Aufträge.

## Aktualität und native Anschlussarbeit

Nur das bekannte Dokument `publicContent/revisions` ist direkt öffentlich lesbar:

```json
{"schemaVersion":1,"pages":{"start":1,"team":0,"wunschbox":0,"sendeplan":0,"historie":0,"hoerercharts":0},"team":4}
```

`pages.team` bezeichnet die Seitentexte, der unabhängige Zähler `team` die
Teamdaten. Dieser ist nicht mit Knuddels- oder Profilrevision gleichzusetzen.
Profil-/Fotoänderung, Bildentfernung und Profillöschung erhöhen ihn atomar.
Auch bisherige Nickänderungen erhöhen ihn für öffentliche Ersatzprofile.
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

Android verwendet dasselbe Signal und dieselben Callables. Sein
bisheriger ungefähr einminütiger Teamcache verdeckt neue Signale nicht mehr.
Die App rendert das JSON nativ mit eigenen Größen, Abständen und Umbrüchen;
Web-HTML/CSS wird nicht übertragen. Ältere Clients können weiter die abgeleiteten
Klartexte lesen. Nach einmaliger nativer Einführung benötigen spätere
Inhaltsänderungen kein neues App-Update. Der gemeinsame Rundlauf mit bereits geöffneter
nativer Android-Ansicht wurde mit synthetischen Daten in isolierten Firebase-Emulatoren
geprüft; die produktive Quelle zusätzlich ausschließlich lesend. Einzelheiten und
Prüfgrenzen stehen in [ANDROID_CONTENT_SYNC.md](ANDROID_CONTENT_SYNC.md) und
[BUILD_RELEASE.md](BUILD_RELEASE.md). Es gibt keinen Zugriff auf private Dokumente zur
Cacheumgehung und keine weitere Chatweitergabe dieses Auftrags.

## Prüfung und Bereitstellung

Ergänzender Abschluss einschließlich direkter Sendeplanspeicherung und Löschen: 138 Browserfälle
bestanden, 30 ausschließlich für andere Ansichten vorgesehene Fälle wurden
planmäßig übersprungen. Der vollständige synthetische Bildsatz wurde erneuert.
Die direkte Chartfreigabe wurde auch im Touch-Menü bei angehaltener Testuhr
geprüft: Sperren und Freigeben benötigen keinen weiteren Abfrageintervall.
Der aktuelle SDK-Emulatorlauf samt Export/Import und Neustart sowie 181
Function-/Leser-/Relaytests bestanden. Die bestehenden Regeln blieben unverändert.

Vorheriger Prüflauf des Redaktionsumbaus, 11. November 2026: Struktur, generierte Verträge,
Syntax von 119 Web-/Firebase-/Werkzeugdateien und die 13 gemeinsamen
Sendeplanfälle bestehen. Der abschließende Aufnahmelauf besteht mit 123
Browserfällen; 19 Fälle werden entsprechend PC-Pflege beziehungsweise
Desktop-/Mobil-Zuordnung planmäßig übersprungen. 49 synthetische Aufnahmen
wurden vollständig ersetzt. Der Touch-Browser prüft ausdrücklich, dass selbst
mit bestätigter Admin-Rolle keine redaktionelle Schreibbedienung erscheint und
ausgelöste Formularereignisse nichts speichern. Normale Songbewertungen bleiben
mobil aktiv. Die neue Auswertungsnavigation ist zwischen 320 und 1440 Pixeln
einschließlich Menü, aktiver Markierung und Rechteverlust geprüft.

Im selben Auftrag bestand der echte SDK-Rundlauf gegen die isolierten
Firebase-Emulatoren einschließlich Profile, Bilder, zwei Sitzungen,
Revisionskonflikt, Offline/Wiederverbindung und Export/Import mit Neustart.
Es wurden keine echten Inhalte geschrieben. Alle 42 Dateien unter
`hosting/public/` blieben gegen den Ausgangsstand bytegleich. Es gab kein Deployment.

Aus dem Repository-Stamm:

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

Nach ausdrücklicher Freigabe wurden `savePageContent`, `getPublicPageContent`,
`submitModeratorChange` und `getPublicTeam` sowie die gezielte Firestore-Regel
bereitgestellt. Zuerst wurden die Schreibdienste, danach Lesedienste und Regel
aktiviert. Es wurde kein Seitendokument initialisiert, kein bestehender Inhalt
ersetzt und kein Demo-Datenbestand übernommen. Hosting und Android bleiben
getrennte Ziele; ein Hosting-Deployment fand nicht statt.

Der aktuelle
Vorschausatz umfasst 30 Bilder einschließlich Pflege und Begrüßung für Desktop
und Handy. Lokale Ergebnisse sind von GitHub-CI und produktiven Deployments
getrennt zu beurteilen.

Am abschließend geprüften lokalen Stand bestanden: 69 Tests der Default-Codebase,
24 Lesetests, 77 Relay-Regressionstests, 107 Regeltests und der Revisions-
Nebenläufigkeitstest. Der vollständige Browserlauf bestand mit 93 Fällen und
drei planmäßigen Überspringungen. Der SDK-Abgleich mit zwei Sitzungen bestätigte
Texte innerhalb von fünf Sekunden, geschützte Entwürfe, Konflikte, formatierte
Profile, Fotoaustausch/-entfernung, Profillöschung und Offline/Wiederverbindung.
Auch Emulator-Export, Import und Neustart bestanden. Die bestehende
Bewertungsintegration bestand mit beiden benötigten Functions-Codebases.

Bereitstellung: Ausgangsstand mit 23 Functions, abschließend 25 aktive Functions mit genau den
vier beauftragten neuen beziehungsweise aktualisierten Endpunkten. Andere
Functions und der Hosting-Release blieben unverändert. Die Regeldatei wurde mit
der bereitgestellten Fassung verglichen. Die Live-Prüfung bestätigte alle sechs
öffentlichen Seitentexte einschließlich der neuen Beschreibung, Teamrevisionen,
Auth/App Check, gesperrte private Dokumente und gesperrte direkte Schreibzugriffe.
Das vorhandene Admin-Konto ist bestätigt und aktiv; Kontozuordnung und Rechte
wurden nicht geändert. Ein persönlicher Login oder eine Speicherung als dieses
Konto war nicht Teil der Live-Prüfung. Das kurzlebige anonyme Prüfkonto wurde
entfernt; es wurden keine echten Inhalte oder Bewertungen als Test geschrieben.
