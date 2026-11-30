# OnlyMen-Verwaltung

`/om` öffnet die bestehende private Verwaltung mit sieben Bereichen: Meldungen, Wortfilter, Partner, Hinweise, Bottexte, Newsletter und Betrieb. Ausschließlich AppManager und Channelinhaber erhalten Zugriff; reine Channel-Moderatoren und normale Nutzer sind ausgeschlossen. Jede Aktion prüft Rechte und Zugehörigkeit zur geöffneten Verwaltungssession erneut. Die Verwaltung setzt keine Teilnahme an den Kontaktanzeigen voraus.

## Öffentliche Einstiege und Befehle

Kontaktanzeigen, Profil, Interesse, Meldung und Newsletter haben jeweils eigene Overlays im Format 560 × 600 px. Der Newsletter ist ein eigenständiger Navigationseintrag und wird in keinem der anderen Bereiche verschachtelt. Mobil liegt er im Mehr-Grid; Entdecken und Profil bleiben unmittelbar sichtbar.

Die verbleibenden Chatbefehle sind `/om`, `/update`, `/privacy`, `/liebt Nick`, `/mag Nick` und `/grüßt Nick`. `/onlymen`, `/omreports`, `/omreportdone` und `/omregeln` sind entfernt. Die Meldungsbearbeitung hat keine parallele Chat-Ausgabe mehr. `/update` bleibt ausdrücklich als Wartungsbefehl erhalten.

## Meldungen und Wortfilter

Vertrauliche Meldungen lassen sich nach offen, erledigt oder allen Einträgen filtern, durchsuchen und direkt erledigen. Es werden fünf Meldungen pro Seite übertragen; größere Inhalte werden in begrenzte Ereignispakete aufgeteilt. Die meldende Person wird nicht angezeigt. Die bestehende Aufbewahrungsfrist beträgt 30 Tage.

Wörter lassen sich sperren, durchsuchen und wieder erlauben. Die bisherige Wortliste bleibt erhalten. Änderungen gelten unmittelbar. Sicherheitsprüfungen und vertrauliche Meldungsinhalte sind keine frei bearbeitbaren Bottexte.

## Partnerwerbung und regelmäßige Hinweise

- Drei Partnerchannel besitzen je einen Namen und vier optionale Werbevarianten. Namen sind auf 50 Zeichen, Texte auf 300 Zeichen begrenzt.
- Ein Partner kann ausdrücklich pausiert werden. Seine Inhalte bleiben erhalten; nach dem Speichern wird er bei neuen Aussendungen nicht mehr ausgewählt. Bereits veröffentlichte Nachrichten bleiben bestehen.
- Partnerwerbung und allgemeine Hinweise besitzen getrennte Automatikschalter und Zeitpläne mit jeweils 15 bis 180 Minuten Abstand. Beim ersten Einsatz sind beide Automatiken ausgeschaltet.
- Für automatische Ausgaben genügt ein Mensch im Channel. Ein leerer Channel verschiebt den letzten erfolgreichen Versand nicht: Fällige Reihen werden im Minutentakt erneut geprüft und senden bei Belegung genau einmal. Es gibt keinen Rückstau verpasster Ausgaben.
- Zufällig ausgewählt werden zuerst ein aktiver Partner und danach einer seiner tatsächlich hinterlegten Texte. Ein Partner mit vier Texten erhält dadurch nicht viermal so viel Präsenz wie einer mit einem Text. Die Redaktion zeigt je Partner nur bis zu vier benötigte Varianten mit Hinzufügen/Entfernen. Allgemeine Hinweise werden als gemeinsame Reihe mit einer bis zwölf Varianten gespeichert; vorhandene Texte werden übernommen.
- Sofortversand erfordert eine Bestätigung und arbeitet unabhängig vom Automatikschalter. Der nächste reguläre Abstand beginnt nach erfolgreichem Sofortversand neu. Partnerwerbung verwendet gespeicherte aktive Partner; bei Hinweisen wird ein gespeicherter Text zufällig gewählt. Offene Entwürfe werden nicht gespeichert. Eine freie einmalige Channel-Nachricht hat einen getrennten, zunächst eingeklappten Bereich.
- Speichern und Versenden sind getrennte Aktionen. Die Übersicht zeigt den letzten Versand, den nächsten Prüftermin, übersprungene Termine und einen verständlichen Fehlerzustand.

`{Channel}` wird in Partnertexten aus dem aktuell gespeicherten Namen zum Beitrittslink; `{Channel:Anzeigetext}` erlaubt eine eigene Beschriftung. Beim Speichern werden alte Beitrittslinks dieses Partners an den Platzhalter gebunden. Umbenennungen ändern auch künftige Links. Allgemeine Hinweise unterstützen `{Channel}` für OnlyMen und `{Datenschutz}` für den bestehenden Datenschutzzugang. Fremder KCode wird maskiert; unbekannte Platzhalter werden abgewiesen.

## Bottexte und öffentliche Begrüßungen

Die Redaktion zeigt nur den gewählten Bearbeitungsbereich: öffentliche Begrüßungen mit Tageszeit-Reitern, privates Interesse, privater Teamhinweis, öffentliche Update-Ansage oder Butler-Meldung beim Neustart. Begrüßungen haben fünf ausgefüllte OnlyMen-Starttexte je Tageszeit und erlauben eine bis zwölf Varianten bis 300 Zeichen. Varianten werden ausdrücklich hinzugefügt oder entfernt; es gibt keine starren Leerplätze. Update-Zwecktexte beginnen jeweils mit genau einem Editor. Bereits vorhandene nicht leere Varianten bleiben erhalten. Jede Tageszeit und jeder Zwecktext besitzt einen eigenen Entwurf und eine eigene Speicheraktion.

Öffentliche Begrüßungen sind zunächst ausgeschaltet. Tageszeiten folgen Berliner Winter-/Sommerzeit: Morgen 5–11 Uhr, Tag 11–18 Uhr, Abend 18–23 Uhr, Nacht 23–5 Uhr. Innerhalb der passenden Zeit wird eine nicht leere Variante zufällig gewählt. `{Nick}` setzt die eintretende Person ein, `{Channel}` den Channel-Link.

Nur altersverifizierte volljährige Männer mit gültiger OnlyMen-Einwilligung werden begrüßt. Die persönliche Einstellung gegen öffentliche OnlyMen-Momente verhindert auch öffentliche Begrüßungen. Eine Person wird höchstens alle sechs Stunden begrüßt; öffentlich liegen mindestens 30 Sekunden zwischen zwei Begrüßungen. Sperrzeiten bleiben bei Neustarts erhalten. Pausieren verhindert weitere Begrüßungen sofort. Leere Begrüßungskategorien werden übersprungen. Ein Neustart begrüßt bereits anwesende Personen nicht erneut.

Interessen- und Teamhinweise bleiben privat und werden durch dieselben tatsächlichen Ereignisse wie bisher ausgelöst. Die redaktionellen Texte ersetzen keine serverseitigen Berechtigungs-, Teilnahme- oder Cooldownprüfungen. Erforderliche Kategorien dürfen nicht vollständig geleert werden. Platzhalter werden je Kategorie begrenzt.

## Newsletter

Das eigenständige Newsletter-Overlay besitzt die Gesamtauswahl „Newsletter erhalten?“ mit verständlichem Ja-/Nein-Text und anklickbare Themenkarten für OnlyMen-Neuigkeiten und Channel-Ankündigungen. Jede Karte erklärt ihren Inhalt. Bei Nein sind Themen sichtbar deaktiviert; Speichern oder „Alle Newsletter abbestellen“ beendet die Abos. Besucher werden nicht automatisch angemeldet. Nutzer speichern ihre Themenwahl ausdrücklich; eine leere Auswahl bestellt alle Themen ab. Die Auswahl und ihr Änderungszeitpunkt liegen ausschließlich in der persönlichen UserPersistence und werden nicht in öffentliche Profilprojektionen übernommen.

Die Verwaltung pflegt pro Thema Betreff (höchstens 80 Zeichen) und Text (höchstens 1.500 Zeichen). `{Nick}` und `{Channel}` sind in beiden Feldern erlaubt; im Nachrichtentext zusätzlich `{Datenschutz}`. „Textbaustein speichern“ ändert die dauerhafte Vorlage. „Zusatzmeldung jetzt an Abonnenten senden“ versendet nach eigener Bestätigung den aktuell sichtbaren Betreff und Nachrichtentext, ohne die Vorlage zu speichern oder zu verändern. Der einmalige Nachrichtentext benötigt mindestens zwölf Zeichen. Entwürfe bleiben pro Thema erhalten; die letzten Aussendungen sind zurückhaltend eingeklappt. Beide OnlyMen-Themen werden derzeit manuell versendet; es werden keine fremden automatischen Spielereignisse erfunden.

Die API durchläuft zugreifbare Nutzer. Unmittelbar vor jeder Sendung werden gültige Teilnahme, Einwilligung und das konkrete Themenabo erneut geprüft. Online wird privat gesendet, offline per Knuddels-Post. Abbestellungen während eines laufenden Versands werden für noch nicht bearbeitete Empfänger berücksichtigt; bereits gesendete Nachrichten werden nicht zurückgerufen. Jede Nachricht erklärt die Abmeldung im eigenen Newsletter-Overlay.

Die letzten zehn Aussendungen zeigen Thema, Betreff, Start, Abschlussstatus, Anzahl privater/Post-Sendungen und Fehlerzahl. Eine erfolgreiche API-Ausführung wird als versendet gezählt; es gibt keine Lese- oder Endzustellbestätigung. Fehler bei einzelnen Empfängern verhindern die übrigen Sendungen nicht. Es gibt keine öffentliche Empfängerliste.

Parallele Newsletterläufe und erneuter Versand desselben Themas innerhalb einer Minute werden unterdrückt. Zwischenstände werden gespeichert. Nach einem erzwungenen Neustart wird ein offener Lauf als unterbrochen markiert und nicht automatisch erneut versendet. Die Verwaltung kann den Status prüfen; ein neuer Versand ist eine bewusste neue Aussendung. Profil-/App-Datenlöschung und `onUserDeleted` entfernen Themenabos und persönliche Begrüßungssperren.

## Updates und laufende Vorgänge

Die Betriebsansicht zeigt anwesende Nutzer, sichtbare Anzeigen, offene Meldungen und gesperrte Wörter. Die Aktualisierung verwendet denselben Ablauf wie `/update`: bereitgestellte Dateien prüfen und nur bei Änderungen einen Neustart anfordern. Nach einer fehlgeschlagenen Update-Anforderung bleiben erkannte Änderungen erneut startbar. Ein Update ersetzt keinen Datei-Upload.

Vorankündigung und Neustartmeldung sind unter Bottexte bearbeitbar. Bei einer geplanten Wartezeit über fünf Sekunden kann die Vorankündigung mit `{Sekunden}` einmalig öffentlich erscheinen. Bei kürzerer Wartezeit erscheint nur die Plattform-Neustartmeldung. Ein Fehler beim Vorankündigen macht ein bereits angefordertes Update nicht rückwirkend erfolglos.

Die Neustartmeldung wird als erster Parameter an `RootAppInstance.updateApp(message, logMessage)` übergeben; der zweite Parameter bleibt ein technischer Logeintrag. Während eines laufenden Newsletters wird eine über Verwaltung oder `/update` angeforderte Aktualisierung zurückgestellt: Der Nutzer erhält die Aufforderung, den Abschluss abzuwarten und erneut anzufordern. Offene redaktionelle Entwürfe müssen vor einem bewussten Neustart gespeichert werden. Automatische FTP-Updates aus `app.config` sind davon unabhängig und können einen laufenden Versand unterbrechen.

## Redaktion, Speichergrenzen und Lifecycle

Textfelder nutzen dieselbe Variantenkomponente mit Zeichenanzeige, erlaubten Platzhalter-Schaltflächen und ausdrücklich beschrifteter „Vereinfachter Vorschau · Beispieldaten, ohne Chatformatierung“. Platzhalter ersetzen die Auswahl bzw. werden am Cursor eingefügt; bei Platzmangel folgt ein verständlicher Hinweis. Entwürfe und Scrollpositionen bleiben beim Bereichswechsel erhalten. Schreibende Aktionen erhalten eine Anfragekennung. Nur die zugehörige Serverbestätigung beendet den ausstehenden Zustand; nach 20 Sekunden ohne Bestätigung erscheint ein Hinweis und der Entwurf bleibt erhalten. Eine kurze Inhaltsrevision verhindert, dass veraltete Entwürfe neuere Servertexte überschreiben. Konflikte werden angezeigt; „Aktuellen Serverstand laden“ verwirft ausschließlich den gewählten Entwurf nach Bestätigung. Während einer Speicheranfrage werden die betreffenden Eingaben geschützt. Bestätigungen für Versand und Update unterstützen Abbrechen, Escape und Fokusführung. Beim Schließen über Fertig oder Escape werden offene Änderungen weiterhin angezeigt; „Fertig“ ist kein globales Speichern. Die native Fensterschließfunktion wird von Knuddels verwaltet. Der Fuß zeigt bei Bedarf „Weitere Inhalte ↓“; der Inhalt besitzt eine schmale Scrollleiste. Das Verwaltungs-Popup ist im unterstützten Applet-Host vergrößerbar.

Bottexte, Newsletter und die vorhandenen Nachrichtenbereiche haben getrennte Repositories. Newsletter-Entwürfe und Historie werden in getrennten begrenzten Ereignissen übertragen. Nachrichteninhalte und eingesetzte Werte werden für KCode maskiert. Ein gemeinsames Budget begrenzt Momente, Hinweise, Werbung, Begrüßungen und Update-Vorankündigungen zusammen auf 30 öffentliche Nachrichten in 15 Sekunden.

Die beiden regelmäßigen Nachrichtenpläne laufen ausschließlich in der Root-Instanz. Gespeicherte zukünftige Termine überstehen einen Neustart; überfällige Termine werden im nächsten Minutentakt einmalig bei Belegung geprüft. Shutdown und Vorbereitung auf den Shutdown beenden beide Timer. Persönliche Newsletter-Abos und Begrüßungssperren werden bei Löschabläufen ausdrücklich bereinigt.

## Bewusst nicht benötigte Bereiche

OnlyMen besitzt keine Wettbewerbe, Geld-/Guthabenfunktionen oder bewerteten Spielabläufe. Entsprechende Verwaltungsbereiche und ein künstlicher Bewertungs-Testmodus wurden nicht eingeführt. Allgemeine Freigaben und Sperren wurden nur dort ergänzt, wo ein vorhandener Anwendungsfall besteht: den Partnerchanneln. Eine externe technische Fehlerübermittlung ist nicht eingerichtet. Versandfehler und technische Protokolle bleiben fachlich von vertraulichen Meldungen über Personen getrennt.

## Plattformabgleich und Prüfung

Die betroffenen Zugriffe wurden am 3. November 2026 mit den lokalen Referenzen und der aktuellen offiziellen Dokumentation abgeglichen: [User](https://developer.knuddels.de/docs/classes/User.html), [UserAccess](https://developer.knuddels.de/docs/classes/UserAccess.html), [RootAppInstance](https://developer.knuddels.de/docs/classes/RootAppInstance.html) [Client.HostFrame](https://developer.knuddels.de/docs/classes/Client.HostFrame.html) sowie [Benutzer und Nachrichten](https://github.com/knuddelsgmbh/UserApps/wiki/Benutzer-und-Nachrichten). Die API erlaubt private Online-Nachrichten und Post an Offline-Nutzer; `eachAccessibleUser` besitzt einen Abschluss-Callback.

Nach `npm run build --prefix project` prüft `npm test --prefix project` Rechte, Sessionbindung, Meldungsseiten, Begrüßungszeiten, wiederholte Beitritte, Abos, Widerruf während eines Versandlaufs, Online-/Postzustellung, Zustellfehler, Ereignisgrößen, Partnerpausen, Zeitpläne und Updateschutz. `npm run audit:platform --prefix project` prüft zusätzlich den Auslieferungsstand. `project/tools/testPlatformClient.js` prüft den echten Clientcode mit Edge und einer lokalen Plattformnachbildung; Playwright ist unter project/ als festgelegte Entwicklungsabhängigkeit enthalten. Ein echter Knuddels-Test und ein FTP-Upload sind getrennte Schritte.
Die HOG-Komponenten dienten als lokale Lesereferenz für Auswahl, Varianten, Entwürfe, Bestätigungen und Nachrichtenreihen. OnlyMen importiert keine HOG-Dateien. Öffentliche Begrüßungen bleiben auf aktive Teilnehmer mit Einwilligung beschränkt und beachten Wiederholungs- und Sichtbarkeitseinstellungen; diese bewusst beibehaltenen OnlyMen-Regeln stammen nicht aus der HOG-Referenz.
