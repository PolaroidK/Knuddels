<p align="center">
  <img src="project/src/client/assets/brand/hall-of-games-emblem-silver-v3.png" alt="Hall of Games – blaues Knuddel im silbernen Emblem" width="192">
</p>

# Hall of Games

<p align="center">
  <img src="https://img.shields.io/badge/Platform-Knuddels%20UserApp-0079D3" alt="Knuddels UserApp">
  <img src="https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&amp;logoColor=black" alt="JavaScript">
  <a href="https://github.com/PolaroidK/Knuddels/actions/workflows/hall-of-games-ci.yml"><img src="https://github.com/PolaroidK/Knuddels/actions/workflows/hall-of-games-ci.yml/badge.svg" alt="CI"></a>
</p>

Hall of Games ist eine Knuddels-UserApp für den gleichnamigen Channel. Sie bringt klassische Brett-, Karten-, Würfel- und Geschicklichkeitsspiele in einen gemeinsamen Katalog; du kannst allein gegen den Computer spielen oder mit anderen Personen eine eigene Partie eröffnen. Der Bereich gehört zum gemeinsamen Repository [Knuddels](../../README.md).

## Vorschau

Die echte App läuft hier mit synthetischen Beispieldaten im lokalen Emulator. Der [wiederholbare Aufnahmeweg](project/docs/VORSCHAU.md) beschreibt die isolierte Einrichtung.

<p align="center">
  <img src="project/docs/screenshots/hall-of-games-emulator.jpg" alt="Hall of Games im lokalen Emulator mit synthetischem Testprofil" width="820">
</p>

## Funktionen

- Spiele über **Alle Spiele**, **Offene Lobbys** und **Favoriten** finden.
- Einzel- und Mehrspielerpartien starten; freie Plätze bei passenden Spielen mit Computergegnern besetzen.
- Eigene Lobbys, private Einladungen, Statistiken und Regelhilfen nutzen, soweit das jeweilige Spiel sie anbietet.
- Spielsounds zentral stummschalten und News sowie freiwillige Newsletter-Themen öffnen.
- Über `/join` einer passenden offenen Partie beitreten und mit `/bug` einen Fehler melden.
- Channel-Funktionen entsprechend der eigenen Rolle über `/hog` verwalten.

Der [Spielkatalog](project/docs/SPIELKATALOG.md) beschreibt den Bestand und die Spielpakete. Die tatsächliche Verfügbarkeit richtet sich nach den Freigaben im Channel; eine vorhandene Kachel ist keine Zusage einer vollständigen Geräteabnahme.

## Voraussetzungen und Installation

Für die Verwendung brauchst du ein Knuddels-Konto und einen Client, der die App-Ansichten des gewählten Spiels anzeigen kann. Hall of Games läuft im Knuddels-Channel. Für die reine Teilnahme werden weder Git noch Node.js benötigt.

### Installation für Betreiber

Das Repository ist privat; Klon und Release setzen eine Zugriffsberechtigung voraus. Der Release [Knuddels-UserApp HOG 1.0](https://github.com/PolaroidK/Knuddels/releases/tag/hall-of-games/v1.0) enthält keine Dateianhänge; maßgeblich ist der Quellstand am Versionstag. Für die Installation werden ein freigeschalteter Knuddels-Entwicklerzugang, FTP-Zugang und das Installationsrecht im Zielchannel benötigt. Der FTP-Stand wird aus den Quellen gebaut und nicht im Repository versioniert.

1. Den festgelegten Stand beziehen:

   ```powershell
   git clone --branch hall-of-games/v1.0 --single-branch https://github.com/PolaroidK/Knuddels.git
   cd Knuddels
   npm ci --ignore-scripts --prefix project/hall-of-games/project
   npm ci --ignore-scripts --prefix project/emulator/project/Emulator
   npm run build --prefix project/hall-of-games/project
   ```

2. `build/hall-of-games/dist/app.config` nach dem Build prüfen: Appname **HOG**, Version **1.0**, deaktivierte automatische Aktualisierung und ein auf eine festgelegte Knuddels-DE-Nutzer-ID eingeschränktes Installationsrecht. Diese Berechtigung muss zum Betreiber passen. Änderungen ausschließlich an `project/src/backend/app.config` (unterhalb der Bereichswurzel) vornehmen und danach neu bauen; Rechte nicht pauschal öffnen.
3. Mit `node project/tools/userapp-release.cjs hall-of-games --publish` aus dem Repository-Stamm den geprüften Stand samt Freigabe bereitstellen. Ein aktiv eingerichtetes MyChannel Deploy kann die Freigabe automatisch übertragen. `main.js`, `app.config`, `server/` und `www/` liegen im App-Ordner gemeinsam ohne zusätzliche `dist/`-Ebene.
4. Im eigenen MyChannel `/apps` aufrufen, **App installieren** wählen und gegebenenfalls einen AppBot einrichten. Die [offizielle Anleitung](https://github.com/knuddelsgmbh/UserApps/wiki/Erste-Schritte#app-hochladen-und-installieren) beschreibt Entwicklerzugang und Installation.
5. Anschließend Beitritt, Spielauswahl, Lobby, Partie und Rollen mit getrennten Testkonten prüfen. `autoUpdate = false` verhindert automatische Plattformupdates. Der appinterne Neustart wird nur bei geänderter gültiger App-Version, höherer Buildnummer und erfolgreicher Paketprüfung angefordert; laufende Partien bleiben geschützt. Der vorherige Dateiabgleich erneuert bereits Ressourcen und ist kein atomarer Uploadschutz. [Ablauf und erste Übernahme](project/docs/UPDATES.md).

Die persönliche Uploadablage ist `<Dokumente>\Releases\Knuddels User Apps\Hall of Games`; `<Dokumente>` steht für den Dokumente-Ordner des Windows-Benutzers. In diesem Ordner liegen direkt die vollständigen Uploaddateien und Unterordner aus `dist/`, ohne zusätzliche `dist`-Ebene. Vor Verwendung relative Dateipfade und SHA-256 aller Dateien mit dem freigegebenen `dist/`-Stand abgleichen. Ein aktiv eingerichtetes MyChannel Deploy kann eine neue Freigabe automatisch übertragen; die Bereitstellung startet die Knuddels-App nicht neu. Nach vollständigem Datei- und SHA-256-Abgleich wird die Freigabedatei `<Dokumente>\Releases\Knuddels User Apps\.freigaben\Hall of Games.json` außerhalb des Uploadordners bereitgestellt. Sie enthält Version, Buildnummer und das vollständige Dateiinventar mit Prüfsummen. MyChannel Deploy (Bereich `project/mychannel-deploy/`) kann den freigegebenen Stand nach ausdrücklicher Einrichtung automatisch zum zugeordneten FTP-Ziel übertragen.

Für den Neubau sind Node.js 24, die festgelegten Entwicklungsabhängigkeiten und ausdrücklich gewählte Bugempfängerwerte erforderlich. Ein synthetisches Beispiel ermöglicht lokale Prüfbuilds ohne private Zugangsdaten; für einen produktiven eigenen Empfänger werden eigene zulässige Werte benötigt. Werte und Tokens werden nicht in Befehle oder Dokumentation kopiert. Einrichtung und Grenzen stehen in der [Entwicklungsanleitung](project/docs/ENTWICKLUNG.md#empfängerkonfiguration).

## Erste Schritte

1. Den Channel **Hall of Games** in Knuddels öffnen.
2. Im HOG-Spielekopf **Alle Spiele** wählen oder `/games` eingeben.
3. Ein freigegebenes Spiel auswählen. Bei Mehrspielerspielen öffnet sich die zugehörige eigene Lobby.

### Eine erste Partie spielen

1. In der Spielauswahl einen Titel öffnen und bei Bedarf die **Regelhilfe** lesen.
2. Eine passende offene Partie wählen oder selbst eine Partie erstellen. Unterstützte Optionen wie Computergegner, Farbe oder private Einladung vor dem Start festlegen.
3. Den angezeigten Zug und die erlaubten Aktionen beachten. Hilfe und Aufgabe sind über die jeweilige Spielansicht erreichbar.
4. Nach dem Ergebnis die angebotene Lobby- oder Neuspielaktion verwenden.

Unter **Mehr** liegen Einstellungen, News und weitere Funktionen. Der gemeinsame Lautstärkeschalter steuert die Spielsounds. Newsletter sind freiwillig und werden über die angebotenen Themen verwaltet.

## Konfiguration und Daten

Die Knuddels-UserApp HOG führt **Version 1.0 / Build 1**. Die App verwendet eine kontrollierte Versionsfreigabe für appinterne Updates; die App-Konfiguration und der Updateablauf sind in [Versionierung und Updateverfahren](project/docs/UPDATES.md) beschrieben.

## Entwicklung

Einrichtung, Aufbau, Build, Prüfungen und Release beschreibt [ENTWICKLUNG.md](project/docs/ENTWICKLUNG.md); Testauswahl und Gegenproben stehen unter [Tests und Prüfverträge](project/docs/PRUEFVERTRAEGE.md). Dieser Bereich liegt im gemeinsamen Repository `PolaroidK/Knuddels` unter `project/hall-of-games/`. Die gemeinsame Emulator-Laufzeit (`project/emulator/`) und die Knuddels-API-Referenzen (`project/api/`) sind eigene Teile desselben Repositories.

Voraussetzungen: Node.js 24, npm und Git. Das Arbeitsverzeichnis für Paketbefehle ist `project/hall-of-games/project`; vom Repository-Stamm aus werden die Befehle mit `--prefix project/hall-of-games/project` aufgerufen. Die gemeinsame Emulator-Laufzeit wird einmal unter `project/emulator/project/Emulator` installiert, die offiziellen Knuddels-Repositories sind Submodule unter `project/api/`, die Signaturreferenzen liegen unter `project/api/referenz/`.

```powershell
git clone https://github.com/PolaroidK/Knuddels.git
cd Knuddels
git submodule update --init -- project/api
npm ci --ignore-scripts --prefix project/hall-of-games/project
npm ci --ignore-scripts --prefix project/emulator/project/Emulator
$env:HOG_BUG_RECEIVER_CONFIG = 'project/config/bug-receiver.example.json'
npm run build --prefix project/hall-of-games/project
npm run test:build --prefix project/hall-of-games/project
npm run check:structure --prefix project/hall-of-games/project
npm test --prefix project/hall-of-games/project
npm run emulator --prefix project/hall-of-games/project
Remove-Item Env:HOG_BUG_RECEIVER_CONFIG
```

Quellen, Tests, Werkzeuge und Fachanleitungen liegen unter `project/hall-of-games/project/`; der FTP-Kandidat entsteht unter `build/hall-of-games/dist/`. Der Workflow `hall-of-games-ci.yml` prüft Struktur, Build-Verträge, Reproduzierbarkeit und Tests mit synthetischem Empfänger; ein Versionstag `hall-of-games/v<Version>` legt zusätzlich den GitHub-Release ohne Dateianhänge an.

## Hilfe und Mitwirken

- **Regelhilfe** im jeweiligen Spiel; Fehler über `/bug` mit nachvollziehbaren Schritten melden.
- [Issue-Tracker](https://github.com/PolaroidK/Knuddels/issues) für Codefehler und Vorschläge. Keine Zugangsdaten, Empfängertokens oder privaten Nutzerdaten anhängen.
- [Spielkatalog](project/docs/SPIELKATALOG.md), [Designentscheidungen](project/docs/DESIGNENTSCHEIDUNGEN.md) und [offene Spielaufträge](project/docs/game-prompts/00_START_HIER.md).
- [Bugempfänger-Anleitung als PDF](project/docs/BUG-EMPFAENGER-ANLEITUNG.pdf).

Änderungen zunächst über den Issue-Tracker mit dem Maintainer abstimmen. Die Projektregeln des Repositories schützen bestätigte Spielregeln, vorhandene Assets und insbesondere den Billard-Stand. Für Tests künstliche Konten und Daten verwenden.

## Lizenz und Verantwortliche

Maintainer ist [PolaroidK](https://github.com/PolaroidK). Eine eigene Projektlizenz ist noch nicht festgelegt. Das Repository erteilt keine allgemeine Weitergabefreigabe; die Bedingungen der in den [Drittanbieterhinweisen](THIRD_PARTY_NOTICES.md) genannten Drittanbieter bleiben bestehen.
