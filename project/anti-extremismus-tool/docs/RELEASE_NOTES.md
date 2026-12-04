AntiExtremismusTool (AET) 1.1

Neu in 1.1:

- Hersteller ist jetzt Solvex. Eigenes Wissen wird beim ersten Start automatisch in den neuen Datenordner übernommen; die alte Datei wird erst danach entfernt.
- Der Installer ist jetzt AntiExtremismusTool-1.1.msi statt AntiExtremismusTool-Setup-1.0.exe.

Das MSI installiert für alle Benutzer nach C:\Program Files\Solvex\Anti-Extremismus-Tool (bisher C:\Program Files\AntiExtremismusTool) und erscheint unter „Installierte Apps“ als AntiExtremismusTool. Voraussetzung sind Windows 11 mit 64 Bit und Administratorrechte; die .NET-Laufzeit ist enthalten. Eine Installation des bisherigen Setups wird dabei automatisch entfernt, eigene Regeln bleiben erhalten. Ein vorhandener Windows-Anmeldestart wird auf den neuen Ordner übernommen; neu einrichten lässt er sich mit msiexec /i AntiExtremismusTool-1.1.msi AUTOSTART=1. Desktop-Verknüpfung und Programmstart nach der Installation entfallen. Der Installer ist nicht digital signiert.

Chattext und Ergebnisse werden von der Anwendung weder gespeichert noch übertragen; eigene Regeln bleiben lokal. Keine automatische Sanktion. Der Bereichsüberblick project/anti-extremismus-tool/UEBERBLICK.md beschreibt Installation, erste Prüfung und Hilfe.
