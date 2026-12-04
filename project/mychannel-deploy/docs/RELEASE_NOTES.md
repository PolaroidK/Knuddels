MyChannel Deploy 1.1

Für Windows x64, ohne eingebettete FTP-Konten.

Neu in 1.1:

- Alle Fenster haben denselben dunklen Rahmen mit Minimieren, Maximieren und
  Schließen rechts und sind in der Größe veränderbar.
- Spaltenüberschriften sind vollständig sichtbar und stehen bündig über ihren
  Einträgen; die Profilliste nutzt die dunkle Markierung.

Funktionen:

- Private ftp.md lokal einlesen, Nicks und Projekte ausdrücklich zuordnen und
  vorhandene Anwendungsordner unter /ftp auswählen.
- Fertige Knuddels-Releases erst nach vollständiger Freigabeprüfung automatisch
  aus einer eigenen geprüften Kopie hochladen.
- Neue Zuordnungen bleiben bis zur ausdrücklichen Freigabe pausiert;
  unvollständige Konten können vorbelegt bleiben. Fehler werden wiederholt und
  erfolgreiche gleiche Inhalte auch nach Neustart dedupliziert.

Der Installer enthält die .NET-Laufzeit und benötigt Administratorrechte.
Er richtet den Anmeldestart im Infobereich ein. Profile und Zuordnungen werden
für das aktuelle Windows-Konto DPAPI-geschützt abgelegt. Verbindungen nutzen
den bestehenden unverschlüsselten FTP-Transport; FTPS und SFTP werden nicht
unterstützt. Ein Upload startet keine Knuddels-App.
