# Extended EMS

Oberfläche und vollständige Suchübersicht. Die gemeinsame Auswertung beschreibt [FALLAUSWERTUNG.md](FALLAUSWERTUNG.md).

Die Module unter `project/src/ems/` besitzen die EMS-Darstellung, Tabellenzuordnung und Laufzeitsteuerung. Die Fachquellen aus `case-analysis.mjs` bleiben führend: `collectSearch` liest alle Seiten und unveränderte Suchfilter, `collectDetails` begrenzt die Abrufe auf vier gleichzeitig, `selectReported` bestimmt den richtigen Teilnehmer und `normalize` vereinigt nur dieselben Nick-Schreibweisen. Eine zweite Such-/Vorfallzählung wird nicht eingeführt. Die EMS-Übersicht zählt die unterschiedlichen korrekt ausgewählten Teilnehmer der Suchtreffer; zusätzlich verknüpfte Detailfälle erhöhen weder die Suchtrefferzahl noch die Nick-Gesamtzahl.

Der gemeinsame Fortschrittsvertrag liefert `expectedPages` sowie pro Detailantwort deren angefragte ID und geprüfte Datensätze. Fehlerereignisse unterscheiden eine lesbare, nicht zuordenbare Detailseite von einem fehlgeschlagenen Abruf. Die vorhandenen Such-, AE-Zähl-, Rollen- und Vollständigkeitsregeln bleiben unverändert; Admincall verwendet dieselbe eingebettete Factory. Ereignisse und Ergebnisse bleiben im Arbeitsspeicher, ohne dauerhafte Falldatenlogs.

Die Tabelle ordnet native Meldenummer/Priorität, Meldungstyp, Start, Bewertung/Bearbeiter und Meldungsstatus anhand der vorhandenen Überschriften zu. Die native Vierersuche mit kombiniertem Start/Status wird getrennt; vorhandene Nick- sowie frühere Zusatzspalten werden wiederverwendet. Alle Ergebniszeilen erhalten genau die acht vereinbarten Spalten. Native Verweise und sichtbare Zusatzinformationen bleiben erhalten. Nicht lesbare Zeilen werden nicht zu bestätigten Profilen erklärt. Ein einzelner Hinweis über keine Treffer spannt die acht Spalten korrekt auf.

`parseEmsProfile` liest benannte Profildaten ohne feste Split-Indizes. Bekannte beschädigte Darstellungen des Geschlechtswortes werden ausschließlich beim Übergang dieses Felds in die Darstellung auf „männlich“ abgebildet; unbekannte Nicks und E-Mail-Kennungen werden nicht erneut dekodiert. Der Accountstatus ist ausgeschrieben und ergänzt die bisherigen Farben für Familymitglied, Stammi/Ehrenmitglied und Admin. Fehlende Einzelwerte bleiben ausdrücklich unbekannt. Texte werden über Textknoten ausgegeben. Das eine eigene EMS-Stylesheet begrenzt die Tabelle auf einen fokussierbaren Scrollbereich. Ein eng begrenzter Beobachter erhält dieses eigene Stylesheet, wenn Admincall beim Stilwechsel style-Inhalte ersetzt.

Jeder Durchlauf ist an URL, Suchwerte, Tabelle und Revision gebunden; jede Zeile zusätzlich an ihren aktuellen Fallverweis. Wiederholte Scriptinitialisierung beendet die bisherige Instanz einschließlich Listenern, Beobachtern, Timern und Abrufen. Neue Tabellen, Zeilen und geänderte Fallverweise werden erneut ausgewertet. Suchwechsel, `popstate` und `pagehide` brechen alte Abrufe ab. `pageshow` einer zurückgeholten Browserseite startet die Prüfung neu. Verspätete Ergebnisse gelangen nicht in neue Suchen oder fremde Zeilen. Vollständige Zahlen erscheinen nur nach vollständig gelesenen Suchseiten und erfolgreicher Zuordnung aller Treffer; vorher stehen vorläufige oder unvollständige Ergebnisse.

## Nick-Suchrollen

Die EMS-Tabelle liest bei egal, Meldend und Bearbeiter den eindeutig Gemeldeten der Detailseite; die ausdrücklich als Gemeldete(r) beschriftete Suche behält den zusätzlichen Nick-Abgleich. Rollenbeschriftungen werden statt erratener numerischer Rollenwerte verwendet. E-Mail-Abgleich, mehrdeutige Profile, vier parallele Abrufe und unveränderte Suchbedingungen bleiben abgesichert. Ein Rollenwechsel bricht laufende Abrufe ab.

## Tabellenbreite und Statusfarben

EMS verwendet weiterhin acht deutsche Spalten. Die Tabelle richtet sich nach ihrem Inhalt und dem verfügbaren Bereich; die frühere Mindestbreite von 920 Pixeln und die pauschale Streckung entfallen. Lange Meldungstypen umbrechen, Nummern und kurze Angaben bleiben schmal. Auf kleinen Bildschirmen bleibt der horizontale Scroll auf den fokussierbaren Tabellenbereich begrenzt.

EMS färbt den ausgeschriebenen Accountstatus wie den Nicknamen, während die Beschriftung `Status:` ihre normale Schriftfarbe behält.

## Prüfungen

`ems-profile.test.mjs` prüft benannte und fehlende Werte, die gezielte Umlautkorrektur ohne Nickänderung und alle bisherigen Statusfarben. Der gemeinsame Fachtest prüft den erweiterten Fortschritts-/Fehlervertrag. `test-ems-interface-browser.mjs` führt das komplette ausgelieferte EMS mit nativen Vier-, Fünf- und alten Siebenspalten sowie erneuter Achtspalteninitialisierung aus. Nachweise umfassen fünf Nicks in 18 Meldungen auf drei Seiten, NFC und Sonderzeichen, vorläufige Zahlen, vier parallele Details, erhaltene Suchfilter und native Links, Login/HTTP/Zuordnungsfehler, fehlende Einzelwerte, verweigerte Folgeseiten, echte leere Suche, geänderte Zeilen, Such-/Seitenwechsel, Browser-Rückkehr und das Zusammenspiel mit Admincall bei 390 und 1280 Pixeln. Eine echte Knuddels-/Manager-Abnahme bleibt ein gesonderter Nachweis.
