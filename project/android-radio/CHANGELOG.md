# Änderungen

## Noch nicht veröffentlicht

- Store-Beschreibung, Änderungen, Store-Icon und Store-Bilder kommen beim Build über den gemeinsamen Baustein android-store-inhalte in die APKs; das bisherige eigene Store-Plugin entfällt. Die Watch-APK enthält jetzt ein Store-Bild der Spieleransicht (`docs/screenshots/store/wear/`) und keinen eigenen Changelog mehr; die Änderungen führt die Smartphone-App.
- Alle Tests der npm-Pakete laufen über den gemeinsamen Runner mit `node:test` in Stufenordnern: Regel- und Studiotests als Funktionstests gegen eigene Firebase-Emulatoren, Browserprüfungen der Homepage, Teamprofile und Hörercharts als Abnahme, die Functions-Codebases mit Funktionstests je Codebase. Für Nutzer ändert sich nichts.
- Store- und Übersichtsbilder liegen unter `docs/screenshots/store/`; Aufnahme und Paketierung verwenden den neuen Ort.

- `getScheduleEditorAccess` und `getModeratorEditorAccess` halten im Quellcode keine Mindestinstanz mehr bereit (`minInstances` 0 statt 1) und sparen damit rund 9,50 € im Monat. Der erste Aufruf nach einer Pause enthält einen Kaltstart von einigen Sekunden. Wirksam erst mit der nächsten beauftragten Bereitstellung der Codebase `default`.
- Nicht mehr verwendete Weihnachtsgrafiken aus den Quellen entfernt; die Grafikdokumentation nennt den Bereichsüberblick als Verwender des Kopfbilds.
- Signierte Releases von App und Watch entstehen über den gemeinsamen Baustein android-release aus der lokal unter `.local/signing/` beziehungsweise im Secret `ANDROID_SIGNING_BACKUP_BASE64` gehaltenen Signiersicherung; die Sicherung liegt nicht mehr im Repository. Die geprüften APKs heißen `Radio-MischWerk_<Version>_APP.apk` und `Radio-MischWerk_<Version>_WATCH.apk`.
- Die Module heißen nach dem gemeinsamen Standard `app/`, `wear/` und `core-<name>/`; App und Watch prüfen beim Testlauf zusätzlich den gemeinsamen Grundtest (Start, Musikwunsch beziehungsweise Fernsteuerung ohne Smartphone, Neustart). Die bisherigen Unit-Tests laufen als Funktionstests nach Einheiten aus `testplan.json`. Für Nutzer ändert sich nichts.

## Version 1.1 – 27. November 2026

- Neuer Weihnachtsplayer: eine genietete Metalltafel mit Tannengirlanden und Samtschleifen in den oberen Ecken und Tannenzweigen mit Beeren unten.
- Rundum hängt eine Lichterkette mit goldenem Kabel und bunten Glühbirnen. Während der Wiedergabe leuchten einzelne Birnen nacheinander langsam auf; pausiert bleiben sie aus.
- In der Android-App fällt etwas dichterer Schnee; am Playerboden liegt eine Schneeschicht.
- Die Weihnachtsköpfe behalten ihren großen Schmuck; die unteren Wintermotive schließen bei kurzen Inhalten auf allen Seiten an die Navigation an.
- Die Weihnachtsbewertung verwendet dieselben Kugelgrafiken wie die Webseite.
- Der Play-Knopf sitzt in einem schmalen Tannenkranz mit Kugeln; die gewohnte Android-Anordnung mit Play, Titel und Sleeptimer bleibt erhalten.
- App und Watch tragen Version 1.1 / Build 2.

## Version 1.0 – 21. November 2026

- App und Watch werden für die Auslieferung mit R8 optimiert. Ungenutzter Code und ungenutzte Android-Ressourcen entfallen, sodass beide Downloads deutlich kleiner werden. Version 1.0 und Build 1 bleiben erhalten.
- Die Android-App bringt jetzt ihr scharfes Store-Icon, eine verständliche Beschreibung und aktuelle Änderungen direkt in der APK mit. Beim Einlesen in den Store stehen diese Inhalte damit zusammen mit der App bereit.
- Sechs aktuelle Aufnahmen zeigen Startseite, Team, Wunschbox, Sendeplan, Historie und Chartstürmer. Sie entstehen mit künstlichen Beispieldaten im unsichtbaren Android-Emulator und werden platzsparend als WEBP mitgeliefert.
- Die Wear-OS-Begleitapp enthält ebenfalls den aktuellen Changelog und das gemeinsame Store-Icon. Die Smartphone-Beschreibung und ihre Bilder werden nicht ungefragt durch Watch-Inhalte ersetzt.

## Version 1.0 – 18. November 2026 – AutoDJ-Anzeige

Build 1.

- Homepage und Android zeigen bei bestätigtem AutoDJ automatisch „MischWerk am Pult“, auch ohne aktuellen Studio-Moderationsstatus. Der eigene frische Sendeservernachweis ersetzt weder eine bestätigte Studiomoderation noch die Wunschboxfreigabe.
- HTML, JavaScript und CSS vor erneuter Verwendung mit dem Server abgleichen; Inhaltskennungen am Homepage-Einstieg und Stationsmodul umgehen bisherige Browserkopien nach dem Neuladen.
- Homepage auf ausdrücklichen Auftrag über Firebase Hosting veröffentlicht und auf Desktop sowie Mobilgeräten im Browser geprüft. Die jüngste Nutzerkorrektur fasst den vollständigen Stand in genau einem elternlosen `Starter Commit 1.0` zusammen; `v1.0` und beide signierten App-/Watch-Downloads gehören zu diesem geprüften Commit. Die Signieridentität bleibt erhalten. Keine persönliche Geräteinstallation.

## Version 1.0 – 17. November 2026 – Studio-Sendungsführung und zentrale Wunschqueue

- Firebase führt Sendung, Thema, Wunschbox, Übergabe und die gemeinsame paginierte Wunschqueue. Produktiver Originalimport und Daten-Cutover sind verifiziert abgeschlossen; alle Originalbelege, Aliasse und bestehenden Eigentümerzuordnungen sind erhalten und gesichert.
- Genau drei reguläre Wunschaktionen: Annehmen, Vorbereitung und Gespielt. Historisches `playing` bleibt offen und wird als Vorbereitung angezeigt; verworfene oder gelöschte Wünsche bleiben getrennt von gespielt.
- Kleine revisionsgebundene Queueabfragen vermeiden unveränderte Vollabzüge. Web und Android liefern direkt zentral; der eigene Android-Wunschstatus reagiert auf Änderungs- und Revisionssignale und liest die aktuelle Position kanonisch nach.
- Vorhandene native Tickerfelder werden rückwärtskompatibel ignoriert. Der bisherige signierte Transport, Secrets und zentrale Berechtigungen bleiben erhalten.
- Geschützter lokaler Betreiberadapter mit konkreten Freigaben, Audit, Abbruchsperre, Originalbackup und geprüfter privater Dateiablage. Produktive Originale und Migrationsbelege bleiben außerhalb von Git erhalten.
- Signierte App-/Watch-Pakete bleiben Version 1.0 / Build 1 und ersetzen die bisherigen Starterpakete auf GitHub, in `dist/` und der bekannten persönlichen Releases-Ablage. `v1.0` wird auf ausdrücklichen Folgeauftrag kontrolliert dem geprüften `Starter Commit 1.0` zugeordnet; keine persönliche Installation.
- Reguläre Android-/Web-CI umfasst die aktuellen Studio- und Operatorfälle. Auf ausdrückliche Korrektur wird `main` durch genau einen Rootcommit `Starter Commit 1.0` ersetzt; alte eigene veröffentlichte Branch-/Tagrefs werden kontrolliert bereinigt.
- Den verwundbaren indirekten Globparserzweig der Entwicklungswerkzeuge gezielt durch den vorhandenen begrenzten `node-gyp`-Dateileser ersetzt. Tatsächliche Verbraucher und Angriffsmuster werden geprüft; keine Abschwächung des CI-Audits oder Änderung produktiver Functions-Abhängigkeiten.

## Version 1.0 – 15. November 2026 – Design und Starter

- Web, Android und Wear an die Knuddels-Vorlage Build 445 angepasst: Graphitpaneele, glatte Metallfassung, wandernde Goldreflexe und zwölf RGB-Farbstationen.
- Genau zwei vollständige Goldlinien auf Web und Android, auch bei langen Inhalten, eigenem Wunsch und großer Schrift. Ihre Länge und Lage passen sich freien Materialflächen an; beide Schimmer bleiben im gesamten Animationszyklus sichtbar.
- Flachere Menüs mit Outfit und goldenen Überschriften. Web nutzt weiterhin Breite und Höhe proportional; Smartphone behält kompakten Player und Timer, Wear seine runden sicheren Flächen.
- Player, Seitenüberschrift und Inhaltsflächen an gemeinsamen Außenkanten ausgerichtet; die native Layoutprüfung sichert die bündige Anordnung ab.
- Doppelte Web-Playeraktionen für Sendeplan und Wunschbox entfernt. Der Wunschboxreiter zeigt geschlossen ein Schloss und geöffnet das Notensymbol.
- App und Watch bleiben Version 1.0 / Build 1. Daten-, Audio- und Firebase-Verträge erhalten; keine persönliche Installation.
- Den ausdrücklich benannten neuen GitHub-Standard vollständig übernommen; bestehende Projektausnahmen und Produktverträge erhalten.
- Auf Folgeauftrag den Web-Einstieg fachlich aufgeteilt: statische HTML-Vorlagen, eigene Basisstile und getrennte Komponenten für Navigation, Audio, Lauftext, Sendeplan, Historie, Stationsstatus und Konto. Gestaltung und bestehende Daten-/Ereignisverträge erhalten; die erneut überarbeitete zentrale Standarddatei vollständig samt aktuellem Hash übernommen.
- Webdesign auf ausdrücklichen Auftrag über Firebase Hosting veröffentlicht und live geprüft. Neue signierte App-/Watch-APKs bleiben 1.0 / Build 1; der erneute einzelne Starter mit v1.0 darf diese beiden Downloads aktualisieren. Signiersecrets mit derselben geprüften Sicherung abgeglichen; keine persönliche Geräteinstallation.


## Version 1.0 – 14. November 2026 – Web-Starter

- Berliner Wochenwechsel der Homepage korrigiert; drei Sendeplanwochen werden vorgeladen. Normale Hintergrundabfragen erfolgen frühestens nach 60 Sekunden, eigene Speicherungen aktualisieren sofort.
- Hosting-Version `684f81057fc7f53f` veröffentlicht und alle 48 öffentlichen Dateien bytegleich geprüft. Wochenwechsel mit den veröffentlichten Dateien auf Desktop und Smartphone bestätigt; keine produktiven Testschreibzugriffe.
- Dieser Starter behält Version 1.0 / Build 1 und die vorhandenen signierten App-/Watch-Downloads. Android-Eingaben, Knuddels und gemeinsame Firebase-Schnittstellen bleiben unverändert. Genau ein neuer Commit ohne Eltern und annotiertes Tag v1.0 sind für die GitHub-Übernahme beauftragt.

## Version 1.0 – 13. November 2026 – Hörerkennungen

- Web und Android legen Gastkonten erst bei eigenen Wünschen oder Bewertungen an; öffentliche Abrufe bleiben ohne Anmeldung lesbar und vorhandene Sitzungen über Neustarts erhalten.
- Gleichzeitige Web-Anmeldungen gebündelt, gelöschte Gastsitzungen behandelbar; E-Mail-Konten unverändert.
- Private tägliche Bereinigung nach 30 Tagen ohne Nutzung schützt Profile, Rechte, aktive Wunschbelege und Bewertungsquittungen. Abgelaufene abgeschlossene Wunschzuordnungen werden transaktional entfernt.
- Einzelheiten und getrennte Prüfwege: project/docs/HOERERKENNUNGEN.md.

## Version 1.0 – 13. November 2026 – Zentrale Berechtigungen

- Einzelne unabhängige Freigaben für Sendeplan, Homepage, Teamprofile, Hörercharts, Musikbestand und Live Studio; deutsche Kästchen in der Musikredaktion. Bisherige Rechte bleiben erhalten.
- Vollständige E-Mail-Kontenauswahl, ausschließlich für die feste Kontoinhaberschaft lesbare interne Namen auf allen PCs, atomare Revisionen und Änderungsverlauf. Eigene Befugnisse und Bibliotheksleitung bleiben fest geschützt.
- Gemeinsame serverseitige Rechteprüfung und interne Quittungsauswertung, ohne neue Knuddels-Endpunkte oder Timer. Firebase, Homepage und persönliche Windows-Installationen nach erfolgreicher Prüfung aktualisiert. Diese Folgeänderung ist Teil des erneut beauftragten Starterstands 1.0 / v1.0.

## Version 1.0 – 13. November 2026 – Backend-Bereinigung

- Ungenutzten Encoder-Schreibendpunkt `publishCurrentTrack` einschließlich Cloud-Run-Dienst und alter Aufruferfreigabe auf ausdrücklichen Nutzerauftrag entfernt. Die übrigen 27 Functions bleiben unverändert; Titel-Leseverträge und bestehende Apps bleiben kompatibel.
- Alle sechs Wunschaktionen laut Nutzer live abgenommen; gemeinsame Firebase-Dokumentation in den drei Repositories nachgeführt. Diese anschließende Bereinigung ist noch nicht auf GitHub veröffentlicht.

## Version 1.0 – 1. Dezember 2026 – Starter mit gemeinsamem Firebase und Wunschregie

Build 1. Der ursprüngliche Eintrag trug kein Datum; das Datum ist das der Übernahme ins Repository laut Git.

- Geschützte zentrale DJ-Nick-Zuordnung und sechs bidirektionale Wunschaktionen über den vorhandenen signierten Knuddels-Kanal. Aktuelle Sitzung, Zuordnungsrevision, erwarteter Wunschstand, Auftragsfrist und dauerhafte Quittung werden geprüft. Native Ankunftsreihenfolge bleibt erhalten.
- Gemeinsame Firestore-Regeln und siebentägige TTL für private Wunschauftragsbelege. Die drei alten Desktop-Functions und ungenutztes projektübergreifendes Routing sind gezielt entfernt; Rollen und bestehende Secrets bleiben erhalten.
- Herkunft und Anzeigenamen bleiben zwischen Web, Android, Knuddels und Studio erhalten. Bestätigte native Quittung und aktuelle Wunschprojektion werden gemeinsam geprüft; Rückmeldungen werden nicht vor dem dauerhaften Fachcommit als Erfolg ausgegeben.
- Die gemeinsamen Projekt- und Schnittstellenbeschreibungen dokumentieren den tatsächlichen Datenweg. Annahme und Abschluss wurden zusätzlich mit dem aktuellen Studio live geprüft. Kürzerer Knuddels-Takt und erweitertes Sendeplan-Vorladen bleiben ein separater Auftrag.

## Version 1.0 – 1. Dezember 2026 – Bisheriger lokaler Quellstand

Build 1. Der ursprüngliche Eintrag trug kein Datum; das Datum ist das der Übernahme ins Repository laut Git.

- Wear: vollständiges Vinyl und sichere mittige Titelanzeige; eigene wischbare Seiten für Status, Programm und Wunsch. Große Schrift, Motivgrenzen und Textüberläufe werden auf einer runden Wear-OS-Instanz geprüft.

- Standard 7 lokal umgesetzt: genau eine README, aktuelle Fachanleitungen, vollständiger Entwicklungs-/Release-Weg aus sauberem Checkout und passwortgeschützter Signiersicherung. Direkte Gradle-Releases prüfen die echte Signieridentität; Artefaktbereinigung berücksichtigt den vollständigen Projekt-Prüfsatz. Überholte eigene Prüfstände nach Inhaltsübernahme in den Windows-Papierkorb verschoben.

- Release-Vorbereitung für App und Wear vervollständigt: Originalschlüsselpfad korrigiert, richtige Firebase-Konfiguration vor Android-Releases verpflichtend geprüft und über Actions-Secret bereitgestellt; Mindest-SDK-Prüfung an aktuelle Build Tools angepasst. Signierte APKs und Updatepfade lokal geprüft; neuer GitHub-Release bleibt offen.

- Kompakter nativer Vinylplayer mit Titel-/Interpretlauftext, Timer und größerem Informationsdialog für Titel, Interpret, Sendung und Moderation.
- Sichtbaren Lautstärkeregler entfernt; internen App-Startpegel auf 100 Prozent gesetzt. Gerätelautstärke und Timer-Ausblendung erhalten.
- Gemeinsame hellere Bühne für Homepage, Android-Startszene und Startseite; natürliche Texthöhe und ausgeglichener Freiraum in Android, bündige Text-/Bildspalten am PC.
- Gemeinsame Originalressourcen unter `assets/` geordnet; technische Kopien und Lizenzen nachvollziehbar zugeordnet. Nicht mehr verwendete native Bausteine und Ressourcenkopien in den Papierkorb verschoben.
- Wear-Steuerung bei getrennter oder unbekannter Handyverbindung gesperrt, Wiederverbindung und kleine Ansichten gesondert geprüft.
- Android-CI-Artefakte auf einen Tag begrenzt und eine automatische, getestete Bereinigung mit Schutz laufender Übergaben ergänzt. GitHub-Ausführung bleibt separat offen.
- Die neue Bühne und ihre Homepage-Anordnung wurden auf ausdrücklichen Auftrag über Hosting veröffentlicht. Dieser Quellstand ist noch kein neuer APK-Release.

## Version 1.0 – 5. November 2026 – Starter-Vorabversion

Build 1.

- Nativer Handyplayer mit Media3, Mediensteuerung, Senderstatus, Titelanzeige und begrenzter Titelhistorie.
- Wear-OS-Begleitapp zur Fernsteuerung und Zustandsanzeige des Handyplayers.
- Vorhandenes MischWerk-Logo, native Launcher-/Splash-Ressourcen, lokale Outfit-/Fraunces-Schriften und Player-Halo.
- Bereits beauftragte Android-Vorbereitung für Firebase Callable Functions, Auth und App Check übernommen; produktive Wunschbox-Einrichtung weiterhin offen.
- Vollständige Endnutzer-README, separate Bedienung, Build-/Release-Anleitung und ausgelagerte technische Referenz.
- Signierte App-/Watch-Auslieferung mit vorhandenem Solvex-Schlüssel, Prüfsummennachweis und Ablage unter `Released/Android/Radio MischWerk/App` beziehungsweise `Watch`.
- Lint-Verträge für Netzwerkberechtigung, Media3 und PNG-Artwork korrigiert; Compose-Rückmeldungen beziehen Texte über Ressourcen.
- Watch-Manifest entsprechend der Handyabhängigkeit als nicht eigenständig gekennzeichnet.
- Veralteten Wear-Listenerfilter durch einen gezielten Nachrichtenfilter für `/player/toggle` ersetzt.
- Vorhandene Emulator-Testanwendung an die bereits vorbereitete Wunschbox-Verdrahtung angepasst und veraltete Platzhaltererwartung im Navigationstest ersetzt.

Echter Wunschversand, Firebase-Cloud-Functions und die Knuddels-Brücke sind in
dieser Vorabversion nicht produktiv eingerichtet. Eine eigene Projektlizenz ist offen.
