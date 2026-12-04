<p align="center">
  <img src="src/MyChannelDeploy/assets/mychannel_deploy_icon.png" alt="MyChannel Deploy – Upload- und Serversymbol" width="180">
</p>

# MyChannel Deploy

<p align="center">
  <img src="https://img.shields.io/badge/Windows-x64-0078D6?logo=windows&logoColor=white" alt="Windows x64">
  <img src="https://img.shields.io/badge/.NET_10-WPF-512BD4?logo=dotnet&logoColor=white" alt=".NET 10 / WPF">
  <a href="https://github.com/PolaroidK/Knuddels/actions/workflows/mychannel-deploy-windows.yml"><img src="https://github.com/PolaroidK/Knuddels/actions/workflows/mychannel-deploy-windows.yml/badge.svg?branch=main" alt="MyChannel Deploy prüfen"></a>
</p>

MyChannel Deploy ist eine Windows-App für Betreiber von Knuddels-UserApps und ein
Bereich des gemeinsamen Repositorys [Knuddels](../../README.md).
Sie prüft fertig abgelegte Releases anhand ihrer Freigabedatei und lädt den
vollständigen geprüften Stand automatisch zum ausdrücklich zugeordneten FTP-Ziel.
Das Dashboard zeigt Überwachung und letzte Bereitstellungen je App.

## Vorschau

<p align="center">
  <img src="docs/screenshots/dashboard-beispiel.png" alt="Echte WPF-Oberfläche mit fünf synthetischen App-Zuordnungen und umbrochenem Bereitstellungsverlauf" width="820">
</p>

## Funktionen

- FTP-Profile lokal verwalten oder zusammen mit Projektzuordnungen aus einer privaten `ftp.md` übernehmen.
- Vorhandene App-Zielordner unter `/ftp` lesen und ausdrücklich auswählen.
- Neue Zuordnungen zunächst pausieren; automatische Uploads gezielt freigeben.
- Releaseordner vollständig gegen Dateipfade, Größen und SHA-256 der Freigabe prüfen.
- Aus einer eigenen geprüften Kopie hochladen; fehlerhafte Ablagen blockieren.
- Erfolgreiche identische Inhalte auch nach Neustart erkennen und Übertragungsfehler wiederholen.
- Im Infobereich weiterarbeiten und den lokalen Bereitstellungsverlauf ansehen.

## Voraussetzungen und Installation

Benötigt werden **Windows x64** sowie eigene vollständige FTP-Zugangsdaten.
Die .NET-Laufzeit ist im Installer enthalten. Python und das .NET-SDK werden nur
für den Eigenbau benötigt. Der Installer (MSI) benötigt Administratorrechte,
installiert für alle Benutzer nach `C:\Program Files\Solvex\MyChannel Deploy`
und richtet Startmenü, Desktop-Verknüpfung sowie den Anmeldestart im
Infobereich ein. Ein früheres Setup bis Version 1.1 entfernt er dabei still;
Profile und Verlauf bleiben erhalten.

[MyChannel-Deploy-Setup.exe aus dem Release 1.1 herunterladen](https://github.com/PolaroidK/Knuddels/releases/download/mychannel-deploy/v1.1/MyChannel-Deploy-Setup.exe)
(Release-Seite: [mychannel-deploy/v1.1](https://github.com/PolaroidK/Knuddels/releases/tag/mychannel-deploy/v1.1)).
Ab Version 1.2 heißt die Auslieferung `MyChannel-Deploy-<Version>.msi`.
Das Repository ist privat; der Download benötigt ein berechtigtes GitHub-Konto.
Der Installer enthält keine FTP-Konten; eigene Profile werden nach der
Installation lokal eingerichtet oder aus der privaten Quelle übernommen.
Ein lokaler Build legt die MSI unter `build/mychannel-deploy/package/MyChannel-Deploy-<Version>.msi`
(im Repository-Stamm) ab. Der Installer ist bisher nicht Authenticode-signiert.

## Erste Schritte

1. **ftp.md importieren** öffnen und die eigene private Quelldatei wählen.
   Die [Vorlage](contracts/ftp.example.md) zeigt das Format.
2. Projekt und zugehörigen Zugang prüfen. Unvollständige Zugänge bleiben als
   Einrichtungsfälle sichtbar. **Quelle pausiert übernehmen** speichert den
   Stand ohne Verbindung oder Upload.
3. **FTP-Zielordner laden** wählen, den richtigen direkten Unterordner von `/ftp`
   auswählen und kontrollieren. Ein Ziel wird weder geraten noch angelegt.
4. In der Quelle müssen der konkrete Releaseordner, die konkrete Freigabedatei
   außerhalb dieses Ordners und der Appname stehen. Der gemeinsame Ordner
   `Knuddels User Apps` wird niemals als Uploadquelle verwendet.
5. Erst mit **Nach Freigabeprüfung automatisch hochladen** und **Ziel speichern
   und übernehmen** die Automatik ausdrücklich aktivieren. Danach löst eine
   vollständig geprüfte neue Freigabe den Upload aus.

Die vollständige lokale Ablage wird auf das gewählte FTP-Ziel abgeglichen;
überholte Serverdateien können dabei entfernt werden. Ein fehlender, leerer,
zusätzlicher oder abweichender Dateibestand verhindert den Upload einschließlich
Löschungen. `app.config` wird bei Änderung zuletzt übertragen. FTP bietet
keinen atomaren Austausch einer ganzen App; ein Teilfehler bleibt als Fehler
sichtbar und wird erneut abgeglichen. Ein Upload startet die Knuddels-App nicht.

## Konfiguration und Daten

Profile und Zuordnungen werden unter `%LOCALAPPDATA%\de.solvex.mychanneldeploy` mit
Windows-DPAPI für das aktuelle Konto geschützt. Ab Version 1.2 übernimmt der
erste Start den bisherigen Ordner `%LOCALAPPDATA%\MyChannel Deploy` geprüft
und entfernt ihn danach; der Installer ersetzt den alten Autostart-Eintrag. Die ausgewählte `ftp.md` bleibt
eine private Klartextquelle und benötigt passende Zugriffsrechte. Sie gehört
in keine Veröffentlichung. Gleichnamige widersprüchliche Konten und doppelte
Konto-/Zielzuordnungen blockieren die Übernahme.

Bei einer Änderung oder fehlenden Quelle wird eine importierte Zuordnung bis
zum erneuten Einlesen blockiert. Mit Fenster-X arbeitet die App im Tray weiter;
**Beenden** stoppt die Überwachung. Der vorhandene Transport verwendet FTP ohne
TLS; FTPS und SFTP werden nicht unterstützt. DPAPI schützt die lokale Ablage,
verschlüsselt aber nicht die FTP-Verbindung.

## Entwicklung

Aus einem frischen Klon unter Windows werden **.NET-10-SDK** und **Python 3.14**
benötigt; das WiX-Toolset kommt als NuGet-SDK über `dotnet`. Es werden keine
privaten Build-Secrets benötigt.

```powershell
git clone https://github.com/PolaroidK/Knuddels.git
cd Knuddels
```

Für einen festgelegten Stand zusätzlich `--branch mychannel-deploy/v1.1`.
Die Quellen liegen unter `project/mychannel-deploy/`; alle Befehle
gelten aus dem Repository-Stamm, temporäre Ausgaben entstehen ausschließlich
unter `build/mychannel-deploy/`:

```powershell
dotnet run --project project/mychannel-deploy/src/MyChannelDeploy/MyChannelDeploy.csproj
pwsh project/tools/dotnet-tests/Test-Stufen.ps1 -Bereich mychannel-deploy -Stufe 1
pwsh project/tools/dotnet-tests/Test-Stufen.ps1 -Bereich mychannel-deploy -Stufe 2
dotnet build project/mychannel-deploy/installer/MyChannelDeploy.Installer.wixproj -c Release -p:Version=1.2 -o build/mychannel-deploy/package
```

Die App beim Entwickeln mit echten gespeicherten Zuordnungen startet deren
vorhandene Überwachung. Für eine isolierte Vorschau ohne Benutzerprofil
([Aufnahmeweg](docs/VORSCHAU.md)) gilt:

```powershell
python project/mychannel-deploy/tools/capture_preview.py
```

[Entwicklung, Prüfungen und Auslieferung](docs/ENTWICKLUNG.md) beschreibt
sämtliche Prüfbefehle, Ausgabeorte und die sichere Veröffentlichung.

## Hilfe und Mitwirken

- [Bedienung und Fehlerhilfe](docs/BEDIENUNG.md)
- [Importformat und Zuordnungen](docs/PROJEKTIMPORT.md)
- [Architektur und Freigabevertrag](docs/ARCHITEKTUR.md)
- [Änderungen](CHANGELOG.md)
- [Fehler melden oder Beiträge abstimmen](https://github.com/PolaroidK/Knuddels/issues)

## Lizenz und Verantwortliche

Maintainer ist [PolaroidK](https://github.com/PolaroidK). Eine eigene Projektlizenz
ist nicht festgelegt; daraus folgt keine allgemeine Weitergabefreigabe. Die
mitgelieferte .NET-Laufzeit behält ihre eigenen Lizenzen; siehe
[Drittanbieterhinweise](THIRD_PARTY_NOTICES.md).
