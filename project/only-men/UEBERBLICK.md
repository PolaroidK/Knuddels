<p align="center">
  <img src="project/src/client/assets/onlymen-logo-header-18-v1.png" alt="OnlyMen 18+" width="820">
</p>

# OnlyMen

<p align="center">
  <img src="https://img.shields.io/badge/Platform-Knuddels%20UserApp-0079D3" alt="Knuddels UserApp">
  <img src="https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&amp;logoColor=black" alt="JavaScript">
  <a href="https://github.com/PolaroidK/Knuddels/actions/workflows/only-men-ci.yml"><img src="https://github.com/PolaroidK/Knuddels/actions/workflows/only-men-ci.yml/badge.svg" alt="OnlyMen prüfen"></a>
</p>

OnlyMen, Version 1.0 / Build 1, ist die Kontaktlounge für schwule Männer: eine Knuddels-UserApp für altersverifizierte Männer ab 18 Jahren. Sie bietet im Channel einen freiwilligen und diskreten Ort, um andere schwule Männer kennenzulernen, Kontaktanzeigen zu gestalten und Interesse zu zeigen. Der Bereich `project/only-men` gehört zum gemeinsamen Repository [Knuddels](../../README.md).

## Vorschau

Die Entdecken-Ansicht mit ausschließlich synthetischen Beispieldaten:

<p align="center">
  <img src="project/docs/screenshots/onlymen-entdecken-beispieldaten.png" alt="OnlyMen-Entdecken-Ansicht mit synthetischen Beispielanzeigen" width="760">
</p>

## Funktionen

- **Entdecken:** aktuelle Kontaktanzeigen ansehen.
- **Mein Profil:** eine eigene Anzeige mit Interessen und persönlichen Angaben gestalten; Teilnahme und Sichtbarkeit selbst bestimmen.
- **Interesse:** einer Person privat signalisieren, dass du sie kennenlernen möchtest.
- **Melden:** vertraulich das OnlyMen-Team auf ein Problem aufmerksam machen.
- **Newsletter:** Themen ausdrücklich abonnieren, ändern und wieder abbestellen.
- Mit `/liebt Nick`, `/mag Nick` oder `/grüßt Nick` einen öffentlichen Gruß teilen, sofern beide Beteiligten zugestimmt haben und öffentliche Momente erlauben.
- Für berechtigte Verantwortliche: geschützte Verwaltung über `/om`, unter anderem Meldungen, Sperrwörter, Partnerhinweise und Newsletter.

Altersverifizierung, Volljährigkeit, Geschlecht, Einwilligung und Berechtigungen werden serverseitig geprüft. Ein Channelbeitritt meldet dich nicht automatisch für den Newsletter an.

## Voraussetzungen und Installation

Für Teilnehmende wird ein Knuddels-Konto benötigt. Die OnlyMen-Funktionen stehen ausschließlich altersverifizierten volljährigen Männern zur Verfügung. Die App läuft innerhalb des Knuddels-Channels.

### Installation für Betreiber

Das Repository ist privat; entsprechender GitHub-Zugang ist erforderlich. Der [Release zum Tag `only-men/v1.0`](https://github.com/PolaroidK/Knuddels/releases/tag/only-men/v1.0) verweist auf den Quellstand. Der FTP-Stand wird aus den Quellen gebaut. Betreiber benötigen einen freigeschalteten Knuddels-Entwicklerzugang, FTP-Zugangsdaten und das Installationsrecht für den Zielchannel.

1. Den festgelegten Stand klonen:

   ```powershell
   git clone --branch only-men/v1.0 https://github.com/PolaroidK/Knuddels.git
   cd Knuddels
   npm ci --ignore-scripts --prefix project/only-men/project
   npm ci --ignore-scripts --prefix project/emulator/project/Emulator
   npm run build --prefix project/only-men/project
   ```

2. Die erzeugte `build/only-men/dist/app.config` prüfen: Appname **OnlyMen**, Version **1.0**, Entwickler **Eucalyptus** auf `knuddelsDE` und eingeschränktes Installationsrecht. Die eigene Zuordnung und Berechtigung müssen passen. Änderungen ausschließlich an `project/src/backend/app.config` vornehmen und anschließend wie in der [Entwicklungsanleitung](project/docs/ENTWICKLUNG.md#bauen) neu bauen; Installationsrechte nicht pauschal öffnen.
3. Mit `node project/tools/userapp-release.cjs only-men --publish` aus dem Repository-Stamm den geprüften Stand samt Freigabe bereitstellen. Ein aktiv eingerichtetes MyChannel Deploy kann die Freigabe automatisch übertragen. `main.js`, `app.config`, `server/` und `www/` liegen im App-Ordner gemeinsam ohne zusätzliche `dist/`-Ebene.
4. Im eigenen Zielchannel `/apps` öffnen, **App installieren** wählen und gegebenenfalls den AppBot anlegen. Die [offizielle Anleitung](https://github.com/knuddelsgmbh/UserApps/wiki/Erste-Schritte#app-hochladen-und-installieren) erklärt die Freischaltung und Installation.
5. Danach mit getrennten Testkonten Beitritt, Einwilligung, Profil, Interesse, Meldung und Verwaltungsrechte kontrollieren. Der vorbereitete Stand enthält `autoUpdate = false`. Updates über `/update` oder die Verwaltung verlangen eine geänderte `appVersion` und eine fortgeführte Buildnummer; [Updateablauf und erstmalige Übernahme](project/docs/UPDATES.md) beachten.

### Persönliche Uploadablage

Die persönliche geprüfte Uploadablage liegt unter `<Dokumente>\Releases\Knuddels User Apps\OnlyMen`. `<Dokumente>` bezeichnet den tatsächlich bekannten Dokumente-Ordner des jeweiligen Windows-Benutzers. Die Uploaddateien und Unterordner liegen direkt darin, ohne zusätzliche `dist`-Ebene. Erst nach vollständigem Pfad-/Größen-/SHA-256-Abgleich entsteht die externe Freigabe unter `<Dokumente>\Releases\Knuddels User Apps\.freigaben\OnlyMen.json`. Ablauf und Grenzen stehen in der [Entwicklungsanleitung](project/docs/ENTWICKLUNG.md#persönliche-uploadablage-und-freigabe). Ein aktiv eingerichtetes MyChannel Deploy kann eine neue Freigabe automatisch übertragen.

### Grenzen der lokalen Prüfung

Lokale Funktionstests ersetzen keine Abnahme im echten Knuddels-Channel. Eine Knuddels-DEV-Zuordnung und eine iOS-Kennung sind im ausgelieferten Stand nicht eingerichtet.

## Erste Schritte

1. Den **OnlyMen-Channel** in Knuddels öffnen.
2. In der Headerbar **Entdecken** oder **Mein Profil** wählen und zunächst die Datenschutzhinweise lesen.
3. Der freiwilligen Teilnahme zustimmen, wenn du die App verwenden möchtest.

Auf schmalen Ansichten bleiben **Entdecken** und **Profil** direkt erreichbar; **Interesse**, **Melden** und **Newsletter** liegen unter **Mehr**. Eine iOS-Freigabe ist nicht nachgewiesen: In der vorhandenen Konfiguration fehlt die erforderliche `appleDeveloperId`.

1. Unter **Mein Profil** die eigene Anzeige ausfüllen und speichern. Die persönlichen Einstellungen zu Foto und öffentlichen Momenten bewusst wählen.
2. Unter **Entdecken** Kontaktanzeigen ansehen und bei einer passenden Person **Interesse** öffnen. Die Kontaktaufnahme bleibt an Teilnahme, Anwesenheit und Schutzgrenzen gebunden.
3. Bei Problemen **Melden** verwenden. Die Meldung ist für die berechtigte Verwaltung bestimmt.
4. Falls gewünscht im eigenen **Newsletter** das Abo aktivieren, Themen wählen und speichern. Dort kannst du es auch vollständig abbestellen.

Eine Anzeige lässt sich im Profil wieder löschen. Die App verwendet dafür eine eigene Bestätigung, bevor gespeicherte Profildaten entfernt werden.

## Konfiguration und Daten

Die App-Konfiguration liegt unter `project/src/backend/app.config`. Sie und der kontrollierte Updateablauf sind in der [Entwicklungsanleitung](project/docs/ENTWICKLUNG.md) und unter [App-Version, Buildnummer und kontrollierte Updates](project/docs/UPDATES.md) beschrieben.

## Entwicklung

Die [Entwicklungsanleitung](project/docs/ENTWICKLUNG.md) beschreibt Einrichtung, Aufbau, Build, Prüfungen, Emulator und Auslieferung. Die App lässt sich ohne FTP-Zugang und ohne private Schlüssel vollständig bauen; ein lokaler Build veröffentlicht oder installiert die App nicht.

- [Knuddels-Plattformreferenz](project/docs/KNUDDELS-PLATTFORMREFERENZ.md)
- [Channel-Verbindung und `/confirm`](project/docs/CHANNEL-VERBINDUNG.md)
- [Vorschauaufnahme](project/docs/VORSCHAU.md)
- [Änderungsprotokoll](CHANGELOG.md) und [Versionshinweise 1.0](project/docs/RELEASE_NOTES.md)

Quellen und Werkzeuge liegen unter `project/`; der vollständige FTP-Kandidat wird daraus nach `build/only-men/dist/` gebaut und durch Neubau verglichen. Für Prüfungen ausschließlich künstliche Konten und Daten verwenden; private Profile und lokale Einstellungen gehören nicht in Git.

## Hilfe und Mitwirken

- [Bedienung, Verwaltung und Newsletter](project/docs/BEDIENUNG.md).
- Für Probleme im Channel: **Melden** oder das zuständige Channelteam verwenden.
- Für Codefehler und Vorschläge: [Issue-Tracker](https://github.com/PolaroidK/Knuddels/issues), mit Bereich OnlyMen, Version, Ansicht und nachvollziehbaren Schritten. Keine Zugangsdaten oder privaten Meldungs-/Profildaten veröffentlichen.

Änderungen zunächst mit dem Maintainer über den Issue-Tracker abstimmen.

## Lizenz und Verantwortliche

Repository-Maintainer ist [PolaroidK](https://github.com/PolaroidK). In der Knuddels-DE-Konfiguration ist **Eucalyptus** als App-Entwickler eingetragen. Eine eigene Projektlizenz ist noch nicht festgelegt; das Repository räumt keine allgemeine Nutzungs- oder Weitergabefreigabe ein. Die eingebundenen offiziellen Referenzen, der Emulator und die Entwicklungsabhängigkeiten behalten ihre jeweiligen Bedingungen.
