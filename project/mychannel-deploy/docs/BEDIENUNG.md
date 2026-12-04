# Bedienung und Fehlerhilfe

ftp.md importieren öffnet eine ausdrücklich gewählte private Quelle. Ihr Pfad
wird erst bei erfolgreicher Übernahme gespeichert. Das Fenster zeigt Projekt,
Nick, konkreten Zugang, Releaseordner, Freigabedatei und bisheriges Ziel.
Fehlende Konten bleiben sichtbar. Quelle pausiert übernehmen speichert ohne
FTP-Verbindung und setzt die Überwachung auch in der Quelle auf deaktiviert.

Das richtige Konto wählen und FTP-Zielordner laden anklicken. Nur direkte
App-Ordner unter /ftp sind auswählbar. Der Stamm selbst, Dateien und tiefere
Pfade sind keine Ziele. Ein Kontowechsel verwirft alte Ladeergebnisse. Vor dem
Speichern wird die Auswahl erneut lesend geprüft. Erst Nach Freigabeprüfung
automatisch hochladen und Ziel speichern und übernehmen aktivieren eine
vollständige Zuordnung. Ein älterer Aktivierungswert allein genügt nicht.

## Fertigen Bau bereitstellen

Der UserApp-Build legt Uploaddateien direkt im App-Ordner unter
<Dokumente>/Releases/Knuddels User Apps ab. Die abschließend atomar erzeugte
Freigabe liegt daneben unter .freigaben. Erst vollständige Übereinstimmung aller
Pfade, Größen und SHA-256 erlaubt den Upload aus einer eigenen geprüften Kopie.
Keine zusätzlichen dist-Unterordner, ZIPs oder Metadaten hineinlegen.
Ein vorübergehend unvollständiger Stand bleibt blockiert. Schreibpausen lösen
keinen Upload aus. Erfolgreiche identische Inhalte werden nicht erneut
übertragen. Version und Buildnummer verändert das Tool nicht.
Die App-Version in der Freigabe darf zwei- oder dreiteilig sein, etwa `1.0`
oder `0.1.449`; die Buildnummer bleibt unabhängig davon eine positive Ganzzahl.

Freigegebene lokale Löschungen können nach vollständiger Prüfung entsprechende
Serverdateien entfernen. Ein Upload aktiviert oder startet keine Knuddels-App.

## Änderungen und Fehler

Während Laden, Zielprüfung oder Speichern bleibt das Fenster bedienbar.
Nur widersprüchliche Änderungen am gerade bearbeiteten Formular sind vorübergehend
gesperrt. **Abbrechen** oder Fenster-X fordert den Abbruch an. Ein bereits
begonnener Dateitausch wird sicher beendet; anschließend schließt das Fenster.
Eine wartende Dateisperre lässt sich abbrechen, ohne die Quelle zu verändern.
Auch das Anhalten laufender Übertragungen vor einem Dialog blockiert die
Oberfläche nicht. Lange Vorgangstexte im Verlauf umbrechen vollständig.

**FTP-Profile** zeigt alle manuellen und gespeicherten importierten Konten.
Unvollständige Kontoabschnitte aus der unveränderten Quelle sind ebenfalls
sichtbar und können ergänzt werden. Ein Eintrag zeigt seine Herkunft und
füllt die Felder vor; das Passwort bleibt verdeckt. **In ftp.md speichern**
schreibt nur die bearbeiteten Zugangsfelder in den ausgewählten Kontoabschnitt
zurück und übernimmt den Stand verschlüsselt. Der eindeutige Profilname bleibt
erhalten. Betroffene Zuordnungen bleiben anschließend bis zur erneuten
Aktivierung nach Zielabgleich pausiert. Manuelle Profile speichert die App
weiterhin lokal. Importierte Konten werden nicht über **Entfernen** gelöscht.

![Profilverwaltung mit manuellen, importierten und unvollständigen synthetischen Konten](screenshots/profile-beispiel.png)

**Zuordnungen verwalten** zeigt alle manuellen und importierten Einträge,
einschließlich offener Einrichtungsfälle. **Bearbeiten** oder ein Doppelklick
öffnet die vorhandene App-Zuordnung mit Projektordner, Releaseordner,
Freigabedatei, Appname, FTP-Konto und Ziel. Der Anzeigename bezeichnet den
Eintrag in der Übersicht; der Appname muss zum Freigabemanifest passen.
Importierte Einträge zeigen die Quelldatei und schreiben mit **In ftp.md
speichern** dorthin zurück. Ihr Name bleibt zur eindeutigen Identifikation
unverändert. Zugang oder Ziel werden nicht aus anderen Einträgen geraten.

![App-Zuordnung mit erklärten Feldern und Rückschreiben in die synthetische Quelle](screenshots/zuordnung-beispiel.png)

Änderungen an Quelle, Konto oder Ziel nehmen die automatische Aktivierung
zunächst zurück. Pausierte Zuordnungen lassen sich ohne FTP-Verbindung
speichern. Wer **Nach Prüfung automatisch hochladen** ausdrücklich aktiviert,
lässt vor dem Speichern den Zielordner erneut lesend prüfen. Bei Knuddels-
UserApps sind konkreter Releaseordner, Freigabedatei und Appname erforderlich.
Andere manuelle Projekte können ohne diese drei Felder weiterhin ihren
`dist`-Unterordner verwenden.

Vor dem Importdialog werden Übertragungen geordnet angehalten. Quelle pausiert
übernehmen pausiert importierte Projekte dauerhaft. Unvollständige, neue und
entfernte Einträge starten keinen Upload. Knuddels-dist-Zuordnungen benötigen
den Freigabeweg. Ein Entfernen einer manuellen Zuordnung löscht keine Serverdateien.

Eine geänderte, fehlende oder unlesbare Quelle blockiert den Importbetrieb.
Nach Korrektur erneut einlesen und kontrolliert übernehmen. Konkurrierende
Änderungen werden nicht still überschrieben. Ein Fehler zwischen Rückschreiben
und interner Übernahme bleibt pausiert und lässt sich durch erneutes Einlesen
auflösen. Fehlende oder zusätzliche Dateien, falsche Hashes und Verknüpfungen
werden als blockierte Freigabe angezeigt. FTP-Ausfälle erzeugen keinen
Erfolgsbeleg und werden mit Abstand erneut abgeglichen. Ein Abgleich allein
ist noch kein Übertragungserfolg; der Verlauf unterscheidet Erfolg und Fehler.

## Speicherorte und Beenden

LocalApplicationData/de.solvex.mychanneldeploy enthält geschützte profiles.v1,
projects.v1, imports.v1 und receipts sowie den begrenzten Verlauf. Der erste
Start ab Version 1.2 übernimmt den bisherigen Ordner LocalApplicationData/MyChannel
Deploy vollständig und geprüft und entfernt ihn erst danach; ist der neue Ordner
schon belegt, bleibt der alte unangetastet. Kopien unter transfers sind
vorübergehend und werden nicht übernommen. DPAPI bindet
sie an das aktuelle Windows-Konto. Eine Kopie auf ein anderes Konto ist kein
Zugangsdatenexport. Die private Markdown-Quelle ist separat zu schützen.
Fenster-X blendet die App aus und lässt sie im Tray laufen. Beenden stoppt die
Überwachung. Zugangsdaten niemals in Fehlerberichte oder Screenshots übernehmen.
