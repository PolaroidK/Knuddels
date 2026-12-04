# Privater Markdown-Import

Die [synthetische Vorlage](../contracts/ftp.example.md) trennt Profile von Projekten.
Ein Profil besitzt einen eindeutigen Überschriftsnamen, Entwickler-Nick,
FTP-Nutzer, FTP-Passwort und FTP-Server (LIVE). Projekte stehen in eigenen
`## Projektzuordnung: <Name>`-Abschnitten. Die Nick-Zuordnung wird ausdrücklich
gelesen und niemals aus der Reihenfolge der Profile abgeleitet.

Projektfelder: Entwickler-Nick, GitHub-Repository als Identifikationsmetadatum,
absoluter Projektordner, absoluter Quellordner der fertigen Releaseablage,
absolute Freigabedatei, Appname, FTP-Zielverzeichnis und Überwachung
(`aktiviert` oder `deaktiviert`). Ein GitHub-Feld beauftragt keinen Git-Abruf.

`FTP-Profil` ist zusätzlich nötig, wenn mehrere Konten denselben Nick haben.
Im Dialog kann das konkrete zugehörige Konto gewählt werden; die bestätigte
Auswahl wird bei Mehrdeutigkeit zurückgeschrieben. OFFEN und unvollständige
Zugangsdaten bleiben sichtbare Einrichtungsfälle, bis sie vollständig sind.

## Bestätigte Zuordnungen

Die Ablage liegt unter dem über Windows aufgelösten Dokumente-Ordner. Die
private Quelle enthält die tatsächlichen absoluten Pfade.

| Projekt | Ordner unter Releases/Knuddels User Apps | Appname im Manifest | Konto | FTP-Ziel |
| --- | --- | --- | --- | --- |
| Hall of Games | Hall of Games | Hall of Games | Polaroid | /ftp/hog |
| Michasecke | Michasecke | Michasecke | Polaroid | /ftp/michasecke |
| OnlyMen | OnlyMen | OnlyMen | Chip und Chap | /ftp/OnlyMen |
| MischWerk | MischWerk | MischWerk | Otterchen | /ftp/MischWerk |

Jeweils gehört `.freigaben/<Ordnername>.json` außerhalb des Uploadordners dazu.
Die vier UserApps liegen als Bereiche `hall-of-games`, `michasecke`, `only-men`
und `mischwerk` im selben Repository. Bei aktiver Überwachung löst eine neue
gültige Freigabedatei den Upload aus.

## Konflikte und Wiederherstellung

Ziel- und Überwachungsänderungen werden gezielt ersetzt; andere Felder,
Kommentare, UTF-8-BOM und Zeilenenden bleiben bestehen. Ein geänderter Stand
muss erneut eingelesen werden. Geänderte Identitäten und Überschneidungen mit
manuellen Einträgen werden nicht geraten oder still überschrieben. Entfernte
importierte Projekte bleiben als pausierte Einrichtungsfälle erhalten.

Quelle und DPAPI-Speicher bilden keine gemeinsame Dateisystemtransaktion.
Der Importbetrieb wird vor dem Quellschreiben dauerhaft pausiert und erst
nach erfolgreicher passender Übernahme fortgesetzt. Ein Abbruch dazwischen
kann keinen Upload mit einem alten Ziel starten. Ein älterer Aktivierungswert
in einer erstmals eingelesenen Datei genügt nicht zur Aktivierung.
