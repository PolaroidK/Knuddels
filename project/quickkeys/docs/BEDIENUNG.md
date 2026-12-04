# Verwendung von Knuddels QuickKeys

## Textbausteine und Einstellungen

Die Registerkarte **QuickKeys** zeigt Tastenkombination, Bezeichnung und Text.
Anlegen, Bearbeiten, Löschen und **Test in 3 Sek.** befinden sich unter
**Einstellungen → Textbausteine**. Feste Bausteine können bearbeitet, aber nicht
gelöscht werden. Der Test gibt nach drei Sekunden wirklich Text in das dann
aktive Fenster aus. Vorher ein geeignetes Eingabefeld auswählen.

Unter **Einstellungen → Allgemein** lassen sich Modifier, Merkhilfe,
Einblendverzögerung, Tippverzögerung, Vorlauf, Pause vor Enter, Zeilenumbrüche,
Doppelanschlagschutz und Zwischenablage-Wiederherstellung einstellen.
**Speichern und übernehmen** aktiviert die Änderungen.

Die normalen QuickKeys sind global. Für deren Ausgabe wird kein Knuddels-Titel
verlangt. Ein Wechsel des aktiven Fensters während der Ausgabe bricht sie ab.
Die Merkhilfe erscheint beim Halten des gewählten Modifiers über einem fremden
aktiven Fenster und übernimmt keinen Fokus. Bei Alt+Ziffer gelten auch die
Ziffernblock-Aliasse; andere Modifier erhalten diese Aliasse nicht.

## Tastaturhelfer: eigene Makrotaste

Der eigene Reiter **Tastaturhelfer** ergänzt die Textbausteine um eine Aktion
für den jeweils kopierten `/macro …`-Befehl. Der Standard-Hotkey ist **Alt+Einfg** und bleibt
unabhängig vom gemeinsamen Modifier der normalen QuickKeys.

1. **Makrotaste aktivieren** einschalten. Das Hotkey-Feld anklicken und die
   gewünschte Tastenkombination drücken. Dazu mindestens Alt, Strg, Shift oder
   Win verwenden; Enter und Escape sind ausgeschlossen.
2. Das Tempo zwischen 1 und 100 ms pro UTF-16-Codeeinheit einstellen; Standard
   sind 10 ms. **Speichern und übernehmen** aktiviert die Belegung.
3. Den fertigen eigenen `/macro …`-Befehl kopieren, beispielsweise `/macro warn:…|…|…`.
4. Das gewünschte leere Eingabefeld im Editor oder Knuddels-Client anklicken und
   den Hotkey drücken. Die Aktion tippt an der aktuellen Schreibposition.
5. Text und Ziel prüfen und erst selbst absenden. Die Enter-Einstellungen der
   normalen Bausteine gelten für diese Aktion nicht.

Der Inhalt wird einmal beim Auslösen als Unicode-Text gelesen und unverändert
getippt. Ausschließlich Befehle mit `/macro ` und gültigem Makronamen werden
angenommen; normale Texte, Nicknamen, `/m`, `/comment` und andere Chatbefehle
werden vor jeder Eingabe abgewiesen. Es gibt keinen Strg+V-Befehl, keine automatische Leerzeichen- oder
Backslash-Ergänzung und keine Änderung der Zwischenablage. Zeilenumbrüche,
Steuerzeichen und Texte über 4096 UTF-16-Codeeinheiten werden vor jeder
Tastatureingabe abgewiesen. Dieses eigene Größenlimit ist keine Zusage über die
erlaubte Länge eines Knuddels-Befehls.

Die Makrotaste ergänzt die [BrowserScripts](../../browser-scripts/UEBERBLICK.md) aus demselben Repository.
Im Meldesystem kopiert **Eingaben übernehmen** das fertige Verwarnungsmakro;
andere Makrobuttons sowie **Bot** in der Fotoverwaltung kopieren ihre Befehle.
Danach ins leere Chat-Eingabefeld wechseln und die eigene Makrotaste drücken.
Die beiden Programme bleiben unabhängig; die Zwischenablage ist die einzige
Übergabe. QuickKeys liest keine BrowserScripts-Einstellungen oder Fallentwürfe.

Während der Ausgabe stoppt **Escape** das Tippen. Ein Wechsel des aktiven
Fensters oder des von Windows gemeldeten Fokus beendet die Ausgabe ebenfalls.
Bei Anwendungen mit mehreren intern gezeichneten Feldern im selben nativen
Fokusfenster kann Windows diese Felder nicht getrennt melden. Pausieren,
Speichern einer neuen Belegung oder Beenden bricht eine laufende Ausgabe ab.
Andere QuickKeys werden währenddessen nicht ausgegeben. Bereits getippter Text
bleibt stehen; es gibt kein automatisches Wiederholen und kein Absenden.

Belegte Kombinationen werden beim Speichern gemeldet; die Ziffernblock-Aliasse
der normalen QuickKeys zählen dabei mit. Bei einer älteren Konfiguration mit
bereits belegtem Alt+Einfg bleibt der vorhandene Baustein erhalten und der Helfer
ist zunächst ausgeschaltet. Die Helfer-Einstellungen werden mitgesichert;
kopierte Nachrichten werden nicht in der Konfiguration gespeichert.

Die lokale Prüfung verwendet synthetische Texte und simulierte Tastatureingaben.
Eine tatsächliche Knuddels-Abnahme oder eine Umgehung einer dortigen
Längenbeschränkung ist damit nicht belegt.

## Teamleiter-Menü

Die Kontextmenü-Taste öffnet die Vorlagenauswahl im erkannten Knuddels-Fenster.
Der Zielprozess muss `java.exe` oder `javaw.exe` in einem Pfad mit `Knuddels`
sein. Der Fenstertitel muss `Knuddels` enthalten oder mit `Channel:` beginnen
und `Nick:` enthalten. Ein Java-Prozess oder ein passender Titel allein reicht
nicht aus. Die Auswahlvorlagen werden ohne abschließendes Enter eingefügt.
Die Reihenfolge der Auswahl steht im eingeblendeten Menü.

## Sicherungen und Daten

Es ist keine Konfigurationsdatei vor dem ersten Start erforderlich.
Textbausteine und Einstellungen liegen unter
`%LOCALAPPDATA%\de.solvex.quickkeys\snippets.json`. Beim ersten Start ab Version 1.1
übernimmt die App den bisherigen Ordner `%LOCALAPPDATA%\KnuddelsHotkeys` vollständig,
sofern der neue Ordner noch leer ist, und entfernt den alten Ordner erst nach
erfolgreicher Übernahme. Produkt und EXE heißen **Knuddels QuickKeys**
beziehungsweise `KnuddelsQuickKeys.exe`.

Speichern erfolgt atomar; die vorherige Konfiguration liegt als
`snippets.bak.json` daneben. **Sichern…** exportiert eine JSON-Datei;
**Wiederherstellen…** prüft und übernimmt eine Sicherung und bewahrt den
vorherigen Stand als Sicherungsdatei. Persönliche JSON-Dateien gehören nicht
ins Repository oder in einen Fehlerbericht.

## Autostart und Beenden

Der Installer richtet die Anmeldeaufgabe `de.solvex.quickkeys` für das installierende
Benutzerkonto ein und ersetzt dabei die bisherigen Aufgaben `KnuddelsQuickKeys`
und `KnuddelsHotkeys`.
Sie startet die installierte EXE mit `--tray` und höchsten Privilegien, ohne ein
Kennwort zu speichern. Bei einer neuen Installation ist die Aufgabe zunächst
deaktiviert; bei einem Update bleibt der bisherige Aktivierungszustand erhalten.
Die Deinstallation entfernt die Aufgabe wieder.
Der Schalter **Autostart** und **Speichern und übernehmen** ändern diesen Zustand.

Das Schließen des Fensters beendet die App nicht. **Beenden** im Tray entfernt
die laufenden Hotkeys. Eine erneute Öffnung aktiviert die vorhandene Instanz.

## Häufige Probleme

- **Hotkey nicht registrierbar:** Eine andere Anwendung kann die Kombination
  bereits verwenden. Belegung ändern und erneut speichern.
- **Kein Text:** Hotkeys aktivieren, ein Eingabefeld auswählen und die
  Statuszeile prüfen. Ein Fokuswechsel unterbricht die Ausgabe.
- **Teamleiter-Menü fehlt:** Es benötigt den oben beschriebenen Knuddels-Client.
- **Autostart lässt sich nicht ändern:** Die installierte Version verwenden.
  Der Installer richtet die Aufgabe ein; ein bloßer Quellstart ersetzt dies nicht.

Zurück zum [Überblick](../UEBERBLICK.md).
