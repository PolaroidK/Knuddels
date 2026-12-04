MischWerk Verwaltung 1.2

Für Windows x64.

Neu in 1.2:

- Hersteller ist jetzt Solvex. Die persönliche Konfiguration zieht beim ersten Start automatisch in den neuen Datenordner um; der bisherige Ordner wird danach entfernt.
- Der Installer ist jetzt ein MSI-Paket statt der bisherigen Setup-EXE.

[Windows-Installer herunterladen](https://github.com/PolaroidK/Knuddels/releases/download/verwaltung/v1.2/MischWerk-Verwaltung-1.2.msi)

Das MSI installiert das Programm für alle Benutzer unter C:\Program Files\Solvex\Verwaltung (bisher für das eigene Windows-Konto unter %LOCALAPPDATA%\Programs\MischWerk Verwaltung). Die Installation benötigt Administratorrechte, das Programm selbst nicht. Eine Installation des bisherigen Setups wird dabei automatisch entfernt; die persönliche Konfiguration bleibt erhalten. Angelegt wird der Startmenüeintrag, keine Desktopverknüpfung mehr.

Der Installer enthält die .NET-Laufzeit, Lizenzbeigaben und die Firebase-Clientverbindung. Der Installer ist nicht digital signiert. Voraussetzung sind Windows x64 ab Windows 10 Build 19045, Internet und das berechtigte MischWerk-Inhaberkonto. Passwörter und Sitzungen sind nicht enthalten.
