MyChannel Deploy 1.2

Für Windows x64, ohne eingebettete FTP-Konten.

Neu in 1.2:

- Hersteller ist jetzt Solvex. Profile, Zuordnungen und Verlauf ziehen beim
  ersten Start vollständig und geprüft in den neuen Datenordner um; der
  bisherige Ordner wird erst danach entfernt.
- Der Installer ist jetzt **MyChannel-Deploy-1.2.msi** statt
  MyChannel-Deploy-Setup.exe.

Das MSI installiert für alle Benutzer nach C:\Program Files\Solvex\MyChannel Deploy
(bisher C:\Program Files\MyChannel Deploy), benötigt Administratorrechte und
enthält die .NET-Laufzeit. Eine Installation des bisherigen Setups wird dabei
automatisch entfernt. Der Anmeldestart im Infobereich zeigt danach auf den neuen
Ort; Profile und Verlauf bleiben erhalten. Der Freigabe-Ablageort
<Dokumente>\Releases\Knuddels User Apps bleibt unverändert. Der Installer ist
nicht digital signiert.

Profile und Zuordnungen werden für das aktuelle Windows-Konto DPAPI-geschützt
abgelegt. Verbindungen nutzen den bestehenden unverschlüsselten FTP-Transport;
FTPS und SFTP werden nicht unterstützt. Ein Upload startet keine Knuddels-App.
