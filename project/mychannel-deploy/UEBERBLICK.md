<p align="center">
  <img src="project/src/assets/mychannel_deploy_icon.png" alt="MyChannel Deploy – Upload- und Serversymbol" width="180">
</p>

# MyChannel Deploy

![Windows x64](https://img.shields.io/badge/Windows-x64-0078D6?logo=windows&logoColor=white)
![.NET 10 / WPF](https://img.shields.io/badge/.NET_10-WPF-512BD4?logo=dotnet&logoColor=white)
[![CI](https://github.com/PolaroidK/Knuddels/actions/workflows/mychannel-deploy-windows.yml/badge.svg)](https://github.com/PolaroidK/Knuddels/actions/workflows/mychannel-deploy-windows.yml)

MyChannel Deploy ist eine Windows-App für Betreiber von Knuddels-UserApps.
Sie prüft fertig abgelegte Releases anhand ihrer Freigabedatei und lädt den
vollständigen geprüften Stand automatisch zum ausdrücklich zugeordneten FTP-Ziel.
Das Dashboard zeigt Überwachung und letzte Bereitstellungen je App.

Der Bereich `project/mychannel-deploy` gehört zum gemeinsamen Repository
`PolaroidK/Knuddels`; Version 1.0, Tag `mychannel-deploy/v1.0`.

Dieser Bereich gehört zum gemeinsamen Repository [Knuddels](../../README.md).

## Vorschau

![Echte WPF-Oberfläche mit fünf synthetischen App-Zuordnungen und umbrochenem Bereitstellungsverlauf](project/docs/screenshots/dashboard-beispiel.png)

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
Die .NET-Laufzeit ist im Setup enthalten. Python und das .NET-SDK werden nur
für den Eigenbau benötigt. Das Setup benötigt Administratorrechte und richtet
Startmenü, Desktop-Verknüpfung sowie den Anmeldestart im Infobereich ein.

[MyChannel-Deploy-Setup.exe aus dem Release 1.0 herunterladen](https://github.com/PolaroidK/Knuddels/releases/download/mychannel-deploy/v1.0/MyChannel-Deploy-Setup.exe)
(Release-Seite: [mychannel-deploy/v1.0](https://github.com/PolaroidK/Knuddels/releases/tag/mychannel-deploy/v1.0)).
Das Repository ist bis zum Abschluss der ersten CI-Läufe öffentlich und wird danach privat gestellt; für den Download wird dann ein berechtigtes GitHub-Konto benötigt;
der Release entsteht mit dem ersten Push des Tags `mychannel-deploy/v1.0`.
Der Installer enthält keine FTP-Konten; eigene Profile werden nach der
Installation lokal eingerichtet oder aus der privaten Quelle übernommen.
Die Ausgabe heißt lokal `build/mychannel-deploy/dist/MyChannel Deploy Setup.exe`
(im Repository-Stamm), im Release `MyChannel-Deploy-Setup.exe`. Die Anwendung
ist bisher nicht Authenticode-signiert.

## Erste Schritte

1. **ftp.md importieren** öffnen und die eigene private Quelldatei wählen.
   Die [Vorlage](project/docs/ftp.example.md) zeigt das Format.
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

Profile und Zuordnungen werden unter `%LOCALAPPDATA%\MyChannel Deploy` mit
Windows-DPAPI für das aktuelle Konto geschützt. Die ausgewählte `ftp.md` bleibt
eine private Klartextquelle und benötigt passende Zugriffsrechte. Sie gehört
in keine Veröffentlichung. Gleichnamige widersprüchliche Konten und doppelte
Konto-/Zielzuordnungen blockieren die Übernahme.

Bei einer Änderung oder fehlenden Quelle wird eine importierte Zuordnung bis
zum erneuten Einlesen blockiert. Mit Fenster-X arbeitet die App im Tray weiter;
**Beenden** stoppt die Überwachung. Der vorhandene Transport verwendet FTP ohne
TLS; FTPS und SFTP werden nicht unterstützt. DPAPI schützt die lokale Ablage,
verschlüsselt aber nicht die FTP-Verbindung.

## Entwicklung

Aus einem frischen Klon unter Windows werden **.NET-10-SDK**, **Python 3.14** und
**Inno Setup 6** benötigt. Es werden keine privaten Build-Secrets benötigt.

```powershell
git clone https://github.com/PolaroidK/Knuddels.git
cd Knuddels
```

Für einen festgelegten Stand zusätzlich `--branch mychannel-deploy/v1.0`.
Die Quellen liegen unter `project/mychannel-deploy/project/`; alle Befehle
gelten aus dem Repository-Stamm, temporäre Ausgaben entstehen ausschließlich
unter `build/mychannel-deploy/`:

```powershell
dotnet run --project project/mychannel-deploy/project/src/MyChannelDeploy.csproj
python project/mychannel-deploy/project/tools/build_exe.py
python project/mychannel-deploy/project/tools/build_exe.py --verify-release
```

Die App beim Entwickeln mit echten gespeicherten Zuordnungen startet deren
vorhandene Überwachung. Für eine isolierte Vorschau ohne Benutzerprofil gilt:

```powershell
python project/mychannel-deploy/project/tools/capture_preview.py
```

[Entwicklung, Prüfungen und Auslieferung](project/docs/entwicklung.md) beschreibt
sämtliche Prüfbefehle, Ausgabeorte und die sichere Veröffentlichung.

## Hilfe und Mitwirken

- [Bedienung und Fehlerhilfe](project/docs/bedienung.md)
- [Importformat und Zuordnungen](project/docs/projektimport.md)
- [Architektur und Freigabevertrag](project/docs/architektur.md)
- [Änderungen](project/docs/CHANGELOG.md)
- [Fehler melden oder Beiträge abstimmen](https://github.com/PolaroidK/Knuddels/issues)

## Lizenz und Verantwortliche

Maintainer ist [PolaroidK](https://github.com/PolaroidK). Eine eigene Projektlizenz
ist nicht festgelegt; daraus folgt keine allgemeine Weitergabefreigabe.
