MyChannel Deploy 1.0 für Windows x64, ohne eingebettete FTP-Konten.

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
