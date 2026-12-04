Knuddels QuickKeys 1.1

Neu in 1.1:

- Hersteller ist jetzt Solvex. Einstellungen und Textbausteine ziehen beim
  ersten Start automatisch in den neuen Datenordner um; der bisherige Ordner
  wird erst nach erfolgreicher Übernahme entfernt.
- Der Installer ist jetzt **KnuddelsQuickKeys-1.1.msi** statt
  KnuddelsQuickKeys-Setup.exe.
- Eine noch laufende ältere Version und die neue Version starten nie gleichzeitig.
- Die Deinstallation entfernt jetzt auch Anmeldeaufgabe und Autostart-Eintrag.

## Installation

Windows x64 und Administratorrechte sind erforderlich; die .NET-10-Laufzeit ist
enthalten. Das MSI installiert für alle Benutzer nach
`C:\Program Files\Solvex\QuickKeys` (bisher `C:\Program Files\Knuddels QuickKeys`)
und legt eine Verknüpfung im Startmenü an, keine Desktop-Verknüpfung mehr. Eine
Installation des bisherigen Setups wird dabei automatisch entfernt, eine laufende
Instanz vorher beendet; Einstellungen und Textbausteine bleiben erhalten. Der
Autostart behält bei einem Update seinen Zustand und zeigt auf den neuen Ort; bei
einer Neuinstallation ist er aus und lässt sich in der App aktivieren. Normale
QuickKeys senden in das aktive Programm; Alt+Z sendet standardmäßig
`/admin ?time` mit Enter.

Das Teamleiter-Menü setzt den Knuddels-Java-Desktopclient mit einem als Knuddels
erkennbaren Installationspfad voraus. Der Installer ist nicht digital signiert.
Eine Projektlizenz ist weiterhin offen. Der Download setzt Zugriff auf das
private Repository `PolaroidK/Knuddels` voraus.
