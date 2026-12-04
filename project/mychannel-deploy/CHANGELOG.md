# Änderungen

## Version 1.3 – 4. Dezember 2026

- Die MSI installiert die Lizenztexte der mitgelieferten .NET- und Windows-Desktop-Laufzeit 10.0.14 unter `Lizenzen\` im Programmordner; Quelle ist `licenses/`, der Publish prüft die Gleichheit mit den gebündelten Runtime-Packs. Neu: `THIRD_PARTY_NOTICES.md`.

## Version 1.2 – 4. Dezember 2026

- Solvex-Identität: Hersteller und Installer-Herausgeber sind „Solvex“, die technische Kennung ist `de.solvex.mychanneldeploy` (Programmdatenordner `%LOCALAPPDATA%\de.solvex.mychanneldeploy`, Instanz- und Importsperre, Autostart-Wert). Der erste Start übernimmt den bisherigen Ordner `%LOCALAPPDATA%\MyChannel Deploy` vollständig und SHA-256-geprüft und entfernt ihn erst danach; der Installer entfernt den alten Autostart-Wert „MyChannel Deploy“. Der Freigabe-Ablageort `<Dokumente>\Releases\Knuddels User Apps` bleibt unverändert.
- Neuer Installationsordner `C:\Program Files\Solvex\MyChannel Deploy` (bisher `C:\Program Files\MyChannel Deploy`). Der Installer entfernt das bisherige Setup vor dem Kopieren still über seinen Uninstall-Eintrag; der Autostart-Wert zeigt danach auf den neuen Ort, Profile und Verlauf bleiben erhalten.
- Windows-Installer ist ein MSI (WiX-Toolset `WixToolset.Sdk/6.0.2` aus NuGet, `installer/MyChannelDeploy.Installer.wixproj`) statt Inno Setup: Installation für alle Benutzer, Hersteller Solvex, Aktualisierung per MajorUpgrade, Auslieferung als `MyChannel-Deploy-<Version>.msi` statt `MyChannel-Deploy-Setup.exe`. Das Inno-Setup bis Version 1.1 wird beim Installieren still entfernt. Für den Eigenbau ist Inno Setup nicht mehr nötig; `tools/mychannel_deploy.iss` und das Assistentenbild sind entfallen. Die CI prüft den Installer zusätzlich mit der Installer-Abnahme des Bausteins windows-release.
- Die innere `project/`-Ebene ist aufgelöst; Quellen, Tests, Werkzeuge und Anleitungen liegen direkt in der Bereichswurzel, die Vorlage der privaten `ftp.md` unter `contracts/ftp.example.md`. Prüf- und Releaseweg laufen weiter über `mychannel-deploy-windows.yml`; der Tag-Lauf übernimmt den Installer aus dem Main-Lauf desselben Workflows.
- `.gitignore` des Bereichs enthält nur noch bereichseigene Ergänzungen (`*.v1`); die bereichseigene `.gitattributes` ist entfallen, `*.bmp binary` und alles Übrige regeln die Stammdateien.
- Entwicklungswerkzeuge und Tests löschen eigene Arbeitsdaten, Prüfordner und ersetzte Vorschaubilder direkt; `tools/recycle.py` ist durch `tools/remove_path.py` ersetzt, Pfadgrenzen und Verknüpfungsschutz bleiben erhalten.

## Version 1.1 – 1. Dezember 2026

- Alle Fenster verwenden denselben dunklen Rahmen mit Minimieren, Maximieren
  und Schließen rechts in der Titelleiste und sind in der Größe veränderbar.
- Spaltenüberschriften sind vollständig sichtbar; Zellen und Überschriften
  stehen bündig, und die Profilliste nutzt die dunkle Markierung.

## Version 1.0 – 30. November 2026 – Stand im gemeinsamen Repository

- Umzug in das gemeinsame Repository PolaroidK/Knuddels als Bereich
  project/mychannel-deploy: Tag mychannel-deploy/v1.0, Workflow
  mychannel-deploy-windows.yml, temporäre Ausgaben unter build/mychannel-deploy/
  im Repository-Stamm; die Artefaktbereinigung ist gemeinsam im Stamm.
- Monitorstopp, FTP-Prüfung sowie Laden und Speichern der Dialoge blockieren
  den UI-Thread nicht mehr. Schließen bricht wartende Aktionen geordnet ab;
  laufende Dateitausche werden sicher beendet. Dateisperren sind abbrechbar.
- Dunkle Tabellenmarkierung auch ohne Fokus, entfernte Zeilenköpfe und
  vollständiger Umbruch langer Verlaufseinträge mit passenden Innenabständen.
- UserApp-Freigaben akzeptieren zwei- und dreiteilige App-Versionen, etwa
  1.0 und 0.1.449, bei unabhängiger positiver Buildnummer.
- Projekt- und Profilauswahl zeigen ausschließlich Namen; FTP-Zugangsdaten
  erscheinen nicht in der Textdarstellung von Profilobjekten.
- FTP-Profile zeigen manuelle, importierte und unvollständige Konten mit
  Herkunft. Änderungen an Importen werden gezielt in die private ftp.md
  zurückgeschrieben und gemeinsam verschlüsselt übernommen.
- Alle App-Zuordnungen einschließlich offener Einrichtungsfälle sind sichtbar
  und mit erklärten Release-, Freigabe- und FTP-Feldern bearbeitbar.
- Rückschreibungen schützen fremde Änderungen und erhalten Kommentare,
  UTF-8-BOM und Zeilenenden. Aktivierung benötigt einen erneuten Zielabgleich.

## Version 1.0 – 15. November 2026

- Kontenfreie Windows-Paketierung mit lokalem Markdown-Import und gemeinsamem
  DPAPI-Speicher für Profile, Herkunft und Projektzuordnungen.
- Lesende FTP-Ordnerauswahl, ausdrückliche Aktivierung und gezieltes
  Rückschreiben der Zuordnung ohne Zugangsdaten in Installern.
- Freigabeüberwachung für Knuddels-Releases mit vollständigem Inventar-/Größen-/
  SHA-256-Abgleich und geprüfter eigener Uploadkopie.
- Erfolgsbelege, Wiederanlauf, Deduplizierung und isolierte echte FTP-Prüfung.
- WPF-Aufnahme mit synthetischen Daten, vollständige lokale Agentenregeln
  sowie einheitliche Quell-, Build- und Auslieferungsablagen.
- CI nutzt denselben lokalen Release-Weg; Actions-Artefakte werden automatisch
  nach einem Tag bzw. vor neuen erfolgreichen Beständen bereinigt.
