<p align="center"><img src="src/MischWerk.Verwaltung/Assets/verwaltung.png" alt="MischWerk Verwaltung" width="180"></p>

# MischWerk Verwaltung

<p align="center">
  <img src="https://img.shields.io/badge/Version-1.1-d9b864" alt="Version 1.1">
  <img src="https://img.shields.io/badge/Windows-x64-0078D4" alt="Windows x64">
  <img src="https://img.shields.io/badge/C%23-WPF%20%2F%20.NET%2010-512BD4" alt="C# und WPF">
  <a href="https://github.com/PolaroidK/Knuddels/actions/workflows/verwaltung-check.yml"><img src="https://github.com/PolaroidK/Knuddels/actions/workflows/verwaltung-check.yml/badge.svg?branch=main" alt="MischWerk Verwaltung prüfen"></a>
</p>

Das eigenständige Verwaltungsprogramm für MischWerk bündelt Konten, DJ-Zugänge und einzelne Arbeitsfreigaben. Zugang erhält ausschließlich Alex’ bestehendes, serverseitig festgelegtes Inhaberkonto. Dieser Bereich gehört zum gemeinsamen Repository [Knuddels](../../README.md).

## Vorschau

Die Aufnahmen zeigen die echte Anwendung mit synthetischen Daten. Den Aufnahmeweg beschreibt die [Vorschauanleitung](docs/VORSCHAU.md).

<p align="center"><img src="docs/screenshots/verwaltung-berechtigungen.png" alt="Konten und einzelne Berechtigungen mit ausschließlich synthetischen Beispielen" width="820"></p>

<p align="center"><img src="docs/screenshots/verwaltung-inhaberrechte.png" alt="Sichtbare geschützte Inhaberfreigaben mit synthetischem Konto" width="820"></p>

<p align="center"><img src="docs/screenshots/verwaltung-profilzuordnung.png" alt="Profilzuordnung zwischen Konto und Teamprofil mit synthetischen Daten" width="820"></p>

<p align="center"><img src="docs/screenshots/verwaltung-anmeldung.png" alt="Kompakte Anmeldung der tatsächlichen WPF-Anwendung" width="460"></p>

## Funktionen

- Alle vorhandenen E-Mail-Konten einschließlich gesperrter und noch nicht freigeschalteter Konten anzeigen; private interne Namen geräteübergreifend verwalten.
- Die einzeln zuweisbaren Fachrechte des zentralen Katalogs (Rechteschema 3) vergeben: Sendeplan, die sechs Seitentexte mit getrennten Entwurfsrechten, Gestaltung, Teamprofile, Charts, neue Musik, gemeinsame Musikdaten einschließlich Ramp, gemeinsame Audiofassungen und Live Studio. Arbeitsfreigaben lassen sich pausieren. Alex sieht ebenfalls alle Freigaben; seine Inhaberbefugnisse bleiben gegen Änderungen gesperrt.
- DJ-Serveradresse, Port, Moderator-ID, Mountpoint, Benutzername, Passwort, TLS und Öffentlichkeit bearbeiten. Das Passwortauge verdeckt den Wert beim Kontowechsel erneut.
- Den Knuddels-Nick für die Wunschregie dauerhaft zuordnen oder die Zuordnung aufheben.
- Neue Konten ohne Arbeitsrechte anlegen, eine deutsche Passwort-E-Mail ausdrücklich anfordern und anschließend die gewünschten Rechte vergeben.
- Letzte Rechte- und Namensänderungen ansehen; konkurrierende Änderungen werden anhand der bestehenden Revisionen erkannt.
- Die beim Anmelden geladenen Konten weiterverwenden und den ersten Verlauf sowie DJ-Zugang im Hintergrund vorladen. **Neu laden** holt ausdrücklich einen frischen Stand.

Die Musikredaktion kann dadurch vollständig bei ihren Musikfunktionen bleiben. Eigene Titelleiste, Bahnschrift, goldene Navigation und dunkle Arbeitsflächen orientieren sich an der MischWerk Musikredaktion. Die Anmeldung bleibt kompakt; Konten, DJ-Zugänge und Einrichtung haben eigene Arbeitsseiten.

## Voraussetzungen und Installation

Den [Installer für Version 1.1 herunterladen](https://github.com/PolaroidK/Knuddels/releases/download/verwaltung/v1.1/MischWerk-Verwaltung-Setup-1.1.exe). Das Repository und seine Downloads sind privat; du benötigst ein dafür freigeschaltetes GitHub-Konto.

Ab Version 1.2 ist der Installer ein MSI-Paket `MischWerk-Verwaltung-<Version>.msi` mit der .NET-Laufzeit und der vorbereiteten MischWerk-Clientverbindung. Es installiert das Programm für alle Benutzer unter `C:\Program Files\Solvex\MischWerk Verwaltung` (Version 1.2 noch unter `C:\Program Files\Solvex\Verwaltung`; das Update entfernt diesen Ordner) und legt den Startmenüeintrag **MischWerk Verwaltung** an. Eine bisherige Installation des früheren Setups (bis Version 1.1 für das aktuelle Windows-Konto unter `%LOCALAPPDATA%\Programs\MischWerk Verwaltung`) entfernt das MSI dabei selbst. Voraussetzung ist Windows x64 ab Windows 10 Build 19045. Die Installation benötigt Administratorrechte, das Programm selbst nicht.

Die MSI-Datei per Doppelklick ausführen und die Installation abschließen.

Der Installer ist nicht digital signiert.

### Aktualisieren und entfernen

Zum Aktualisieren die Anwendung schließen und das neue MSI ausführen; der feste UpgradeCode führt zur bestehenden Installation. Zum Entfernen **Windows-Einstellungen → Apps → Installierte Apps → MischWerk Verwaltung → Deinstallieren** verwenden. Die zentrale Kontendatenbank sowie eine eigene lokale Clientkonfiguration unter `%LOCALAPPDATA%\de.solvex.verwaltung` (bis Version 1.1 `%LOCALAPPDATA%\MischWerk\Verwaltung`, beim ersten Start übernommen) bleiben bei Aktualisierung und Deinstallation erhalten.

## Erste Schritte

1. **MischWerk Verwaltung** im Startmenü öffnen. Die persönliche Auslieferung enthält die vorbereitete Clientverbindung. Nur für ausdrücklich getrennte Prüfinstaller die [Verbindung einrichten](docs/ENTWICKLUNG.md#clientverbindung).
2. Mit Alex’ vorhandener MischWerk-E-Mail-Adresse und dem zugehörigen Passwort anmelden. Firebase muss das Konto als feste Inhaberschaft bestätigen. Gewöhnliche Konten können die Verwaltung nicht öffnen.
3. **Konten und Rechte** oder **DJ-Zugänge** öffnen, ein Konto auswählen und Änderungen bewusst speichern. **Konto anlegen** dient der Einrichtung eines neuen Kontos.

## Konfiguration und Daten

Die Anwendung benötigt Internet und das bestehende Firebase-Backend `radio-mischwerk`. Sie besitzt keine Offline-Verwaltung. Jeder Programmstart verlangt erneut eine Anmeldung. Anmeldepasswort und Sitzung werden nicht auf dem PC gespeichert; andere MischWerk-Programme und deren Sitzungen bleiben unabhängig. **Abmelden** entfernt die aktuelle Sitzung aus der Anwendung und öffnet wieder die Anmeldung.

## Entwicklung

Einrichtung, Build, Prüfungen und Release beschreibt die [Entwicklungsanleitung](docs/ENTWICKLUNG.md), die Module die [Architektur](docs/ARCHITEKTUR.md). Aus der Bereichswurzel `project/verwaltung`:

```powershell
git clone https://github.com/PolaroidK/Knuddels.git
cd Knuddels/project/verwaltung
pwsh ../tools/dotnet-tests/Test-Stufen.ps1 -Bereich verwaltung -Stufe 2
dotnet run --project src/MischWerk.Verwaltung -c Release
dotnet build installer/MischWerk.Verwaltung.Installer.wixproj -c Release -p:Version=1.3
```

Der letzte Befehl erzeugt die MSI, ohne vorbereitete Clientverbindung als Prüfpaket ohne Produktionsverbindung. Ein nutzbarer Installer mit direkter Anmeldemöglichkeit entsteht, wenn vorher `./tools/Set-FirebaseClient.ps1 -FirebaseConfigPath <externe-Clientdatei>` die Verbindung ablegt. Der Build nimmt keine Installation vor und veröffentlicht nichts.

Quellen und Ressourcen liegen unter `src/`, die Tests unter `tests/`, die Bereichswerkzeuge unter `tools/` und das WiX-Projekt unter `installer/`, temporäre Ausgaben einschließlich der MSI unter `build/verwaltung/` im Repository-Stamm. Den Veröffentlichungsweg beschreibt [GitHub-Release und Forks](docs/ENTWICKLUNG.md#github-release-und-forks).

## Hilfe und Mitwirken

- [Einrichtung, Build, Prüfungen und Release](docs/ENTWICKLUNG.md)
- [Architektur](docs/ARCHITEKTUR.md)
- [Screenshots aufnehmen](docs/VORSCHAU.md)
- [Bestehende Firebase-Verträge und Übergabe an die Musikredaktion](docs/INTEGRATION.md)
- [Aktuelle Release-Hinweise](docs/RELEASE_NOTES.md) und [Änderungen](CHANGELOG.md)
- [Fehler melden](https://github.com/PolaroidK/Knuddels/issues)

Fehler mit Programmversion, Windows-Version und nachvollziehbaren Schritten im Issue-Tracker melden. Keine Passwörter, Tokens oder echten Konten in Beispiele oder Screenshots aufnehmen. Änderungen mit [PolaroidK](https://github.com/PolaroidK) abstimmen und die [Projektregeln](../../AGENTS.md) sowie den gemeinsamen Prüfweg beachten. Repository und Issue-Tracker erfordern die entsprechende Zugriffsfreigabe.

## Lizenz und Verantwortliche

Verantwortlich ist [PolaroidK](https://github.com/PolaroidK). Für den eigenen Anwendungscode ist keine öffentliche Quellcodelizenz festgelegt; die Lizenzen der Drittkomponenten gelten für die jeweils genannten Bestandteile. Herkunft und Lizenzen stehen in den [Drittanbieterhinweisen](THIRD_PARTY_NOTICES.md).
