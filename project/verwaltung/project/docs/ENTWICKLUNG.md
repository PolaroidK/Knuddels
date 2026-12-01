# Entwicklung und Einrichtung

## Aufbau

`MischWerk.Verwaltung.Core` enthält die Kontenmodelle, den Anmeldedienst, den speichergebundenen Sitzungstransport sowie fachlich getrennte Teilklassen von `AdministrationClient`: Kontenerstellung und Passwort-E-Mail (`Accounts`), DJ-Serverzugang (`DjAccess`), Berechtigungen und Verlauf (`Permissions`), Profilzuordnung (`EditorialBindings`) und Knuddels-Zuordnung (`DjKnuddels`). Der Verlauf wird als Datenmodell `PermissionHistoryEntry` geliefert; die Formatierung übernimmt die Oberfläche. Core besitzt keine Abhängigkeit von WPF oder der Musikredaktion und keine zusätzlichen NuGet-Pakete.

`MischWerk.Verwaltung` enthält die WPF-Anmeldung, das Hauptfenster und getrennte Ansichten für Berechtigungen, DJ-Zugänge sowie Kontenerstellung. Die Ansichten verwenden `IAdministrationClient` für Daten und Änderungen sowie `ISessionReads` für ausdrückliches Neuladen und Vorladen der Lesestände. `Views/UserMessages` übersetzt Dienstfehler in Statusmeldungen, `Views/PermissionChoice` hält den Bedienzustand eines Rechtekästchens. Gemeinsame MischWerk-Stile liegen in `Design/Colors.xaml`; die bereitgestellten Verwaltungsressourcen liegen ausschließlich im Modulordner `Assets/`.

Die Fenster verwenden dieselbe Grundgestaltung wie die Musikredaktion: Bahnschrift, eine 42 Pixel hohe eigene Titelleiste mit Windows-Fensteraktionen, eine 220 Pixel breite Seitenleiste und die vorhandenen Schwarz-/Gold-/Cremetöne. `WindowTitleBar` bündelt Minimieren, Maximieren, Wiederherstellen und Schließen für Hauptfenster und Anmeldung. Die Anmeldung blendet nicht benötigte Fensteraktionen aus. Die Arbeitsseiten teilen dieselben Eingabe-, Auswahl-, Fokus- und Checkboxstile. Die Übersicht führt direkt zu den Arbeitsbereichen; Änderungsverlauf, Arbeitsfreigaben und Profilzuordnung verwenden getrennte Reiter. Live Studio und Musikredaktion werden als Gestaltungsreferenzen nur gelesen.

`MischWerk.Verwaltung.Tests` ist ein ausführbares STA-Prüfprogramm. Es prüft den echten HTTP-Client über einen strikt simulierten Transport und dieselben WPF-Ansichten mit synthetischen Konten. Der simulierte Transport verlangt für Katalog, Kontenliste und Speicherung wie das Backend Rechteschema 3. Es besitzt keinen Zugang zu produktiven Sitzungen und keinen Netzwerktransport. `dotnet test` führt dieses Prüfprogramm nicht aus; der gemeinsame PowerShell-Prüfweg verwendet ausdrücklich `dotnet run`.

## Vorladen und Bereichswechsel

Die Anmeldung lädt Rechtekatalog und geschützte Kontenliste über parallel gestartete Aufgaben und übergibt die bestätigten Ergebnisse direkt an `AdministrationSession`. Die Ansichten fordern diesen Anfangsstand nicht erneut an. Im Hauptfenster werden der Verlauf des ersten aktiven Fremdkontos sowie Zugang und Nick des anfänglich ausgewählten DJ-Kontos parallel vorgeladen. Fremde DJ-Passwörter werden nicht pauschal für sämtliche Konten geladen. Das Vorladen schreibt keine Daten und besitzt keinen periodischen Hintergrundtimer.

Gleichzeitige Abrufe desselben Schlüssels teilen eine laufende Aufgabe. Der Abbruch eines einzelnen Aufrufers beendet diese gemeinsame Aufgabe nicht; Abmelden und Programmende brechen die Sitzung vollständig ab. Fehler bleiben nicht als gültige Ergebnisse gespeichert. Die Zeitgrenzen verwenden eine monotone Uhr und werden in den Tests ohne Wartezeiten vorgerückt. Ein warmer Bereichswechsel verwendet die vorhandenen Ergebnisse ohne weitere HTTP-Anfragen. Für kalte oder abgelaufene Daten bleibt die Antwortzeit des bestehenden Dienstes maßgeblich.

Die Rechteansicht gibt Kontenauswahl und Eingaben frei, sobald der Kontenstand vorliegt. Der Änderungsverlauf lädt unabhängig davon weiter. DJ-Zugang und Nick werden parallel abgerufen. Explizites Neuladen sowie Schreibvorgänge verwerfen zwischengespeicherte Lesestände; der vorhandene geschützte Client behält alle Prüfungen für echte Serverzugriffe. Einzelheiten stehen im [Schnittstellenvertrag](INTEGRATION.md#zugriffsschutz).

Die Oberfläche zeigt Feldnamen, Aktionen und tatsächliche Lade-, Fehler- oder Speicherzustände. Dauerhafte Erklärabsätze, Untertitel und die bisherige erklärende rechte Übersichtsspalte entfallen. Die Fachrechte besitzen kurze sichtbare Namen; ihre Beschreibungen sind als Tooltip und zugänglicher Hilfetext hinterlegt.

## Clientverbindung

Die Anmeldung benötigt eine externe Clientdatei nach [dem Beispiel](../config/firebase-config.example.json). Die Felder `ApiKey`, `ProjectId`, `DatabaseId` und `StorageBucket` sind Firebase-Clientkonfiguration; sie erteilen allein keine Verwaltungsberechtigung. Keine Dienstkontoschlüssel, Passwörter oder Sitzungstoken ergänzen.

Für Entwicklung und Prüfinstallationen ohne eingebettete Verbindung die ausgefüllte Datei unter `%LOCALAPPDATA%\MischWerk\Verwaltung\firebase-config.json` speichern. Die Anwendung verwendet zuerst diese lokale Datei, andernfalls `Einrichtung/firebase-client.json` im Installationsordner. Dieses Projekt akzeptiert ausschließlich `radio-mischwerk` und `(default)`; eine Umstellung benötigt eine bewusst geprüfte Änderung.

Die nötigen Clientfelder müssen vom Firebase-Projektverantwortlichen bereitgestellt werden. Eine externe Clientdatei wird nicht eingecheckt. Eine Clientkonfiguration allein ermöglicht weder Zugriff auf fremde Konten noch das Umgehen der festen Inhaberschaft.

Ein Paket mit diesen vier Clientfeldern erzeugen:

```powershell
./project/scripts/Build-Release.ps1 -FirebaseConfigPath <externe-Clientdatei>
```

Die gefilterte Buildkopie liegt ignoriert unter `build/verwaltung/config/` im Repository-Stamm. Sie darf keine zusätzlichen Felder enthalten. Ein späterer Aufruf ohne Clientdatei bricht bei vorhandener Buildkopie ausdrücklich ab, damit eine frühere Produktionsverbindung nicht unbemerkt in ein neutrales Prüfpaket gelangt. Für einen neutralen Build zuerst diesen Ordner in den Windows-Papierkorb verschieben. Bestehende Nutzerkonfiguration und Sitzungen anderer Programme werden nicht übernommen.

## Prüfen und Paketieren

Alle Befehle in der Bereichswurzel `project/verwaltung` ausführen.

```powershell
./project/scripts/Test-Repository.ps1
./project/scripts/Test-Repository.ps1 -Screenshots
./project/scripts/Test-Repository.ps1 -PreviewScreenshots
./project/scripts/Build-Release.ps1 -PreviewPackage
```

Der Prüfweg validiert die Regelherkunft und Grundstruktur, stellt die Projekte mit Lockdateien wieder her, baut Release mit Warnungen als Fehlern und führt die Fach- und Oberflächenprüfungen aus. Der Paketweg veröffentlicht anschließend selbstständig für `win-x64`, prüft Ressourcen und Lizenzbeigaben, verbietet Entwicklungs-/Sitzungsdateien und startet die tatsächliche EXE mit `--check-installation`. Dieser Prüfmodus erzeugt ausschließlich die Anmeldeansicht außerhalb des sichtbaren Desktops, prüft deren Ressourcen und beendet sich; er öffnet keine Verwaltung und besitzt keinen Authentisierungs-Bypass.

Alle temporären Ausgaben liegen unter `build/verwaltung/` im Repository-Stamm: Build und Zwischenstände unter `build/verwaltung/bin/` und `build/verwaltung/obj/`, die Publish-Ausgabe unter `build/verwaltung/publish-<Kennung>`, der Compiler unter `build/verwaltung/tools/`. Der festgelegte Compiler Inno Setup 6.7.1 wird aus dem in `Prepare-InstallerCompiler.ps1` genannten NuGet-Paket bezogen und am dort hinterlegten SHA-256 geprüft. Die geprüfte temporäre Setup-EXE liegt unter `build/verwaltung/release/`; die Paketstufe wird vor dem Kopieren geleert und enthält danach ausschließlich den gerade geprüften Installer. Bei beauftragter persönlicher Auslieferung wird er nach vollständiger Prüfung in den Releases-Produktordner übernommen. Ein frischer Stand benötigt keine private Signierung und keine Firebase-Verbindung zum Bauen und für synthetische Tests. Produktive Anmeldung und Verwaltung benötigen dagegen das bestehende Backend, die Clientverbindung und das berechtigte Inhaberkonto. Es gibt keine automatisierte produktive Kontenänderung als Test.

Die Windows-CI führt denselben Installerweg aus. Der nicht privilegierte Windows-Job prüft Branches und Pull Requests ohne Produktionsverbindung. Der Release-Job läuft ausschließlich bei einem passenden gepushten Versionstag. Er baut den nutzbaren Installer und lädt ihn unmittelbar als dauerhaftes Release-Asset hoch. Es entstehen keine Actions-Artefakte; deren Aufbewahrungs- und Bereinigungsjobs sind deshalb nicht erforderlich.

## GitHub-Release und Forks

Die Produktversion stammt aus `project/Directory.Build.props`. Der zugehörige annotierte Tag lautet `verwaltung/v<Version>`, für Version 1.1 also `verwaltung/v1.1`; unpräfixierte Tags wie `v1.0` werden nicht neu angelegt. Der Tag muss auf denselben geprüften Commit zeigen, aus dem der Release gebaut wird, und löst ausschließlich den Release dieses Bereichs aus. Branch-Prüfung und Tag-Release werden bis zum vollständigen Abschluss verfolgt.

`Publish-GitHubRelease.ps1` prüft zuerst die verwaltungseigenen Voraussetzungen: Version und Tag, lokale und entfernte Zuordnung des annotierten Tags zum Build-Commit, unveränderten Quellstand, den Paketnachweis `build/verwaltung/source-evidence.json` mit allen Quell-SHA-256-Werten und genau eine Setup-EXE in `build/verwaltung/release/`. Anschließend veröffentlicht das gemeinsame Werkzeug `project/tools/Publish-WindowsInstaller.ps1 -Area verwaltung` genau diese Datei mit den Hinweisen aus `project/docs/RELEASE-<Version>.md`. Ein bereits vorhandener Release wird weder neu erstellt noch überschrieben, sondern nur gegen den Build geprüft. Nach dem Upload werden Ziel-Commit, Asset-Digest und die tatsächlich heruntergeladene Datei unter `build/verwaltung/download-<Kennung>` gegen den Build geprüft.

Der Release-Job benötigt das Repository-Secret `MISCHWERK_FIREBASE_CLIENT` mit ausschließlich den vier öffentlichen Clientfeldern aus dem [Konfigurationsbeispiel](../config/firebase-config.example.json). Keine Konten, Sitzungstoken oder privaten Dienstkontoschlüssel hinterlegen. Lokal ersetzt `-FirebaseConfigPath <externe-Clientdatei>` dieses CI-Secret vollständig; private Signierschlüssel sind nicht eingerichtet. Der temporäre CI-Eingang wird auch bei Fehlern entfernt. Reine Builds und Pull Requests benötigen dieses Secret nicht.

In einem berechtigten Fork zuerst die eigene Clientkonfiguration bereitstellen, das genannte Secret dort setzen und einen passenden eigenen Versionstag `verwaltung/v<Version>` auf den geprüften Commit pushen. Repository und Uploadziel werden aus `GITHUB_REPOSITORY` abgeleitet. Der Workflow schreibt dadurch nicht in das Ursprungsprojekt. `GITHUB_TOKEN` erhält nur im vertrauenswürdigen Tag-Release-Job `contents: write`; der Prüfjob besitzt Leserechte. Checkout persistiert keine Anmeldedaten. GitHub CLI und PowerShell 7 werden vom gewählten GitHub-Windows-Runner bereitgestellt; das SDK wird anhand von `global.json` eingerichtet.

Ein lokaler Release-Build veröffentlicht nichts und benötigt keine GitHub-Secrets. Die fertige heruntergeladene Setup-EXE wird bei beauftragter persönlicher Auslieferung bytegleich in die bestätigte Releases-Ablage übernommen. Die persönliche Programm-Installation bleibt bei einem Veröffentlichungsschritt erhalten.

## Feste Installation, Aktualisierung und Entfernung

Das Produkt besitzt die feste Inno-AppId `{6F4EA9CC-1261-494E-A768-96AA4B4503CC}` und den Installernamen `MischWerk-Verwaltung-Setup-<Version>.exe`, derzeit `MischWerk-Verwaltung-Setup-1.0.exe`. Die Produktversion stammt aus `project/Directory.Build.props`. Das Setup installiert benutzerbezogen unter `%LOCALAPPDATA%\Programs\MischWerk Verwaltung`, erzeugt den Startmenüeintrag, auf Wunsch die Desktopverknüpfung und registriert den Uninstaller. Beide Verknüpfungen verwenden die mitinstallierte `MischWerk-Verwaltung.ico`. Die zusätzliche ICO-Datei wird als ausdrücklich benötigte Installerressource mitgeliefert.

Der gemeinsame Build erzeugt aus derselben Installerdefinition zusätzlich einen nur intern verwendeten Prüfinstaller mit eigener AppId und Bezeichnung. `Test-Installer.ps1` installiert ihn in einen neuen Unterordner `build/verwaltung/installer-check-<Kennung>` mit Leerzeichen und Umlaut, vergleicht sämtliche installierten Dateien mit dem Publish, startet die tatsächliche EXE, prüft Startmenü-/Desktopverknüpfungen, führt zwei Aktualisierungen und die Deinstallation aus. Eigene synthetische Dateien sowie bestehende persönliche Einstellungen müssen unverändert bleiben. Eine separate Prüfkennung schützt die persönliche Installation. Das ist ein isolierter Test auf Windows, keine virtuelle Maschine.

Aktualisierungen verwenden dieselbe Produktkennung und denselben Installationsort. Der Installer ersetzt ausschließlich seine gebündelte Clientverbindung und Programmdateien. Eine eigene Konfiguration unter `%LOCALAPPDATA%\MischWerk\Verwaltung` sowie die zentralen Firebase-Daten werden nicht entfernt. Zum Zurücknehmen eines Programmstands kann nach dem Schließen der App ein zuvor freigegebener Installer mit derselben Produktkennung erneut installiert werden; Datenformate und Backend werden durch diese Paketänderung nicht migriert.

Die fertige persönliche Auslieferung liegt ausschließlich unter `<Dokumente>\Releases\Windows\MischWerk Verwaltung`. `<Dokumente>` wird über `[Environment]::GetFolderPath('MyDocuments')` aufgelöst. Die Setup-EXE wird per SHA-256 gegen den freigegebenen Bau geprüft; eine zweite dauerhafte Repository-Kopie wird nicht vorgehalten. Ein GitHub-Release und der Abgleich mit dessen Download bleiben ohne entsprechenden Veröffentlichungsauftrag offen. Der lokale Release-Build benötigt diesen persönlichen Pfad nicht.

`build/verwaltung/source-evidence.json` hält Version, Installer-SHA-256 und die relativen SHA-256-Werte der Buildquellen einschließlich des gemeinsamen Veröffentlichungswerkzeugs fest. `build/verwaltung/installer-result.json` enthält die isolierten Installationsnachweise. Diese internen Nachweise werden nicht als Release-Beilagen verteilt. Ein noch nicht beauftragter Commit oder Tag wird nicht vorgetäuscht.

## Screenshots wiederholen

`./project/scripts/Test-Repository.ps1 -Screenshots` rendert die tatsächlichen WPF-Ansichten einschließlich der eigenen Titelleiste mit `RenderTargetBitmap` bei 1280 × 800 nach `project/docs/screenshots/`: Übersicht, Berechtigungen, Profilzuordnung, Inhaberrechte, DJ-Zugänge, Wunschregie, Kontoerstellung und Anmeldung. `-PreviewScreenshots` schreibt dieselben Aufnahmen als reine Vorschau nach `build/verwaltung/screenshots/` im Repository-Stamm, ohne die versionierten Bilder zu verändern. Das Skript übergibt jeweils einen aus seinem eigenen Ort gebildeten absoluten Pfad; das Prüfprogramm lehnt relative Ziele und alle Ziele außerhalb dieser beiden Ablagen ab.

Die Anmeldung wird mit 460 Pixel Breite und ihrer tatsächlich benötigten Inhaltshöhe aufgenommen. Es wird kein aktiver Desktop aufgenommen. Ausschließlich die synthetischen `example.invalid`-Konten aus `FixtureBackend.cs` werden dargestellt. Das Prüfprogramm lädt dieselbe zentrale Stildatei wie die Anwendung. Die Prüfungen berücksichtigen außerdem die kleinere Inhaltsgröße 1040 × 660 und prüfen, dass Speicheraktionen bei der Mindestfenstergröße 1040 × 700 innerhalb der Arbeitsfläche bleiben. Eine manuelle Tastatur-, Bildschirmleser- und Mehrmonitorabnahme ersetzt das nicht.

![Übersicht mit synthetischem Inhaberkonto](screenshots/verwaltung-uebersicht.png)

![Profilzuordnung zwischen Konto und Teamprofil mit synthetischen Daten](screenshots/verwaltung-profilzuordnung.png)

![DJ-Zugang mit synthetischem Konto](screenshots/verwaltung-dj-zugaenge.png)

![Knuddels-Zuordnung für die Wunschregie mit synthetischem Nick](screenshots/verwaltung-wunschregie.png)

![Konto anlegen ohne Arbeitsrechte](screenshots/verwaltung-konto-anlegen.png)

## Prüfumfang

Das Prüfprogramm gibt bei jedem Lauf die Anzahl der bestandenen Prüfungen aus; ohne erfolgreichen jeweiligen Lauf gilt ein Nachweis als offen. Die automatisierten Prüfungen bestätigen die Authentisierungsantwort, Ablehnung gewöhnlicher Konten, Rechteschema 3 mit dem vollständigen Katalog aus `ExpectedPermissionKeys`, unabhängige Fachrechte, Rechte-/Namensrevisionen, konkurrierende Änderung, Sitzungserneuerung, Ablehnung einer abweichenden Token-UID, fehlerhafte Antworten, wiederholte Paginierung, unvollständige Bestätigungen der Profilzuordnung, DJ-Eingaben, serverseitige Speicherbestätigung, Nicknormalisierung/-aufhebung, deutsche Passwort-E-Mails und zulässige Screenshot-Ziele.

WPF-Prüfungen kontrollieren Fensterhülle, Typografie, kompakte Anmeldung, überlagerungsfreie Navigation, erreichbare Speicheraktionen, gesperrte Konten sowie das Verdecken und Leeren des DJ-Passworts. `PermissionsViewAudit` zeigt die Inhaberfreigaben einschließlich des festen Arbeitszugangs gesperrt an und prüft die Serverwerte, die abgewiesene Umschaltung über die WPF-Automatisierung, Verwerfen, ausschließliches `setName` beim Namensspeichern und den Rückwechsel zu bearbeitbaren Fremdkonten. Ramp erscheint im vom Server gelieferten sichtbaren Namen von `musicMetadataEdit`; die Oberfläche überschreibt keine Rechtenamen. Die Sitzungsprüfungen belegen wiederverwendete Anmeldedatenbestände, gebündelte Abrufe, unabhängiges Vorladen, Gültigkeitsablauf, ausdrückliches Neuladen, Verwerfung nach Schreibvorgängen, Kontentrennung, Abbruch und weiterhin abgewiesene Änderungen nach Entzug der Inhaberschaft.

Die persönliche Passwortanmeldung bleibt der normale Nutzerablauf. Für den produktiven Rechtevertrag gibt es zusätzlich einen getrennten schreibfreien Betreibercheck, der nur auf ausdrücklichen Auftrag läuft: `Test-MusicPermissionsLive.ps1 -UseExistingProtectedMusicSession` liest die vorhandene geschützte Inhabersitzung der Musikredaktion ausschließlich im Arbeitsspeicher, fordert Katalog, Kontenliste und eine unveränderte Speicherung mit Rechteschema 3 an, erwartet genau den Katalog aus `ExpectedPermissionKeys` und prüft Authpflicht, neuen Tag-Patch, unveränderte Titelwiederholung und unveränderte Rechteauswahl. Er speichert keine Zugangsdaten und verändert weder die Sitzung noch Rechte oder Musik; sein Nachweis liegt unter `build/verwaltung/music-permissions-live.json`. Die Verwaltung selbst übernimmt weiterhin keine fremden Sitzungen. Backend- und gemeinsame Integrationsnachweise beschreibt die Integrationsdokumentation.

Die Anmelde-, Erneuerungs- und Passwort-E-Mail-Verträge sind außerdem in der offiziellen [Firebase-REST-Referenz](https://firebase.google.com/docs/reference/rest/auth) dokumentiert.

## Strukturabgleich

`App` und `MainWindow` steuern Start, Abmelden und Navigation; XAML und bereichsbezogene Code-behind-Dateien halten Darstellung und Bedienzustände. Die Ansichten delegieren Datenzugriff und Speicherprüfung an `IAdministrationClient` und steuern Lesestände ausschließlich über `ISessionReads`. `AdministrationSession` besitzt ausschließlich sitzungsgebundene Lesestände und deren Verwerfung; der darunterliegende Client behält die echte Autorisierung. Authentisierung, Transport, Berechtigungsvertrag, Konten-, DJ- und Profilzuordnungsdaten sowie Knuddels-Zuordnung liegen im WPF-unabhängigen Core. Installer-, Abhängigkeits-, Struktur- und Laufzeitprüfungen besitzen getrennte Skripte.

Der lokale und der CI-Paketweg verwenden dieselbe temporäre Paketstufe `build/verwaltung/release/`. Fertige persönliche Installer liegen ausschließlich im über die Windows-Known-Folder-Zuordnung ermittelten Releases-Produktordner. Veröffentlichte Tags und Installer werden nur auf ausdrücklichen Auftrag verändert. Vollständige manuelle Bildschirmleser- und Mehrmonitorabnahme wird nicht aus den automatisierten Prüfungen abgeleitet.
