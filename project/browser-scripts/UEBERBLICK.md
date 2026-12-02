<p align="center">
  <img src="project/assets/browser-scripts-header.png" alt="BrowserScripts – helle Browseroberfläche mit Scriptklammern, Mauszeiger und violetten Bedienelementen" width="820">
</p>

# BrowserScripts

<p align="center">
  <img src="https://img.shields.io/badge/Browser-Userscripts-4285F4" alt="Userscripts">
  <img src="https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black" alt="JavaScript">
  <a href="https://github.com/PolaroidK/Knuddels/actions/workflows/browser-scripts-ci.yml"><img src="https://github.com/PolaroidK/Knuddels/actions/workflows/browser-scripts-ci.yml/badge.svg" alt="CI"></a>
</p>

BrowserScripts ist Polaroids Sammlung persönlicher Userscripts. Sie ergänzen vorhandene Websites um übersichtlichere Ansichten, Textvorlagen und kürzere Arbeitsschritte. Die Scripts richten sich an Nutzer der jeweiligen Website und arbeiten innerhalb ihrer bestehenden Zugangsrechte. BrowserScripts ist der Bereich `project/browser-scripts` des gemeinsamen Repositories [Knuddels](../../README.md).

## Vorschau

Eine bearbeitete Meldung mit synthetischen Angaben und bestätigter Makrokopie. Die Aufnahme zeigt das vollständige gebaute Admincall-Script. Weitere Ansichten zu [EMS](project/docs/BEDIENUNG.md#9-polaroid-extended-ems-optional-ergänzen) und [Fotoverwaltung](project/docs/BEDIENUNG.md#10-fotoverwaltung-bei-bedarf-verwenden) stehen in der Anleitung.

<p align="center"><img src="project/docs/screenshots/admincall-verwarnung.png" width="820" alt="Admincall mit bearbeitbarem Fallkommentar und kurzem Kopierhinweis"></p>

Die [Forum-Oberfläche](project/docs/BEDIENUNG.md#forum-eigenständig-verwenden) mit künstlichen Beispieldaten:

<p align="center"><img src="project/docs/screenshots/forum-uebersicht.png" width="820" alt="Forum mit getrennten Ankündigungen, angehefteten Themen und Diskussionen"></p>

## Funktionen

Die Sammlung ist nach Websites geordnet. Aktuell enthält sie **vier Knuddels-Scripts in Version 1.1: Admincall, EMS, Fotoverwaltung und Forum**. Weitere Einsatzbereiche können später hinzukommen.

- **Extended Admincall** unterstützt die Meldungsbearbeitung mit gruppierten normalen und 20 AE-Themen, bearbeitbaren Fallkommentaren, Maßnahmen und dem abschließenden Verwarnungsmakro. Protokollzeilen lassen sich per Doppelklick in den Fallkommentar übernehmen. Hinzu kommen Vorgeschichte, EMS-Kontrolle, Entwürfe, Wiedervorlagen, Kopierhilfen und persönliche Einstellungen.
- **Extended EMS** ergänzt die Suche um acht deutsche Spalten mit Nick, ausgeschriebenem Accountstatus und Profildaten. Eine Übersicht zählt unterschiedliche Nicks, Meldungen und geprüfte Seiten; Lade-, Zuordnungs- und Abruffehler bleiben erkennbar.
- **Extended Photo Administration** bietet „Ok“ per Bildklick, ein Bot-Makro mit Kopierbestätigung und Altersmarkierungen aus vorhandenen Angaben. Der optionale KI-Prüfwert steht unter dem Foto, mit neutraler Einordnung, begrenzten Wiederholungen und Schutz bei Bildwechseln.
- **Extended Forum** nutzt die Fensterbreite für eine kompakte Themenübersicht ohne Seitenleiste und doppelte Navigation. Angeheftete Themen bleiben direkt sichtbar. Hell-/Dunkelmodus, Seitensuche, eine lokale Sammlung und Wichtig-Markierungen ergänzen die vorhandenen Forenfunktionen.

Jedes Script ist unabhängig installierbar. Die fachliche Entscheidung und die abschließende Prüfung der Formularwerte bleiben beim Nutzer.

## Voraussetzungen und Installation

Benötigt werden ein aktueller Browser mit kompatibler Userscript-Verwaltung und passende Knuddels-Zugangsrechte. Möglich sind beispielsweise Tampermonkey, Violentmonkey oder Orvonkey in einem geeigneten Oryven-Stand. Die [Schnittstellen und Einrichtung](project/docs/BEDIENUNG.md#1-was-du-brauchst) sind in der Anleitung beschrieben. Geprüfte lokale Browser-Fixtures ersetzen keine vollständige Browser-/Manager-Abnahme.

Das Repository ist privat; für den Bezug brauchst du einen berechtigten GitHub-Zugang. Verwende die fertigen Dateien des gewünschten freigegebenen Projektstands aus `project/browser-scripts/dist/Knuddels/`:

| Installationsdatei | Zielseiten |
| --- | --- |
| [extended_admincall.js](dist/Knuddels/extended_admincall.js) | Knuddels-Meldesystem unter `https://*.knuddels.de/ac/` |
| [Extended_EMS.js](dist/Knuddels/Extended_EMS.js) | EMS-Suche unter `ac_search.pl` |
| [Extended_Photo_Administration.js](dist/Knuddels/Extended_Photo_Administration.js) | Unterstützte Profil-, Einzelbild- und Verwaltungsseiten unter `photo.knuddels.de` |
| [Extended_Forum.js](dist/Knuddels/Extended_Forum.js) | Knuddels-Forum unter `https://forum.knuddels.de/` |

Der Release zum Tag `browser-scripts/v1.1` enthält vier gleichnamige Dateien unter `https://github.com/PolaroidK/Knuddels/releases/download/browser-scripts/v1.1/<Datei>`.

Installation und Nutzung benötigen kein Node.js. Die JavaScript-Dateien werden in die Scriptverwaltung importiert oder vollständig in deren Editor eingesetzt und gespeichert. Die [Schritt-für-Schritt-Anleitung](project/docs/BEDIENUNG.md#5-den-scripttext-öffnen-und-kopieren) erklärt beide Wege. Die Dateien nicht als Windows-Programme per Doppelklick starten.

## Erste Schritte

1. Im gewünschten Browserprofil eine kompatible Scriptverwaltung aktivieren und den Zugriff auf die passenden Seiten erlauben.
2. Das gewünschte Script importieren oder seinen vollständigen Text in einen neuen Script-Eintrag einsetzen und speichern. Pro Funktion eine aktive Kopie verwenden.
3. Die passende Website neu laden. Admincall ergänzt den Link **Einstellungen**; EMS startet auf der Suchseite, die Fotoverwaltung auf ihren passenden Fotoansichten.
4. Bei Admincall Darstellung und Vorlagen prüfen. Für eine Verwarnung die native Bearbeitung öffnen, den Typ bestätigen und ein konkretes Thema auswählen. Erst **Eingaben übernehmen** kopiert das fertige `/macro warn` nach erfolgreichem Zwischenablagezugriff.
5. EMS, Fotoverwaltung und Forum nach Bedarf unabhängig ergänzen. Das Forum bietet oben die Auswahl **Darstellung**. Eigene Kontorechte bestimmen weiterhin, welche Daten und Aktionen verfügbar sind.

## Konfiguration und Daten

Nachrichten, Benennung, lange Melde-/Sanktionstexte und kurze Maßnahmen sind getrennt bearbeitbar. **Standard laden** verwendet den eigenen mitgelieferten Textstandard. Einstellungen und Vorlagen liegen im lokalen Speicher der Scriptverwaltung; Fallentwürfe bleiben im Website-Speicher. Die [Textpflege und Sicherung](project/docs/BEDIENUNG.md#nachrichten-und-kommentare-pflegen) erläutert Import/Export und Speichergrenzen. Persönliche Exporte können API-Schlüssel und Wiedervorlagen enthalten und bleiben außerhalb von Git.

Optional kann die eigene Makrotaste in [Knuddels QuickKeys](https://github.com/PolaroidK/Knuddels/tree/main/project/quickkeys), dem Bereich `project/quickkeys` dieses Repositories, die kopierten `/macro …`-Befehle im Knuddels-Client Zeichen für Zeichen tippen. Standard ist **Alt+Einfg**; die Belegung ist dort im Reiter **Tastaturhelfer** frei änderbar. Prüfen und Absenden bleiben manuell. Der [gemeinsame Ablauf](project/docs/BEDIENUNG.md#makros-mit-knuddels-quickkeys-tippen) ist in der Anleitung beschrieben.

Ohne private Quellenanbindung ersetzt du den Code im bereits vorhandenen Script-Eintrag und lädst die Website neu. Die Kombination aus Scriptname und Namespace bleibt bei Updates gleich; eine zweite Installation ist dafür nicht nötig. Einmalige Ausnahme ist der Wechsel auf den Namespace `de.solvex.browserscripts`: Vorher den [Umstieg](project/docs/BEDIENUNG.md#umstieg-auf-den-neuen-namespace) lesen und die Einstellungen sichern.

Die vorbereitete Orvonkey-Anbindung liest ausdrücklich verbundene private GitHub-Quellen beim Oryven-Start, beim Öffnen der Verwaltung und auf manuellen Wunsch. Eine Quelle `project/browser-scripts/dist` kann mit **Unterordner dieser Quelle einbeziehen** auch neue Kategorien erfassen. Vor einem produktiven Pfadumzug müssen die verwendete Installation und die bestehende Quellenbindung geprüft sein. Der GitHub-Lesezugang gehört ausschließlich in den nativen Oryven-Dialog. Die [Update-Anleitung](project/docs/BEDIENUNG.md#private-github-updates-mit-orvonkey) unterscheidet vorbereitete Funktion, Quellenumstellung und persönliche Installation. `@updateURL none` und `@downloadURL none` bleiben mit dieser getrennten Anbindung vereinbar.

DeepL-Übersetzung und Foto-KI sind optionale externe Funktionen. Die Foto-KI übermittelt das ausgewählte Bild über vorhandene Vermittlungsserver an einen externen Prüfdienst. Ihr Prozentwert ist ein Prüfhinweis, kein Echtheitsnachweis. Die [Beschreibung des Bildtransfers](project/docs/BEDIENUNG.md#übertragung-fehler-und-wiederholen) nennt den tatsächlichen Ablauf und die Wiederholungsgrenzen.

## Entwicklung

Quellen und Werkzeuge liegen unter `project/`, temporäre Ausgaben im Repository-Stamm unter `build/browser-scripts/`, installierbare Scripts nach Website unter `dist/`. Die zentrale Liste `userscriptVersions` in `project/package.json` ordnet jeder Quelle `version` und `category` zu. Gemeinsame Ressourcen werden in die eigenständigen Scripts eingebettet.

Mit Node.js 24 und npm im Arbeitsverzeichnis `project/browser-scripts/project`:

```powershell
git clone https://github.com/PolaroidK/Knuddels.git
cd Knuddels/project/browser-scripts/project
npm ci --ignore-scripts
npm run build
npm test
npm run test:browser
npm run check:structure
npm run check:dist
```

Die Browserprüfung benötigt Microsoft Edge und verwendet isolierte synthetische Seiten. Der lokale Build benötigt weder Signierung noch Maintainer-Token. Die [Entwicklungsanleitung](project/docs/ENTWICKLUNG.md) beschreibt Aufbau, vollständige Prüfungen und den privaten Releaseweg, die [Vorschauanleitung](project/docs/VORSCHAU.md) den Aufnahmeweg. Änderungen an Userscripts erfolgen an den Quellen; `dist/` entsteht ausschließlich durch den Build.

## Hilfe und Mitwirken

Die [Nutzeranleitung](project/docs/BEDIENUNG.md) enthält Bedienung, Einstellungen, Updates und Fehlersuche. Zuständig ist der [Issue-Tracker](https://github.com/PolaroidK/Knuddels/issues). Bei Fehlern Scriptname, Seitentyp und relevanten Fehlertext nennen; keine Zugangsdaten, echten Fotos oder vollständigen Fallinhalte teilen. Beiträge und neue Website-Kategorien bitte vorab abstimmen.

## Lizenz und Verantwortliche

Maintainer ist [PolaroidK](https://github.com/PolaroidK); die Scripts führen den Autorennamen **Polaroid**. Eine eigene Projektlizenz ist nicht festgelegt. `UNLICENSED` in den privaten Paketmetadaten erteilt keine allgemeine Weitergabefreigabe. Die Headergrafik gehört zum allgemeinen BrowserScripts-Auftritt; die bestehenden Scripticons bleiben erhalten.
