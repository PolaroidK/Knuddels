<p align="center"><img src="project/MischWerk.Verwaltung/Assets/verwaltung.png" alt="MischWerk Verwaltung" width="180"></p>

# MischWerk Verwaltung

![Version 1.1](https://img.shields.io/badge/Version-1.1-d9b864) ![Windows x64](https://img.shields.io/badge/Windows-x64-0078D4) ![C# und WPF](https://img.shields.io/badge/C%23-WPF%20%2F%20.NET%2010-512BD4) [![Windows CI](https://github.com/PolaroidK/Knuddels/actions/workflows/verwaltung-ci.yml/badge.svg)](https://github.com/PolaroidK/Knuddels/actions/workflows/verwaltung-ci.yml)

Das eigenständige Verwaltungsprogramm für MischWerk bündelt Konten, DJ-Zugänge und einzelne Arbeitsfreigaben. Zugang erhält ausschließlich Alex’ bestehendes, serverseitig festgelegtes Inhaberkonto. Die Musikredaktion kann dadurch vollständig bei ihren Musikfunktionen bleiben.

Eigene Titelleiste, Bahnschrift, goldene Navigation und dunkle Arbeitsflächen orientieren sich an der MischWerk Musikredaktion. Die Anmeldung bleibt kompakt; Konten, DJ-Zugänge und Einrichtung haben eigene Arbeitsseiten.

## Vorschau und Funktionen

Die Aufnahmen zeigen die echte Anwendung mit synthetischen Daten. Der [Aufnahmeweg](project/docs/ENTWICKLUNG.md) ist in der Entwicklungsanleitung beschrieben.

![Konten und einzelne Berechtigungen mit ausschließlich synthetischen Beispielen](project/docs/screenshots/verwaltung-berechtigungen.png)

- Alle vorhandenen E-Mail-Konten einschließlich gesperrter und noch nicht freigeschalteter Konten anzeigen; private interne Namen geräteübergreifend verwalten.
- Die einzeln zuweisbaren Fachrechte des zentralen Katalogs (Rechteschema 3) vergeben: Sendeplan, die sechs Seitentexte mit getrennten Entwurfsrechten, Gestaltung, Teamprofile, Charts, neue Musik, gemeinsame Musikdaten einschließlich Ramp, gemeinsame Audiofassungen und Live Studio. Arbeitsfreigaben lassen sich pausieren. Alex sieht ebenfalls alle Freigaben; seine Inhaberbefugnisse bleiben gegen Änderungen gesperrt.
- DJ-Serveradresse, Port, Moderator-ID, Mountpoint, Benutzername, Passwort, TLS und Öffentlichkeit bearbeiten. Das Passwortauge verdeckt den Wert beim Kontowechsel erneut.
- Den Knuddels-Nick für die Wunschregie dauerhaft zuordnen oder die Zuordnung aufheben.
- Neue Konten ohne Arbeitsrechte anlegen, eine deutsche Passwort-E-Mail ausdrücklich anfordern und anschließend die gewünschten Rechte vergeben.
- Letzte Rechte- und Namensänderungen ansehen; konkurrierende Änderungen werden anhand der bestehenden Revisionen erkannt.
- Die beim Anmelden geladenen Konten weiterverwenden und den ersten Verlauf sowie DJ-Zugang im Hintergrund vorladen. **Neu laden** holt ausdrücklich einen frischen Stand.

![Sichtbare geschützte Inhaberfreigaben mit synthetischem Konto](project/docs/screenshots/verwaltung-inhaberrechte.png)

![Profilzuordnung zwischen Konto und Teamprofil mit synthetischen Daten](project/docs/screenshots/verwaltung-profilzuordnung.png)

## Installieren und starten

Den [Installer für Version 1.1 herunterladen](https://github.com/PolaroidK/Windows-Web-App-MischWerk/releases/download/verwaltung/v1.1/MischWerk-Verwaltung-Setup-1.1.exe). Das Repository und seine Downloads sind privat; du benötigst ein dafür freigeschaltetes GitHub-Konto.

Das Setup enthält die .NET-Laufzeit und die vorbereitete MischWerk-Clientverbindung. Es installiert das Programm fest für das aktuelle Windows-Konto unter `%LOCALAPPDATA%\Programs\MischWerk Verwaltung`. Voraussetzung ist Windows x64 ab Windows 10 Build 19045. Es werden keine Administratorrechte benötigt.

1. `MischWerk-Verwaltung-Setup-1.1.exe` ausführen und die Installation abschließen. Eine Desktopverknüpfung lässt sich im Setup auswählen.
2. **MischWerk Verwaltung** im Startmenü oder über die Desktopverknüpfung öffnen. Die persönliche Auslieferung enthält die vorbereitete Clientverbindung. Nur für ausdrücklich getrennte Prüfinstaller die [Verbindung einrichten](project/docs/ENTWICKLUNG.md#clientverbindung).
3. Mit Alex’ vorhandener MischWerk-E-Mail-Adresse und dem zugehörigen Passwort anmelden. Firebase muss das Konto als feste Inhaberschaft bestätigen. Gewöhnliche Konten können die Verwaltung nicht öffnen.
4. **Konten und Rechte** oder **DJ-Zugänge** öffnen, ein Konto auswählen und Änderungen bewusst speichern. **Konto anlegen** dient der Einrichtung eines neuen Kontos.

## Konfiguration und Daten

Die Anwendung benötigt Internet und das bestehende Firebase-Backend `radio-mischwerk`. Sie besitzt keine Offline-Verwaltung. Jeder Programmstart verlangt erneut eine Anmeldung. Anmeldepasswort und Sitzung werden nicht auf dem PC gespeichert; andere MischWerk-Programme und deren Sitzungen bleiben unabhängig. **Abmelden** entfernt die aktuelle Sitzung aus der Anwendung und öffnet wieder die Anmeldung.

Der Installer ist nicht digital signiert. Zum Aktualisieren die Anwendung schließen und das neue Setup ausführen; die feste Produktkennung erhält den Installationsort. Zum Entfernen **Windows-Einstellungen → Apps → Installierte Apps → MischWerk Verwaltung → Deinstallieren** verwenden. Die zentrale Kontendatenbank sowie eine eigene lokale Clientkonfiguration unter `%LOCALAPPDATA%\MischWerk\Verwaltung` bleiben bei Aktualisierung und Deinstallation erhalten.

![Kompakte Anmeldung der tatsächlichen WPF-Anwendung](project/docs/screenshots/verwaltung-anmeldung.png)

## Entwickeln und lokal bauen

Voraussetzungen: Windows x64, PowerShell 7 und das .NET-SDK aus [global.json](global.json). Alle Befehle in der Bereichswurzel `project/verwaltung` ausführen. Der Build lädt den festgelegten Inno-Setup-Compiler mit SHA-256-Prüfung automatisch. Musikwerkzeuge, private Schlüssel oder benachbarte Repositories sind zum Bauen und Prüfen nicht erforderlich.

```powershell
git clone https://github.com/PolaroidK/Knuddels.git
cd Knuddels/project/verwaltung
./project/scripts/Test-Repository.ps1
dotnet run --project project/MischWerk.Verwaltung -c Release
./project/scripts/Build-Release.ps1 -PreviewPackage
```

Der letzte Befehl erzeugt ausdrücklich einen Prüfinstaller ohne Produktionsverbindung. Ein nutzbarer Installer mit direkter Anmeldemöglichkeit entsteht mit `./project/scripts/Build-Release.ps1 -FirebaseConfigPath <externe-Clientdatei>`. Der Build übernimmt daraus ausschließlich die vier freigegebenen Clientfelder. Die Installerprüfungen verwenden eine eigene Prüfkennung und einen isolierten Zielordner. Der Build nimmt keine persönliche Installation vor und veröffentlicht nichts.

Quellen und Ressourcen liegen unter `project/`, temporäre Ausgaben einschließlich der geprüften Setup-Stufe unter `build/verwaltung/` im Repository-Stamm. Die fertige persönliche Auslieferung liegt ausschließlich unter `<Dokumente>\Releases\Windows\MischWerk Verwaltung`. Die reguläre CI prüft ohne Produktionsverbindung oder private Secrets. Ein passender Versionstag `verwaltung/v<Version>` führt zusätzlich den vollständig geprüften Nutzerbuild mit geschützter Clientkonfiguration aus und veröffentlicht genau dessen Setup-EXE. Der [Release-Weg](project/docs/ENTWICKLUNG.md#github-release-und-forks) beschreibt Voraussetzungen und Grenzen. Es werden keine Actions-Artefakte hochgeladen.

## Hilfe und Mitwirken

- [Einrichtung, Architektur, Screenshots und Prüfungen](project/docs/ENTWICKLUNG.md)
- [Bestehende Firebase-Verträge und Übergabe an die Musikredaktion](project/docs/INTEGRATION.md)
- [Änderungen](project/docs/CHANGELOG.md)
- [Herkunft und Drittkomponenten](project/docs/DRITTKOMPONENTEN.md)
- [Fehler melden](https://github.com/PolaroidK/Knuddels/issues)

Fehler mit Programmversion, Windows-Version und nachvollziehbaren Schritten im Issue-Tracker melden. Keine Passwörter, Tokens oder echten Konten in Beispiele oder Screenshots aufnehmen. Änderungen mit [PolaroidK](https://github.com/PolaroidK) abstimmen und die [Projektregeln](../../AGENTS.md) sowie den gemeinsamen Prüfweg beachten. Repository und Issue-Tracker erfordern die entsprechende Zugriffsfreigabe.

## Lizenz und Verantwortung

Verantwortlich ist [PolaroidK](https://github.com/PolaroidK). Für den eigenen Anwendungscode ist keine öffentliche Quellcodelizenz festgelegt; die Lizenzen der Drittkomponenten gelten für die jeweils genannten Bestandteile.

[Zurück zur gemeinsamen README](../../README.md)
