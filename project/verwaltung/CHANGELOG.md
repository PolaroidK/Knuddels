# Änderungen

Der Text des aktuellen Releases steht in den [Release-Hinweisen](docs/RELEASE_NOTES.md).

## Version 1.3 – 4. Dezember 2026

- Die Lizenztexte der mitgelieferten .NET- und WPF-Laufzeit 10.0.14 liegen unverändert unter `licenses/`; der Publish übernimmt sie von dort statt direkt aus den NuGet-Laufzeitpaketen und bricht ab, wenn sie nicht zur verwendeten Laufzeit passen. `THIRD_PARTY_NOTICES.md` führt die Bestandteile als Tabelle mit Version, Lizenz und Lizenztext. Die installierten Lizenzdateien behalten Namen und Inhalt; nur die Zeilenenden folgen nun dem Repository (LF).
- Neuer Installationsordner `C:\Program Files\Solvex\MischWerk Verwaltung` (bisher `C:\Program Files\Solvex\Verwaltung`), benannt nach dem Produktnamen. Das Update über den unveränderten UpgradeCode entfernt die bisherige Installation samt altem Ordner und alter Startmenüverknüpfung vollständig, bevor es den neuen Ordner anlegt; die Startmenüverknüpfung zeigt danach auf den neuen Ort. Die eigene Konfiguration unter `%LOCALAPPDATA%\de.solvex.verwaltung` bleibt unberührt.
- Bereichsaufbau nach Standard: Anwendung und Core unter `src/`, Tests unter `tests/`, Werkzeuge unter `tools/` (`Set-FirebaseClient.ps1`, `Test-MusicPermissionsLive.ps1`).
- Das STA-Prüfprogramm ist durch die xUnit-Projekte `tests/MischWerk.Verwaltung.Tests` und `tests/MischWerk.Verwaltung.UiTests` mit Kategorien und `testplan.json` ersetzt; Aufruf über den gemeinsamen Baustein `dotnet-tests` (`Test-Stufen.ps1`). Die bereichseigenen Skripte `Test-Repository.ps1` und `Check-Repository.ps1` entfallen; die NuGet-Sicherheitsprüfung läuft beim Wiederherstellen, auf GitHub-Runnern mit gesperrten Paketständen. Vorschaubilder entstehen über den Oberflächentest `Vorschau` (siehe `docs/VORSCHAU.md`).

## Version 1.2 – 4. Dezember 2026

- Solvex-Identität: Hersteller in Programm und Setup ist Solvex, die Kennung `de.solvex.verwaltung` benennt den lokalen Datenordner `%LOCALAPPDATA%\de.solvex.verwaltung`. Der bisherige Ordner `%LOCALAPPDATA%\MischWerk\Verwaltung` wird beim ersten Start übernommen und danach entfernt; ein bereits belegter neuer Ordner bleibt maßgeblich.
- MSI-Installer statt Inno-Setup: `MischWerk-Verwaltung-<Version>.msi` aus genau einem WiX-Projekt (`installer/MischWerk.Verwaltung.Installer.wixproj`, `WixToolset.Sdk` aus NuGet) installiert für alle Benutzer unter `C:\Program Files\Solvex\Verwaltung` mit Administratorrechten (bisher benutzerbezogen unter `%LOCALAPPDATA%\Programs\MischWerk Verwaltung`). Eine Installation des früheren Setups entfernt das MSI vor dem Kopieren still über ihren Uninstall-Eintrag; die eigene Konfiguration bleibt erhalten. Die MSI legt nur den Startmenüeintrag an, keine Desktopverknüpfung mehr.
- Installer-Abnahme über den gemeinsamen Baustein `windows-release` (`Test-WindowsInstaller.ps1`); die bereichseigenen Skripte `Build-Release.ps1`, `Test-Installer.ps1`, `Prepare-InstallerCompiler.ps1` und `Publish-GitHubRelease.ps1` entfallen. Die Clientverbindung für den MSI-Bau legt `scripts/Set-FirebaseClient.ps1` ab.
- Die innere `project/`-Ebene ist aufgelöst; Projekte, Skripte und Dokumentation liegen direkt in der Bereichswurzel. Prüf- und Release-Weg laufen über `verwaltung-ci.yml`; der Release wird manuell auf dem Bereichstag gestartet.
- Bereichseigene `.gitattributes` entfernt und `.gitignore` auf bereichseigene Ergänzungen verkürzt; die Prüfskripte enthalten keine Stammprüfungen der `agent-rules.json` und `AGENTS.md` mehr, diese übernimmt die zentrale Stammprüfung.

## Version 1.1 – 28. November 2026 – Feinere Rechtevergabe

- Gestaltung und Chartauswertung sind getrennt von Sendeplan, Seitentexten und Chartfreigabe auswählbar.
- Bestehende Freigaben bleiben bei der Umstellung erhalten; ältere Verwaltungsprogramme überschreiben die neuen Rechte nicht.

## Version 1.0 – 18. November 2026 – Aktualisierung

- Alle acht Fachfreigaben und den Arbeitszugang auch für Alex anzeigen; feste Inhaberbefugnisse bleiben gegen Änderungen gesperrt.
- Ramp im sichtbaren Namen der bestehenden Musikdatenfreigabe nennen.
- Inhaberanzeige, gesperrte Bedienung, separates Namensspeichern und Rückwechsel zu bearbeitbaren Fremdkonten mit synthetischen WPF-Prüfungen absichern.
- GitHub-Download und persönlicher Releases-Installer auf denselben lokal geprüften und installierten Stand abgeglichen; dieser Veröffentlichungsabgleich erfolgt auf ausdrücklichen Auftrag ohne neue CI-Läufe.

## Version 1.0 – 16. November 2026

- Eigenständige WPF-Verwaltung für das bestehende serverseitig gebundene Inhaberkonto; keine dauerhaft gespeicherte Sitzung.
- Konten, private Namen, acht unabhängige Fachrechte und Änderungsverlauf aus den bestehenden geschützten Verträgen.
- Drei getrennte Musikrechte für neue Titel, gemeinsame Titel-/Tag-/Ramp-Daten und Audiofassungen; Empfang als Grundfähigkeit aktiver Arbeitskonten.
- DJ-Serverzugänge und Knuddels-Nicks verwalten, neue Konten ohne ungefragte Zusatzrechte anlegen.
- Eigene Titelleiste, Bahnschrift, MischWerk-Farbgestaltung, kompakte Anmeldung und erreichbare Speicheraktionen; Beschreibungen als Tooltip.
- Kontenstand wiederverwenden, erste Detaildaten parallel vorladen und identische laufende Abrufe teilen. Schreibvorgänge bleiben serverseitig geschützt und erkennen Revisionskonflikte.
- Fester benutzerbezogener Installer mit Laufzeit, Lizenzbeigaben, Startmenü, optionaler Desktopverknüpfung und Deinstallation. Aktualisierungen erhalten die Konfiguration.
- Reproduzierbarer lokaler und CI-Paketweg mit Lockdateien, eigenem NuGet-Cache und geprüften Lizenzpfaden. Fertige persönliche Auslieferung ausschließlich im Releases-Produktordner.

### Release-Hinweise zu 1.0

MischWerk Verwaltung 1.0 für Windows x64. Version 1.0 ist ein historischer Stand; der aktuelle Installer gehört zu Version 1.1.

Die Rechtevergabe unterscheidet die einzelnen Webseiten, Entwürfe und Freigaben, Teamprofile, Sendeplan, Designs und Charts. Teammitglieder können ihrem Profil und Moderationsnick zugeordnet werden. Bestehende Freigaben bleiben erhalten. Die Rechte der Kontoinhaberschaft sind sichtbar und geschützt.

Der Installer enthält die .NET-Laufzeit, Lizenzbeigaben und die Firebase-Clientverbindung. Aktualisierungen erhalten die persönliche Konfiguration. Der Installer ist nicht digital signiert. Voraussetzung sind Windows x64 ab Windows 10 Build 19045, Internet und das berechtigte MischWerk-Inhaberkonto. Passwörter und Sitzungen sind nicht enthalten.
