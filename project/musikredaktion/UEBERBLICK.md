<p align="center">
  <img src="src/MischWerk.Musikredaktion/Assets/MischWerk-Logo-Freigestellt.png" alt="MischWerk" width="180">
</p>

# MischWerk Musikredaktion

![Version 1.2](https://img.shields.io/badge/Version-1.2-d9b864) ![Windows x64](https://img.shields.io/badge/Windows-10%2F11%20x64-0078D4) ![WPF und .NET 10](https://img.shields.io/badge/WPF-.NET%2010-512BD4)
[![MischWerk Musikredaktion prüfen](https://github.com/PolaroidK/Knuddels/actions/workflows/musikredaktion-check.yml/badge.svg?branch=main)](https://github.com/PolaroidK/Knuddels/actions/workflows/musikredaktion-check.yml)

Ein eigenständiges Windows-Programm für eure gemeinsame Musikbibliothek. Aktive Arbeitskonten empfangen gemeinsame Musik und können ihre Dateien aufbereiten oder am Anfang und Ende schneiden. [Zurück zur gemeinsamen README](../../README.md)

**[Installer herunterladen](https://github.com/PolaroidK/Knuddels/releases/download/musikredaktion/v1.2/MischWerk-Musikredaktion-Setup-1.2.exe)** · [Erste Schritte](#erste-schritte) · [Version 1.2](docs/RELEASE_NOTES.md) · [Änderungen](CHANGELOG.md)

## Vorschau

<p align="center"><img src="docs/screenshots/musikredaktion-beispieltitel.png" alt="Gemeinsamer Musikbestand mit synthetischen Beispieltiteln" width="820"></p>

Die Aufnahmen in diesem Überblick zeigen die tatsächliche WPF-Oberfläche mit ausschließlich synthetischen Daten. Der [wiederholbare Aufnahmeweg](docs/VORSCHAU.md#aufnahmen-wiederholen) rendert die Ansichten außerhalb des aktiven Desktops.

## Funktionen

Die zentrale Freigabe bestimmt, welche Änderungen automatisch gemeinsam verteilt werden. Die MischWerk-Oberfläche verwendet Reiter und durchgängig scrollbare Titellisten. Konten, DJ-Zugänge und Berechtigungen werden im eigenständigen Programm **MischWerk Verwaltung** gepflegt.

### Gemeinsame Musik

- **Frisch hinzugefügt:** Zeigt ausschließlich Titel aus den letzten 72 Stunden ab der ersten Synchronisierung in den gemeinsamen Cloud-Bestand, neueste zuerst. Bearbeitungen und erneute Downloads verlängern diese Frist nicht. **Musikbestand** enthält weiterhin alle Titel alphabetisch mit Suche und Scrollliste.
- **Musik herunterladen:** Mehrere YouTube-Links gemeinsam hinzufügen, Album-/Playlist-/Mix-Titel auswählen und mit **Downloads starten** ausdrücklich beginnen. Fest 320 kbit/s, „Titel - Künstler.mp3“, passende Titel-/Künstler-Tags und freie Genrebezeichnungen einschließlich mehrerer gelieferter Werte. Ohne Gain und zusätzliche Aufbereitung. Warteschlange mit Pause, Fortsetzen, Wiederholen und Wiederherstellung; fertige Musik wird automatisch gemeinsam synchronisiert. [Bedienung und Prüfung](docs/MUSIKDOWNLOAD.md).
- **Änderungen statt Minutenscans:** Firebase meldet geänderte Katalogeinträge über eine ruhende Echtzeitverbindung; Windows meldet lokale Dateiänderungen. Meldungen werden kurz gebündelt und eigene Schreibereignisse am bestätigten Stand erkannt. Ohne Änderung startet kein fortlaufender Musikabgleich. **Synchronisieren** bleibt für eine ausdrücklich gewünschte vollständige Prüfung verfügbar.
- **Abgleich steuern:** **Pause**, **Fortsetzen** und **Abbrechen** halten den Cloudabgleich an sicheren Titelgrenzen an. Pause und offene Downloadwünsche bleiben nach einem Neustart erhalten. **Offene Abgleiche** zeigt sämtliche betroffenen Titel und Ursachen dauerhaft an und erlaubt gezieltes Wiederholen. Einzelne Downloads lesen unveränderte Nachbartitel nicht erneut vollständig ein. [Bedienung und Schutz der Dateien](docs/GEMEINSAME-MUSIK.md#abgleich-steuern-und-offene-titel-wiederholen).
- **Ein Musikordner:** Gemeinsame Cloud-Dateien werden dort heruntergeladen. Neue Titel, Musikdaten und Audioänderungen werden entsprechend der zentralen Freigabe automatisch verteilt. **Musik hinzufügen** und Dateiablage übernehmen zusätzliche Dateien ohne vorhandene Dateien zu überschreiben.
- **Zentrale Musikfreigaben:** Jedes aktive Arbeitskonto empfängt gemeinsame Musik. Neue Musik bereitstellen, gemeinsame Musikdaten einschließlich Ramp pflegen und Audiofassungen ersetzen sind drei unabhängige Freigaben in MischWerk Verwaltung. Die Redaktion wendet sie im Hintergrund an; lokale Bearbeitungen bleiben möglich und werden bei fehlender gemeinsamer Freigabe erhalten.
- **Gemeinsam bearbeiten und entfernen:** Bereinigung und Umbenennen erhalten Titelkennung und Cloud-Unterordner; die neue Fassung ersetzt die alte. Ausschließlich die Hauptbibliothek bestimmt gemeinsame Entfernungen aus Cloud und synchronisierten Bibliotheken. Andere Konten entfernen nur lokal. **Alle auswählen** markiert die angezeigten Cloud-Titel; **Auswahl herunterladen** holt markierte fehlende Titel mit aktuellen Cloud-Tags zurück. Der bewusste Klick auf **Synchronisieren** stellt alle fehlenden Cloud-Titel wieder her. Automatische Hintergrundläufe respektieren lokale Entfernungen weiterhin.
- **Aktuelle Angaben für vorhandene Bestände:** Korrigierte gemeinsame Titel, Interpreten, Genres, Jahre und Prüfbestätigungen aktualisieren auch früher geprüfte alte Kopien. Ein unveränderter Altbestand schreibt seine alten Angaben nicht zurück. Frühere Originaldownloads werden auch ohne lokales Manifest anhand ihrer vollständigen Prüfsumme erkannt. Echte gleichzeitige Bearbeitungen bleiben durch die Ausgangsversion geschützt.
- **Gewählter Ordner:** Ausschließlich der eingestellte Musikordner und seine echten Unterordner werden synchronisiert. Frühere Desktop-Ablagen werden nicht automatisch übernommen. Ein späterer Ordnerwechsel lädt den gemeinsamen Bestand in den neuen Ordner; bisherige lokale Dateien bleiben erhalten.

<p align="center"><img src="docs/screenshots/musikredaktion-titelauswahl.png" alt="Gezielte Titelauswahl über Kästchen mit synthetischen Beispielen" width="820"></p>

<p align="center"><img src="docs/screenshots/musikredaktion-offene-abgleiche.png" alt="Alle offenen Abgleiche mit gezielter Wiederholung und synthetischen Beispielen" width="820"></p>

### Aufbereitung

<p align="center"><img src="docs/screenshots/musikredaktion-aufbereitung.png" alt="Aufbereitung eines synthetischen MP3-Testtons" width="820"></p>

Über **Prüfgrund** Titel nach offenen Punkten anzeigen, beispielsweise **Namen/Fassung – sonst vollständig**. Mit den Häkchen oder **Alle auswählen** die gewünschte Gruppe markieren und gemeinsam bestätigen. Die Auswahl umfasst auch nicht sichtbare Scrollzeilen; fehlende Angaben sind rot markiert. Die Bestätigung übernimmt die angezeigten Angaben ohne erneute Recherche oder Gain. Einzelne Fehler bleiben offen und blockieren die übrigen Titel nicht.

**Aufbereitung → Zu prüfende Titel** zeigt automatisch nur ungeprüfte MP3-Dateien aus demselben Musikordner. Bereits geprüfte Musik bleibt ausgeblendet. Über **+** im Bestand nach Titel oder Künstler suchen und gewünschte Titel gezielt erneut hinzufügen. Dateien von außerhalb lassen sich per Drag-and-drop in den festen Ordner übernehmen und automatisch teilen. **Bereinigen** verarbeitet ausschließlich diese Arbeitsliste, prüft Titel, Interpret, Genre, Jahr und Fassung, wendet Gain mit 89,0 dB Zielpegel an, bereinigt Tags und benennt die Datei um. Eindeutig belegte Schreibweisen und vertauschte Titel-/Künstlerfelder werden korrigiert; offene Angaben bleiben sichtbar. Die Recherche nutzt den lokal berechneten Chromaprint-Fingerabdruck, den gemeinsamen AcoustID-Zugang und passende MusicBrainz-Aufnahmen. Die Klangsuche verwendet deine bestehende Anmeldung; du brauchst keinen eigenen Anwendungsschlüssel. Der PC sendet nur Fingerabdruck und notwendige Dauer an den geschützten Suchdienst, keine Audiodatei. Für die eigene nichtkommerzielle Nutzung ist kein kostenpflichtiger AcoustID-Tarif vorgesehen. Vorhandene gültige Genres und manuell bestätigte Jahre bleiben erhalten.

Titel mit dem Status **Fertig** gelten automatisch als bestätigt und verschwinden aus der offenen Arbeitsliste. Das gilt beim Einlesen auch für bereits fertige, unveränderte Dateien mit gespeichertem Bearbeitungsstand. Offene Angaben und Verarbeitungsfehler bleiben zur Prüfung stehen.

Genres sind frei eingebbar. Vorhandene Bezeichnungen und Mehrfachwerte bleiben ohne automatische Umdeutung erhalten. **Angaben bestätigen** übernimmt die geprüften Angaben des ausgewählten Titels dauerhaft, auch für andere Konten und nach einem Neustart. Unbekanntes Genre oder Jahr dürfen dabei leer bleiben. Gemeinsame Musikdaten werden mit der passenden zentralen Freigabe gespeichert. Private lokale Tags, Ramp-Korrekturen und Audiofassungen bleiben bei neueren gemeinsamen Ständen erhalten. Reine Tagänderungen und Bestätigungen benötigen keinen erneuten Audio-Upload oder -Download: Die anderen PCs schreiben die aktuellen Tags in ihre vorhandenen MP3-Dateien.

Die **Bibliotheksprüfung** steht als eigener Bereich zwischen **Herunterladen** und **Aufbereitung**. Sie übernimmt bereits bestätigte Angaben und bietet nur neue und noch offene Titel an. Jede vollständige Bestätigung verkleinert die offene Liste und ihren Zähler. Der Hintergrundlauf lässt sich pausieren und nach einem Neustart fortsetzen. Sichere Korrekturen werden einzeln übernommen. Dieser Lauf wendet keinen Gain an; Cover, weitere Tags und die Audiospur bleiben erhalten. Einzelheiten stehen in der [Aufbereitungsanleitung](docs/BEDIENUNG.md#aufbereitung).

**Bereinigen überschreibt die Quelldatei ohne Originalsicherung.** Geänderte Dateien im gemeinsamen Musikordner werden anschließend automatisch synchronisiert. [Aufbereitung bedienen](docs/BEDIENUNG.md#aufbereitung).

### Musikschnitt

<p align="center"><img src="docs/screenshots/musikredaktion-musikschnitt.png" alt="Musik schneiden mit fester Arbeitsfläche und scrollbarer Titelliste" width="820"></p>

**Musik schneiden** lädt unterstützte Dateien aus dem Musikordner. Die Reiter **Anhören**, **Schnittmarken** und **Erkennung** bündeln Wellenform, Hörproben, Sekundenwerte und lokale Spracherkennung. Zusammenhängende Randbereiche werden pro Anfang beziehungsweise Ende berechnet; der musikalische Mittelteil bleibt geschützt. Vorschläge müssen bewusst ausgewählt werden. Die Erkennung kann Musik falsch einschätzen; vor dem Speichern anhören.

Auch im Musikschnitt entfällt die Datei- und Ordnerauswahl. Drag-and-drop übernimmt neue Dateien in den festen Musikordner und synchronisiert sie. Schnittfassungen werden dort ohne Zielordnerabfrage als MP3 gespeichert. **Gleichnamige Dateien werden ersetzt, einschließlich der Quelle bei identischem MP3-Namen.** Persönliche Prüflisten bleiben lokal. [Musik schneiden bedienen](docs/MUSIKSCHNITT.md).

## Voraussetzungen und Installation

Die Windows-x64-Installation enthält die .NET-Laufzeit, Analysemodelle und Audiowerkzeuge. Voraussetzung ist mindestens Windows 10 Build 19045. Ab Version 1.3 ist der Installer eine MSI (`MischWerk-Musikredaktion-<Version>.msi`), die mit Administratorrechten für alle Benutzer unter `C:\Program Files\Solvex\MischWerk Musikredaktion` installiert (Version 1.3 noch unter `C:\Program Files\Solvex\Musikredaktion`; das Update entfernt diesen Ordner) und dabei eine bisherige benutzerbezogene Installation unter `%LOCALAPPDATA%\Programs\MischWerk Musikredaktion` still entfernt; Daten, Anmeldung und ein eingerichteter Autostart bleiben erhalten. Für gemeinsame Musik sind Internet und ein freigeschaltetes MischWerk-Konto erforderlich. Der aktuelle Installer enthält die Client-Verbindung für die direkte Anmeldung.

Der [Installer für Version 1.2](https://github.com/PolaroidK/Knuddels/releases/download/musikredaktion/v1.2/MischWerk-Musikredaktion-Setup-1.2.exe) enthält den Windows-x64-Installer für den gemeinsamen Musikordner und die integrierten Musikwerkzeuge.

Version 1.2 hält den gemeinsamen Musikkatalog dauerhaft lokal und gleicht nur Änderungen mit Firebase ab. Der Installer erscheint mit dem Tag `musikredaktion/v1.2`; bis dahin ist 1.1 die veröffentlichte Fassung. Einzelheiten stehen im [Änderungsprotokoll](CHANGELOG.md).

Diese Fassung enthält ausschließlich die Musikredaktion. Konten, DJ-Zugänge und Berechtigungen werden in der eigenständigen **MischWerk Verwaltung** gepflegt. Bestehende Anmeldung, Musikordner und Musik bleiben beim Update erhalten.

Der Installer ist auf ausdrückliche Projektentscheidung nicht digital signiert. Die GitHub-Downloads liegen in einem privaten Repository und sind nur mit einem dafür freigeschalteten GitHub-Konto erreichbar. Das Windows-Symbol zeigt das vergrößerte Plattenspieler-Emblem ohne kleinteiligen Schriftzug und unterscheidet sich vom Radio-Symbol des Live Studios. Die Startmenüverknüpfung verwendet dafür ausdrücklich die eigene ICO-Datei, damit ein alter Windows-EXE-Symbolcache nicht das frühere Logo zeigt.

## Erste Schritte

1. Den aktuellen Installer ausführen und **MischWerk Musikredaktion** starten.
2. Direkt im Programm mit E-Mail-Adresse und Passwort anmelden. Neue Konten werden in **MischWerk Verwaltung** angelegt; über **Passwort vergessen?** lässt sich ein eigenes Passwort setzen beziehungsweise zurücksetzen.
3. Die App startet für alle Musikrollen mit **Frisch hinzugefügt**. Die angemeldete E-Mail-Adresse ist im Kopfbereich sichtbar. Während des Abgleichs steht dort **Synchronisierung läuft …**; der Hinweis unter der Tabelle zeigt den Fortschritt. Bereits vorhandene und neu veröffentlichte Cloud-Titel erscheinen sofort. **Lokale Vorschau** bezeichnet ausschließlich den getrennten Vorschaumodus. Bei einem Fehler zeigt der Hinweis unter der Tabelle die Ursache; er ist auch am Verbindungsstatus als Tooltip erreichbar.
4. Unter **Einstellungen → Musikordner** bei Bedarf einen anderen Ordner wählen. Standard ist `%USERPROFILE%\Music`.

Die Sitzung bleibt durch Windows-Benutzerschutz gespeichert. **X** blendet die App in den Tray aus; **Beenden** schließt sie vollständig. Nach der ersten Anmeldung ist der Windows-Autostart aktiv und lässt sich im Tray-Menü ausschalten. [Anmeldung und Programmstart](docs/BEDIENUNG.md#anmeldung-tray-und-windows-start).

## Konfiguration und Daten

**Einstellungen** enthält ausschließlich die lokale Musikordnerwahl. Konten anlegen, private Kontonamen, fremde DJ-Zugänge, Knuddels-Nickzuordnungen und Rechteänderungen gehören zu **MischWerk Verwaltung**. Beide Programme verwenden die bestehenden Firebase-Konten und Freigaben; eine Datenmigration ist nicht erforderlich.

<p align="center"><img src="docs/screenshots/musikredaktion-einstellungen.png" alt="Musikordner-Einstellungen ohne Verwaltungsbereiche" width="820"></p>

Die [Clientsicht auf das gemeinsame Firebase-Backend](docs/FIREBASE-ZUGRIFF.md)
nennt die von der Musikredaktion genutzten Schnittstellen in `radio-mischwerk`
und verweist auf die führende Übersicht im Bereich android-radio.

Live Studio, Musikredaktion, Android und Web verwenden das gemeinsame Firebase-Projekt `radio-mischwerk`. Die zentralen Freigaben bleiben den vorhandenen Radio-Konten zugeordnet; bisherige Rechte bleiben erhalten.

Die automatische Übertragung setzt funktionierende Firebase-Regeln und einen eingerichteten Storage-Bucket voraus. Dateien ohne Tags bleiben mit ihrem Dateinamen und „Unbekannt“ als Interpret sichtbar. Die App überträgt Audiodateien und gemeinsame Metadaten; absolute lokale Dateipfade bleiben auf dem PC. Cloud Storage wird im Blaze-Tarif betrieben; Kosten hängen von Speicher und Übertragung ab.

Berechtigungen und Einrichtung: [Firebase-Berechtigungen](docs/ROLLENZUWEISUNG.md), [Musikordner und Synchronisierung](docs/GEMEINSAME-MUSIK.md).

## Entwicklung

Aufbau, Schnittstellen, Build, Prüfungen und Auslieferung beschreibt die [Entwicklungsanleitung](docs/ENTWICKLUNG.md).

Voraussetzungen: Windows x64, PowerShell 7, Python 3.11 oder neuer für den Build-Helfer und das SDK aus [global.json](global.json). Die installierte App benötigt kein Python. Alle Befehle in der Bereichswurzel `project/musikredaktion` ausführen.

```powershell
git clone https://github.com/PolaroidK/Knuddels.git
cd Knuddels/project/musikredaktion
./tools/Test-Repository.ps1 -Publish -PreviewPackage
```

Ein vollständiger lokaler Installer (MSI über das WiX-Projekt unter `installer/`) entsteht mit `./tools/Build-Release.ps1 -PreviewPackage`. Dieses ausdrücklich getrennte Prüfpaket benötigt weder Maintainer-Secrets noch persönliche Clientkonfiguration und erlaubt keine produktive Anmeldung. Für einen nutzbaren Installer dieselbe Anweisung ohne `-PreviewPackage` mit `-FirebaseConfigPath <eigene externe Clientdatei>` ausführen. Die [Entwicklungsanleitung](docs/ENTWICKLUNG.md#client-verbindung-für-den-installer) erklärt die vier öffentlichen Clientfelder, Rechte und den gemeinsamen Paketierungsweg. Es ist keine private Signierung eingerichtet; der Build veröffentlicht nichts.

Der gemeinsame Prüfweg führt Restore mit Lockdateien, Release-Build, synthetische Regressionstests, NuGet-Prüfung und einen selbstständigen Windows-x64-Publish samt Inhaltsprüfung aus. Fehlende Schnittmodelle werden beim Build anhand fester Revisionen und SHA-256-Werte vorbereitet. Arbeitsausgaben und Vorschaupakete liegen unter `build/musikredaktion/` im Repository-Stamm. Die lokal gebaute MSI liegt unter `build/musikredaktion/installer/`. Releases-Ablage: Brieftaube ruft den veröffentlichten GitHub-Release nach `<Dokumente>\Releases\Windows\MischWerk Musikredaktion\` ab; lokale Builds bleiben unter `build/musikredaktion/`. Die CI verwendet `build/musikredaktion/dist` ausschließlich als kurzlebige Übergabe.

Musik und Übertragungen mit simuliertem Firebase-Dienst ausprobieren:

```powershell
dotnet run --project tests/MischWerk.Musikredaktion.Tests --configuration Release -- --vorschau
```

Musikschnitt direkt mit künstlicher Randprobe öffnen:

```powershell
dotnet run --project tests/MischWerk.Musikredaktion.Tests --configuration Release -- --schnitt-vorschau
```

Die CI verwendet denselben Prüfweg. Entwicklungsprüfungen erzeugen ausdrücklich ein Vorschaupaket ohne Produktionsverbindung; Release-Builds benötigen die extern hinterlegte Client-Verbindung und brechen ohne direkte Anmeldung ab. Die echte MSI wird auf einem isolierten GitHub-Runner auf Installation, Update, Deinstallation und den Übergang vom früheren Inno-Setup geprüft. Ein Versionstag veröffentlicht ausschließlich diese geprüfte MSI. Umfang und Grenzen der Prüfung stehen unter [Prüfungen](docs/ENTWICKLUNG.md#prüfen).

## Hilfe und Mitwirken

Fehler mit Programmversion, Windows-Version, nachvollziehbaren Schritten und erwartetem Ergebnis im [Issue-Tracker](https://github.com/PolaroidK/Knuddels/issues) melden. Persönliche Musik, Konten, Passwörter und lokale Dateipfade aus Beispielen entfernen. Änderungen mit dem Maintainer [PolaroidK](https://github.com/PolaroidK) abstimmen; für Beiträge gelten die [Repository-Regeln](../../AGENTS.md) und der gemeinsame Prüfweg.

## Lizenz und Verantwortliche

Verantwortlich ist [PolaroidK](https://github.com/PolaroidK). Für den eigenen Anwendungscode ist bislang keine Repository-Lizenz festgelegt. Die Lizenzen der Drittkomponenten gelten für die jeweils genannten Bestandteile: [Drittkomponenten und Lizenzbeigaben](THIRD_PARTY_NOTICES.md).
