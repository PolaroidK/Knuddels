# Architektur und Freigabevertrag

Die Anwendung ist C# mit WPF / .NET 10. Python ist ausschließlich Build- und
Testwerkzeug. MainWindow zeigt Zuordnungen und Verlauf; ImportWindow verwaltet
private Quellen und FTP-Zielauswahl. Pro Windows-Konto läuft eine App-Instanz.

## Quellen und Konsistenz

MarkdownImport trennt Profile und Projekte. Mehrere Konten desselben Nicks
benötigen eine ausdrückliche FTP-Profil-Bindung. Unvollständige Einträge bleiben
sichtbar. ImportStore speichert Profile, Projekte, Herkunft und Quelldigest
zusammen als atomaren DPAPI-CurrentUser-Umschlag. Manuelle profiles.v1 und
projects.v1 bleiben erhalten. Überschneidungen werden als Konflikt behandelt.
BundledProfileStore bleibt ein gezielter Leser alter Pakete für Diagnose;
ProfileCatalog verwendet ausschließlich lokale und importierte Profile.

Vor dem Rückschreiben wird der Importbetrieb angehalten und dauerhaft pausiert.
Nur ausgewählte Felder ändern sich. Die Quellbytes werden unter Schreibsperre
verglichen; ein benannter Mutex serialisiert kooperierende Zugriffe. Eine gleich
geschützte temporäre Datei wird vollständig geschrieben, erneut geparst und
atomar ersetzt. Scheitert die interne Übernahme danach, bleibt der Betrieb
pausiert. Vor dem Fortsetzen wird der Quelldigest geprüft. Ein fremdes Programm,
das Dateien selbst ungeachtet offener Handles per Rename ersetzt, nimmt nicht
an diesem kooperativen Protokoll teil; dann ist die Quelle erneut zu prüfen.
Änderungen während der Einrichtung werden nicht still zusammengeführt.

Profil- und Zuordnungsverwaltung zeigen manuelle sowie importierte Einträge;
unvollständige Konto- und Projektabschnitte bleiben sichtbare Einrichtungsfälle.
ImportedSourceEditor vergleicht vor jeder Änderung Quelldigest und gespeicherten
Importstand, pausiert den Zwischenstand dauerhaft und lässt MarkdownImport nur
die ausgewählten Felder ändern. Vor dem atomaren Quelltausch werden Profile,
Projektidentitäten und FTP-Ziele gegen Konflikte geprüft. Ein geänderter
Projektpfad erzeugt keine veraltete zweite Zuordnung. Zugangsdatenänderungen
pausieren abhängige Zuordnungen; eine ausdrückliche Aktivierung im Editor
benötigt einen erneuten lesenden Zielabgleich. Scheitert die abschließende
DPAPI-Übernahme, bleibt der Zwischenstand pausiert und der Quelldigest blockiert
alte Zuordnungen. Profil- und importierte Zuordnungsnamen bleiben stabil.

UiOperation führt Dialogaktionen mit Dispatcher-Rückkehr und Abbruchsignal
aus. Datei-/DPAPI-Arbeit und die gesamte FTP-Prüfung laufen außerhalb des
UI-Threads. Schließen fordert asynchrone Abbruchcallbacks an und wartet
bedienbar auf den sicheren Abschluss. Der Quellmutex lässt sich per Token
abbrechen; unmittelbar vor dem atomaren Austausch wird erneut geprüft.
Ein abgebrochener Import kann keine Zuordnung automatisch reaktivieren.
Auch Monitorstopp und lokales Neuladen werden asynchron abgewartet. Die
Stabilitätsprüfung startet ihre Verzögerung und Hasharbeit im Hintergrund.

## Freigabe, Kopie und Upload

ReadyReleaseMonitor prüft periodisch nur die zugeordnete Freigabedatei.
Pflichtfelder sind schemaVersion 1, appName, appVersion, buildNumber, releaseId
und files mit path, size und sha256. appVersion enthält zwei oder drei durch
Punkte getrennte nicht negative Ganzzahlen aus ASCII-Ziffern, etwa 1.0 oder
0.1.449. Präfixe, Versionszusätze und Leerraum sind nicht zulässig. Die positive
buildNumber bleibt davon unabhängig; MischWerk kann beispielsweise App-Version
0.1.449 und Buildnummer 449 angeben. Die eigene Produktversion von MyChannel
Deploy folgt weiterhin dem Format X.X.
Doppelte JSON-Felder, unsichere oder doppelte
Pfade, Verknüpfungen, fehlende, zusätzliche oder abweichende Dateien blockieren.
ReadyRelease erzeugt eine eigene Kopie unter LocalApplicationData/de.solvex.mychanneldeploy/transfers, prüft jede Datei dagegen und überträgt ausschließlich diesen
Stand. Spätere Quelländerungen laufen nicht hinein. Freigabemetadaten werden
nicht hochgeladen. Eigene Kopien werden nach Erfolg, Fehler und geordnetem
Abbruch entfernt. Ein harter Prozessabbruch kann einen eigenen verwaisten
Transferordner hinterlassen; dieser wird nicht automatisch hochgeladen.

ServerStateScanner prüft Größen sowie SHA-256 bei gleicher oder unbekannter
Größe. SyncPlanner plant Ordner, Uploads und überholte Serverdateien. Eine
geänderte app.config wird zuletzt übertragen. DeploymentExecutor aktualisiert
den Serverstand nur nach erfolgreichen Operationen. FTP bietet keine globale
Transaktion; Teilfehler benötigen erneuten vollständigen Abgleich. Ein Upload
aktiviert oder startet keine Knuddels-App.

Erst nach vollständigem Erfolg wird ein DPAPI-geschützter Beleg unter receipts/
mit Quelle, Konto, Ziel und Inhaltsinventar gespeichert. Identische Erfolge
werden auch nach Neustart dedupliziert; ein geändertes Ziel bekommt eine eigene
Bindung. Fehler werden mit zeitlichem Abstand wiederholt. Änderungen der
Importquelle blockieren das Fortsetzen bis zum erneuten Import.

Andere Projektarten behalten den bisherigen dist-Abgleich über LocalDistScanner
und StableDistMonitor. Knuddels-Zuordnungen mit app.config benötigen den neuen
Freigabeweg; Schreibruhe ist dort keine Freigabe.

## Daten und Transport

DPAPI schützt Profile, Zuordnungen und Belege für das aktuelle Konto; Server-
Snapshots bleiben im Speicher. Temporäre Klartextpuffer werden überschrieben.
ActivityLogStore begrenzt den Verlauf ohne Kontozugangsdaten. Die private ftp.md
bleibt eine geschützte Klartextquelle mit ausdrücklich gewähltem Pfad.
Der bestehende Transport verwendet FTP ohne TLS. FTPS und SFTP werden
zurückgewiesen, statt unbemerkt unverschlüsselt verwendet zu werden.

Grundlagen: [DPAPI CurrentUser](https://learn.microsoft.com/en-us/dotnet/standard/security/how-to-use-data-protection),
[File.Replace](https://learn.microsoft.com/en-us/dotnet/api/system.io.file.replace),
[WPF-Aufnahme direkt aus dem Visual](https://learn.microsoft.com/en-us/dotnet/desktop/wpf/graphics-multimedia/how-to-create-a-bitmap-from-a-visual).
