# Änderungen

## Version 1.4 – 4. Dezember 2026

- Neuer Installationsordner `C:\Program Files\Solvex\MischWerk Musikredaktion` (bisher `C:\Program Files\Solvex\Musikredaktion`), benannt nach dem Produktnamen. Das Update über den unveränderten UpgradeCode entfernt die bisherige Installation samt altem Ordner; Autostart und Startmenüverknüpfung zeigen danach auf den neuen Ort, Daten und Anmeldung bleiben erhalten.
- Alle Lizenz- und Hinweistexte liegen gesammelt unter `licenses/` und werden von dort in das Paket übernommen; installierte Pfade unter `Lizenzen/` und `Ramp/Lizenzen/` bleiben gleich. Neu mitgeliefert wird der Lizenztext der Windows-Desktop-Laufzeit (`Lizenzen/WINDOWSDESKTOP-RUNTIME-LICENSE.txt`, .NET 10.0.14); die .NET-Drittanbieterhinweise entsprechen wieder unverändert dem Laufzeitpaket. Die Publish-Prüfung vergleicht jede Lizenzkopie byte-genau mit `licenses/`.

## Version 1.3 – 4. Dezember 2026

- Solvex-Identität: Hersteller in Programm und Installer ist Solvex, die Kennung `de.solvex.musikredaktion` benennt Datenordner (`%LOCALAPPDATA%\de.solvex.musikredaktion`), Einstellungsschlüssel (`HKCU\Software\de.solvex.musikredaktion`), Autostart-Wert und Prozesssperre.
- Der Installer ist eine MSI (`MischWerk-Musikredaktion-1.3.msi`, WiX) statt der Setup-EXE: Installation für alle Benutzer unter `C:\Program Files\Solvex\Musikredaktion` mit Administratorrechten (bisher benutzerbezogen unter `%LOCALAPPDATA%\Programs\MischWerk Musikredaktion`) und Startmenüverknüpfung; eine Desktopverknüpfung bietet sie nicht mehr an. Die MSI entfernt das bisherige Inno-Setup still über seinen Uninstall-Eintrag; ein aktiver Autostart zeigt danach auf den neuen Ort. Daten, Sitzung und Einstellungen bleiben erhalten. Die Lesesperre `Ramp.lock` der Ramp-Analyse liefert die MSI mit, weil gewöhnliche Benutzer im Programmordner keine Dateien anlegen dürfen.
- Beim ersten Start werden Datenordner `%LOCALAPPDATA%\MischWerk\Musikredaktion`, Registry-Schlüssel `HKCU\Software\MischWerk\Musikredaktion` und der Autostart-Wert „MischWerk Musikredaktion“ übernommen und danach entfernt; ein bereits belegter neuer Datenordner bleibt maßgeblich. Eine noch laufende ältere Version wird erkannt und nach vorn geholt. Die Deinstallation entfernt beide Autostart-Werte.

## Version 1.2 – 2. Dezember 2026 – Weniger Firebase-Abfragen beim Musikabgleich

- Version 1.2: Der gemeinsame Musikkatalog liegt dauerhaft in einer lokalen SQLite-Datenbank. Nach Programmstart, Offlinezeit oder Verbindungsunterbrechung werden nur die seit dem gespeicherten Stand geänderten Titel über das vorhandene Feld `updatedAt` nachgeholt; eine Zählabfrage erkennt fehlende oder hart gelöschte Einträge und führt dann zum vollständigen Abgleich. Der Änderungsstream beobachtet nur Dokumente ab diesem Stand. Täglich sowie bei „Synchronisieren“ wird vollständig abgeglichen; ein offline verpasster täglicher Abgleich wird beim nächsten Lauf nach dem Start nachgeholt.
- Anzeige, Suche und Abgleich halten keine MP3-Tag-Hüllen mehr im Arbeitsspeicher; sie werden nur für tatsächlich übernommene oder veröffentlichte Titel aus dem lokalen Katalog geladen (synthetisch mit 3.500 Titeln gemessen: 4,6 statt 42,1 MB).
- Neue Abhängigkeiten: Microsoft.Data.Sqlite 10.0.15 (MIT) und SQLitePCLRaw 2.1.13 (Apache-2.0) mit nativer `e_sqlite3.dll`; Lizenzhinweise und Paketprüfung sind ergänzt.
- Automatische Abgleiche fragen den gemeinsamen Katalog nicht mehr bei jedem Lauf zwei- bis dreimal vollständig ab. Solange der Änderungsstream ununterbrochen verbunden ist, werden nur gemeldete Titel gezielt nachgelesen; sonst holt eine Änderungsabfrage die Lücke nach.
- Die zweite vollständige Abfrage vor dem Empfang und die dritte der Bibliotheksleitung für das Aufräumen entfallen auch ohne Änderungsstream; an ihre Stelle treten gemeldete Einzelnachlesungen beziehungsweise die Änderungsabfrage.
- Entfernte Titel werden je Löschvermerk nur einmal im Storage aufgelistet und bereinigt. Unterbrochenes Aufräumen setzt der nächste Lauf fort; „Synchronisieren“ räumt alle Vermerke erneut auf.
- Automatische Neuversuche enden nicht mehr in einer endlosen Schleife alle zwei Minuten: nach sechs kurzen Abständen folgt nur noch ein Versuch alle 30 Minuten. Netz- und Streamwiederherstellung, Rückkehr aus dem Ruhezustand und ein ausdrücklicher Abgleich beginnen wieder schnell. Dauerhafte Fehler wie unbrauchbare Katalogeinträge oder ein verweigerter Zugriff bleiben unter „Offene Abgleiche“ sichtbar, starten aber keinen zeitgesteuerten Neuversuch.
- Jeder Abgleich schreibt seine Zählerstände (vollständige Abfragen, gelistete Dokumente, gezielte Nachlesungen, Storage-Auflistungen) in das begrenzte lokale Messprotokoll `abgleich-messwerte.log`, ohne Titel, Konten oder Pfade.

## Version 1.2 – 2. Dezember 2026 – Eine Bedienungsanleitung

- Anmeldung, Programmstart und Aufbereitung stehen gemeinsam in `docs/BEDIENUNG.md`; `PROGRAMMSTART.md` und `AUFBEREITUNG-BEDIENUNG.md` entfallen. Die Prüfbefehle daraus stehen in `ENTWICKLUNG.md` unter „Prüfen“.
- `RAMP-ANALYSE.md` beschreibt nur noch das aktuelle Analyseverfahren; Erprobungsberichte sind entfernt, `TESTDATEN.md` nennt die Herkunft der Ramp-Referenz neutral.
- Die Build- und Aufnahmewerkzeuge (`Prepare-FirebaseClient.ps1`, `Prepare-RampRuntime.ps1`/`.py`, Screenshot-Aufnahme) löschen eigene Zwischenstände direkt statt über den Windows-Papierkorb. Das Verschieben aussortierter oder entfernter Musikdateien in den Papierkorb durch das Programm bleibt unverändert.

## Version 1.2 – 30. November 2026 – Genres in ID3v2.4-Dateien speichern und Tanzgenres strenger prüfen

- Ein Tanzgenre wie House oder Trance wird nur noch angeglichen, wenn es zum bisherigen Genre, zum Interpreten oder laut Wikidata zum Stück selbst passt. Clubmixe einer Single machen aus einem Pop- oder Rocktitel keinen House-Titel mehr. Frühere fragliche Ergebnisse werden einmalig neu geprüft; Korrekturen erscheinen unter „Vorschläge“ und werden nie automatisch geschrieben.
- Genres aus der alten ID3-Nummernliste, etwa House, Pop oder Punk, lassen sich auch in MP3-Dateien mit ID3v2.4 speichern. Sie stehen nun als Klartext statt als Nummer in der Datei; vorhandene Nummern werden als Name gelesen. Zuvor endete das mit „Die Angaben konnten nicht vollständig gespeichert werden“.
- Die Umleitung vom früheren Firebase-Projekt und alle Verweise darauf sind entfernt.
- Diese Meldung nennt jetzt den konkreten Grund. Scheitert eine Angleichung oder sichere Korrektur beim Schreiben der Tags, bleibt auch der Dateiname unverändert.

## Version 1.1 – 30. November 2026 – Einheitliche Titel, Interpreten und Genres

- Neu: „Genres und Schreibweisen angleichen“ in der Bibliotheksprüfung. Die Suche läuft von selbst im Hintergrund, liest zunächst nur und sammelt Vorschläge aus MusicBrainz, Wikidata und dem mitgelieferten Discogs-Auszug (CC0); Titel, Interpret und Genre stehen alt und neu nebeneinander, lassen sich anpassen, als CSV speichern und ausgewählt übernehmen. Nach der ersten Übernahme werden sichere Änderungen automatisch übernommen, Unsicheres bleibt zur Prüfung; bestätigte Titel bleiben bestätigt. Die Tonspur bleibt unverändert.
- Jeder Titel trägt genau ein Genre: das am besten belegte genaue. Genres haben eine einheitliche Schreibweise und bleiben offen; jedes gehört zu höchstens einer Hauptgruppe für Playlists. Ein korrigierter Schreibfehler braucht zwei Quellen.
- Fassungszusätze, Apostroph, Bindestrich und „feat.“ werden einheitlich geschrieben; der Interpret folgt bei reinen Schreibvarianten dem Hauptnamen.
- Reine Ausgabe- und Sprachangaben wie „(Radio Edit)“, „(Single Version)“ oder „(German New Version)“ entfallen aus Titel und Dateiname. Remixe, Live-Fassungen und echte Titelteile bleiben. Online-Treffer ergänzen keine Klammerzusätze mehr; die Zuordnung zur Aufnahme nutzt weiterhin den ursprünglichen Titel.
- FFmpeg des Download-Moduls nutzt den dauerhaft aufbewahrten Monatsstand vom 31. Oktober 2026; der bisherige Zwischenstand wurde vom Anbieter gelöscht.
- WPF-Zwischenprojekte verwenden die Ausgabeordner ihres Hauptprojekts und hinterlassen keine Ordner mit Zufallsnamen mehr.

## Version 1.1 – 29. November 2026 – Begrenzte Fehlerprotokolle

- Die Bibliotheksprüfung schreibt ein gemeinsames Fehlerprotokoll je Lauf statt einer Datei je Titel. Ein Protokoll behält die letzten 200 Einzelmeldungen und zählt alle; aufbewahrt werden die neuesten 50 Läufe. Ältere eigene Protokolle werden im Hintergrund entfernt, fremde Dateien bleiben unberührt.

## Version 1.1 – 28. November 2026 – Bereichsstandard und Architektur

- Der Musikabgleich ist in Datenzugriff (FirebaseMusicCloudClient), Sync-Engine (SharedMusicSyncEngine), lokale Zustandsablage (SharedMusicLocalState) und Dateisperre (MusicFileLock) getrennt; die Ablaufsteuerung liegt oberflächenfrei im MusicSyncCoordinator. Verhalten, Datenformate und Firestore-Verträge bleiben unverändert.
- Die Audiosuche läuft ausschließlich über den zentralen authentifizierten AcoustID-Zugang; ein eigener Client-Schlüssel wird nicht mehr eingebettet oder gelesen. Ein früher gespeicherter verschlüsselter Schlüssel bleibt unverändert erhalten.
- Die ungenutzte automatische Desktop-Übernahme und die Rechtekatalog-Auskunft der Verwaltung sind entfernt. MusicBrainz erhält eine neutrale Produktkennung ohne Konto- oder Kontaktangaben.
- Ramp-Kennungen folgen dem gemeinsamen Muster von Backend und Studio; die Unsicherheit ist höchstens so lang wie die Titeldauer.
- Prüfprogramm und Skripte arbeiten unabhängig vom Aufrufverzeichnis; Diagnosen mit persönlicher Anmeldung liegen im getrennten Betreiberwerkzeug. Copy-ReleaseToReleases.ps1 ersetzt Copy-ReleaseToDesktop.ps1.
## Version 1.0 – 19. November 2026 – Gemeinsamen Abgleich nach Tagkorrektur erhalten

- Die veröffentlichte gemeinsame Kennung `mp3-audiobounds-sha256-v1` behält ihre bisherigen Bytegrenzen unabhängig vom verbesserten lokalen Audioprüfvergleich. Mehrere ID3-Blöcke erzeugen keine vom Musikdienst abgelehnte Taghülle mehr. Der Client bleibt zum unveränderten Server und zu bestehenden gemeinsamen Aufnahmen kompatibel.
- Die Taghülle, der Audiohash und der Taghash der acht gemeldeten Dateien wurden ausschließlich lesend gegen den unveränderten Servercode geprüft. Synthetische Prüfungen decken doppelte Tags, Endtags, bytegleichen Empfang und dauerhafte gegenüber vorübergehenden Serverfehlern ab.
- HTTP 400 nennt den bekannten Tagfehler beziehungsweise abgelehnte Musikdaten ausdrücklich und wird nicht endlos automatisch wiederholt. Lokale Bearbeitungen bleiben erhalten; vorübergehende Serverfehler bleiben wiederholbar.

## Version 1.0 – 19. November 2026 – Tatsächliche Defekte aussortieren und Pfade erhalten

- Mehrere führende ID3-Blöcke zählen beim Tagvergleich vollständig als Metadaten. Änderungen daran lösen keinen falschen Audiospurfehler aus; echte Audioänderungen bleiben gesperrt.
- Auffälliges Audio wird beim Bereinigen unabhängig mit FFmpeg geprüft. Nur bestätigte Audiofehler führen automatisch in den Windows-Papierkorb. Erfolgreich aussortierte Dateien bleiben nicht als Wiederholungsfehler offen; Dateisperren und reine Metadatenfehler erhalten die Datei.
- Laufstand und Dateizuordnungen verwenden relative Musikpfade. Eigene Umbenennungen werden dauerhaft zugeordnet; externe Umbenennungen brauchen Datei-ID und Hash oder einen eindeutigen Hash-Treffer. Ordnerwechsel, Umlaut-Umbenennung, Abbruch und der echte Papierkorb sind mit synthetischen Dateien geprüft.

## Version 1.0 – 19. November 2026 – Mehrere Titel nach Prüfgrund bestätigen

- Checkboxen und „Alle auswählen“ markieren Titel für eine gemeinsame Bestätigung, einschließlich nicht sichtbarer Scrollzeilen. Der Bestätigungsknopf nennt die Anzahl. Ein Gruppenwechsel hebt die alte Auswahl auf; ohne Häkchen bleibt die Einzelbestätigung erhalten.
- Die Auswahl nach Prüfgrund trennt vollständige Angaben mit offener Namens-/Fassungsprüfung von fehlendem Genre/Jahr, fehlenden Namen und Verarbeitungsfehlern. Fehlende Angaben sind rot markiert; leere Namen zeigen „Fehlt“. Die Bestätigung speichert die angezeigten Angaben ohne erneute Recherche oder Gain. Einzelne Fehler und Abbruch erhalten erfolgreiche Bestätigungen und lassen übrige Titel offen.
- Dauerhafte Bestätigungen werden einzeln ins Journal geschrieben; der vollständige Index wird für die Sammelaktion gebündelt gespeichert. Synthetische Prüfungen decken 469 Titel, Filter, Auswahl außerhalb sichtbarer Zeilen, Daten- und Audioschutz sowie Teilfehler und Abbruch ab.

## Version 1.0 – 19. November 2026 – Manuelle Tags beim Bereinigen erhalten

- Offene Tabelleneditoren werden vor Bereinigung, Bestätigung und Wiederholung übernommen. Manuelle Titel, Interpreten, Genres und Jahre bleiben bei Recherche und erneutem Einlesen erhalten; bewusst geleertes Genre oder Jahr werden nicht erneut online gesetzt. Die Herkunft bleibt im hashgebundenen Bearbeitungsstand gespeichert.
- Genrebezeichnungen mit Bindestrichen wie „Pop-Rock“ bleiben unverändert. HTML-Zeichenreferenzen und äußerer Leerraum werden bereinigt, vorhandene echte Mehrfachwerte bleiben erhalten.
- ID3v2.4-Endtags werden beim strengen Audioprüfvergleich als Metadaten erkannt. Der nachgestellte Tag löst nach einer Tagkorrektur keinen falschen Audiospurfehler mehr aus; tatsächliche Audioänderungen bleiben gesperrt.
- Der Status nennt fehlendes Genre und Jahr zusätzlich zu einer offenen Namensprüfung. „Namen und Fassung prüfen“ ersetzt den ungenauen Sammelhinweis bei sonst vollständigen Angaben.

## Version 1.0 – 19. November 2026 – Fertige Aufbereitung automatisch bestätigen

- Vollständig fertige Titel erhalten ihre dauerhafte Bestätigung automatisch. Bereits fertige, unveränderte Dateien mit gespeichertem Bearbeitungsstand werden beim Einlesen übernommen und aus den offenen Aufbereitungs- und Bibliothekslisten entfernt. Recherche, MP3 und Gain bleiben dabei unverändert; die Bestätigung nutzt den bestehenden gemeinsamen Metadatenvertrag.
- Nach einer Korrektur und erneutem erfolgreichen Bereinigen lautet der Status wieder „Fertig“ und die Angaben sind automatisch bestätigt. Offene Angaben, unklare Zuordnungen und Fehler bleiben zur Prüfung stehen. Gezieltes erneutes Hinzufügen und manuelle Bestätigung bleiben möglich. Synthetische Prüfungen decken 2.001 fertige Titel, erneute Korrektur, Neustart, gemeinsamen Bearbeitungsstand und Speicherfehler ab.

## Version 1.0 – 18. November 2026 – Gezielter Abgleich und sichere Übertragungssteuerung

- „Auswahl herunterladen“ prüft unveränderte Nachbartitel nicht erneut vollständig. „Synchronisieren“ bleibt die ausdrückliche Inhaltsprüfung des gesamten Bestands einschließlich Wiederherstellung fehlender Cloud-Titel.
- Reine Umbenennungen, Unterordnerwechsel und Änderungen nur an der Groß-/Kleinschreibung erreichen vorhandene Empfänger ohne Audioübertragung. Titelkennung, Tags, Prüfbestätigung und Ramp bleiben erhalten. Belegte Ziele erhalten einen sicheren Ausweichnamen; Dateisperren werden als konkrete Fehler angezeigt und können gezielt wiederholt werden.
- „Offene Abgleiche“ zeigt sämtliche betroffenen Titel mit vollständiger Ursache und relativer Datei. Die Übersicht bleibt konto- und ordnerbezogen nach Neustarts erhalten. „Auswahl wiederholen“ und „Alle wiederholen“ bearbeiten nur die gewählten offenen Vorgänge. Ungewählte fehlende Titel bleiben als offen erkennbar.
- „Pause“, „Fortsetzen“ und „Abbrechen“ steuern den gemeinsamen Cloudabgleich. Bereits laufende Titel werden vollständig bestätigt, bevor der Lauf endet. Pause erhält offene Übertragungswünsche auch nach einem Neustart; Abbrechen verwirft diese Wünsche und hält den automatischen Abgleich an. Musikdateien, Ordnereinstellungen und Anmeldung bleiben erhalten.

## Version 1.0 – 18. November 2026 – Lokal entfernte Cloud-Titel wiederherstellen

- „Synchronisieren“ stellt bewusst alle nur lokal entfernten Cloud-Titel wieder her. Automatische Hintergrundläufe und Neustarts respektieren lokale Entfernungen weiterhin; gemeinsame Löschvermerke bleiben verbindlich.
- „Alle auswählen“ markiert sämtliche angezeigten Cloud-Titel einschließlich nicht eingeblendeter Zeilen. Die Suche begrenzt die Gesamtauswahl auf ihre Treffer. „Auswahl herunterladen“ verarbeitet einzelne Titel oder die Gesamtauswahl und erzeugt keine doppelten aktuellen Dateien.
- Wiederherstellungen übernehmen die aktuellen Cloud-Tags und Prüfbestätigungen. Aufgeschobene Downloadwünsche bleiben während laufender Bearbeitung und bei technischen Neuversuchen erhalten. Synthetische Dienst- und WPF-Prüfungen decken Einzel- und Gesamtauswahl, Filter, Neustart, aktuelle Tags, beschädigte Downloads und unveränderte gemeinsame Löschrechte ab.
- Tags und neue oder korrigierte Ramp-Marken werden mit dem passenden Musikdatenrecht auch automatisch in bereits vorhandene Titel der anderen Musikredaktionen übernommen. Eine zusätzliche WPF-Prüfung löst nur das Cloud-Änderungssignal aus und belegt die tatsächliche Dateiübernahme ohne Klick, Auswahl, Audioübertragung oder Dublette. „Alle auswählen“ verwendet lesbare helle Schrift; der Kontrast wird geprüft.

## Version 1.0 – 18. November 2026 – Berechtigte Korrekturen gemeinsam übernehmen

- Tatsächlich lokale Änderungen werden mit dem jeweils gesetzten Veröffentlichungs-, Metadaten- oder Audiorecht gemeinsam übernommen. Ohne das zugehörige Recht bleiben sie lokal. Veraltete lokale Ausgangszähler blockieren keine berechtigten Korrekturen; der Server prüft weiterhin die aktuellen Rechte und die Version während jedes Schreibvorgangs.
- Ramp-Korrekturen gleichen ihren Inhalt unabhängig von lokalen und gemeinsamen Revisionsnummern ab. Nach Bestätigung erhält auch die eigene MP3 die gemeinsame Revision; vorhandene andere Bestände übernehmen die Marke ohne Audioübertragung. Manuelle Marken bleiben vor automatischer Neuanalyse geschützt.
- Dauerhafte Fachkonflikte starten keine technischen Wiederholungstimer. Eine offene Warnung wird als unvollständiger Abgleich angezeigt. Tests bilden den gemeldeten Ramp-Altstand, fehlende und nachträglich gesetzte Rechte, Empfängerübernahme und ruhige Wiederläufe nach.

## Version 1.0 – 18. November 2026 – Arbeitskopien der Aufbereitung

- Arbeitskopien tragen die Endung `.mischwerk-tmp` und werden auch während der Verarbeitung nicht als MP3-Titel gezählt. Sie bleiben für den atomaren Dateiaustausch auf demselben Datenträger wie das Original.
- Übernahme und Bereinigung warten begrenzt auf kurzzeitige Dateisperren. Auch bei Abbruch werden die eigenen Zwischenstände bereinigt; ein Fehler beim Entfernen der ersten Kopie verhindert nicht die Bereinigung der zweiten. Dauerhafte Dateifehler bleiben sichtbar.
- Synthetische Prüfungen decken die zuvor liegen bleibende gesperrte Arbeitskopie, Abbruch, unabhängige Bereinigung sowie erneutes Einlesen einer inzwischen geänderten Quelle einschließlich Gain ab. Originale, Audiospur und bestehende Bearbeitungsstände bleiben geschützt.

## Version 1.0 – 18. November 2026 – Parallele gemeinsame Musikübertragung

- Alte provisorische Cachealiase verdrängen keine bestätigte Titelkennung. Bereits bekannte Fassungen mit identischer Audiospur behalten ihre eigenen Zuordnungen; unveränderte Empfänger können eine ersetzte Kennung ohne zusätzliche Datei übernehmen. Private Änderungen und abweichende Audiospuren bleiben geschützt.

- Bis zu drei unabhängige Cloud-Uploads beziehungsweise Cloud-Downloads gleichzeitig. Gleiche Titelzuordnungen, Dateihashes, Kennungen oder Empfangsziele werden nacheinander verarbeitet. Lokale Dateien, Prüfstände und Manifest werden weiterhin unter der gemeinsamen Dateisperre übernommen.
- Neue Titel werden direkt unter ihrer deterministischen Objektadresse hochgeladen. Der absichtlich fehlschlagende erste Katalogversuch entfällt; bestätigte Dokumentstände werden einmal gelesen und innerhalb desselben Vorgangs wiederverwendet. Die Arbeitsfreigabe wird einmal je Lauf gelesen, jeder Schreibzugriff weiterhin mit aktuellen Serverrechten und Versionsbedingungen geprüft.
- Offene Veröffentlichungen speichern ihre künftige Kennung vor dem ersten Netzwerkaufruf. Abbruch, Neustart oder eine Bearbeitung während der Serverbestätigung erzeugen keinen neuen Titel. Uploads verwenden geprüfte Zwischenkopien, Downloads werden vor dem geschützten Dateiaustausch auf Größe und SHA-256 geprüft.

## Version 1.0 – 18. November 2026 – Dubletten nach dem Hinzufügen und Bereinigen

- Neue MP3-Kopien werden beim Abgleich erneut mit vorhandenen zugeordneten Fassungen verglichen, auch wenn Tags oder Gain zuvor die vollständige Dateiprüfsumme verändert haben. Nur gleiche Titelzuordnung und identische MPEG-Nutzdaten nach Ausklammern der Gainbits erlauben das automatische Aussortieren.
- Eindeutige zusätzliche Dateien landen im Windows-Papierkorb. Der vorhandene bestätigte Titel behält Kennung, Datei und Prüfstand. Wurde die neue Kopie vor der Bereinigung bereits veröffentlicht, entfernt die Bibliotheksleitung ihre zusätzliche gemeinsame Kennung über den bestehenden Versionsvertrag; die alte Audiofassung wird aufgeräumt und der Löschvermerk verhindert ihre erneute Veröffentlichung.
- Bestehende ältere Fassungen werden nicht pauschal bereinigt. Abweichende Schnitte, zusätzliche manuelle Angaben, eigene Ramp-Korrekturen, mehrere mögliche Gegenfassungen und zwischenzeitliche Änderungen bleiben geschützt. Fälle zur Prüfung erzeugen keinen technischen Wiederholungsplan. Gemeinsame Löschbefugnisse werden nicht erweitert.

## Version 1.0 – 17. November 2026 – Gezielte lokale Synchronisierung

- Automatische Abgleiche und Neustarts wählen neue, tatsächlich geänderte und noch übertragbare offene Dateien anhand des gespeicherten Dateistands aus. Fehlerwiederholungen schalten nicht mehr auf eine erneute vollständige Inhaltsprüfung um. „Synchronisieren“ bleibt die ausdrückliche Vollprüfung.
- Temporäre `.Aufbereitung-`-Dateien gehören weder in den Musikabgleich noch in die Bibliotheksprüfung. Auch gespeicherte alte Prüflisteneinträge werden ausgefiltert, ohne ihre Dateien zu löschen oder gemeinsame Entfernungen auszulösen.
- Bekannte Antworten des Musikdienstes unterscheiden fehlende Lesbarkeit, abweichende Uploadangaben und konkurrierende Tag-/Ramp-Fassungen. Die lokale Fehlermeldung nennt die betroffene Datei; fremde Serverrohtexte bleiben verborgen.
- Nach einem kontrolliert geleerten gemeinsamen Katalog veröffentlicht die Hauptbibliothek bekannte Originale erneut unter ihren bisherigen Manifestkennungen. Bestätigte Tags, Gainstand und Ramp bleiben erhalten; große Cover benötigen keine erneute Aufbereitung.
- Der zuständige Firebase-Chat hat die eng begrenzte Objekt-Lesefreigabe des Musikdienstes korrigiert. Der echte gemeinsame Katalog nimmt neue Titel wieder an. Benutzerrechte und andere Storage-Bereiche bleiben davon getrennt.

## Version 1.0 – 16. November 2026 – Eindeutige Ergebnisse der Bibliotheksprüfung

- Der neuere gemeinsame Cloudstand aktualisiert auch bereits bestätigte Altbestände mit allen drei Musikfreigaben. Unveränderte frühere Kopien werden nicht als neue private Änderung behandelt und schreiben keine alten Angaben zurück. Nachweislich unveränderte Kopien mit einem früher fälschlichen Privatvermerk werden wieder aktualisiert.
- Frühere Originaldownloads ohne lokales Manifest werden über ihre vollständige Prüfsumme zugeordnet und übernehmen aktuelle gemeinsame Angaben ohne Dublette oder erneute Audioübertragung. Neue ausdrückliche Prüfbestätigungen bleiben weiterhin teilbar; echte parallele Bearbeitungen werden nicht still überschrieben.
- Bibliotheksprüfung als eigener Hauptbereich zwischen Herunterladen und Aufbereitung integriert; kein separates Fenster und kein doppelter Einstieg in der Aufbereitung. Nur bei offenen Titeln erscheint „x offen“ in der Navigation; ohne offene Titel bleibt der Reitername mittig ausgerichtet. Kompakte und hohe DPI-Ansichten werden mitgeprüft.
- Die Prüfung ergänzt neue Titel zum gespeicherten Bestand und übernimmt bereits bestätigte lokale sowie gemeinsame Dateistände ohne erneute Recherche. Standardmäßig erscheinen nur offene Titel; die offene Anzahl sinkt bei jeder Bestätigung. Neue Dateien und spätere Bestätigungen werden über tatsächliche Änderungen aufgenommen.
- Automatische und manuelle Ramp-Marken erhalten die hashgebundene Metadatenbestätigung einschließlich Gainstand und manueller Jahresbelege. Der Prüfstand wird vor dem Dateiaustausch gesichert und mit dem gemeinsamen Metadatenpaket übertragen. Der Bibliotheksbutton zeigt die verbleibenden offenen Titel und zählt bei vollständiger Bestätigung herunter.
- Titellisten in Bestand, Aufbereitung, Ramp, Download und Schnitt sind scrollbar statt seitenweise. Zeilen werden virtualisiert und bei Hintergrundänderungen einzeln aktualisiert; Auswahl und Scrollposition bleiben erhalten. Die Bibliotheksprüfung verwendet die dunkle Titelleiste und eine sichtbar beschriftete Suche.
- Vollständig bestätigte Titel gelten auch bei fehlgeschlagenen Zusatzabfragen als geprüft und werden nicht erneut recherchiert. Bereits gespeicherte vollständige Ergebnisse werden beim Fortsetzen richtig eingeordnet.
- Teilerfolge zeigen kurz den konkreten offenen Prüfpunkt. Neue freie Genres und bestätigte Jahre bleiben als erfolgreiche Ergebnisse erkennbar; vorhandene Angaben werden nicht ohne Beleg als neu bestätigt ausgegeben.
- Ein vorübergehend blockierter Windows-Dateiaustausch wird auch bei Fehler 1175 begrenzt wiederholt. Jede Wiederholung schützt erneut die gelesene Dateiidentität; anhaltende Sperren bleiben als Dateizugriff erkennbar.
- „In Aufbereitung öffnen“ nimmt auch bestätigte Titel ausdrücklich auf, wählt sie aus und scrollt sie ins Sichtfeld. Ein belegter Arbeitsbereich wird nicht mehr still übersprungen.

## Version 1.0 – 16. November 2026 – Erneute Bibliotheksprüfung und freie Genres

- Freie Genrebezeichnungen und mehrere gespeicherte Werte bleiben in Anzeige, Aufbereitung, Download und gemeinsamem Tagabgleich erhalten. Keine Begrenzung auf die frühere Vorschlagsliste und keine automatische Umdeutung. Unbekanntes Genre oder Jahr dürfen bei sicheren Namen offen bleiben.
- Aufbereitung erhält Cover, Album, Kommentare und andere nicht bearbeitete Tags. Reine Metadatenkorrekturen erhalten die Audiospur. Apple/iTunes, Deezer und Google einschließlich automatischer Ausweichwege sind aus der Recherche entfernt; Hauptweg ist Chromaprint → AcoustID → passende MusicBrainz-Aufnahme.
- „Bibliothek neu prüfen“ untersucht ausdrücklich auch frühere Bestätigungen erneut, mit gespeichertem Fortschritt, Pause und Wiederaufnahme. Einzelne sichere Korrekturen verwenden keinen Gain. Geänderte Quelldateien und Speicherfehler verhindern falsche Erfolgsquittungen.
- Ramp-Vorhören verwendet eine private temporäre Kopie, damit laufende Wiedergabe die Quelldatei nicht für den Abgleich sperrt. Manuelle Marken sind an die tatsächlich ausgewählte Audiospur gebunden. Fachlauf, Oberflächen, private Modellruntime und tatsächlicher Paketstart sind lokal geprüft. Der Installerbau verwendet für lange Checkout-Pfade einen kurzlebigen verifizierten Paketpfad.

## Version 1.0 – 16. November 2026 – Gemeinsame Klangsuche

- Die angemeldete Redaktion nutzt den zentralen AcoustID-Zugang ohne persönliche Schlüsselpflege. Ein aktives Arbeitskonto genügt; die drei Freigaben für gemeinsame Musikänderungen sind davon unabhängig.
- Der PC berechnet den Chromaprint-Fingerabdruck. Nur Fingerabdruck und notwendige Dauer gehen an den authentifizierten Suchdienst; der Anwendungsschlüssel bleibt serverseitig geschützt. Es werden weder Audiodateien hochgeladen noch Fingerabdrücke öffentlich eingereicht.
- Anfragekennung, Dauer und Fingerabdruckhash binden die Antwort an die Anfrage. Dateihashprüfungen schützen gegen eine zwischenzeitlich bearbeitete Quelldatei. Antwortgröße, Zeitgrenze, Dienstpause und Abbruch sind begrenzt; bestätigte Titel bleiben geschützt.
- Eigene Prüfungen mit synthetischen Antworten, zwei echten Demo-Konten und dem produktiven Suchdienst bestätigen den Clientweg. Dies belegt die Anbindung, keine allgemeine Erkennungsquote. Picard, beets und One Tagger sind keine integrierten Programmkomponenten.

## Version 1.0 – 16. November 2026 – Getrennte gemeinsame Musikfreigaben

- Aktive Arbeitskonten empfangen gemeinsame Musik unabhängig von den drei zentralen Freigaben für neue Titel, Musikdaten und Audioersatz. Die Redaktion liest ausschließlich die eigene aktuelle Arbeitszuordnung; alte Rollen vergeben keine Ersatzrechte.
- Der gemeinsame Publisher verwendet den geschützten Schreibdienst mit vollständiger Firestore-Versionsvorbedingung. Fehlende gemeinsame Freigaben behalten das Ergebnis still lokal. Private Tags, Ramp-Korrekturen und Audiofassungen werden durch neue gemeinsame Daten nicht verworfen. Technische Fehler und konkurrierende Änderungen bleiben erkennbar.
- Rechteänderungen kommen über einen eigenen dokumentbezogenen Änderungsstream. Die alten, von der Oberfläche nicht mehr verwendeten Wunsch-, Freigabe- und direkten Katalogschreibwege sind entfernt; es gibt nur einen gemeinsamen Musikabgleich.
- Getrennte lokale und gemeinsame Dateihashes sowie Ramp-Revisionen verhindern Rückuploadschleifen. Der gezielte Ramp-Tagabgleich und spätere Korrekturen sind mit zwei synthetischen Beständen, echten lokalen Firebase-Diensten und dem gebauten Studio geprüft. Die automatische Erkennung und ihr eigener Oberflächenbereich sind weiterhin getrennte laufende Arbeit.
## Version 1.0 – 15. November 2026 – Einheitliche Tabellengestaltung

- Texte, Auswahlkästchen und mehrzeilige Schnittangaben sitzen senkrecht mittig. Gemeinsame Innenabstände richten Überschriften und Zelltexte bündig aus; lange Angaben erhalten Kürzung und vollständige Tooltips.
- Abwechselnd dunklere und hellere Zeilen erleichtern das Lesen in Bestand, Neuheiten, Downloads, Titelauswahl, Aufbereitung und Musikschnitt. Warme Auswahlfarben, dezente Hoverzustände und ein goldener Tastaturfokus ergänzen die gemeinsame Gestaltung; auch die Titelsuche zur Aufbereitung folgt ihr.
- Die isolierte UI-Abnahme prüft die tatsächlichen Spaltendefinitionen aller sechs Tabellen einschließlich schmaler Ansichten, Texteingabe, Auswahlkontrast und wiederverwendeter Zeilen. Einstellungen, Anmeldung, Musik und Version 1.0 bleiben erhalten.

## Version 1.0 – 15. November 2026 – Ergänzende Abnahme

- Suchfeld und gewählter Musikordner besitzen eindeutige Namen für Bildschirmleser. Die Seitenleiste hält ihre Navigation bei kleinen verfügbaren Höhen sichtbar und verkleinert dafür das Logo.
- Zusätzliche isolierte UI-Abnahme für Tastatur, Fokus, Anmeldung, Dialoge, Automation-Namen, 100–200-%-Layout und vorhandene Monitore in den gemeinsamen Prüfweg eingebunden.
- Installer-Ergebnisordner und Auslieferungspfad sind getrennt; Erstinstallation, Update vom veröffentlichten Starter, wiederholtes Update und Deinstallation werden ohne Umgehen einer vorhandenen Installation geprüft.

## Version 1.0 – 15. November 2026 – Offene Standardabweichungen

- Ordnerwechsel einschließlich Dateiüberwachung laufen im Hintergrund; konkurrierende Bearbeitungen werden bis zur bestätigten Speicherung zurückgehalten. Fehler erhalten den bisherigen Pfad.
- Unlesbare Ordnereinstellungen sperren automatischen Abgleich und Bearbeitung sichtbar. Eine bewusste Korrektur erhält die beschädigte Originaldatei.
- Musikschnitt analysiert PCM aus temporärer Ablage in begrenzten Fenstern; Exportprüfung, Abbruch und Fehler verwenden denselben geschützten Weg.
- Messdiagnosen besitzen feste Mengen- und Größenbudgets und speichern keine persönlichen Musikpfade mehr. Bestehende Diagnoseberichte bleiben erhalten.
- Transport, Storage, Firestore-Abbildung, lokale Manifeste, Konfliktentscheidungen und Abgleicharbeit sind fachlich getrennt. Downloadmodelle enthalten keine URL- oder Veröffentlichungslogik mehr. Datenformate, Anmeldung und Produktversion bleiben erhalten.

## Version 1.0 – 15. November 2026 – Download-Auswahl und Ausrichtung

- Ausgewählte Videos werden unabhängig von YouTube-Kategorie und Song-Tags angenommen. Der gemeldete Entertainment-Remix wird mit Titel, Interpret und Fassungszusatz erkannt. Unklare Interpreten bleiben zur Aufbereitung offen.
- Hinzufügen, Übernehmen und erneutes Einreihen starten keine Übertragung. Jeder Start gilt nur für die dann wartenden Aufträge; währenddessen hinzugefügte Titel benötigen einen weiteren Start. Auswahl entfernen löscht ausschließlich Listeneinträge.
- Statusanzeigen stehen horizontal und vertikal mittig. Das einzelne Linkfeld ist einzeilig und vertikal zentriert; Doppelklick öffnet ein eigenes Mehrfachlinkfenster mit einem Link pro Zeile.
- Die aktuelle ausdrücklich genannte Standarddatei vollständig und inhaltlich identisch in die lokale Regeldatei übernommen. Persönliche Installer liegen nach erfolgreicher Prüfung unter Dokumente/Releases/Windows/MischWerk Musikredaktion; build/ und das CI-Ziel dist/ bleiben temporär.

## Version 1.0 – 15. November 2026 – Bedienbarkeit bei Abgleich und Aufbereitung

- Musikabgleich und Prüfung gemeldeter Dateiänderungen laufen vollständig im Hintergrund, einschließlich synchroner Datei-, Tag- und Journalzugriffe. Fortschritt und Kataloganzeige werden weiterhin auf dem Oberflächen-Thread aktualisiert.
- Unveränderte Bearbeitungsstände werden auch nach erneutem JSON-Laden nicht noch einmal geschrieben. Geänderte Angaben und Recherchebelege bleiben dauerhaft gespeichert; fehlgeschlagene Schreibversuche lassen sich zuverlässig wiederholen.
- Einlesen, Laufstandspeicherung, Bereinigung, Bestätigung und Umbenennungszuordnung blockieren die Oberfläche nicht. Große Listen werden in kurzen Portionen übernommen und ihre Anzeige gebündelt aktualisiert. Automatisches Nachladen schützt offene manuelle Angaben.
- Abbruch und Fensterschluss erhalten aktive Token und Rechercheanbieter bis zum Ende ihrer Arbeiter. Ein geschlossener Musikabgleich startet keinen neuen Wiederholungstimer.
- Neue isolierte WPF-Prüfung `--bedienbarkeit`: Eingaben während Dateisperren, 1.100 echte synthetische MP3s, vollständige Bereinigung, Bestätigung, Abbruch und Schließen. Einstellungen, DPAPI-Anmeldung und vorhandene Testmusik werden auf unveränderten Inhalt geprüft. Keine Änderung an Datenformaten, Produktversion oder Backend.

## Version 1.0 – 14. November 2026 – Erneuter Starter und CI-Auslieferung

- Ausdrücklicher Folgeauftrag: den gesamten geprüften lokalen Stand als genau einen Starter-Commit auf GitHub übernehmen, `main` und das annotierte Tag `v1.0` gemeinsam ersetzen und die vollständigen CI-Läufe vorübergehend öffentlich ausführen. Danach wieder privat stellen. Die laufende persönliche Anwendung bleibt geöffnet; keine erneute Installation oder Backendbereitstellung.
- Vor der Ersetzung abgeglichen: bisheriger Starter `a7fc395bcd3fc7a0d07efe079fc693302f043fee`, Tagobjekt `a0eeca81911b60b605fade3529b4bb4fe99d19d1`, Release `443034383` und genau ein Installer mit SHA-256 `f3367572cf4034940353d6ecfe3d1a87ace140bb030d062e4a72081c6b2c89fd`. Der CI-Freigabewert schützt genau diesen bisherigen Download. Der neue Installer wird ausschließlich aus der vollständigen CI desselben Starters übernommen und zwischen GitHub, `dist/` und persönlicher Releases-Ablage abgeglichen.

## Version 1.0 – 14. November 2026 – Lokale Korrekturen

- Initialisierung des gemeinsam genutzten Katalogdienstes korrigiert: In der installierten App entstanden Nullverweisfehler, sodass Titelrecherche und Jahresübernahme ausblieben. Die öffentliche Online-Prüfung verwendet jetzt denselben gemeinsamen Dienst wie die echte Anwendung.
- „Fertige entfernen“ räumt abgeschlossene Download-Einträge auf, ohne Musikdateien anzutasten. Nach Neustart werden nur offene, pausierte, abgebrochene und fehlgeschlagene Aufträge wieder geladen; fertige Einträge älterer Versionen werden herausgefiltert.
- Google-Ausweichweg vorbereitet: höchstens eine App-Anfrage je offenem Titel, acht Sekunden zusätzliches Zeitbudget, Wiederverwendung gleicher Ergebnisse und anhaltende Pause bei fehlendem Kontingent. Ausschließlich direkte passende Katalogbelege liefern Jahreszahlen, kein freier KI-Text. Persönlicher Zugang im kostenlosen separaten Google-Projekt eingerichtet und lokal verschlüsselt; Google Search ist laut aktueller Preisliste für neue kostenlose API-Zugänge nicht verfügbar. Die Gegenprobe scheitert am Kontingent, deshalb bleibt die persönliche Google-Suche ohne kostenpflichtige Freigabe deaktiviert.
- Nutzer entscheidet ausdrücklich: kostenlos bleiben und Google deaktivieren. Korrigierte Jahresrecherche und Download-Liste nach 420 Programmprüfungen und neun Auslieferungsschutzprüfungen persönlich installiert. 101 Profildateien während der Installation sowie alle 1.054 MP3-Dateien unverändert; Anmeldung wiederhergestellt, 589 Paketdateien abgeglichen. Kein GitHub-Update und keine kostenpflichtige Abrechnung aktiviert.
- Quellensuche startet parallel und endet bei einem eindeutigen vollständigen Treffer. Zwölf Sekunden Gesamtbudget pro Titel, begrenzte Künstlerauflösung bei fehlendem Textindex, höchstens ein Deezer-Titeldetail je Suchweg sowie gemeinsamer Anfrage-Zwischenspeicher vermeiden lange Abfrageketten. Langsame und ausgefallene Dienste sperren die lokale Bereinigung nicht.
- Erweiterte Metadatenrecherche mit 407 Programmprüfungen, zwei öffentlichen Online-Beispielen und neun Auslieferungsschutzprüfungen abgenommen und persönlich aktualisiert. Anmeldung wiederhergestellt; 86 Profildateien während des Updates sowie alle 1.054 MP3-Dateien unverändert. 589 installierte Paketdateien entsprechen dem geprüften Build; der persönliche Installer ist bytegleich. Keine GitHub-Veröffentlichung.
- Aufbereitung gleicht offene Angaben zusätzlich mit Apple Music/iTunes und Deezer ab. Vertauschte Titel-/Künstlerfelder, einzelne belegte Schreibfehler und fehlende lyrische Untertitel werden korrigiert und beim Bereinigen in Tags und Dateiname geschrieben. Kurze Laufzeitabweichungen benötigen zwei übereinstimmende Quellen; andere Fassungen, fehlende Mitwirkende, mehrdeutige Treffer und manuelle Angaben bleiben geschützt. Öffentliche Online-Gegenproben für das Calum-Scott-/Whitney-Houston-Duett und Georgia Cavallos „Diamant“ erfolgreich.
- Aufbereitung zeigt unter „Zu prüfende Titel“ automatisch nur ungeprüfte Musik. Plus-Suche nach Titel oder Künstler und Dateiablage nehmen gewünschte Titel gezielt erneut auf; Bestätigen entfernt sie wieder aus der Arbeitsliste. Automatische Bereinigung erfasst keinen ausgeblendeten geprüften Bestand.
- Mehrere Download-URLs gemeinsam hinzufügen, Playlist-Auswahl übernehmen und Übertragung ausdrücklich starten. Einzelne Fehler bleiben sichtbar, ohne die übrige Warteschlange aufzuhalten. Automatische Mixe behalten ihr Startvideo und bieten bis zu 100 Titel zur Auswahl.
- Feste MP3-Ausgabe mit 320 kbit/s, Titel-/Künstler-Tags und Dateinamen „Titel - Künstler.mp3“ erhalten. Keine automatische Änderung bestätigter Schreibweisen und kein Gain beim Download.
- Schnitt-Erkennung verbindet deutlich erkannte Sprache mit leiseren Silben auch über Hintergrundmusik. Gesang, Rap und der musikalische Kern bleiben geschützt; auch Pausen vor einer Abmoderation werden am Rand berücksichtigt. Weiterhin lokale Erkennung mit bewusster Auswahl und Hörprobe, kein automatischer Online-Abgleich mit einer Referenzaufnahme.
- Auf ausdrücklichen Folgeauftrag persönlich installiert und gestartet: bestehende Anmeldung wiederhergestellt, Einstellungen und Autostart erhalten. Alle 71 Profildateien waren während der Installation unverändert; 589 Paketdateien stimmen mit dem geprüften Build überein. Vor dem Ausprobieren blieben alle 1.054 Musikdateien bytegleich. Die Aufbereitung zeigt vier ungeprüfte Titel statt des gesamten Bestands. Der GitHub-Download wurde nicht ersetzt.
- Beim Gesamttest gefundene vorübergehende Dateisperren beim Speichern des lokalen Musikabgleichs über den vorhandenen atomaren Speicherweg mit begrenzter Wiederholung abgefangen.

## Version 1.0 – 13. November 2026 – Verwaltung ausgelagert

- Kontenanlage, private Kontonamen, fremde DJ-Zugänge, Knuddels-Zuordnungen, Berechtigungsvergabe und Verlauf aus der Musikredaktion entfernt. Diese Aufgaben übernimmt die eigenständige MischWerk Verwaltung.
- Einstellungen enthält ausschließlich den Musikordner. Lesende eigene Freigabeauskunft, Anmeldung, Bibliotheksleitung und alle Musikwerkzeuge bleiben erhalten. Keine Datenmigration oder Backendbereitstellung. Die persönliche Installation ist geprüft; der anschließende GitHub-Auftrag ersetzt den bisherigen Installer unter demselben Tag v1.0.
- Frühere datierte Verwaltungsnachweise unten beschreiben die vorherige Programmfassung.


## Version 1.0 – 13. November 2026 – Änderungsgesteuerter Musikabgleich

- Minutentimer durch geschützte Firestore-Änderungsverbindung und gebündelte lokale Ordnerereignisse ersetzt. Unveränderter Bestand löst keinen erneuten Lauf aus; eigene Schreibmeldungen starten keinen Rückabgleich.
- Geänderte lokale Dateien gezielt prüfen und bekannte unveränderte Tags/Dateizuordnungen wiederverwenden. Reine Tagänderungen bleiben ohne Audio-Upload; Bibliotheksleitung und Entfernungsregeln bleiben erhalten.
- Fertigmeldungen aus Aufbereitung/Schnitt, Wiederaufnahme nach Verbindungsabbruch, sichere Tokenerneuerung und begrenzte Fehlerwiederholung statt dauernder Prüfungen. Ruheanzeige ohne Null-Übertragungszähler.

## Version 1.0 – 13. November 2026 – Zentrale Berechtigungen

- Einzelne unabhängige Freigaben für Sendeplan, Homepage, Teamprofile, Hörercharts, Musikbestand und Live Studio; deutsche Kästchen in der Musikredaktion. Bisherige Rechte bleiben erhalten.
- Vollständige E-Mail-Kontenauswahl, ausschließlich für die feste Kontoinhaberschaft lesbare interne Namen auf allen PCs, atomare Revisionen und Änderungsverlauf. Eigene Befugnisse und Bibliotheksleitung bleiben fest geschützt.
- Gemeinsame serverseitige Rechteprüfung und interne Quittungsauswertung, ohne neue Knuddels-Endpunkte oder Timer. Firebase, Homepage und persönliche Windows-Installationen nach erfolgreicher Prüfung aktualisiert. Diese Folgeänderung ist Teil des erneut beauftragten Starterstands 1.0 / v1.0.

## Version 1.0 – 1. Dezember 2026 – Knuddels-Nick bei DJ-Konten bereitgestellt

- Konten und DJ-Zugänge: Knuddels-Nick zentral und dauerhaft beim ausgewählten DJ speichern oder durch leeres Speichern lösen. Nur die bestehende Redaktionsverwaltung darf diese geschützte Wunschregie-Zuordnung ändern; der interne lokale Name bleibt unabhängig.
- Speicherung und Kontowechsel laufen unabhängig vom Musikabgleich. Verspätete Antworten überschreiben die neue Auswahl nicht. Die minimale Fenstergröße hält alle Eingaben und Speichern-Schaltflächen erreichbar.
- Neue Serveroperation und geschützte Regeln sind bereitgestellt; die Musikredaktion ist beim Nutzer installiert. Die gemeinsame Live-Abnahme der Wunschregie bleibt offen.


## Version 1.0 – 1. Dezember 2026 – Starter

- Vorhandene Genres aus der festen 29er-Liste bleiben bei Online-Recherche erhalten. „Angaben bestätigen“ schreibt die geprüften Werte und erhält die Bestätigung nach Neustart sowie bei anderen Konten. Bereits erfolgter Gain wird gemeinsam übernommen.
- Tagänderungen, Bestätigungen und Umbenennungen synchronisieren ohne erneute Audioübertragung. Andere PCs schreiben die Tags tatsächlich in ihre MP3 und prüfen die vollständige Datei. Die Hauptbibliothek gibt ihre Dateien und Tags vor; die Berechtigungsregeln schützen diesen Vorrang auch gegenüber fremden und älteren Clients. Aufeinanderfolgende Umbenennungen bleiben demselben Titel zugeordnet.

- Gemeinsamer Musikvertrag: Alle Konten und künftigen Rollen fügen Titel hinzu. Ausschließlich die betreiberseitig bestimmte Hauptbibliothek entfernt Titel gemeinsam aus Cloud und synchronisierten Bibliotheken. Andere Konten entfernen lokal und laden nur angekreuzte Fassungen auf Anforderung erneut. Keine automatische Altordner-Übernahme; fehlende Hauptordner lösen keine gemeinsamen Entfernungen aus.
- Aufbereitung, Metadatenänderung und Umbenennen erhalten die Titelkennung und denselben Cloud-Unterordner. Geprüfte neue Fassungen ersetzen die bisherigen Cloud-Dateien und die verwalteten Fassungen anderer Konten einschließlich des bereinigten Dateinamens. Ein technischer Löschvermerk verhindert die Wiederveröffentlichung entfernter Titel durch alte lokale Kopien.

- DJ-Kontenauswahl zeigt auch geschlossen die lesbare Beschriftung statt technischer Datensätze. Eigene interne Namen lassen sich pro angemeldetem Konto auf dem jeweiligen PC speichern und durch leeres Speichern wieder entfernen; Firebase-Konto und Sendeserver-Zugang bleiben unverändert. Das Passwortauge zeigt oder verdeckt DJ-Passwörter und setzt sich beim Kontowechsel zurück.

- Kontenverwaltung lädt unabhängig von Musikmigration und Musikübertragungen. DJ-Konten stehen bereits während eines laufenden Abgleichs zur Auswahl; Laden und Fehler werden ausdrücklich angezeigt. Beim erneuten Öffnen der Einstellungen kann eine fehlgeschlagene Kontenabfrage wiederholt werden. Die Auswahl verwendet durchgehend lesbare dunkle Flächen und helle Kontennamen.
- Cloud-Titel erscheinen bereits während der Synchronisierung. Der Hinweis unter der Tabelle zeigt geprüfte lokale Dateien sowie hoch- und heruntergeladene Titel; bestehende Cloud-Titel und neu veröffentlichte Einträge warten nicht mehr auf das Ende aller Übertragungen.
- Firestore: JSON-Ressourcennamen enthalten den unveränderten Datenbanknamen `(default)`; die URL-Kodierung bleibt ausschließlich im Anfragepfad. Einzel- und Stapelschreiben prüfen diesen Vertrag ausdrücklich. Englische Firebase-Rohantworten und interne Datenbankpfade werden nicht an die Oberfläche angehängt.
- Angemeldete Fenster starten mit „Synchronisierung läuft …“ statt einer falschen Vorschauanzeige. Fehler und erfolgreiche Wiederverbindung werden mit dem tatsächlichen Musikabgleich geprüft.
- Storage: Der Betreiberprüfweg kontrolliert zusätzlich die benötigte Firestore-Dienstberechtigung des Firebase-Storage-Dienstkontos. Eine gezielte Reparatur braucht den ausdrücklichen Schalter; die geschützten Musikregeln bleiben erhalten.
- Verknüpfungen referenzieren die mitgelieferte ICO-Datei direkt. Paket- und Installationsprüfung kontrollieren die Datei und die tatsächlich erzeugten Desktop- und Startmenüverknüpfungen.
- Windows-Symbol: Das Plattenspieler-Emblem füllt die verfügbare Fläche ohne den kleinen Schriftzug aus. EXE, Installer und Verknüpfungen verwenden das mehrstufige Symbol mit Größen von 16 bis 256 Pixeln; das Radio-Emblem bleibt dem Live Studio vorbehalten.
- Vorschau-Updates entfernen die zuvor gebündelte Clientdatei, damit sie keine alte Produktionsverbindung übernehmen. Reguläre Pakete liefern ihre aktuelle Verbindung mit; persönliche Konfiguration und gespeicherte Sitzungen bleiben erhalten. Die Installationsprüfung kontrolliert diesen Wechsel ausdrücklich.
- Aufbereitung: fünf bündig ausgerichtete Spalten mit flexibler Breite für Titel, Interpret und Status, mehr Platz für Genre und kompaktem Jahr. Nutzer können Spaltenbreiten selbst ziehen. Dateiname und vollständiger Recherchehinweis stehen als Zusatzinformationen unter der Tabelle; Textkürzung und vollständige Tooltips bleiben erhalten. Gerenderte Ausrichtung bei normaler und minimaler Fensterbreite abgesichert.

- GitHub-Projektstandard in die AGENTS.md übernommen. Gemeinsame Aufnahmen aller fünf Ansichten mit neutralem Testlaufwerk und Schutz vor persönlichen Profilpfaden; lange Aufbereitungsfelder bleiben innerhalb ihrer Spalten.
- Release-Pakete benötigen die gefilterte Client-Verbindung für die Anmeldung; fehlende Verbindung und private Zusatzfelder verhindern die Auslieferung. Entwicklungsprüfungen verwenden ausdrücklich ein getrenntes Vorschaupaket.
- Einheitlicher festgelegter Installer-Compiler für lokale Builds und CI. Echte Installations-, Aktualisierungs- und Deinstallationsprüfung mit isoliertem Profil, registriertem Uninstaller und Erhalt von Einstellungen, Sitzung, Musik und bestehenden Verknüpfungen. Der Installer respektiert die Option ohne Startmenüverknüpfung.

- Überflüssige Datei- und Ordnerauswahl aus Aufbereitung und Musikschnitt entfernt. Dateiablage kopiert ohne Überschreiben in den festen Musikordner und startet die gemeinsame Synchronisierung; Schnittfassungen werden ohne Zielordnerabfrage dort gespeichert.

- Direkte Anmeldung auch bei frischer Installation: Der Installer liefert die benötigte öffentliche Client-Verbindung ohne Kontodaten mit. Bestehende lokale Einstellungen bleiben vorrangig. Eigene E-Mail-Adresse im Kopfbereich sichtbar; keine lokale Vorschau-Schaltfläche im regulären Anmeldefenster.
- Navigationssymbole als einheitliche 16 × 16 große Vektoren mit gleichem Textabstand. Einführungstexte entfernt, Abbruch- und Wiedergabestatus korrigiert; Hör- und Schnittaktionen erst bei passenden Voraussetzungen freigegeben. Erweiterte Prüfung der Bedienaktionen und Verwaltungsfunktionen.
- **Musik herunterladen** vollständig angeschlossen: Musikprüfung, einzelne Titel, Album-/Playlist-Auswahl, gespeicherte Warteschlange mit Pause/Fortsetzen und Wiederholen. Fest 320 kbit/s ohne Gain oder zusätzliche Aufbereitung, „Titel - Interpret.mp3“, Tags mit den gemeinsamen 29 Genres und automatische Synchronisierung nach erfolgreicher Veröffentlichung. Werkzeuge und Lizenzbeigaben werden mitinstalliert und anhand fester SHA-256-Werte geprüft.
- „Frisch hinzugefügt“ auf die ersten 72 Stunden ab Cloud-Veröffentlichung begrenzt; vollständiger Musikbestand bleibt erhalten. Einstellungen verwenden ein gezeichnetes Zahnrad.
- Gemeinsame Musikfunktionen für alle bestehenden und künftigen zugewiesenen Rollen. Wunsch- und Redaktionsbereich durch **Frisch hinzugefügt**, Musikbestand und Einstellungen ersetzt; Konten und fremde DJ-Zugänge bleiben geschützt.
- Einheitliche lokale Ablage unter `%USERPROFILE%\Music` mit dauerhafter Ordnerauswahl, automatischem Upload und Download sowie einmaliger Desktop-Übernahme ohne Überschreiben.
- Gemeinsamer Abgleich mit unveränderlichem Hinzufügedatum, lokalen Manifesten, SHA-256, Firestore-Versionsprüfung und Erhalt gleichzeitiger Bearbeitungen. Lokales Fehlen löscht keine gemeinsamen Dateien.
- Arbeitsflächen verwenden Reiter und Titellisten Seiten. MischWerk-Emblem in der Seitenleiste zentriert. Aufbereitung und Musikschnitt laden aus dem gemeinsamen Musikordner.
- Musikberechtigungen am 9. November 2026 nach ausdrücklicher Freigabe auf Firebase aktiviert; übrige produktive Regeln unverändert erhalten.

- **Musik schneiden** als eigenen WPF-Arbeitsbereich in MischWerk integriert: lokale YAMNet-Analyse und Whisper-Spracherkennung, Wellenform, Hörproben, manuelle Randmarken, Stapelverarbeitung und MP3-Export.
- Erkennung auf zusammenhängende Anfangs- und Endbereiche begrenzt. Stabile Musik, Gesang und Rap begrenzen die Randschnitte; Innenschnitte werden auch bei manueller Bearbeitung und Export abgewiesen.
- Bisherige mp3-Cut-Prüflisten bleiben lesbar; darin enthaltene Innenschnitte werden entfernt. Quellenprüfsummen verhindern die Verwendung veralteter Marken.
- Analysemodelle, FFmpeg, native Bibliotheken und Lizenztexte in Build, Publish und Installer übernommen; keine Abhängigkeit vom früheren Repository oder dessen Installation.
- Synthetische Audio- und Sprachtests sowie WPF-Prüfungen und Paketprüfsummen ergänzt.

### Ursprünglicher Starter-Umfang

- Repository-Aufbau dokumentiert, gemeinsame Solution und einheitlichen lokalen/CI-Prüfweg ergänzt; SDK und NuGet-Auflösung festgehalten.
- Synthetischen MP3-Testton versioniert; Audioprüfungen hängen nicht mehr von privaten lokalen Testdateien ab.
- README neu gegliedert und aktuelle WPF-Screenshots mit wiederholbarer Aufnahme außerhalb des sichtbaren Desktops ergänzt.
- CI-Actions an vollständige Commit-SHAs gebunden, Exitcodes abgesichert und Paketinhalt einschließlich Lizenz- und Quellbeigaben geprüft.
- Veraltete Audio-Quellbeigabe erneuert und Drittanbieter-Beigaben einheitlich in den Publish aufgenommen.

- Isolierte Funktionsvorschau mit Redaktions- und Wunschkonto sowie simuliertem Firebase-Dienst ergänzt; erweiterte lokale Prüfungen und ein gesonderter öffentlicher Live-Metadatentest dokumentiert.
- **Bereinigen** prüft automatisch Titel, Interpret, Rechtschreibung, Genre, genaues Jahr und Fassung. Eindeutige Korrekturen werden in die MP3-Tags geschrieben; eine zusätzliche Recherche-Schaltfläche ist nicht erforderlich.
- Neue Suchabfragen, Wiederholungen bei Dienstauslastung und ein Rechercheergebnis pro Titel ergänzt. Mehrdeutige oder unpassende Fassungen bleiben zur Prüfung offen.
- Download-Wiederholungen bei Namenskollisionen sowie übersehene erneuerte Serverdateien korrigiert.
- Übermittlungsfehler können ohne erneute Gain-Anwendung nachgeholt werden; bereits erfolgreiche Teilübermittlungen werden nicht dupliziert. Reparierte Dateien werden beim erneuten Versuchen vollständig bearbeitet.
- Abbruchstatus, kleine Aufbereitungsansicht und Zuordnung von Deutschpop sowie weiteren bekannten Stilnamen korrigiert.

- Bestandsabgleich korrigiert: unveränderte Titel bleiben zugeordnet; kleine Schreibpakete begrenzen die Firebase-Regelprüfung. Fehler zeigen den konkreten Servercode.
- Hauptfenster, Anmeldung und Hinweisdialoge verkleinert; Hinweisdialoge passen ihre Höhe an den Inhalt an.
- Drag-and-drop in der Aufbereitung bleibt im lokalen Arbeitsbereich und akzeptiert MP3-Dateien sowie Musikordner.
- Genre-Anzeige aktualisiert, passende MusicBrainz-Genrebelege ergänzt und fehlende Metadaten sichtbar gekennzeichnet. Sicher belegte Genre- und Jahreskorrekturen ersetzen fehlerhafte Tags; ausdrücklich manuelle Werte bleiben erhalten.
- Anmeldung mit Windows-Benutzerschutz gespeichert und beim nächsten Start samt aktueller Rolle wiederhergestellt.
- X blendet das Hauptfenster in den Tray aus. Autostart startet im Hintergrund; Öffnen, Beenden und Autostart sind im Tray-Menü erreichbar. Mehrfachstarts öffnen die laufende Instanz.
- DJ-Kontoauswahl verständlicher beschriftet; eigene Konten und fehlende Namen werden erkennbar angezeigt.

- **Aufbereitung** bietet für beide Konten MP3-Prüfung, Metadatenbearbeitung und Bereinigung mit festem Gain-Standard von 89,0 dB. Die Online-Recherche ist dauerhaft aktiv.
- Beim Bereinigen wird die Quelldatei überschrieben. Originalsicherungen und Wiederherstellung wurden entfernt; bereinigte Requester-Titel werden zusätzlich an die Redaktion übermittelt.
- Jahresauswahl präzisiert: eindeutig belegte Katalogangaben können falsche Jahres-Tags korrigieren; ausdrücklich manuell bestätigte Werte bleiben erhalten.
- Navigation vereinfacht: Wunschbereich, Aufbereitung und Redaktionsseiten liegen in der linken Seitenleiste; Wunschaktionen erscheinen im Wunschbereich.
- Playlist-Export aus der integrierten Aufbereitung entfernt.
- Gain mit festem Zielpegel von 89,0 dB ist Bestandteil jeder Bereinigung; Verarbeitungsstand und Diagnosen liegen unter `%LOCALAPPDATA%\MischWerk\Musikredaktion\Aufbereitung`.
- Freigegebenen Download-Bestand aus `Desktop\Mischwerk Online\Musik-Stream` zu Firebase Storage synchronisieren; Requester erhalten eine automatische lokale Kopie.
- Requester können Audiodateien an die Redaktion übermitteln; die Redaktions-App legt sie in `Desktop\Mischwerk Online\Unbearbeitete Titel` ab.
- Musikdateien lassen sich im Requester-Bereich zusätzlich per Drag-and-drop übermitteln.
- Firebase Storage-Regeln, Upload-Verwaltung und Prüfsummenabgleich ergänzt.
- Firebase-Katalog und Titelwünsche in eigenen Musikredaktions-Sammlungen der bestehenden Datenbank angebunden.
- Redaktionsordner für Musikbibliothek und AutoDJ lokal gespeichert, änderbar und automatisch überwacht.
- Bestandserkennung anhand von Titel- und Interpret-Tags; unvollständige Scans lassen bestehende Zuordnungen unangetastet.
- Titelwünsche werden gegen den gemeinsamen Katalog und die bereits gemeldeten Wünsche geprüft.
- Wünsche werden nach einem Redaktionsscan bei normalisiert übereinstimmendem Titel und Interpret automatisch als erledigt markiert.
- Passwort-zurücksetzen im Anmeldefenster ergänzt; Firebase erhält die Locale `de` für deutschsprachige Zurücksetzungs-E-Mails.
- Einzelner, selbstständiger Windows-x64-Installer für Version 1.0 mit Lizenzhinweisen erstellt; am Released-Ablageort wird ausschließlich die Setup-Datei abgelegt.
