# Sicherheitsrichtlinie

## Geltung

Diese Richtlinie gilt für alle Produkte dieses Repositorys, die ein eigenes Backend betreiben, sich an Konten
anmelden oder Daten anderer Personen verarbeiten:

- **Radio MischWerk** (`project/android-radio`): Android- und Wear-OS-App, Homepage und das gemeinsame
  Firebase-Backend `radio-mischwerk` (führende Quelle für Regeln, Indizes, Functions und Hosting).
- **MischWerk Live Studio, MischWerk Musikredaktion und MischWerk Verwaltung** (`project/live-studio`,
  `project/musikredaktion`, `project/verwaltung`): Windows-Programme mit Anmeldung am gemeinsamen
  Firebase-Backend.
- **Knuddels-UserApps** Hall of Games, Michasecke, OnlyMen und MischWerk: Servercode in der Knuddels-Laufzeit,
  der Daten von Channelbesuchern verarbeitet.
- **MyChannel Deploy** (`project/mychannel-deploy`): überträgt freigegebene UserApp-Stände mit lokal
  geschützten FTP-Zugangsdaten.
- **AntiExtremismusTool (AET)** (`project/anti-extremismus-tool`): lokale Einordnung fremder Chattexte; Grenzen
  siehe unten.

Sicherheitskorrekturen werden für den aktuellen Stand des `main`-Branches bewertet. Ältere Installer, APKs,
UserApp-Stände und lokale Builds erhalten keine zugesicherte Unterstützung.

## Schwachstellen melden

Bitte Sicherheitslücken nicht öffentlich offenlegen. Melde sie für jedes Produkt privat an den Verantwortlichen
[PolaroidK](https://github.com/PolaroidK) (bei MischWerk-UserApp-Themen zusätzlich an den Rechteinhaber
Radio MischWerk) und beschreibe:

- betroffenes Produkt, Komponente und Version,
- reproduzierbare Schritte, möglichst mit synthetischen Beispielen,
- mögliche Auswirkungen,
- bekannte Umgehungen oder einen Fix-Vorschlag.

Zugangsdaten, Tokens, Keystores, private Chatverläufe, vollständige Nutzerdaten, lokale Konfigurationsdateien
oder produktive Firebase-Exporte dürfen nicht an einen Bericht angehängt werden.

## Geheimnisse

Lokale Android-, Firebase-, FTP- und Programmkonfiguration bleibt in ignorierten Dateien beziehungsweise unter
`.local/`. GitHub Actions erhält notwendige Werte ausschließlich über Repository-Secrets. Ein versehentlich
veröffentlichter Schlüssel gilt als kompromittiert und wird zuerst widerrufen oder rotiert, bevor die
Git-Historie bereinigt wird.

## AntiExtremismusTool: Datenschutz und Sicherheitsgrenzen

Chattext und Ergebnisse werden ausschließlich im Arbeitsspeicher verarbeitet. AET sendet keine Inhalte an
Modelle, Webdienste oder Telemetriesysteme und schreibt keine Chat- oder Ergebnisprotokolle. Die Zwischenablage
wird nur auf ausdrückliche Textbearbeitung verwendet. Eigene Regeln sind eine getrennte, lokale Wissensdatei.

Eigene reguläre Ausdrücke gelten als benutzerdefinierter Code im Sinne möglicher Laufzeitkosten: Syntax prüfen,
Regex-Zeitlimits und eine Gesamtlaufzeitbegrenzung anwenden. Ungültige Daten und abgebrochene Prüfungen dürfen
kein vollständiges Ergebnis vortäuschen.

Die neue Wissensdatei wird atomar ersetzt; vorher wird der geladene Dateistand verglichen. Das schützt vor
erkannten zwischenzeitlichen Änderungen, ist aber keine allgemeine Sperre gegen beliebige externe
Dateiprogramme. Eine vorhandene alte Datei bleibt bei der Übernahme erhalten. Die Deinstallation löscht eigenes
Wissen nicht.

Der Standardinstaller benötigt eine bewusste UAC-Freigabe für Program Files und den optionalen Anmeldestart. Die
Aufgabenplanung startet nur für die zugeordnete angemeldete Person und speichert kein Kennwort. AET selbst
fordert keine Zugangsdaten an. F7 öffnet ausschließlich das eigene Fenster; die Anwendung liest keine fremden
Fenster oder Browser aus.

Der Katalog ist ein projektbezogener Hinweisbestand. Er ersetzt keine Kontextprüfung, aktuelle
Moderationsvorgabe oder rechtliche Prüfung. Es erfolgt keine automatische Sanktion. Fehler mit synthetischen
Beispielen im privaten Issue-Tracker melden; keine privaten Chatverläufe oder lokalen Konfigurationsdateien
veröffentlichen.
