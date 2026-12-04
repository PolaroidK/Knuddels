# MischWerk Verwaltung – Architektur

Einrichtung, Build und Prüfungen stehen in der [Entwicklungsanleitung](ENTWICKLUNG.md), die Firebase-Verträge im [Schnittstellenvertrag](INTEGRATION.md).

## Module

`src/MischWerk.Verwaltung.Core` enthält die Kontenmodelle, den Anmeldedienst, den speichergebundenen Sitzungstransport sowie fachlich getrennte Teilklassen von `AdministrationClient`: Kontenerstellung und Passwort-E-Mail (`Accounts`), DJ-Serverzugang (`DjAccess`), Berechtigungen und Verlauf (`Permissions`), Profilzuordnung (`EditorialBindings`) und Knuddels-Zuordnung (`DjKnuddels`). Der Verlauf wird als Datenmodell `PermissionHistoryEntry` geliefert; die Formatierung übernimmt die Oberfläche. Core besitzt keine Abhängigkeit von WPF oder der Musikredaktion und keine zusätzlichen NuGet-Pakete.

`src/MischWerk.Verwaltung` enthält die WPF-Anmeldung, das Hauptfenster und getrennte Ansichten für Berechtigungen, DJ-Zugänge sowie Kontenerstellung. Die Ansichten verwenden `IAdministrationClient` für Daten und Änderungen sowie `ISessionReads` für ausdrückliches Neuladen und Vorladen der Lesestände. `Views/UserMessages` übersetzt Dienstfehler in Statusmeldungen, `Views/PermissionChoice` hält den Bedienzustand eines Rechtekästchens. Gemeinsame MischWerk-Stile liegen in `Design/Colors.xaml`; die bereitgestellten Verwaltungsressourcen liegen ausschließlich im Modulordner `Assets/`.

## Gestaltung

Die Fenster verwenden dieselbe Grundgestaltung wie die Musikredaktion: Bahnschrift, eine 42 Pixel hohe eigene Titelleiste mit Windows-Fensteraktionen, eine 220 Pixel breite Seitenleiste und die vorhandenen Schwarz-/Gold-/Cremetöne. `WindowTitleBar` bündelt Minimieren, Maximieren, Wiederherstellen und Schließen für Hauptfenster und Anmeldung. Die Anmeldung blendet nicht benötigte Fensteraktionen aus. Die Arbeitsseiten teilen dieselben Eingabe-, Auswahl-, Fokus- und Checkboxstile. Die Übersicht führt direkt zu den Arbeitsbereichen; Änderungsverlauf, Arbeitsfreigaben und Profilzuordnung verwenden getrennte Reiter. Live Studio und Musikredaktion werden als Gestaltungsreferenzen nur gelesen.

## Vorladen und Bereichswechsel

Die Anmeldung lädt Rechtekatalog und geschützte Kontenliste über parallel gestartete Aufgaben und übergibt die bestätigten Ergebnisse direkt an `AdministrationSession`. Die Ansichten fordern diesen Anfangsstand nicht erneut an. Im Hauptfenster werden der Verlauf des ersten aktiven Fremdkontos sowie Zugang und Nick des anfänglich ausgewählten DJ-Kontos parallel vorgeladen. Fremde DJ-Passwörter werden nicht pauschal für sämtliche Konten geladen. Das Vorladen schreibt keine Daten und besitzt keinen periodischen Hintergrundtimer.

Gleichzeitige Abrufe desselben Schlüssels teilen eine laufende Aufgabe. Der Abbruch eines einzelnen Aufrufers beendet diese gemeinsame Aufgabe nicht; Abmelden und Programmende brechen die Sitzung vollständig ab. Fehler bleiben nicht als gültige Ergebnisse gespeichert. Die Zeitgrenzen verwenden eine monotone Uhr und werden in den Tests ohne Wartezeiten vorgerückt. Ein warmer Bereichswechsel verwendet die vorhandenen Ergebnisse ohne weitere HTTP-Anfragen. Für kalte oder abgelaufene Daten bleibt die Antwortzeit des bestehenden Dienstes maßgeblich.

Die Rechteansicht gibt Kontenauswahl und Eingaben frei, sobald der Kontenstand vorliegt. Der Änderungsverlauf lädt unabhängig davon weiter. DJ-Zugang und Nick werden parallel abgerufen. Explizites Neuladen sowie Schreibvorgänge verwerfen zwischengespeicherte Lesestände; der vorhandene geschützte Client behält alle Prüfungen für echte Serverzugriffe. Einzelheiten stehen im [Schnittstellenvertrag](INTEGRATION.md#zugriffsschutz).

Die Oberfläche zeigt Feldnamen, Aktionen und tatsächliche Lade-, Fehler- oder Speicherzustände. Dauerhafte Erklärabsätze, Untertitel und die bisherige erklärende rechte Übersichtsspalte entfallen. Die Fachrechte besitzen kurze sichtbare Namen; ihre Beschreibungen sind als Tooltip und zugänglicher Hilfetext hinterlegt.

## Zuständigkeiten

`App` und `MainWindow` steuern Start, Abmelden und Navigation; XAML und bereichsbezogene Code-behind-Dateien halten Darstellung und Bedienzustände. Die Ansichten delegieren Datenzugriff und Speicherprüfung an `IAdministrationClient` und steuern Lesestände ausschließlich über `ISessionReads`. `AdministrationSession` besitzt ausschließlich sitzungsgebundene Lesestände und deren Verwerfung; der darunterliegende Client behält die echte Autorisierung. Authentisierung, Transport, Berechtigungsvertrag, Konten-, DJ- und Profilzuordnungsdaten sowie Knuddels-Zuordnung liegen im WPF-unabhängigen Core. Die xUnit-Tests liegen getrennt nach Core (`tests/MischWerk.Verwaltung.Tests`, ohne WPF) und Oberfläche (`tests/MischWerk.Verwaltung.UiTests`); Installer-Abnahme und Teststufen kommen aus den gemeinsamen Bausteinen, die Abhängigkeitsprüfung aus der NuGet-Prüfung beim Wiederherstellen.
