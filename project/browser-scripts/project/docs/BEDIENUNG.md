# Installation und Bedienung

Diese Anleitung führt dich unter Windows Schritt für Schritt durch die Installation und tägliche Nutzung. Du brauchst keine Programmierkenntnisse, keine Konsole und kein Git oder Node.js.

**Version 1.0:** Extended Admincall, Extended EMS, Extended Photo Administration und Extended Forum. Die Versionsübersicht im Admincall-Fußbereich beschreibt alle vier Scripts; ausführliche Forum-Funktionen stehen im eigenen Abschnitt dieser Anleitung.

BrowserScripts ist der Bereich `project/browser-scripts` des privaten Repositories `PolaroidK/Knuddels`. Die vier fertigen Installationsdateien liegen direkt in **`project/browser-scripts/dist/Knuddels/`**, die bearbeitbaren Quellen in **`project/browser-scripts/project/src/`**. Für die Installation verwendest du immer die Dateien aus `dist/Knuddels/` des Bereichs.

## 1. Was du brauchst

Du brauchst einen aktuellen Browser mit kompatibler Userscript-Unterstützung. Das kann ein Manager wie [Tampermonkey](https://www.tampermonkey.net/) oder [Violentmonkey](https://violentmonkey.github.io/) sein, aber auch Orvonkey in einem entsprechend ausgestatteten Oryven-Stand. Darin importierst oder speicherst du die gewünschten Scripts. Die Verwaltung startet sie beim Öffnen einer passenden Knuddels-Seite. Die rekursive private Ordneranbindung ist mit [Oryven 1.0.89](https://github.com/YvesBerlin1990/Oryven-Updates/releases/tag/v1.0.89) veröffentlicht. Prüfe die tatsächlich verwendete Installation; eine persönliche Knuddels-/Manager-Abnahme wird dadurch nicht bestätigt.

Entscheidend sind die Schnittstellen: `@match`/`@include`, `@require`, `@resource`, `GM_info`, `GM_getResourceText`, für Admincall außerdem die synchronen Speicherfunktionen `GM_getValue`/`GM_setValue` und das callbackbasierte `GM_xmlhttpRequest` einschließlich der nötigen `@grant`-/`@connect`-Berechtigungen. Eine Verwaltung, die nur JavaScript einfügt oder ausschließlich andere API-Formen anbietet, genügt für Admincall und EMS nicht ohne Anpassung. [Offizielle Tampermonkey-Dokumentation](https://www.tampermonkey.net/documentation.php), [Violentmonkey-API](https://violentmonkey.github.io/api/gm/).

Die automatisierten Funktionstests laufen derzeit mit Edge und einer nachgebildeten Userscript-Umgebung. Sie sind kein Nachweis für jede Browser-/Manager-Kombination. Einzelne Menünamen und Importwege können abweichen.

| Datei | Name in der Scriptverwaltung | Verwendung |
| --- | --- | --- |
| [`dist/Knuddels/extended_admincall.js`](../../dist/Knuddels/extended_admincall.js) | Polaroid Extended Admincall | Zuerst installieren: Oberfläche und Hilfen bei der Meldungsbearbeitung. |
| [`dist/Knuddels/Extended_EMS.js`](../../dist/Knuddels/Extended_EMS.js) | Polaroid Extended EMS | Optional danach: zusätzliche Angaben in Suchergebnissen. |
| [`dist/Knuddels/Extended_Photo_Administration.js`](../../dist/Knuddels/Extended_Photo_Administration.js) | Polaroid Extended Photo Administration | Zunächst weglassen: gehört zur separaten Fotoverwaltung. |
| [`dist/Knuddels/Extended_Forum.js`](../../dist/Knuddels/Extended_Forum.js) | Polaroid Extended Forum | Unabhängig installieren: neue Oberfläche für das Forum. |

**Die JavaScript-Dateien nicht per Doppelklick starten.** Sie sind keine Windows-Programme. Du importierst sie in die Scriptverwaltung oder fügst dort ihren Text ein. Eine zusätzliche persönliche Windows-Release-Ablage ist für BrowserScripts nicht vorgesehen; die Installationsdateien kommen aus `dist/Knuddels/` beziehungsweise dem privaten Repository.

Installiert werden nur die gewünschten JavaScript-Dateien. Interne CSS-/JSON-Referenzen und Werkzeuge liegen unter `project/`. Admincall und Forum enthalten ihre Darstellung bereits selbst. Für diesen Installationsweg brauchst du keine separaten CSS-Dateien einzubinden. Extended Forum benötigt die synchronen Speicherfunktionen `GM_getValue`/`GM_setValue` und lädt keine Bibliotheken nach. Eine erstmals angeforderte Markierung auf einer unbekannten geschlossenen Folgeseite kann einen einzelnen lesenden Abruf des Themenanfangs auslösen; Einzelheiten stehen im Abschnitt zur Sammlung.

## 2. Installation vorbereiten

Bereite das Browserprofil vor, mit dem du Knuddels nutzt:

1. Öffne den Browser in dem Profil, mit dem du Knuddels nutzt.
2. Öffne die Scriptverwaltung über ihr Erweiterungsmenü oder die integrierte Browserfunktion.
3. Öffne die Liste installierter Scripts, häufig **Dashboard** oder **Übersicht** genannt.
4. Prüfe, ob für dieselbe Funktion bereits ein Script aktiv ist.
5. Vermeide doppelte Installationen und gleichzeitig aktive Scripts, die dieselben Seitenbereiche verändern.
6. Lade geöffnete Meldeseiten mit **Strg + R** neu.

Das Löschen einer lokalen Projektdatei entfernt keine installierte Scriptkopie. Bei ausdrücklich verbundenen privaten GitHub-Quellen gilt zusätzlich deren Abgleichvertrag: Ein vollständig nachgewiesener entfernter Quellpfad kann eine lokale Installation entfernen. Die sichere Reihenfolge für einen Pfadumzug steht in Abschnitt 13.

Wenn noch keine Scriptverwaltung eingerichtet ist, beginne mit dem nächsten Abschnitt.

## 3. Userscript-Verwaltung einrichten

1. Wähle eine Verwaltung, die dein Browser unterstützt und die die Schnittstellen aus Abschnitt 1 bereitstellt.
2. Nutze bei einer Erweiterung den offiziellen Downloadweg des Herstellers: [Tampermonkey](https://www.tampermonkey.net/) oder [Violentmonkey](https://violentmonkey.github.io/get-it/). Wähle dort deinen Browser aus. Bei integrierter Unterstützung öffne stattdessen dessen Scriptverwaltung.
3. Installiere beziehungsweise aktiviere die Verwaltung gemäß ihrer Anleitung.
4. Öffne die Scriptübersicht und prüfe, dass sie erreichbar ist. Ein Erweiterungssymbol kannst du bei Bedarf anheften.

In Oryven öffnest du über **Einstellungen → Funktionen → Erweiterungen entdecken** die Seite `oryven://erweiterungen`. Aktiviere dort Orvonkey und öffne seine Scriptverwaltung. Orvonkey kann auch später wieder deaktiviert werden.

Installiere nur eine aktive Kopie jedes Scripts. Mehrere Manager dürfen dieselben Scripts nicht gleichzeitig auf derselben Seite ausführen.

## 4. Ausführung und Websitezugriff erlauben

1. Öffne die Erweiterungs- oder Script-Einstellungen deines Browsers.
2. Prüfe, dass die gewählte Verwaltung eingeschaltet ist.
3. Erlaube ihr den Zugriff auf die passenden Knuddels-Seiten und bestätige benötigte Scriptberechtigungen.
4. Falls der Browser zusätzliche Userscript-Ausführungsrechte verlangt, richte sie nach der aktuellen Anleitung deiner Verwaltung ein. Tampermonkey dokumentiert dies für betroffene Chromium-Browser in der [Berechtigungshilfe](https://www.tampermonkey.net/faq.php#Q209). Diese Einstellung ist keine allgemeine Voraussetzung jedes Browsers.
5. Lade die Knuddels-Seite neu.

Eine Beschränkung des Websitezugriffs auf „Beim Klicken“ kann den automatischen Start verhindern.

Für den folgenden Weg durch Kopieren und Einfügen musst du keinen Zugriff auf lokale Datei-URLs aktivieren.

## 5. Den Scripttext öffnen und kopieren

Wähle einen der beiden Wege.

### Weg A: Von deinem Computer

1. Drücke **Windows + E**, um den Datei-Explorer zu öffnen.
2. Klicke oben in die Adresszeile.
3. Füge den folgenden Ordnerpfad ein und drücke **Enter**:

   ```text
   %USERPROFILE%\Documents\GitHub\Knuddels\project\browser-scripts\dist\Knuddels
   ```

4. Suche `extended_admincall.js`.
5. Rechtsklick auf die Datei → **Öffnen mit → Editor**. Je nach Windows-Menü liegt die Auswahl unter **Weitere Optionen anzeigen**. Ein anderer reiner Texteditor funktioniert ebenfalls.
6. Klicke in den Text und drücke **Strg + A**, danach **Strg + C**.

Der vollständige Scripttext ist jetzt in der Zwischenablage. Verändere die Datei dabei nicht.

### Weg B: Von GitHub

1. Öffne [PolaroidK/Knuddels](https://github.com/PolaroidK/Knuddels).
2. Melde dich mit deinem berechtigten GitHub-Konto an. Das Repository ist privat.
3. Öffne den Ordner **project → browser-scripts → dist → Knuddels** und darin `extended_admincall.js`.
4. Klicke auf **Raw**, um den reinen Dateiinhalt zu öffnen.
5. Klicke in den Text und drücke **Strg + A**, danach **Strg + C**.

Bei „404“ prüfe Anmeldung und Repository-Zugriff. Kopiere keine Fehlerseite. Falls Raw nicht funktioniert, verwende Weg A.

**Prüfpunkt:** Der kopierte Text beginnt mit `// ==UserScript==`. Er enthält keine GitHub-Navigation oder HTML-Fehlerseite.

## 6. Polaroid Extended Admincall speichern

1. Öffne die Scriptverwaltung in deinem Browser.
2. Falls sie einen Dateiimport anbietet, importiere `extended_admincall.js` aus `dist/Knuddels/`. Andernfalls wähle **Neues Script erstellen** beziehungsweise den entsprechenden Befehl.
3. Ersetze im Scripteditor den gesamten Beispielcode durch den vollständigen kopierten Text.
4. Prüfe am Anfang die Zeile mit `@name`: Dort muss **Polaroid Extended Admincall** stehen.
5. Speichere über die Editorfunktion; viele Manager unterstützen **Strg + S**.
6. Öffne die Scriptübersicht wieder und prüfe, dass **Polaroid Extended Admincall** genau einmal vorhanden und eingeschaltet ist.

Den Text nicht unter den Beispielcode hängen und nicht zweimal einfügen. Import und Editor hängen von der gewählten Verwaltung ab. Bei Tampermonkey ist der Editorweg in der [offiziellen Installationshilfe](https://www.tampermonkey.net/faq.php?q=Q102) beschrieben.

## 7. Erster Start

1. Öffne das Knuddels-Meldesystem über deinen gewohnten Zugang.
2. Melde dich mit deinem Knuddels-Account an.
3. Öffne die Meldungsübersicht oder eine für dich zugängliche Meldung.
4. Lade mit **Strg + R** neu und warte, bis die Seite fertig geladen ist.
5. Öffne auf dieser Seite das Menü der Scriptverwaltung.
6. Prüfe, ob **Polaroid Extended Admincall** als passendes Script angezeigt wird und eingeschaltet ist.
7. Prüfe die Seite: Admincall gestaltet sie um und ergänzt unter anderem **Einstellungen** in der Navigation. In einer bearbeitbaren Meldung können zusätzliche Makro- und Textbuttons erscheinen.

**Es gibt keinen eigenen Startknopf und kein separates Programmfenster.** Das Script startet beim Laden passender Seiten. Auf GitHub, einem neuen Browser-Tab oder der normalen Knuddels-Startseite muss keine Änderung sichtbar sein.

Die Seitenregeln beziehen sich auf HTTPS-Seiten unter Knuddels mit dem Pfad `/ac/`. Verwende deinen bestehenden Zugang; hier wird keine persönliche Login-Adresse vorgegeben.

Probiere bei der ersten Ansicht keine Makros oder Maßnahmen durch wahlloses Anklicken aus: Einige Buttons füllen echte Formularfelder vor. Die Anzeige im Menü der Scriptverwaltung bestätigt noch nicht, dass alle Funktionen fehlerfrei laufen.

## 8. Einfache Einstellungen für den Einstieg

1. Klicke im Meldesystem auf den ergänzten Link **Einstellungen**.
2. Öffne **Allgemein**.
3. Wähle zunächst diese Werte:

| Einstellung | Startwert | Zweck |
| --- | --- | --- |
| Aktualisierung Übersicht | Nein | Kein automatisches Neuladen beim ersten Kennenlernen. |
| Maßnahmen filtern | Nein | Maßnahmen zunächst so sehen, wie das Meldesystem sie anbietet. |
| Deepl Übersetzer verwenden | Nein | Keine Übersetzung für den Einstieg erforderlich. |
| Manuelle Übersetzung je Zeile | Nein | Zusätzliche Übersetzungsbuttons bleiben aus. |
| DeepL-API-Schlüssel | Leer | Für die normale Nutzung nicht benötigt. |

4. Öffne **Darstellung**.
5. Wähle bei **Darstellungsmodus** den Wert **Light**, wenn du eine helle Seite möchtest. Ohne vorhandene Einstellung startet das Script mit **Dark**.
6. Die genannten Auswahlfelder werden beim Ändern gespeichert. Du brauchst dafür keinen allgemeinen Speichern-Knopf.
7. Kehre zur Meldung zurück und lade sie neu, damit die Änderungen dort wirksam werden.

Importiere für den ersten Start keine Einstellungsdatei. `settings.example.json` ist vom API-Schlüssel bereinigt, enthält aber weitere Vorgaben wie Maßnahmenfilter und automatische Aktualisierung. Die kleine manuelle Einrichtung ist übersichtlicher.

**Standard laden** unter **Verwarntexte** setzt die Warntexte auf den im Script enthaltenen eigenen Standard zurück. Dafür ist kein Download und kein GitHub-Zugang nötig. Der allgemeine Einstellungsreset setzt zusätzlich die eigenen Einstellungen zurück; Kommentarentwürfe und fremde Website-Daten bleiben erhalten.

### Nachrichten und Kommentare pflegen

Die Verwarntexte enthalten 20 AE-Themen, neun normale Themen sowie die Vorlagen **3. Verstoß nicht erkennbar / nicht selbst** und **Fakenickerstellung**. Pro Thema öffnet **✏️** getrennte Felder für Anzeigename, Gruppe, Erklärung, Benennung, Verwarnungsnachricht, langen Meldekommentar beziehungsweise Sanktion und kurze Maßnahme. **Übernehmen** speichert die Bearbeitung, **Abbrechen** verwirft sie. Die gemeinsame AE-Kommentarvorlage ist darüber separat bearbeitbar; KCode-Überschriften und die angezeigten Platzhalter müssen erhalten bleiben.

**Misandrie / Männerhass** steht unter **Diskriminierung und Herabwertung** direkt neben **Misogynie / Sexismus**. Admincall 1.0 ergänzt das Thema einmalig in vorhandenen aktuellen Sammlungen und älteren aktuellen Exporten, in denen es noch fehlt. Eigene Texte, Themen und Löschungen anderer Themen bleiben erhalten. Wenn du das neue Thema anschließend bearbeitest oder löschst, bleibt auch diese Entscheidung erhalten.

Nachrichten verwenden `#` für einen Chatumbruch und `##` für einen Absatz. Im langen Fallkommentar stehen echte Zeilenumbrüche. Bestehende Zeichen wie `°E°`, `°r°`, `\_`, Chatlinks und `{user}` beibehalten; `{user}` wird beim Verwenden durch den aktuell Gemeldeten ersetzt.

Für den **vollständigen Makrobefehl gelten höchstens 500 Zeichen**: `/macro warn:`, Empfängernick, Kurzcomment, beide `|`-Trenner und Nachricht zählen gemeinsam, einschließlich Leerzeichen, Backslashes und KCode. Wie viel Platz für die Nachricht bleibt, hängt daher von Nick und Kurzcomment ab. Die Nachricht darf zusätzlich höchstens **vier Zeilenumbrüche** enthalten. `##` zählt als zwei Umbrüche; echte Zeilenumbrüche werden beim Kopieren ebenfalls mitgezählt. Die Prüfung erfolgt nach dem Ersetzen von `{user}` und der Umwandlung echter Umbrüche. Bei einer Überschreitung öffnet sich die Nachricht zur Bearbeitung; Kopie und Formularübernahme warten auf deine Korrektur. Es wird nichts abgeschnitten. Zeichenpaare wie Emojis zählen vorsichtig als zwei Zeichen. Die Grenze entspricht der Auskunft des Chatbutlers James für Macros. Alle Standardvorlagen passen mit einem 20 Zeichen langen Nick und dem normalen Kurzcomment hinein. Zusätzliche Maßnahmen verlängern den Kurzcomment. Beim ersten Start ersetzt das Script ausschließlich unveränderte frühere Standardnachrichten. Eigene Texte bleiben erhalten und werden bei Überlänge zur Korrektur geöffnet.

Admincall 1.0 passt gespeicherte Vorlagen mit älterer Absatzformatierung einmalig an: Mehrfache Umbrüche werden zusammengeführt und bei Bedarf überzählige Absatzgrenzen durch Leerzeichen ersetzt. Der Wortlaut, eigene Themen, Löschungen und sämtliche Kommentartexte bleiben erhalten. Spätere eigene Änderungen werden nicht erneut automatisch formatiert, sondern vor dem Kopieren geprüft. Ein Export vor dieser Formatkorrektur erhält dieselbe einmalige Anpassung beim Import; **Standard laden** setzt die ganze Sammlung auf die mitgelieferten Vorlagen zurück.

Bei der ersten Umstellung werden bisherige gespeicherte Warntexte vollständig durch den abgestimmten neuen Standard ersetzt, einschließlich alter persönlicher AE-Texte. Danach bleiben eigene Bearbeitungen auch beim Neustart erhalten. Der Export unter **Verwarntexte** sichert die vollständige aktuelle Sammlung mit Formatversion und Standardrevision. Nur dieses aktuelle Format lässt sich wieder importieren. Alte Exporte werden mit einem Hinweis abgewiesen und ändern keine aktiven Vorlagen; gewünschte eigene Anpassungen bitte im neuen Standard neu eintragen.

Admincall speichert Einstellungen und Vorlagen lokal in der Scriptverwaltung (`GM_getValue` und `GM_setValue`). Bereits vorhandene Website-Einstellungen werden beim ersten Lesen übernommen. Die Oberfläche schreibt keine Änderung in `project/src/Warntexts_default.json` im Repository. Dauerhafte gemeinsame Standards werden dort separat gepflegt und neu gebaut. Fallbezogene Entwürfe bleiben weiterhin im Website-Speicher. Einstellungsdateien können persönliche Angaben und API-Schlüssel enthalten; sie gehören nicht ins Repository.

Die Textpflege in einer isoliert aufgenommenen schmalen Ansicht mit synthetischen Angaben:

![Verwarntexte mit getrennten Bearbeitungsfeldern und eingebettetem Standard](screenshots/admincall-textstandard.png)

## 9. Polaroid Extended EMS optional ergänzen

Wenn Admincall läuft, kannst du die Suchhilfe hinzufügen:

1. Öffne `Extended_EMS.js` aus dem Ordner `dist/Knuddels` im Texteditor oder auf GitHub über Raw.
2. Kopiere den gesamten Text mit **Strg + A**, **Strg + C**.
3. Öffne in der Scriptverwaltung **Neues Script erstellen** oder den entsprechenden Importbefehl.
4. Ersetze den gesamten Beispielcode durch diesen Text.
5. Kontrolliere `@name`: Dort muss **Polaroid Extended EMS** stehen.
6. Speichere mit **Strg + S** und aktiviere den Eintrag im Dashboard.
7. Öffne im Meldesystem die Suche. Der Seitenpfad enthält `ac_search.pl`.
8. Suche zunächst nach genau **einem Nicknamen**, keiner durch Kommas getrennten Liste.
9. Warte nach dem Laden der Ergebnisse kurz. Das Script ruft verlinkte Meldungen im Hintergrund ab.
10. Warte auf die Übersicht über geprüfte Seiten und Profildaten. Währenddessen sind die Ergebnisse ausdrücklich vorläufig.

Die Ergebnistabelle hat acht Spalten in dieser Reihenfolge:

1. **Meldenummer / Priorität**
2. **Meldungstyp**
3. **Gemeldeter Nick / Accountstatus**
4. **Geschlecht / Alter**
5. **Minuten / Registrierung**
6. **Gestartet**
7. **Bewertung / letzter Bearbeiter**
8. **Meldungsstatus**

Meldungsstatus und Start stehen getrennt. Vorhandene Fallverweise, Prioritäten und Bearbeiterangaben bleiben erhalten. Der Accountstatus steht ausgeschrieben beim Nick, beispielsweise **Status: Stammi**; die bisherigen Nickfarben dienen zusätzlich zur Orientierung. Geschlecht und Alter lauten etwa **männlich** und **40 Jahre**, die übrigen Angaben **Minuten: 12.345** und **Registriert: 01.01.2010, 12:34**. Fehlende Einzelwerte erscheinen als **Nicht angegeben** und verhindern die übrigen Profildaten nicht. In schmalen Ansichten scrollst du innerhalb der Tabelle horizontal; der Bereich lässt sich auch fokussieren und mit den Pfeiltasten bewegen.

Die Übersicht prüft sämtliche verknüpften Suchseiten unter denselben Suchbedingungen. Nach vollständiger Zuordnung steht dort beispielsweise **Nicks: 5 · Meldungen: 18 · Seiten: 3 von 3 geprüft**. Derselbe korrekt zugeordnete gemeldete Nick zählt über alle Meldungen nur einmal. Kanonisch gleiche Unicode-Schreibweisen und Groß-/Kleinschreibung werden beim Vergleich normalisiert; innere Leerzeichen und Sonderzeichen bleiben erhalten. Melder mit derselben E-Mail werden nicht als Gemeldete übernommen.

Bei einer Nick-Suche mit **als egal**, als Melder oder als Bearbeiter zeigt die Tabelle den tatsächlich Gemeldeten des jeweiligen Falls. Der gesuchte beteiligte Nick muss dabei nicht selbst gemeldet worden sein. Nur wenn die Rollenauswahl ausdrücklich **Gemeldete(r)** lautet, muss der gemeldete Nick zusätzlich dem Suchnick entsprechen. Die Rolle wird aus der ausgewählten Beschriftung gelesen; ohne eindeutige Rollenauswahl wird der Suchnick nicht als Gemeldeter vorausgesetzt. Mehrdeutige Gemeldetenprofile bleiben **Nicht zuordenbar**. Der E-Mail-Abgleich bleibt bestehen. Eine Änderung der Nick-Rollenauswahl bricht die laufende Auswertung ebenso ab wie eine Änderung des Suchtextes.

Solange Daten fehlen, lautet die Anzeige beispielsweise **Bisher 3 Nicks erfasst – Auswertung läuft**. **Auswertung unvollständig** zeigt nur einen Zwischenstand, keine fertige Nick-Gesamtzahl. In den Zeilen bleiben **Wird geladen …**, **Nicht zuordenbar** und **Abruf fehlgeschlagen** unterscheidbar. Eine verweigerte Antwort oder Loginseite ist kein leeres geprüftes Profil. Bei einem Fehler kannst du die Suche erneut ausführen oder die Seite neu laden. Eine tatsächlich vollständig gelesene leere Suche zeigt null Nicks und Meldungen.

Die Angaben stammen aus den abgerufenen Meldungen. Das ist keine automatische Live-Prüfung des Profils und kein Nachweis einer falschen Altersangabe. E-Mail-Suche ist ebenfalls vorgesehen; ein einzelner Nick ist der einfachste erste Funktionstest. Nicks und E-Mail-Suchkennungen werden vollständig und rollenbezogen zugeordnet. Es gibt keinen Zeichenfilter: Alle vom Meldesystem gelieferten Sonderzeichen, etwa ä, ö, ü, ß, `&`, `+`, `$` oder `§`, bleiben erhalten. Bekannt beschädigte Darstellungen des Wortes „männlich“ werden ausschließlich im Geschlechtsfeld korrigiert; es findet keine pauschale erneute Dekodierung von Namen oder Antwortseiten statt.

Änderst du die Suche oder wechselst die Seite, werden laufende Abrufe abgebrochen. Alte Antworten dürfen weder eine neue Suche noch eine geänderte Zeile überschreiben. Auch bei wiederholter Initialisierung oder bereits vorhandenen Zusatzspalten bleibt die Tabelle achtspaltig. Nach der Rückkehr zu einer vom Browser zwischengespeicherten Seite wird die Auswertung neu gestartet.

![EMS mit acht deutschen Spalten, ausgeschriebenem Status und seitenübergreifender Übersicht](screenshots/ems-suchergebnisse.png)

Admincall und EMS können gemeinsam aktiviert werden. Das Zusammenspiel wurde mit vollständigen gebauten Scripts auf isolierten synthetischen Suchseiten geprüft, einschließlich schmaler Ansichten und erneuter Initialisierung. Das bestätigt keine praktische Abnahme deiner echten Knuddels-Seite oder jeder Scriptverwaltung. Bei Problemen mit der Suche zunächst nur EMS ausschalten und neu laden.

## 10. Fotoverwaltung bei Bedarf verwenden

`Extended_Photo_Administration.js` installierst du bei Bedarf wie in Abschnitt 6. Für den Admincall-/EMS-Einstieg ist es nicht erforderlich. Es ergänzt passende Verwaltungs-, Profil- und Einzelbildseiten unter `photo.knuddels.de`.

### Fotoentscheidungen und Bot-Makro

In der Profilfotoverwaltung wählt ein Bildklick **Ok** ausschließlich beim angeklickten Foto. **Bot** kopiert `/macro bot:NICK` für dessen Nick und setzt nach bestätigter Kopie die vorhandene Auswahl **FakeAttemptProfile**. Eine kurze Meldung bestätigt die Kopie; bei verweigertem oder ausbleibendem Zwischenablagezugriff erscheint ein Fehler und die Auswahl bleibt erhalten. Leerzeichen und Sonderzeichen im Nick bleiben bestehen. Während der Kopie manuell geänderte Gründe werden nicht überschrieben.

Beide Hilfen senden keine Bewertung ab. Alle vom Formular angebotenen Ablehnungsgründe bleiben manuell wählbar. Die KI-Prüfung ändert keinen Grund. Die orange Altersmarkierung verwendet ausschließlich ein vorhandenes angegebenes Alter unter 18; sie schätzt kein Alter und ergänzt keinen U18-Text. Vorhandene Google-/Yandex-Suchlinks bleiben nutzbar. Größere Bildvarianten ändern nur den Bildpfad; ist eine Variante nicht verfügbar, wird das Ausgangsbild verwendet.

### KI-Prüfwert unter dem Foto

**KI prüfen** ist beim Profilfoto, geöffneten Einzelbild und in den passenden administrativen Profil-/Albumansichten verfügbar. In der öffentlichen Albumübersicht `photos-album.html` gibt es keinen KI-Check. Die administrative Albumkontrolle bleibt davon unabhängig.

Nach dem Klick steht zunächst **Prüfung läuft …**, bei einem weiteren Dienstversuch **Prüfung wird wiederholt …**. Das Ergebnis erscheint kompakt unter dem Foto, beispielsweise **KI-Prüfwert 0,04 % ⓘ**. Darunter steht **Niedriger Prozentwert** (unter 50 %, grün), **Mittlerer Prozentwert** (ab 50 %, gelb) oder **Hoher Prozentwert** (ab 70 %, rot). Verwendet wird ausschließlich der gültige Score der Klasse `ai_generated`, multipliziert mit 100 und auf zwei Nachkommastellen angezeigt. Die Grenze richtet sich nach dem ungerundeten Score.

Der Info-Tooltip erklärt: Je höher der Wert, desto stärker stuft der Dienst das Bild als KI-generiert ein. Das ist ein Prüfhinweis, kein Echtheitsnachweis. Insbesondere beweist ein mittlerer Wert keine Bildbearbeitung. Die Fotoentscheidung bleibt bei dir.

![KI-Prüfwert mit neutraler Einordnung unter einem synthetischen Testbild](screenshots/foto-ki-pruefwert.png)

### Übertragung, Fehler und Wiederholen

Erst **KI prüfen** lädt das Bild für die externe Prüfung und übermittelt es an `plugin.hivemoderation.com/api/v1/image/ai_detection`. Dabei werden die bereits vorhandenen Vermittlungsserver in dieser Reihenfolge verwendet: `proxy.hovida.de`, `proxy.mein-chatserver.de`, `quizgame.bplaced.net/proxy` und `hproxy.kntools.de`. Bei einem Dienstfehler folgt automatisch der nächste, jeder höchstens einmal pro Prüfung. Nach einem gültigen Erfolg erfolgt kein weiterer Upload. Die Funktion ist ein externer Bildtransfer; Verfügbarkeit und Ergebnisqualität der Gegenstellen werden durch lokale Tests nicht bestätigt.

Bild- und Dienstabrufe haben je Versuch ein Zeitlimit von zwölf Sekunden. Ein nicht ladbares Ausgangsbild wird getrennt von einem nicht erreichbaren oder ungültig antwortenden Prüfdienst gemeldet. HTTP-Fehler, HTML-/Loginantworten, ungültiges JSON, fehlende Klasse oder Scores außerhalb 0–1 ergeben keinen Prozentwert. Nach Erfolg oder Fehler kannst du mit **Erneut prüfen** einen neuen Durchlauf starten.

Bei Bild-, Quell- oder Hashwechsel werden Ergebnis und gelbe/rote Markierungen entfernt, laufende Prüfungen abgebrochen und verspätete Antworten verworfen. Jedes neue Bild braucht seine eigene Prüfung. Die automatisierten Nachweise verwenden ausschließlich synthetische Bilder und simulierte Antworten in einem isolierten Browser; echte Fotos, Konten und Moderationsaktionen wurden dafür nicht verwendet.

## Forum eigenständig verwenden

Importiere `Extended_Forum.js` als **Polaroid Extended Forum** und öffne das Knuddels-Forum neu. Das Script läuft ausschließlich unter `https://forum.knuddels.de/`. Du brauchst dafür weder Admincall noch EMS. Zugang und Berechtigungen des vorhandenen Forenkontos gelten unverändert.

Die Übersicht nutzt die verfügbare Fensterbreite. Es gibt eine kompakte Kopfzeile, die vorhandene Navigation und eine platzsparende Leiste mit Filtern, Suche und Sortierung. Auf schmalen Fenstern brechen diese Bedienelemente um. Oben wählst du unter **Darstellung** zwischen **Wie System**, **Hell** und **Dunkel**. Die Farben entsprechen den vorhandenen BrowserScripts. Ankündigungen stehen separat; angeheftete Themen erscheinen zunächst geöffnet vor den Diskussionen und lassen sich bewusst einklappen. Ein Schloss bedeutet weiterhin „geschlossen“ und wird nicht als Gelesen-Kennzeichnung ausgelegt.

In der Forenübersicht stehen Statussymbole getrennt vom Titel. Titel und Beschreibung erhalten mehr Platz als die beschrifteten Kennzahlen. Auf schmalen Ansichten rücken die Zahlen unter den Text; sie bleiben ebenso wie der vollständige Titel des letzten Beitrags sichtbar. Kontolinks, Autorennamen, Antwort-/Zitat-Schaltflächen und der Antworteditor verwenden lesbare Farben im gewählten Theme.

**Alle Themen**, **Ungelesen**, **Wichtig**, **Lokal gemerkt**, die Suche und die eigene Sortierauswahl betreffen ausschließlich die geladenen Themen der aktuellen Seite. **Wichtig & neu zuerst** berücksichtigt eigene Wichtig-Markierungen und echte neue Beiträge innerhalb der jeweiligen Themengruppe. Ankündigungen und angeheftete Themen bleiben getrennt. Die normale Seitennavigation und die serverseitigen Anzeigeoptionen bleiben erhalten. Der zusätzliche Bereich **Sortierung im Forum für alle Seiten** enthält die ursprünglichen Sortierlinks. Unbekannte native Zeilen bleiben sichtbar.

Mit dem Stern beziehungsweise **Merken** speicherst du ein Thema lokal. **Gemerkte Themen** in der Kopfzeile öffnet deine vollständige Sammlung von jeder Forumseite aus. Dort findest du auch eigene wichtige Themen und Beiträge; die Links führen direkt zum Thema beziehungsweise Beitrag. Einträge lassen sich einzeln entfernen. Ältere Einträge ohne Titel zeigen zunächst ihre Kennung; sobald das Thema wieder angezeigt wird, ergänzt das Script den Titel.

Mit **!** in der Themenliste beziehungsweise **Wichtig** am Thema oder Beitrag setzt du eine persönliche Wichtig-Markierung. Eigene wichtige Themen und echte neue Beiträge erhalten eine sichtbare Hervorhebung; zum ersten wichtigen oder neuen Beitrag auf der Seite gibt es einen Sprunglink. Der Filter **Wichtig** umfasst außerdem native Ankündigungen und angeheftete Themen. Ein Schloss oder eine Bewertung macht ein Thema nicht automatisch wichtig oder neu.

Diese Funktionen sind unabhängig von **beobachteten Themen** und Benachrichtigungen im Forum. Gespeichert werden die Darstellung, je höchstens 500 Merk-, wichtige Themen- und wichtige Beitragskennungen sowie deren Themenüberschriften mit maximal 240 Zeichen. Eine begrenzte Zuordnung hält die Markierung auf Folgeseiten beim selben Thema. Es werden keine Beitragsinhalte, Profile oder Kontodaten gespeichert. Nur wenn du erstmals ein geschlossenes Thema von einer unbekannten Folgeseite aus markierst, liest das Script einmal dessen Themenanfang zur sicheren Zuordnung. Ohne deine Markierungsaktion gibt es keinen zusätzlichen Abruf. Die Sammlung bleibt im Speicher der Scriptverwaltung und wird nicht mit anderen Geräten synchronisiert. Die gesamte Sammlung lässt sich über den Scriptmanager-Eintrag `forum.preferences.v1` zurücksetzen. Bei fehlendem oder verweigertem Speicher bleibt die Bedienung auf der geöffneten Seite möglich und ein Hinweis nennt die Einschränkung.

In der Themenansicht stehen Merken, Wichtig und die Sprunglinks in einer gemeinsamen Leiste. Jeder Beitrag hat einen kompakten Kopf mit Name, Profilangaben und beschrifteten Aktionen. Standardzitate folgen der gewählten hellen oder dunklen Darstellung. Profilangaben und Signaturen lassen sich bei Bedarf aufklappen. Die Antwort-, Zitat-, Melde-, Bewertungs- und Beobachtungsaktionen des Forums bleiben verfügbar, ebenso dein Editorentwurf. Der Sprung zum ersten neuen Beitrag erscheint bei einer ausdrücklichen Neu-Kennzeichnung auf der aktuellen Seite.

Farbflächen in Beiträgen, Menüs und Tabellen übernehmen die gewählte Forum-Darstellung, auch wenn die Farben aus einer CSS-Klasse stammen. Dekorative Bildköpfe können den Farbton des Themes übernehmen. Bilder, Links und die Tabellenanordnung bleiben erhalten. Gestaltete Überschriften mit vertikalen Abständen bekommen ihren eigenen Platz. Unlesbare Schrift wird anhand des Hintergrunds korrigiert. Breite Inhalte kannst du innerhalb des Beitrags horizontal scrollen.

Die vollständigen Editoren für neue Themen und Antworten behalten Betreff, native Formatierung, Icons, Optionen und Vorschau. Suche und Suchtreffer ordnen sich auf schmalen Fenstern untereinander an. Die frühe Farbanpassung startet bereits beim Seitenaufbau; der Inhalt wird nach dem Umbau freigegeben, bei einem stockenden Aufbau spätestens nach zwei Sekunden.

![Forum-Themenansicht mit formatierten Infokarten, lesbaren Farben und beschrifteten Beitragsaktionen](screenshots/forum-themenansicht.png)

Die Aufnahmen und automatisierten Tests verwenden künstliche Daten in einem isolierten Edge-Profil. Die tatsächliche Installation im persönlichen Chrome-/Orvonkey-Profil und eine vollständige Live-Abnahme sind getrennte Schritte. Nach dem Abschalten des Scripts stellt ein Neuladen die ursprüngliche Seite wieder her.

## 11. Tägliche Nutzung

1. Öffne dein übliches Browserprofil.
2. Öffne das Meldesystem und melde dich an.
3. Öffne eine Meldung oder Suche.
4. Die aktivierten Scripts starten automatisch auf den passenden Seiten.

Du brauchst weder den Projektordner zu öffnen noch Scripttext erneut einzufügen. Prüfe die erzeugten Texte und Formularwerte vor der abschließenden Übernahme.

### Bewertung und Verwarnung

1. Öffne **Bewertung / Typänderung vornehmen** und bestätige oder korrigiere den Meldungstyp. Öffnen, Typbestätigung und **Berechtigt** erzeugen noch keinen Kommentar.
2. Öffne **Verwarnung** neben den vorhandenen Makros und **Wiedervorlage**. Das begrenzte, scrollbar gehaltene Menü enthält alle normalen und AE-Themen mit Gruppen und kurzen Erklärungen. Enter oder Leertaste öffnet es, Pfeiltasten wechseln den Eintrag, Escape schließt es.
3. Wähle das konkrete Thema. Es setzt **Berechtigt**, die Verwarnungsmaßnahme und den passenden Meldekommentar. Normale Themen erzeugen ihren eigenen Kommentar. Ein AE-Thema erzeugt die vollständige AE-Struktur einschließlich Benennung und ausgeschriebenem, themenbezogenem Sanktionstext.
4. Ergänze Zitat, Benennung, eigene Vorgeschichte und sonstige Angaben. Die lange Sanktion ist unabhängig von der kurzen Maßnahme bearbeitbar. Die fallbezogene Nachricht kannst du unter **Verwarnungsnachricht bearbeiten** ändern; bei normalen Themen ist die Benennung separat über dem Kommentar bearbeitbar.
5. Wähle erst danach **Eingaben übernehmen**. Das Script prüft den kurzen Admincomment und kopiert genau einen Befehl im Format `/macro warn:NICK|COMMENT|MESSAGE`. Empfänger und `{user}` sind der aktuell Gemeldete. Das Makro liefert den Betreff „Verwarnung“. Die Nachricht wird nicht automatisch im Chat abgesendet.

Beim Themenklick wird noch nichts kopiert. Die native Formularübernahme wartet auf das bestätigte Kopieren. Ein Doppelklick startet keinen zweiten Vorgang; unveränderte, bereits übernommene Eingaben werden nicht nochmals kopiert. Ändert sich der Fall oder die Eingabe während des Kopierens, wird die alte Seitenübernahme verworfen. Bei verweigertem Zwischenablagezugriff erscheint ein Fehler; erlaube den Zugriff und wähle erneut **Eingaben übernehmen**. Nur ein bestätigter Erfolg zeigt den kurzen Hinweis, etwa **Macro Warn Ableismus & Gewaltandrohung übernommen**. Auf der Folgeseite kann derselbe Hinweis einmalig wieder erscheinen; der vollständige Befehl wird nicht als großer Toast eingeblendet.

Der AE-Kurzcomment lautet beispielsweise `4. AE-Verstoß in 2026 - Ableismus - VW & Aufklärung - MS: *1.234.567.890`. Die fertige Benennung einschließlich eigener Kombinationen wird übernommen. Ein normaler Profilfall ergibt beispielsweise `Messengerwerbung (Profil) - Tabs gesperrt - VW - MS: *1.234.567.890`. Normale Themen erhalten ihre passende kurze Maßnahme; eine abgewählte Profilmaßnahme wird nicht als durchgeführt behauptet. BWS wird nicht in den Kurzcomment aufgenommen. Bei **Maßnahmen durch andere Meldung bereits getroffen** entsteht kein eigenes Verwarnungsmakro. Zusätzliche `/m`- oder `/comment`-Befehle entstehen bei dieser Verwarnung nicht.

Der Kurzcomment muss **10–120 Zeichen** haben. Nur bei einem tatsächlich ungültigen Wert erscheint die gezielte Korrektur mit Zeichenanzahl und dem vollständigen Vorschlag. Es gibt keine stille Kürzung; die lange Fallbeschreibung bleibt unverändert. Das Pipe-Zeichen `|` ist in Empfänger, Kurzcomment und Nachricht als Makrotrenner reserviert. Ein Fehler in der Nachricht führt direkt zu deren Bearbeitungsfeld. Echte Nachrichtenumbrüche werden als `#` in den Chatbefehl übernommen; bestehender KCode, `\_`, Rauten und wörtliche Backslashes bleiben erhalten.

### Makros mit Knuddels QuickKeys tippen

Die optionale Windows-Anwendung [Knuddels QuickKeys](https://github.com/PolaroidK/Knuddels/tree/main/project/quickkeys),
der Bereich `project/quickkeys` desselben Repositories, ergänzt BrowserScripts um eine eigene Makrotaste.
Sie steht im Reiter **Tastaturhelfer**, standardmäßig auf **Alt+Einfg**. Die
Kombination lässt sich dort unabhängig von den normalen QuickKeys ändern.

1. BrowserScripts kopiert den fertigen Verwarnungsbefehl bei **Eingaben übernehmen**.
   Andere Makrobuttons und der Foto-Button **Bot** kopieren ihren jeweiligen Befehl.
2. Im Knuddels-Client das gewünschte leere Chat-Eingabefeld anklicken.
3. Den in QuickKeys eingestellten Makro-Hotkey drücken, standardmäßig **Alt+Einfg**.
4. Die eingetragene Ausgabe prüfen und selbst absenden.

Die Makrotaste akzeptiert ausschließlich einzeilige `/macro …`-Befehle aus der
Zwischenablage. Normale Texte, reine Nicknamen, `/m`- und `/comment`-Befehle
werden vor jeder Tastatureingabe abgewiesen. Es gibt kein Strg+V und kein
automatisches Enter. Escape und erkannte Fenster-/Fokuswechsel brechen ab.
QuickKeys liest oder ändert weder BrowserScripts-Einstellungen noch Fallentwürfe;
die Zwischenablage ist die einzige Übergabe. Vorhandene Backslashes und KCode
bleiben erhalten. Längenbeschränkungen von Knuddels gelten weiterhin; die echte
Zielprüfung dieses Eingabewegs bleibt offen.

### Protokollzeilen in den Kommentar übernehmen

Ein Doppelklick auf eine Zeile in **Gemeldete Inhalte** übernimmt sie in das geöffnete Kommentarfeld unter **Verstoß dieser Meldung**. Das gilt bei jeder Meldungsart, für die Bewertung und für **Meldung weiterleiten**. Fehlt die Überschrift, wird sie am Ende des Kommentars angelegt; mit der letzten Zeile verschwindet sie dort wieder. Sind beide Formulare offen, zählt das zuletzt benutzte. Die Zeilen stehen immer in der Reihenfolge des Protokolls. Ein weiterer Doppelklick entfernt die Zeile wieder, sofern du sie unten nicht verändert hast. Übernommene Zeilen sind im Protokoll mit einem farbigen Rand markiert.

Hervorgehobene Zeilen (im dunklen Design dunkelrot, im hellen gelblich) werden mit rotem Nick und roter Aussage übernommen, alle anderen neutral. Datum und Uhrzeit bleiben neutral; Sekunden und Channel entfallen. Zitierte Nachrichten und Übersetzungen werden nicht mitübernommen. Profilinhalte lassen sich nur von Hand markieren und kopieren.

![Drei übernommene Protokollzeilen mit Markierung und Fallkommentar, künstliche Angaben](screenshots/admincall-protokollzeilen.png)

### Wiedervorlagen finden und Datum auswählen

Deine gespeicherten Wiedervorlagen findest du unter **Übersicht → Wiedervorlage**, in der Filterleiste der Meldungsübersicht. Die Liste enthält Meldenummer, Gemeldeten, Datum, Notiz und die Aktion zum Entfernen. Über die Meldenummer öffnest du den Fall; Notizen lassen sich direkt ändern. Bei fälligen Einträgen bietet der Hinweis **Zu den Wiedervorlagen** ebenfalls den Einstieg. Die Einträge liegen im lokalen Speicher der verwendeten Scriptverwaltung.

In einer Meldung öffnet **Wiedervorlage** den Kalender. Wähle einen verfügbaren Tag und ergänze bei Bedarf eine Notiz. Frühere Tage und der aktuelle Tag bleiben wie bisher gesperrt; Termine sind ab morgen möglich. Der Kalender verwendet sieben gleich breite Spalten, dezente gesperrte Tage und eine violette Auswahl, passend zu Hell- oder Dunkeldarstellung. Mit den Pfeilen im Kalender wechselst du den Monat. Bei geöffnetem Kalender auf der Wiedervorlage-Schaltfläche kannst du mit **Strg + Pfeil links/rechts** den Tag ändern, mit **Enter** auswählen und mit **Escape** abbrechen.

### AE-Kommentar und eigene Änderungen

Die Überschriften sind fett (`_*Überschrift*_`) und ohne Farbe. Eine früher gespeicherte Vorlage wird einmalig umgestellt; dabei entfällt nur die Farbe der sechs festen Überschriften. Selbst gesetztes `°E°` und `°r°` bleibt gültig. Die Vorlage beginnt mit einem `#` und endet ohne abschließende Rauten. Eine Benennung steht direkt unter ihrer Überschrift und mit einer Leerzeile vor **Sanktion**. Unter **AE-Verstoßnummer** stehen die aktuelle Jahresnummer, etwa `4. in 2026`, und separat alle Vorverstöße des Nicks vor dem aktuellen Jahr. Unvollständige oder uneindeutige Vorgeschichte bleibt als bearbeitbarer unbekannter Wert erkennbar. Prüfe und ergänze die Jahreszeile vor dem Kopieren. Unter **Verstoß dieser Meldung** gehört das konkrete Zitat. `[E]` ist eine Kanalmarkierung für einen Erotikchannel und kein offener Platzhalter.

Erneute Auswahl desselben Themas lässt deine Eingaben bestehen. Beim Wechsel zwischen AE-Themen bleiben Zitat, eigene Datenkorrekturen und Ergänzungen erhalten. Benennung und Sanktion wechseln nur, solange sie noch dem automatisch erzeugten Inhalt entsprechen. Der Wechsel zwischen unvereinbaren Kommentaren, etwa einem bearbeiteten AE-Kommentar und einem normalen Thema, bietet vor dem Ersetzen eine konkrete Rückfrage mit **Abbrechen**. Es wird keine zweite Vorlage angehängt. Auch verspätete Suchergebnisse ersetzen nur unveränderte automatische Datenfelder.

![Bearbeiteter AE-Fall mit eigener Benennung und bestätigtem Verwarnungsmakro](screenshots/admincall-verwarnung.png)

### Weiterleitung und Vorgeschichte

Öffne wie gewohnt **Meldung weiterleiten**. Erst die neutrale Auswahl **AE-Thema** bei den Weiterleitungsfeldern erzeugt den vollständigen Kommentar mit denselben 20 Themen und Gruppen. **Sanktion** bleibt frei für deine Begründung oder deinen Sanktionsvorschlag. Es wird keine Verwarnungsnachricht vorbereitet und kein Befehl kopiert. Die Admins entscheiden nach der Weiterleitung. Ein zusätzlicher rechter AET-Vorlagenbutton und eine KCode-Hilfe sind nicht erforderlich. Bei einer AE-Weiterleitung bleibt **Weiterleiten** ausgegraut, bis ein Team ausgewählt ist; eine Nickauswahl allein genügt nicht. Ein ausgefüllter AE-Entwurf bleibt nach einer fehlgeschlagenen Weiterleitung wiederherstellbar.

Die systemeigenen Suchlinks liefern die Vorgeschichte. Alle Suchseiten werden unter denselben Bedingungen geprüft. Eigene Jahreszählung und ältere Vorgeschichte betreffen ausschließlich den aktuell Gemeldeten; andere Nicks derselben E-Mail erhöhen seine Zahl nicht. Zusammengehörige Meldungen zählen einmal. Eine bloße alte `(zsgf.)`-Markierung, laufende Altzählung oder das Datum eines späteren Admincomments bestimmt keine neue Jahreszahl. EMS nennt nur andere Nicks mit bestätigten AE-Vorfällen und deren Anzahl; vollständig geprüfte übrige Nicks werden aggregiert. Ohne positiven Nachweis bei vorhandener E-Mail lautet die Ausgabe **Negativ - E-Mail vorhanden**, auch bei einem internen Teilfehler. Ohne E-Mail steht **Nicht möglich - keine E-Mail**. Eigene korrigierte Angaben bleiben maßgeblich. Die Scripts ändern deine Kontorechte nicht.

Sichtbare AE-Admincomments des Gemeldeten werden direkt unter **Nickbezogene Vorverstöße und Sanktionen (AE)** übernommen, auch wenn die Suche oder alte Detailseiten nicht erreichbar sind. Unter **Aus den angezeigten Admin Comments:** beginnt jeder Eintrag mit einem Bindestrich: Bearbeiter, Datum ohne Uhrzeit, Maßnahme, Begründung und Meldenummer. Teamkennzeichnungen und das Ablaufdatum einer Sperre entfallen. Mehrere Maßnahmen zur selben Meldung bleiben erhalten; der aktuelle Fall und Einträge des Melders werden ausgelassen. Diese sichtbaren Maßnahmen ersetzen keine vollständige Jahreszählung. Eigene Änderungen im Kommentar bleiben erhalten.

Bei der Auswahl zählt stets der konkrete Kontext: Eine neutrale, historische, sachliche oder erkennbar distanzierende Nennung ist keine automatische AET-Grundlage. Das gilt insbesondere für NS-/KZ-Bezüge und Parolen, AfD, NPD, Salafismus bzw. andere religiöse Themen, Krieg sowie DDR-/kommunistische Inhalte. Die Bausteine für rechtsextreme Codes, Symbole und Grußformeln sind nur für eindeutig rechtsextrem konnotierte und zustimmende oder propagandistische Verwendungen gedacht; alltägliche oder mehrdeutige Abkürzungen reichen nicht. ACAB und eine gegen einzelne Personen gerichtete Gewichtsbeleidigung bleiben grundsätzlich reguläre Beleidigungsthemen. AET-Bausteine zu Körpergewicht, Religion oder Politik passen nur bei der jeweils beschriebenen gruppenbezogenen Abwertung, Extremismus-, Demokratiefeindlichkeits- oder Gewaltkomponente. Die Vorlage dokumentiert die Einzelfallentscheidung, trifft sie aber nicht selbst.

Bei einer AE-Vorlage wird die systemeigene E-Mail-Suche über alle gefundenen Seiten geprüft. Nick, E-Mail und Gemeldetenrolle müssen innerhalb derselben Meldung zusammenpassen; ein Melder mit derselben Adresse wird nicht übernommen. Nur andere Nicks mit bestätigten weiteren AE-Vorfällen erscheinen namentlich, beispielsweise „BeispielZweitnick (3 Verstöße)“ und „BeispielDrittnick (1 Verstoß)“. Andere vollständig geprüfte Nicks werden ausschließlich als Anzahl genannt, etwa „4 Nicks ohne AE-Verstöße.“ Der aktuell Gemeldete ist aus beiden Gruppen ausgeschlossen.

Ohne positiven Nachweis lautet der Kommentar „Negativ - E-Mail vorhanden“. Dies gilt auch bei einem Teilfehler; technisch bleibt die Auswertung dann ausdrücklich unvollständig und unbekannte Nicks werden nicht als sichere Nullfälle gezählt. Ohne E-Mail lautet die Ausgabe „Nicht möglich - keine E-Mail“. Die eigene Nicksuche und Jahreszählung bleiben davon unabhängig. Es werden die vorhandenen Suchbedingungen beibehalten; gleichzeitig laufen höchstens vier Detailabrufe. Beim Fallwechsel werden alte Anfragen abgebrochen. Eigene Änderungen in den Datenabschnitten oder anderen Teilen des Kommentars werden durch verspätete Ergebnisse nicht überschrieben.

Ein Beispiel aus dem vollständigen Script mit ausschließlich künstlichen Fällen:

![Jahresnummer, ältere Vorgeschichte und getrennte EMS-Kontrolle im bearbeitbaren AE-Kommentar](screenshots/admincall-ae-auswertung.png)

## 12. Ausschalten und normale Seite wiederherstellen

1. Öffne die Scriptübersicht.
2. Schalte **Polaroid Extended Admincall** und gegebenenfalls **Polaroid Extended EMS** aus.
3. Sichere ungespeicherte Formulareingaben und lade die Knuddels-Seite mit **Strg + R** neu.

Ausschalten allein baut eine bereits veränderte Seite nicht zurück. Das Neuladen ist deshalb nötig. Bereits abgeschickte Aktionen werden dadurch nicht rückgängig gemacht.

Zum Einschalten aktivierst du die Schalter wieder und lädst neu. Für dauerhaftes Entfernen lösche den jeweiligen Script-Eintrag im Dashboard.

## 13. Spätere Updates installieren

Die Metadaten `@updateURL none` und `@downloadURL none` deaktivieren den üblichen metadatenbasierten Updateweg. Die separat eingerichtete private Orvonkey-Quelle funktioniert unabhängig davon. Scriptversionen verwenden weiterhin X.X; Browser, Orvonkey und jedes Script haben voneinander unabhängige Versionen.

### Umstieg auf den neuen Namespace

Alle vier Scripts verwenden den Namespace `de.solvex.browserscripts`; Namen und Version 1.0 bleiben gleich. Für eine Scriptverwaltung ist das eine neue Scriptidentität: Das neue Script wird als eigener Eintrag mit eigenem, leerem Speicher behandelt. Prüfe bei jedem installierten Eintrag die Zeile `@namespace`; steht dort etwas anderes, ist es die frühere Fassung.

| Daten | Ablage | Beim Umstieg |
| --- | --- | --- |
| Admincall: Einstellungen, Verwarntexte, Kommentarvorlagen, Wiedervorlagen, DeepL-Schlüssel | Speicher des Scripts in der Scriptverwaltung | Vorher exportieren und danach importieren. |
| Admincall: Fallentwürfe und kurzlebige Kopierhinweise | Website-Speicher des Meldesystems | Bleiben im selben Browserprofil erhalten. |
| Forum: Darstellung, Merk- und Wichtig-Markierungen, Titel | Speicher des Scripts in der Scriptverwaltung, Eintrag `forum.preferences.v1` | Kein eigener Export vorhanden. |
| EMS und Fotoverwaltung | Keine dauerhaft gespeicherten Einstellungen | Nichts zu übernehmen. |

1. Sichere die Admincall-Daten, **bevor** du das neue Script übernimmst oder eine verbundene Quelle aktualisierst: **Einstellungen → Allgemein → Import / Export → Exportieren**. Abschnitt 14 beschreibt den Export. Er enthält auch Verwarntexte, Kommentarvorlagen und Wiedervorlagen und kann den DeepL-Schlüssel enthalten.
2. Für das Forum notierst du wichtige Einträge aus **Gemerkte Themen**. Bietet deine Scriptverwaltung eine Ansicht der gespeicherten Werte, kopierst du dort den Wert `forum.preferences.v1` und trägst ihn später beim neuen Script ein. Dieser Weg ist nicht mit jeder Scriptverwaltung geprüft.
3. Schalte die alten Einträge aus. Alte und neue Fassung dürfen nicht gleichzeitig auf derselben Seite laufen.
4. Lege die neuen Scripts aus `dist/Knuddels/` als neue Einträge an und lade die Seite neu. Das Ersetzen des Codes im alten Eintrag behandeln Scriptverwaltungen unterschiedlich; verlasse dich dabei nicht auf den Erhalt der Einstellungen.
5. Importiere in Admincall die gesicherte Datei und prüfe Einstellungen, Vorlagen und Wiedervorlagen. Prüfe im Forum Darstellung und Sammlung.
6. Entferne die alten Einträge erst, wenn alles vollständig ist. Damit gehen auch deren gespeicherte Werte verloren.

Wegen der geänderten Identität ist eine automatische Übernahme durch eine verbundene private Orvonkey-Quelle nicht nachgewiesen. Sie kann die Datei ablehnen, als neues Script anlegen oder den alten Eintrag als entfallen behandeln. Setze die automatische Aktualisierung der Quelle deshalb aus, bis die Daten gesichert sind, und prüfe die Quellenbindung danach.

### Private GitHub-Updates mit Orvonkey

Die private Quelle verwendet das Repository `PolaroidK/Knuddels`, Branch `main`, Ordner `project/browser-scripts/dist`. Der Zugang erfolgt ausschließlich lesend über die authentifizierte GitHub-API unter `https://api.github.com`; Bestand und Dateiinhalte werden an denselben Commit gebunden. Ein öffentlicher Raw-Link, Spiegel oder GitHub-Release ist für den Scriptbezug nicht erforderlich.

Verwende einen Fine-grained GitHub-Token für ausschließlich dieses Repository mit **Contents → Read-only**. Gib ihn nur im nativen Oryven-Quelldialog ein. Er wird lokal für dein Windows-Benutzerkonto mit DPAPI verschlüsselt gespeichert und gehört nicht in Scripttext, Chat, Exporte, Repository, Screenshots oder Downloadlinks.

### Ordnerquelle und Pfadumzug

Die Oryven-Rückgabe vom 17. November 2026 bestätigt die implementierte und synthetisch geprüfte rekursive Ordneranbindung. Im vorbereiteten und anschließend veröffentlichten Stand bietet der native GitHub-Quelldialog **Unterordner dieser Quelle einbeziehen**. Die aktualisierte Rückgabe und die öffentliche GitHub-Release-Metadatenprüfung bestätigen die reguläre Veröffentlichung [Oryven 1.0.89](https://github.com/YvesBerlin1990/Oryven-Updates/releases/tag/v1.0.89) am 17. November 2026, Quellcommit `296bf692604fc07965f2a9f64f2a12e468fb0ebd`. Ob diese Funktion in deiner verwendeten Installation vorhanden ist und wie deine Quelle tatsächlich eingerichtet ist, wurde hier nicht geprüft.

Vor einem produktiven Umzug muss die verwendete Installation das veröffentlichte Update mit dieser Funktion besitzen. Die bestehende freiwillige Quelle wird anschließend bewusst konfiguriert: Repository wie oben, Branch `main`, Ordner **project/browser-scripts/dist**, Option **Unterordner dieser Quelle einbeziehen** einschalten und **Prüfen und speichern** verwenden. Bestehende Quellen werden nicht automatisch rekursiv. Eine direkte Ordnerquelle `project/browser-scripts/dist/Knuddels` kann auf die heutige Kategorie begrenzt werden; für spätere Website-Kategorien ist die ausdrücklich rekursive Quelle `project/browser-scripts/dist` vorgesehen.

Die frühere flache Quelldatei besitzt wegen des [Namespacewechsels](#umstieg-auf-den-neuen-namespace) eine andere Identität als die heutige Datei unter `dist/Knuddels/`; für sie gilt die folgende Umzugszuordnung nicht. Die vorbereitete Umzugsbehandlung ordnet eindeutige Verschiebungen innerhalb derselben freigegebenen rekursiven Quelle vor Löschungen zu und erhält Installation, lokale Werte und Aktivierungszustand. Ein neuer identischer Eintrag ist dafür nicht erforderlich. Andere Repository-/Branchbindungen und mehrdeutige Identitäten werden nicht still übernommen.

**Bestehende Einzeldateiquellen oder nicht rekursive Quellen vor dem produktiven Pfadwechsel ausdrücklich prüfen und passend umstellen.** Ein alter fehlender Einzelpfad kann sonst nach dem bisherigen Löschvertrag behandelt werden. Keine Installation vorab entfernen oder durch eine zweite Kopie ersetzen. Bei unklarer Zuordnung automatische Aktualisierung der betroffenen Quelle zunächst aussetzen und den funktionierenden lokalen Stand erhalten. Der lokale Build in diesem Projekt ändert weder persönliche Quellenbindungen noch eine bereits installierte Scriptkopie und ist noch kein produktiver Umzug.

### Einzeldateiquellen

Für eine bewusst gewählte einzelne Verbindung öffnest du beim bereits installierten Script **Private GitHub-Updatequelle**, trägst Repository und Branch wie oben ein und verwendest den jeweiligen vollständigen neuen Pfad:

| Installiertes Script | Dateipfad im Repository |
| --- | --- |
| Polaroid Extended Admincall | `project/browser-scripts/dist/Knuddels/extended_admincall.js` |
| Polaroid Extended EMS | `project/browser-scripts/dist/Knuddels/Extended_EMS.js` |
| Polaroid Extended Photo Administration | `project/browser-scripts/dist/Knuddels/Extended_Photo_Administration.js` |
| Polaroid Extended Forum | `project/browser-scripts/dist/Knuddels/Extended_Forum.js` |

Einzelquellen werden nicht ungefragt zu Ordnerquellen erweitert und erkennen weitere Scripts nicht selbstständig. Der lokale Dateiname muss beim Umstellen einer bestehenden Verbindung nicht geändert werden.

### Updates und weitere Scripts

Orvonkey prüft beim Oryven-Start, beim Öffnen seiner Verwaltung und auf manuellen Wunsch. Es gibt keinen regelmäßigen Abfragetakt, Webhook oder zusätzlichen Empfangsdienst. Änderungen müssen im verbundenen Branch vorliegen; ein lokaler Build oder Git-Push allein ersetzt keine Browserkopie. Nach erfolgreicher Aktualisierung die geöffnete Knuddels-Seite neu laden.

Ausdrücklich verbundene eigene Quellen übernehmen gültige Inhaltsänderungen auch bei gleicher Scriptversion und geänderten unterstützten Berechtigungen. Identität, Syntax, Integrität und Unterstützungsumfang werden weiter geprüft; niedrigere Versionen oder ungültige Dateien ersetzen keine funktionierende Fassung. Deaktivierte Scripts bleiben deaktiviert. `@updateURL none` und `@downloadURL none` sind mit dieser getrennten privaten Anbindung vereinbar.

Falls bereits eine höhere Scriptversion installiert ist, verhindert dieser Versionsschutz die automatische Übernahme des gemeinsamen Stands 1.0. Übernimm dann den vollständigen geprüften Code aus `dist/Knuddels/` manuell im bestehenden Script-Eintrag und lade die Website neu. Behalte denselben Eintrag, damit die zugehörigen Einstellungen erhalten bleiben.

Die vorbereitete rekursive Ordneranbindung erkennt zusätzlich neue gültige Scripts und Website-Unterordner. Sie installiert keine JSON-/CSS-Beilagen, Symlinks, Submodule oder Verzeichnisse. Unvollständige Antworten und unklare Umzüge erhalten die bestehende Installation. Die aktualisierte Oryven-Rückgabe nennt 490 bestandene C#-Tests, 577 allgemeine Browserprüfschritte und 30 gezielte native Prüfschritte mit synthetischen Daten. Diese Gegenstellennachweise wurden hier gegengelesen, nicht erneut ausgeführt; eine Abnahme der persönlichen Installation, echten GitHub-Verbindung oder produktiver Knuddels-Aktionen folgt daraus nicht.

### Manuelle Updates ohne private Orvonkey-Quelle

Ohne eingerichtete private Quelle übernimmst du Änderungen selbst in die vorhandene Installation:

1. Öffne den neuen Dateiinhalt aus `dist/Knuddels` im Projekt oder auf GitHub.
2. Kopiere den vollständigen Text.
3. Öffne die Scriptübersicht.
4. Klicke auf den Namen des **bereits installierten** Scripts, um seinen Editor zu öffnen.
5. Ersetze den bisherigen Code vollständig durch die neue Fassung.
6. Speichere mit **Strg + S**.
7. Lade die Meldeseite neu.

Bei einem Update keinen zweiten gleichnamigen Eintrag erstellen. Einstellungen und Textvorlagen liegen im lokalen Speicher der Scriptverwaltung, Fallentwürfe getrennt im Website-Speicher. Ein anderes Browserprofil, eine andere Installation oder gelöschte jeweilige Speicherdaten können Angaben fehlen lassen.

## 14. Einstellungen sichern

Optional, nachdem du alles eingerichtet hast:

1. Öffne im Meldesystem **Einstellungen → Allgemein → Import / Export**.
2. Klicke bei **Exportieren** auf **Ausführen**.
3. Bewahre die heruntergeladene JSON-Datei lokal auf.
4. Zum Wiederherstellen verwende dort die Dateiauswahl bei **Importieren**.
5. Prüfe die importierten Optionen und lade die Meldeseite neu.

Ein persönlicher Export kann API-Schlüssel und Wiedervorlagen enthalten. Lade ihn nicht ins Repository hoch. Ein Einstellungsimport installiert kein Script; Scripttext und Einstellungen sind getrennte Dinge.

Der vollständige Einstellungsimport stellt auch enthaltene Wiedervorlagen samt Datum und Notiz wieder her. Ungültige Wiedervorlagen führen zur Ablehnung des gesamten Imports; die bisherigen Einstellungen bleiben erhalten. Fehlt dieses Feld in einem ansonsten gültigen älteren Export, bleiben die vorhandenen Wiedervorlagen bestehen.

Bei bewusst aktivierter DeepL-Übersetzung wird nur die ausgewählte Nachricht an den eingerichteten Dienst gesendet. Ein fehlender Schlüssel, eine verweigerte Anfrage oder eine ungültige Antwort verändert die Originalnachricht nicht. Fehlgeschlagene beziehungsweise nach 15 Sekunden beendete Abrufe kannst du erneut über denselben Übersetzungsbutton starten. Hinweise zeigen keinen API-Schlüssel an; den eigenen Schlüssel ausschließlich in den Einstellungen prüfen.

## 15. Fehlersuche

| Problem | Prüfen beziehungsweise beheben |
| --- | --- |
| Scriptverwaltung fehlt | In den Browser-Einstellungen prüfen, ob die Erweiterung oder integrierte Verwaltung im richtigen Profil aktiviert ist; bei Erweiterungen gegebenenfalls das Symbol anheften. |
| Script fehlt in der Übersicht | Im Scripteditor speichern beziehungsweise Datei importieren; kopierter Text allein installiert noch nichts. |
| Script ist installiert, aber nichts passiert | Userscripts-Berechtigung, Websitezugriff und Script-Schalter prüfen; eine echte Meldeseite öffnen und neu laden. |
| Script wird auf der Seite nicht als passend angezeigt | HTTPS und `/ac/` in der Adresse prüfen. Abweichende Domains oder Pfade erfordern eine Prüfung der Seitenregel. |
| Seite ist doppelt oder durcheinander | Altes CM-Script und doppelte Admincall-Kopien ausschalten, neu laden. Zunächst nur Admincall aktiv lassen. |
| Oberfläche ist dunkel | Einstellungen → Darstellung → Darstellungsmodus → Light. |
| Maßnahmen fehlen | Maßnahmen filtern auf Nein, alte Scripts deaktivieren, neu laden. Die tatsächlichen Kontorechte bestimmen weiterhin das Angebot. |
| EMS-Spalten fehlen | Suche mit genau einem Nick auf `ac_search.pl` ausführen und Scriptaktivierung prüfen. |
| EMS-Spalten bleiben leer | Abrufe abwarten. Meldungen müssen zugänglich sein und die erwartete Struktur besitzen. Wiederholte Installation hilft dabei nicht. |
| Editor meldet einen Fehler | Vollständigen Text einschließlich Userscript-Kopf kopieren; Beispielcode vollständig ersetzen. Einen echten Syntaxfehler erst klären. |
| Bibliotheken laden nicht | Netzwerk prüfen. Admincall nutzt `code.jquery.com` und `cdnjs.cloudflare.com`, EMS nutzt `code.jquery.com`. Blockierte Abrufe können den Start verhindern. |
| Projektänderung fehlt im Browser | Bei verbundener Orvonkey-Quelle die Verwaltung öffnen oder manuell prüfen; sonst nach Abschnitt 13 aktualisieren. Anschließend die Knuddels-Seite neu laden. |
| Private Orvonkey-Quelle lässt sich nicht speichern | Repository-Zugriff, Tokenablauf, Contents-Leserecht, Branch und exakte Schreibweise des dist/-Dateipfads prüfen. Keine Tokens oder Fehlerseiten als Scriptcode übernehmen. |
| Neue Datei aus dem Repository fehlt in Orvonkey | Veröffentlichte Installation mit vorbereiteter Ordneranbindung, richtige Quelle, Branch und ausdrückliche Unterordnerfreigabe prüfen. Einzeldateiquellen erkennen weitere Scripts nicht automatisch. |
| Nach Deaktivierung ist die Seite noch verändert | Neu laden. |
| Einstellungen fehlen | Dasselbe Browserprofil und dieselbe Meldesystem-Adresse verwenden; gegebenenfalls eigenen Export importieren. |

Wenn es weiter hakt, notiere Scriptname, Seitentyp und Fehlermeldung. Mit **F12 → Console/Konsole** kannst du nach roten Fehlern schauen. Für die Diagnose genügt der relevante Fehlertext; keine Zugangsdaten oder vollständigen Meldungsinhalte teilen.

## Entwicklung und Versionsübersicht

Die [Entwicklungsanleitung](ENTWICKLUNG.md) beschreibt Quellen, die vier Auslieferungsdateien, Tests und Veröffentlichung. Die einzige Changelog-Quelle liegt unter `project/src/changelog.html`; der Build bettet sie direkt in Admincall ein.
