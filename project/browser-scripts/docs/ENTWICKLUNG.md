# Entwicklung und Auslieferung

Die fachlichen Verträge der Scripts stehen in [ADMINCALL.md](ADMINCALL.md), [FALLAUSWERTUNG.md](FALLAUSWERTUNG.md), [EMS.md](EMS.md), [FOTOVERWALTUNG.md](FOTOVERWALTUNG.md) und [FORUM.md](FORUM.md).

## Voraussetzungen

Node.js 24, npm, Git und PowerShell 7 verwenden. Die Browserprüfung benötigt installiertes Microsoft Edge und startet ein isoliertes Profil mit künstlichen Seiten. Sie liest keine bestehenden Browserdaten.

## Einrichtung

BrowserScripts ist der Bereich `project/browser-scripts` des Repositories `PolaroidK/Knuddels`. Alle Befehle starten im Arbeitsverzeichnis `project/browser-scripts` (vom Repository-Stamm aus gleichwertig mit `--prefix project/browser-scripts`):

```powershell
git clone https://github.com/PolaroidK/Knuddels.git
cd Knuddels/project/browser-scripts
npm ci --ignore-scripts
npm run build
npm test
npm run test:all
npm run test:acceptance
npm run check:structure
npm run check:dist
npm audit
```

Ein berechtigter frischer Klon benötigt keine privaten Schlüssel, Signierung oder Maintainer-Konfiguration. `npm run build` ist zugleich der vollständige lokale Release-Build und erzeugt ausschließlich die vier installierbaren Dateien direkt unter `dist/Knuddels/`. Installation und Nutzerstart erfolgen anschließend nach der [Nutzeranleitung](BEDIENUNG.md). Für Tests werden keine produktiven Konten benötigt.

## Aufbau

Jedes der vier Scripts wird in fachlichen ES-Modulen gepflegt und vom Build zu einer installierbaren Datei zusammengesetzt. Die Datei unter `src/` enthält nur Metadaten, gegebenenfalls die Seitenprüfung und die Buildmarkierung; `main.mjs` im jeweiligen Ordner ist der Einstieg.

| Script | Module | Aufteilung |
| --- | --- | --- |
| `extended_admincall.js` | `admincall/` | Fallkontext, Kommentare, Makroleiste (`case-toolbar`), Makrobefehle (`macro-commands`), Verwarnungen, Wiedervorlagen, Protokoll, Suche und Einstellungen |
| `Extended_EMS.js` | `ems/` | Suchkriterien, Trefferliste, Zeilenanzeige, Übersicht, Profilangaben, Stylesheet und Ablauf |
| `Extended_Photo_Administration.js` | `photo/` | Bildadressen und Varianten, KI-Prüfung, Ergebnisanzeige, Bot-Makro, Altersmarkierung und Ablauf |
| `Extended_Forum.js` | `forum/` | Einstellungen, Markierungen, Sammlung, Themenliste, Beiträge, Beitragsfarben, native Oberfläche, Seitenbeobachtung und Lebenszyklus |

`tools/bundle-modules.mjs` setzt die Module in Abhängigkeitsreihenfolge zusammen und bricht bei fehlenden Exporten, Kreisen, doppelten Namen oder nicht unterstützter Modulsyntax ab. Erlaubt sind benannte Importe in einer Zeile. Die gemeinsamen Quellen `case-analysis.mjs`, `warning-format.mjs` und `forum-model.mjs` gelangen auf demselben Weg in die Scripts. `ems.css`, `photo.css` und `forum.css` sind die führenden Stylesheets der drei kleineren Scripts; alle Stylesheets durchlaufen dieselbe Sicherheitsprüfung.

`src/` enthält die vier Scriptvorlagen und die tatsächlich beim Build eingebetteten CSS-/JSON-Quellen. Eindeutige Buildmarkierungen in den Modulen ersetzt der Build durch den eigenen Textstandard und die Stylesheets. Der Fußbereich nennt Scriptname und Version als reinen Text.

### Weitere Scripts aufnehmen

Der Bestand umfasst derzeit vier Scripts. Für ein weiteres Script wird die JavaScript-Vorlage unter `src/` angelegt, bei mehreren Aufgaben mit eigenem Modulordner in `moduleDirectories` (`tools/build.mjs`), und ihr Dateiname mit seiner Kategorie (`"<Quellname>": "Website"`) in `userscriptCategories` unter `package.json` registriert. Die Kategorie ist ein einzelner geeigneter ASCII-Verzeichnisname; ohne registriertes Script wird kein Ordner angelegt. Die Source-Metadaten tragen die gemeinsame Produktversion als `@version` und verwenden den gemeinsamen Namespace. Anschließend erzeugt `npm run build` die zusätzliche installierbare Datei automatisch; die allgemeinen Syntax-, Struktur- und Ausgabeprüfungen erfassen sie ebenfalls. Die spezifischen Funktionstests und Nutzerinformationen werden passend ergänzt.

### Bibliotheken und Scriptidentität

Die Scripts verlangen jQuery 3.7.1. Admincall verwendet zusätzlich jQuery UI 1.13.3 einschließlich passender Styles. Der Build benötigt keine produktiven npm-Abhängigkeiten; die npm-Pakete dienen Entwicklung und Tests. Bibliotheksänderungen gemeinsam mit den tatsächlichen Scriptabläufen prüfen. jQuery und jQuery UI stehen unter MIT-Lizenz; ihre Lizenzhinweise bleiben in den ausgelieferten Bibliotheken erhalten. Die deklarierten Testpakete enthalten ihre jeweiligen Lizenztexte nach `npm ci` (Playwright: Apache-2.0, marked für die Dokumentationsprüfung: MIT). Die fehlende eigene Projektlizenz ist davon unabhängig. Die Browserprüfung verwendet lokale Pakete; installierte Userscripts laden die festgelegten Bibliotheken über ihre HTTPS-`@require`-/`@resource`-Adressen und benötigen deren Erreichbarkeit.

Die Namespace-Kennung lautet `de.solvex.browserscripts`; die Scriptnamen sind eindeutig. Die Kombination aus `@name` und `@namespace` ist die Scriptidentität und bleibt bei Updates erhalten. Der einmalige Wechsel auf diesen Namespace behält die Versionen bei; den Umstieg vorhandener Installationen beschreibt [BEDIENUNG.md](BEDIENUNG.md#umstieg-auf-den-neuen-namespace). `@updateURL none` und `@downloadURL none` bleiben mit der separat eingerichteten privaten Orvonkey-Quelle vereinbar. Ohne diese Anbindung erfolgen Updates manuell im Editor der vorhandenen Installation. Alle Scripts teilen eine Produktversion im Format X.Y: Maßgeblich ist `version` in `package.json`; jede Scriptquelle führt sie genau einmal als `@version`, und Build, `check:dist` und Grundtest weisen jede Abweichung ab. Eine neue Version wird nur mit einem beauftragten Release erhöht, dann an beiden Stellen gemeinsam; Orvonkey hat eine unabhängige Version. Admincall-Einstellungen und Vorlagen liegen über `GM_getValue`/`GM_setValue` im lokalen Speicher der Scriptverwaltung; vorhandene Website-Einstellungen werden beim ersten Zugriff übernommen. Fallbezogene Entwürfe bleiben im bisherigen Website-Speicher.

## Bauen

`dist/Knuddels/` enthält direkt `extended_admincall.js`, `Extended_EMS.js`, `Extended_Photo_Administration.js` und `Extended_Forum.js`. `userscriptCategories` in `package.json` ist die einzige Zuordnung: Jeder Quellname besitzt seine Kategorie, derzeit etwa `"Extended_EMS.js": "Knuddels"`; die Version aller Scripts ist `version` derselben Datei. Die Scriptvorlagen liegen direkt unter `src/`; der Ausgabeweg ist `dist/<category>/<Quellname>`. `readDistributionEntries` und `distributionPath` stellen dieselbe Zuordnung für Build, Fach-/Browserprüfungen und Strukturprüfung bereit. Interne `.mjs`-, CSS- und JSON-Ressourcen sind keine installierbaren Scripts. Es werden nur tatsächlich belegte Website-Kategorien erzeugt, ohne zusätzlichen `scripts`-Ordner.

Vor jeder Übernahme validiert der Build die gesamte Zuordnung, Quellsyntax und Ressourcen. Pfadtraversierung, ungeeignete Windows-Namen, kollidierende Schreibweisen und nicht registrierte JavaScript-Quellen werden abgewiesen. Admincall und EMS betten ihre gemeinsamen Quellen vollständig ein; die Ausgaben bleiben unabhängig installierbar. `check:dist` prüft den genauen Datei-/Verzeichnisbestand und byteweise den vollständig neu gerenderten Inhalt, ohne Änderungen vorzunehmen. Fehlende Kategorien, alte flache Kopien und zusätzliche oder leere fremde Kategorien bestehen diesen Vergleich nicht.

Der Build schreibt zuerst den vollständigen geprüften Kandidaten unter `build/browser-scripts/` im Repository-Stamm; der Pfad wird relativ zur Bereichswurzel gebildet, nicht relativ zum Aufrufverzeichnis. Danach wird der bisherige gesamte `dist`-Stand gesichert und der vollständige Kandidat übernommen. Bei Übernahmefehlern wird die bisherige Verzeichnisordnung zurückgesichert; bei gescheiterter Rücksicherung bleibt die Sicherung mit konkretem Fehlerpfad erhalten. Bekannte bisherige flache eigene Ausgaben können so beim normalen Build in die Kategorie umziehen; der alte Stand wird erst nach erfolgreicher Übernahme direkt gelöscht. Fremde Dateien, unbekannte Ordner und Verknüpfungen werden nicht still entfernt, sondern vor der Übernahme abgewiesen.

Der Build wiederholt ausschließlich EPERM/EACCES/EBUSY unter Windows höchstens viermal mit insgesamt 750 Millisekunden Wartezeit. Andere und dauerhafte Fehler brechen ab. Ein belegtes Ziel wird nicht ersetzt; Rücksicherung und Bereinigung bleiben erhalten.

`build/browser-scripts/` im Repository-Stamm enthält ausschließlich temporäre Kandidaten und Testausgaben des Builds; im Bereich selbst entsteht kein `build/`-Ordner, und `node_modules/` ist der einzige werkzeugeigene ignorierte Ort. Prüfberichte, Testprotokolle und Prüfbilder werden nicht versioniert; Ergebnisse stehen im Abschlussbericht und in den CI-Läufen. Entbehrliche eigene Kandidaten und Testverzeichnisse löscht `removeBuildPath` aus dem gemeinsamen Pfadhelfer `project/tools/testing/paths.cjs` direkt; ein Papierkorb ist nicht erforderlich. Der Helfer prüft vorher den aufgelösten absoluten Pfad, beschränkt sich auf den eigenen Ausgabeort und weist Verknüpfungen ab, statt ihnen zu folgen. Die installierbaren Produkte sind die vier Scripts unter `dist/Knuddels/`; ein privater GitHub-Release benötigt einen gesonderten Auftrag.

## Prüfen

Die Tests folgen dem gemeinsamen Testmodell (Baustein npm-tests, `node:test`) mit den Stufenordnern unter `tests/` und der Einheitenzuordnung in [`testplan.json`](../testplan.json); Helfer der Browserprüfung liegen unter `tests/hilfen/browser/`.

| Befehl | Stufe | Inhalt |
| --- | --- | --- |
| `npm run check:structure` | – | Bereichsstruktur, Linkziele, Namespace, Scriptversionen und `dist/`-Vertrag |
| `npm run check:dist` | – | `dist/` byteweise gegen den vollständigen Neubau, ohne Schreibzugriff |
| `npm test` | 1 und 2 | `tests/grundlagen/` (Build-Vertrag, sichere Übernahme, Kategorien) und `tests/grundtest/` (jedes ausgelieferte Script ist gültig, trägt Namen und Produktversion; Standard-Warntexte und Einstellungsbeispiel) |
| `npm run test:changed` | 3 | Funktionstests der seit `TEST_BASIS` geänderten Einheiten `admincall`, `ems`, `fotoverwaltung` und `forum` |
| `npm run test:all` | 1 bis 4 | alle Stufen einschließlich Browserabnahme |
| `npm run test:acceptance` | 4 | vollständige ausgelieferte Scripts in Edge mit künstlichen Seiten (`tests/abnahme/browser.test.mjs`); `npm run test:browser` ist ein gleichwertiger Kurzname |

Die vorhandenen Fachprüfungen führen reale Funktionen der Scripts in isolierten VMs aus, unter anderem alle 256 Maßnahmenkombinationen und zehn Sonderfälle für die Maßnahmenzuordnung, Vorgeschichte, EMS, Unicode-Nicks und Kopierhinweise. Die zusätzliche Browserprüfung führt die vollständigen `dist`-Scripts mit echten DOM-Ereignissen aus; Bibliotheken stammen aus den festgelegten Entwicklungsabhängigkeiten.

Die Buildtests prüfen weiterhin fehlerhafte JSON-/CSS-/Modul-/Script-Eingaben, Zeilenenden und Übernahmefehler. Hinzu kommen eine synthetische weitere Website-Kategorie, ungültige Kategoriepfade, verschachtelte Fremddateien, leere Fremdordner, ein nachgebildeter Verknüpfungseintrag, Schreibfehler im Kandidaten und der sichere Umzug samt Rücksicherung aus der alten flachen Ausgabe.

Die zusätzliche vollständige Browserprüfung `tests/hilfen/browser/admincall-preservation.mjs` deckt 18 konkrete Makro-/Fotokommentarwege, eigene Makrovorlagen, Meldungs-/KCode-Kopien, Wiedervorlagen mit Datum/Notiz samt Neustart, Bearbeitung und Entfernen sowie den vollständigen Einstellungsrundlauf ab. Der Einstellungsimport übernimmt exportierte Wiedervorlagen und prüft deren Struktur, Meldekennung und Datum vor jeder Änderung. Ungültige Erinnerungen verändern weder sonstige Einstellungen noch Vorlagen. Ein fehlendes Erinnerungsfeld in einem ansonsten gültigen Export erhält den bisherigen Bestand.

Die bewusst aktivierte DeepL-Funktion wird mit synthetischem Schlüssel und nachgebildeten Antworten geprüft. HTTP-403/503, beschädigtes JSON, fehlende oder ungültige Übersetzung, Transportfehler, Zeitlimit und Abbruch erhalten das Original und erlauben erneuten Start. Hinweise enthalten keinen Schlüssel. Gültige Diensttexte gelangen ausschließlich als Textknoten in die Seite; vorhandenes Chatmarkup bleibt bestehen. Eine laufende oder bereits erfolgreiche Übersetzung wird durch Doppelklicks nicht erneut angefordert; entfernte Nachrichten übernehmen keine verspäteten Antworten. Ohne Aktivierung oder Schlüssel gibt es keine Übersetzungsanfrage. Der echte Dienst wurde nicht aufgerufen.

### Dokumentation und Header

`tests/hilfen/browser/documentation.mjs` rendert den tatsächlichen Bereichsüberblick `UEBERBLICK.md` mit dem deklarierten `marked` 18.2.1 als GFM. Es prüft lokale Bild-/Downloadlinks und Markdown-Abschnittsanker im Überblick und in allen Dokumenten unter `docs/`. Die Browserdarstellung verwendet eine GitHub-ähnliche Lesefläche bei 390 und 1280 Pixeln, mit der echten PNG-Datei und ohne horizontalen Seitenüberlauf. Externe Badge-Bilder werden ausschließlich für die isolierte Aufnahme durch neutrale lokale Beschriftungen ersetzt; das ist kein GitHub-Rendering- oder CI-Erfolgsnachweis. Technische Ansichten wie `ueberblick-breit.png` und `ueberblick-schmal.png` liegen nur im temporären Testverzeichnis.

Für die gezielte Dokumentationsarbeit ist `node tests/abnahme/browser.test.mjs --docs-only` verfügbar. Der Filter ist nicht mit `--photo-only` oder `--capture-preview` kombinierbar. Der vollständige Abschluss und der Aufnahmebefehl führen weiterhin alle Browsergruppen aus. Bei einem lokalen Auftrag ohne Staging berücksichtigt die Strukturprüfung auch nicht ignorierte neue Projektdateien als gültige Linkziele; im frischen Checkout müssen diese Dateien tatsächlich vorhanden sein.

Für gezielte native Layout- und Kalenderprüfungen gibt es zusätzlich `node tests/abnahme/browser.test.mjs --native-layout-only` (ebenso `--photo-only` und `--forum-only`). Dieser Entwicklungsfilter führt dieselben Fälle aus dem vollständigen Lauf aus und legt seine temporären Ergebnisse getrennt im Testverzeichnis ab. Er lässt sich mit keinem anderen Filter kombinieren und ersetzt den vollständigen Abschlusslauf nicht. Die Kalenderfixture hält den gewählten Tag fest und lässt nur `Date.now()` relativ fortlaufen, damit jQuery-Animationen im Test vollständig enden können.

### Zuordnung der Prüfungen

Browserhelfer stehen unter `tests/hilfen/browser/`, Funktionstests unter `tests/funktionen/<einheit>/`.

| Kriterien | Führende Prüfungen |
| --- | --- |
| Q-01 bis Q-09 | `admincall-workflow.mjs`, `warning-macro.test.mjs`: nativer Bearbeitungs-/Weiterleitungsweg, gezielte Themenwahl, Benennung, Kopierzeitpunkt, Parametergrenzen, KCode und Fehler-/Doppelaktionen. |
| Q-10 bis Q-20 | `case-analysis.test.mjs`, `case-analysis.mjs` (Browser): Jahreswechsel, gesamte ältere Geschichte, Zusammenführungen, Rollen/E-Mail/Unicode, alle Suchseiten und mehr als 50 Details, positive andere Nicks sowie getrennte unvollständige Ergebnisse. |
| Q-21 bis Q-24 | `ems-profile.test.mjs`, `ems-interface.mjs`: fünf Nicks in 18 Meldungen über drei Seiten, acht Spalten, Status/Profildaten, Fehler, erneute Initialisierung und Fall-/Suchwechsel. |
| Q-25 bis Q-35 | `photo-analysis.test.mjs`, `photo-workflow.mjs`: native Fotoaktionen, Bot, manuelle Auswahl, Alter, neutrale KI-Werte, Rohscores, begrenzte Wiederholung, Bildwechsel und Albumgrenzen. |
| Q-36 | `warning-standard.test.mjs`, `browser.test.mjs`: Umstellung, spätere eigene Änderungen, Standard laden, gültige/ungültige Importe, Export und Neustart. |
| Q-37 bis Q-38 | `build.test.mjs`, Build-/Struktur-/Ausgabevergleich und sauberer Neuaufbau: fehlerhafte Eingaben, sichere Übernahme/Rücksicherung, weitere Kategorie und genau die registrierten unabhängigen Ausgaben. |
| Q-39 | Vollständige Admincall-/EMS-/Foto-/Dokumentations-Browserprüfungen: Hell/Dunkel, schmale/breite und kurze Ansichten, Tastatur, Tooltips und eigener Scrollbereich. |
| Q-40 | Textstandardprüfung und `admincall-preservation.mjs`: normale Themen und beide Originale, 18 sonstige Makro-/Kommentarwege, Wiedervorlagen, Einstellungsrundlauf, Übersetzung sowie vorhandene Entwurfsprüfung in `browser.test.mjs`. |
| Q-42 | Paketliste, Quell-/Ausgabemetadaten und Dokumentation; gemeinsame Produktversion aus `package.json` in allen vier Scripts, reproduzierbarer Bytevergleich und stabile Identitäten. |

### Abnahme

Abgenommen wird der Release-Stand der vier Scripts in einer echten Userscript-Verwaltung; das Ergebnis steht im Abschlussbericht, nicht im Repository.

- [ ] Installation aller vier Scripts aus den Release-Dateien in einer Userscript-Verwaltung ohne Fehlermeldung.
- [ ] Update über eine vorhandene Installation: Einstellungen, eigene Vorlagen und Wiedervorlagen bleiben erhalten.
- [ ] Erststart auf den jeweiligen Knuddels-Seiten; der Admincall-Fußbereich nennt die Produktversion.
- [ ] Hell- und Dunkelmodus in Admincall und Forum.
- [ ] Verhalten ohne Netz beziehungsweise bei nicht erreichbaren Zusatzdiensten (KI-Prüfwert, Übersetzung): Originalinhalte bleiben bedienbar.
- [ ] Deinstallation entfernt die Erweiterungen; die Knuddels-Seiten funktionieren unverändert.
| Q-43 | `documentation.mjs`: tatsächlicher PNG-Header, allgemeiner Bereichsüberblick `UEBERBLICK.md`, vier private Knuddels-Downloads, lokale Links/Anker und Rendering bei 390/1280 Pixeln. |

## Vorschau

Aufnahmeweg, Headergrafik und Forum-Symbol beschreibt [VORSCHAU.md](VORSCHAU.md).

## Version und Release

BrowserScripts sind installierbare Userscripts. Es gibt keine zusätzliche persönliche Windows-Release-Ablage und keinen dafür benötigten Kopierhelfer. Fertige Dateien bleiben unter `dist/Knuddels/`; es werden weder Windows-Installer noch Android-Pakete oder Knuddels-UserApp-Freigaben erzeugt. Bestehende persönliche Ablagen und Browserprofile werden durch Build und Dokumentationspflege nicht verändert.

Für private Updates liest Orvonkey die gebauten Dateien aus `PolaroidK/Knuddels`, Branch `main`, Ordner `project/browser-scripts/dist`, über die authentifizierte GitHub-API. Eine Änderung muss dafür im verbundenen Branch vorliegen; ein lokaler Build allein reicht nicht. Ein GitHub-Release ist für diesen Bezug keine Voraussetzung. Gesondert beauftragte private Releases bleiben über den vorhandenen Tag-Workflow möglich.

Die [Nutzeranleitung](BEDIENUNG.md#private-github-updates-mit-orvonkey) beschreibt Installation, native Quellkonfiguration und den lokal DPAPI-verschlüsselten GitHub-Lesezugang. Die Zugangsdaten gehören ausschließlich in den nativen Oryven-Dialog. Der lokale Build benötigt weiterhin weder Token noch Signierung. Die rekursive Quellenfunktion ist mit Oryven 1.0.89 veröffentlicht; eine persönliche Installation oder produktive Quellenmigration wird hier nicht behauptet.

Der private Tag-Workflow `.github/workflows/browser-scripts-release.yml` liest mit `node project/browser-scripts/tools/build.mjs --list` die bereichsrelativen Ausgabepfade (`dist/<Kategorie>/<Datei>`, vom Repository-Stamm aus unter `project/browser-scripts/`) aus derselben zentralen Liste und übergibt genau diese Dateien als Array an `gh release create`. Der reine Listenaufruf erzeugt keine Dateien. Kategorien werden nicht durch einen flachen Glob übergangen; es gibt keine zweite Release-Dateiliste. Gleichnamige künftige Scriptvorlagen sind ausgeschlossen, weil sie direkt unter `src/` liegen. Eine weitere feste Dateiliste für Build, allgemeine Prüfungen oder Upload ist nicht zu pflegen; keine zusätzlichen Release-Manifeste oder Beilagen erzeugen. Die Buildtests prüfen ein synthetisches zusätzliches Script, das Abweisen nicht registrierter Quellen und problematischer neuer Dateinamen sowie den Erhalt der letzten funktionierenden Ausgabe bei Fehlern.

## CI

Die CI installiert aus der Lockdatei, prüft Abhängigkeiten, Struktur und reproduzierbare Auslieferung, führt Grundlagen und Grundtest sowie die Funktionstests der geänderten Einheiten aus und bestätigt anschließend den unveränderten Git-Stand. Die Browserabnahme (Stufe 4) läuft im Release-Weg. Ein gesondert beauftragter Release enthält genau die registrierten Scriptdateien. Keine Archive, optionalen JSONs oder Prüfsummen als Nutzerbeilage anhängen.

Der Prüfworkflow `.github/workflows/browser-scripts-check.yml` läuft nur bei Änderungen unter `project/browser-scripts/**`, an den genutzten gemeinsamen Werkzeugen (Strukturprüfung, Testrunner, `project/tools/testing/`) und an der eigenen Workflow-Datei. Pushes auf allen Branches, Pull Requests, Aufrufe per `workflow_call` aus dem Release-Weg und manuelle Starts prüfen ausschließlich. Der Release-Weg ist `.github/workflows/browser-scripts-release.yml`; er läuft nur, wenn er manuell per `workflow_dispatch` auf dem Tag `browser-scripts/vX.Y` mit den Eingaben `tag` und `publish` gestartet wird (ein Tag-Push startet keinen Lauf), prüft den Tag mit `project/tools/release_state.py` (Baustein release-stand) gegen `version` in `package.json` und die erste Zeile der Release-Notes, führt den Prüfweg per `workflow_call` vollständig und danach die Browserabnahme in Edge aus und veröffentlicht nur mit `publish` und nie über einen vorhandenen Release den Release „BrowserScripts X.Y“ mit genau den vier Scriptdateien im auslösenden Repository. Die Veröffentlichung verwendet ausschließlich den auf das auslösende Repository begrenzten `GITHUB_TOKEN` mit `contents: write`; weitere Secrets sind nicht nötig. Alle `gh`-Uploads bleiben im auslösenden Repository; danach gleicht `project/tools/release_assets.py` (Baustein release-abgleich) die veröffentlichten Assets mit den geprüften Scriptdateien ab. Es werden keine Actions-Artefakte hochgeladen, daher ist kein zusätzlicher Aufbewahrungsworkflow erforderlich.

## Grenzen

Die Nutzerinstallation ist browser- und managerneutral. Benötigt werden die in der [Nutzeranleitung](BEDIENUNG.md) beschriebenen Userscript-Schnittstellen. Die automatisierte Browserprüfung läuft derzeit mit Edge und nachgebildeter Userscript-Umgebung; sie belegt keine vollständige Browser-/Manager-Matrix.

Künstliche Testseiten und nachgebildete Antworten sind keine echte Userscript-Manager-/Knuddels-Live-Abnahme. Persönliche Kontoberechtigungen, externe DeepL-/KI-Dienste und reale Moderationsaktionen werden nicht ausprobiert. Eine private Anwendung bleibt von deren tatsächlicher Erreichbarkeit und den eigenen Berechtigungen abhängig.
