<p align="center">
  <img src="project/MischWerk.Musikredaktion/Assets/MischWerk-Logo-Freigestellt.png" alt="MischWerk" width="180">
</p>

# MischWerk Musikredaktion

![Version 1.1](https://img.shields.io/badge/Version-1.1-d9b864) ![Windows x64](https://img.shields.io/badge/Windows-10%2F11%20x64-0078D4) ![WPF und .NET 10](https://img.shields.io/badge/WPF-.NET%2010-512BD4)

Ein eigenständiges Windows-Programm für eure gemeinsame Musikbibliothek. Aktive Arbeitskonten empfangen gemeinsame Musik und können ihre Dateien aufbereiten oder am Anfang und Ende schneiden. Die zentrale Freigabe bestimmt, welche Änderungen automatisch gemeinsam verteilt werden. Die MischWerk-Oberfläche verwendet Reiter und durchgängig scrollbare Titellisten. Konten, DJ-Zugänge und Berechtigungen werden im eigenständigen Programm **MischWerk Verwaltung** gepflegt.

## Vorschau

Die folgenden Aufnahmen zeigen die tatsächliche WPF-Oberfläche mit ausschließlich synthetischen Daten. Der [wiederholbare Aufnahmeweg](project/docs/ENTWICKLUNG.md#screenshots-wiederholen) rendert die Ansichten außerhalb des aktiven Desktops.

![Gemeinsamer Musikbestand mit synthetischen Beispieltiteln](project/docs/screenshots/musikredaktion-beispieltitel.png)

## Download und Einstieg

Der veröffentlichte Installer 1.1 enthält noch nicht die späteren Korrekturen im aktuellen Quellstand. Diese sind im [Änderungsprotokoll](project/docs/CHANGELOG.md) gekennzeichnet.

Der [Installer für Version 1.1](https://github.com/PolaroidK/Windows-Web-App-MischWerk/releases/download/musikredaktion/v1.1/MischWerk-Musikredaktion-Setup-1.1.exe) enthält den Windows-x64-Installer für den gemeinsamen Musikordner und die integrierten Musikwerkzeuge.

Diese Fassung enthält ausschließlich die Musikredaktion. Konten, DJ-Zugänge und Berechtigungen werden in der eigenständigen **MischWerk Verwaltung** gepflegt. Bestehende Anmeldung, Musikordner und Musik bleiben beim Update erhalten.

Der Installer ist auf ausdrückliche Projektentscheidung nicht digital signiert. Die GitHub-Downloads liegen in einem privaten Repository und sind nur mit einem dafür freigeschalteten GitHub-Konto erreichbar. Das Windows-Symbol zeigt das vergrößerte Plattenspieler-Emblem ohne kleinteiligen Schriftzug und unterscheidet sich vom Radio-Symbol des Live Studios. Desktop und Startmenü verwenden dafür ausdrücklich die mitinstallierte ICO-Datei, damit ein alter Windows-EXE-Symbolcache nicht das frühere Logo zeigt.

Die Windows-x64-Installation enthält die .NET-Laufzeit, Analysemodelle und Audiowerkzeuge. Voraussetzung ist mindestens Windows 10 Build 19045. Für gemeinsame Musik sind Internet und ein freigeschaltetes MischWerk-Konto erforderlich. Der aktuelle Installer enthält die Client-Verbindung für die direkte Anmeldung.

1. Den aktuellen Installer ausführen und **MischWerk Musikredaktion** starten.
2. Direkt im Programm mit E-Mail-Adresse und Passwort anmelden. Neue Konten werden in **MischWerk Verwaltung** angelegt; über **Passwort vergessen?** lässt sich ein eigenes Passwort setzen beziehungsweise zurücksetzen.
3. Die App startet für alle Musikrollen mit **Frisch hinzugefügt**. Die angemeldete E-Mail-Adresse ist im Kopfbereich sichtbar. Während des Abgleichs steht dort **Synchronisierung läuft …**; der Hinweis unter der Tabelle zeigt den Fortschritt. Bereits vorhandene und neu veröffentlichte Cloud-Titel erscheinen sofort. **Lokale Vorschau** bezeichnet ausschließlich den getrennten Vorschaumodus. Bei einem Fehler zeigt der Hinweis unter der Tabelle die Ursache; er ist auch am Verbindungsstatus als Tooltip erreichbar.
4. Unter **Einstellungen → Musikordner** bei Bedarf einen anderen Ordner wählen. Standard ist `%USERPROFILE%\Music`.

**Einstellungen** enthält ausschließlich die lokale Musikordnerwahl. Konten anlegen, private Kontonamen, fremde DJ-Zugänge, Knuddels-Nickzuordnungen und Rechteänderungen gehören zu **MischWerk Verwaltung**. Beide Programme verwenden die bestehenden Firebase-Konten und Freigaben; eine Datenmigration ist nicht erforderlich.

![Musikordner-Einstellungen ohne Verwaltungsbereiche](project/docs/screenshots/musikredaktion-einstellungen.png)

Die Sitzung bleibt durch Windows-Benutzerschutz gespeichert. **X** blendet die App in den Tray aus; **Beenden** schließt sie vollständig. Nach der ersten Anmeldung ist der Windows-Autostart aktiv und lässt sich im Tray-Menü ausschalten. [Anmeldung und Programmstart](project/docs/PROGRAMMSTART.md).

## Funktionen: gemeinsame Musik

Die [Clientsicht auf das gemeinsame Firebase-Backend](project/docs/FIREBASE_SHARED_PROJECT.md)
nennt die von der Musikredaktion genutzten Schnittstellen in `radio-mischwerk`
und verweist auf die führende Übersicht im Bereich android-radio.

Live Studio, Musikredaktion, Android und Web verwenden das gemeinsame Firebase-Projekt `radio-mischwerk`. Die zentralen Freigaben bleiben den vorhandenen Radio-Konten zugeordnet; bisherige Rechte bleiben erhalten.

- **Frisch hinzugefügt:** Zeigt ausschließlich Titel aus den letzten 72 Stunden ab der ersten Synchronisierung in den gemeinsamen Cloud-Bestand, neueste zuerst. Bearbeitungen und erneute Downloads verlängern diese Frist nicht. **Musikbestand** enthält weiterhin alle Titel alphabetisch mit Suche und Scrollliste.
- **Musik herunterladen:** Mehrere YouTube-Links gemeinsam hinzufügen, Album-/Playlist-/Mix-Titel auswählen und mit **Downloads starten** ausdrücklich beginnen. Fest 320 kbit/s, „Titel - Künstler.mp3“, passende Titel-/Künstler-Tags und freie Genrebezeichnungen einschließlich mehrerer gelieferter Werte. Ohne Gain und zusätzliche Aufbereitung. Warteschlange mit Pause, Fortsetzen, Wiederholen und Wiederherstellung; fertige Musik wird automatisch gemeinsam synchronisiert. [Bedienung und Prüfung](project/docs/MUSIKDOWNLOAD.md).
- **Änderungen statt Minutenscans:** Firebase meldet geänderte Katalogeinträge über eine ruhende Echtzeitverbindung; Windows meldet lokale Dateiänderungen. Meldungen werden kurz gebündelt und eigene Schreibereignisse am bestätigten Stand erkannt. Ohne Änderung startet kein fortlaufender Musikabgleich. **Synchronisieren** bleibt für eine ausdrücklich gewünschte vollständige Prüfung verfügbar.
- **Abgleich steuern:** **Pause**, **Fortsetzen** und **Abbrechen** halten den Cloudabgleich an sicheren Titelgrenzen an. Pause und offene Downloadwünsche bleiben nach einem Neustart erhalten. **Offene Abgleiche** zeigt sämtliche betroffenen Titel und Ursachen dauerhaft an und erlaubt gezieltes Wiederholen. Einzelne Downloads lesen unveränderte Nachbartitel nicht erneut vollständig ein. [Bedienung und Schutz der Dateien](project/docs/GEMEINSAME-MUSIK.md#abgleich-steuern-und-offene-titel-wiederholen).
- **Ein Musikordner:** Gemeinsame Cloud-Dateien werden dort heruntergeladen. Neue Titel, Musikdaten und Audioänderungen werden entsprechend der zentralen Freigabe automatisch verteilt. **Musik hinzufügen** und Dateiablage übernehmen zusätzliche Dateien ohne vorhandene Dateien zu überschreiben.
- **Zentrale Musikfreigaben:** Jedes aktive Arbeitskonto empfängt gemeinsame Musik. Neue Musik bereitstellen, gemeinsame Musikdaten einschließlich Ramp pflegen und Audiofassungen ersetzen sind drei unabhängige Freigaben in MischWerk Verwaltung. Die Redaktion wendet sie im Hintergrund an; lokale Bearbeitungen bleiben möglich und werden bei fehlender gemeinsamer Freigabe erhalten.
- **Gemeinsam bearbeiten und entfernen:** Bereinigung und Umbenennen erhalten Titelkennung und Cloud-Unterordner; die neue Fassung ersetzt die alte. Ausschließlich die Hauptbibliothek bestimmt gemeinsame Entfernungen aus Cloud und synchronisierten Bibliotheken. Andere Konten entfernen nur lokal. **Alle auswählen** markiert die angezeigten Cloud-Titel; **Auswahl herunterladen** holt markierte fehlende Titel mit aktuellen Cloud-Tags zurück. Der bewusste Klick auf **Synchronisieren** stellt alle fehlenden Cloud-Titel wieder her. Automatische Hintergrundläufe respektieren lokale Entfernungen weiterhin.
- **Aktuelle Angaben für vorhandene Bestände:** Korrigierte gemeinsame Titel, Interpreten, Genres, Jahre und Prüfbestätigungen aktualisieren auch früher geprüfte alte Kopien. Ein unveränderter Altbestand schreibt seine alten Angaben nicht zurück. Frühere Originaldownloads werden auch ohne lokales Manifest anhand ihrer vollständigen Prüfsumme erkannt. Echte gleichzeitige Bearbeitungen bleiben durch die Ausgangsversion geschützt.
- **Gewählter Ordner:** Ausschließlich der eingestellte Musikordner und seine echten Unterordner werden synchronisiert. Frühere Desktop-Ablagen werden nicht automatisch übernommen. Ein späterer Ordnerwechsel lädt den gemeinsamen Bestand in den neuen Ordner; bisherige lokale Dateien bleiben erhalten.

Die automatische Übertragung setzt funktionierende Firebase-Regeln und einen eingerichteten Storage-Bucket voraus. Dateien ohne Tags bleiben mit ihrem Dateinamen und „Unbekannt“ als Interpret sichtbar. Die App überträgt Audiodateien und gemeinsame Metadaten; absolute lokale Dateipfade bleiben auf dem PC. Cloud Storage wird im Blaze-Tarif betrieben; Kosten hängen von Speicher und Übertragung ab.

![Gezielte Titelauswahl über Kästchen mit synthetischen Beispielen](project/docs/screenshots/musikredaktion-titelauswahl.png)

![Alle offenen Abgleiche mit gezielter Wiederholung und synthetischen Beispielen](project/docs/screenshots/musikredaktion-offene-abgleiche.png)

## Funktionen: Aufbereitung und Musikschnitt

![Aufbereitung eines synthetischen MP3-Testtons](project/docs/screenshots/musikredaktion-aufbereitung.png)

Über **Prüfgrund** Titel nach offenen Punkten anzeigen, beispielsweise **Namen/Fassung – sonst vollständig**. Mit den Häkchen oder **Alle auswählen** die gewünschte Gruppe markieren und gemeinsam bestätigen. Die Auswahl umfasst auch nicht sichtbare Scrollzeilen; fehlende Angaben sind rot markiert. Die Bestätigung übernimmt die angezeigten Angaben ohne erneute Recherche oder Gain. Einzelne Fehler bleiben offen und blockieren die übrigen Titel nicht.

**Aufbereitung → Zu prüfende Titel** zeigt automatisch nur ungeprüfte MP3-Dateien aus demselben Musikordner. Bereits geprüfte Musik bleibt ausgeblendet. Über **+** im Bestand nach Titel oder Künstler suchen und gewünschte Titel gezielt erneut hinzufügen. Dateien von außerhalb lassen sich per Drag-and-drop in den festen Ordner übernehmen und automatisch teilen. **Bereinigen** verarbeitet ausschließlich diese Arbeitsliste, prüft Titel, Interpret, Genre, Jahr und Fassung, wendet Gain mit 89,0 dB Zielpegel an, bereinigt Tags und benennt die Datei um. Eindeutig belegte Schreibweisen und vertauschte Titel-/Künstlerfelder werden korrigiert; offene Angaben bleiben sichtbar. Die Recherche nutzt den lokal berechneten Chromaprint-Fingerabdruck, den gemeinsamen AcoustID-Zugang und passende MusicBrainz-Aufnahmen. Die Klangsuche verwendet deine bestehende Anmeldung; du brauchst keinen eigenen Anwendungsschlüssel. Der PC sendet nur Fingerabdruck und notwendige Dauer an den geschützten Suchdienst, keine Audiodatei. Für die eigene nichtkommerzielle Nutzung ist kein kostenpflichtiger AcoustID-Tarif vorgesehen. Vorhandene gültige Genres und manuell bestätigte Jahre bleiben erhalten.

Titel mit dem Status **Fertig** gelten automatisch als bestätigt und verschwinden aus der offenen Arbeitsliste. Das gilt beim Einlesen auch für bereits fertige, unveränderte Dateien mit gespeichertem Bearbeitungsstand. Offene Angaben und Verarbeitungsfehler bleiben zur Prüfung stehen.

Genres sind frei eingebbar. Vorhandene Bezeichnungen und Mehrfachwerte bleiben ohne automatische Umdeutung erhalten. **Angaben bestätigen** übernimmt die geprüften Angaben des ausgewählten Titels dauerhaft, auch für andere Konten und nach einem Neustart. Unbekanntes Genre oder Jahr dürfen dabei leer bleiben. Gemeinsame Musikdaten werden mit der passenden zentralen Freigabe gespeichert. Private lokale Tags, Ramp-Korrekturen und Audiofassungen bleiben bei neueren gemeinsamen Ständen erhalten. Reine Tagänderungen und Bestätigungen benötigen keinen erneuten Audio-Upload oder -Download: Die anderen PCs schreiben die aktuellen Tags in ihre vorhandenen MP3-Dateien.

Die **Bibliotheksprüfung** steht als eigener Bereich zwischen **Herunterladen** und **Aufbereitung**. Sie übernimmt bereits bestätigte Angaben und bietet nur neue und noch offene Titel an. Jede vollständige Bestätigung verkleinert die offene Liste und ihren Zähler. Der Hintergrundlauf lässt sich pausieren und nach einem Neustart fortsetzen. Sichere Korrekturen werden einzeln übernommen. Dieser Lauf wendet keinen Gain an; Cover, weitere Tags und die Audiospur bleiben erhalten. Einzelheiten stehen in der [Aufbereitungsanleitung](project/docs/AUFBEREITUNG-BEDIENUNG.md).

**Bereinigen überschreibt die Quelldatei ohne Originalsicherung.** Geänderte Dateien im gemeinsamen Musikordner werden anschließend automatisch synchronisiert. [Aufbereitung bedienen](project/docs/AUFBEREITUNG-BEDIENUNG.md).

![Musik schneiden mit fester Arbeitsfläche und scrollbarer Titelliste](project/docs/screenshots/musikredaktion-musikschnitt.png)

**Musik schneiden** lädt unterstützte Dateien aus dem Musikordner. Die Reiter **Anhören**, **Schnittmarken** und **Erkennung** bündeln Wellenform, Hörproben, Sekundenwerte und lokale Spracherkennung. Zusammenhängende Randbereiche werden pro Anfang beziehungsweise Ende berechnet; der musikalische Mittelteil bleibt geschützt. Vorschläge müssen bewusst ausgewählt werden. Die Erkennung kann Musik falsch einschätzen; vor dem Speichern anhören.

Auch im Musikschnitt entfällt die Datei- und Ordnerauswahl. Drag-and-drop übernimmt neue Dateien in den festen Musikordner und synchronisiert sie. Schnittfassungen werden dort ohne Zielordnerabfrage als MP3 gespeichert. **Gleichnamige Dateien werden ersetzt, einschließlich der Quelle bei identischem MP3-Namen.** Persönliche Prüflisten bleiben lokal. [Musik schneiden bedienen](project/docs/MUSIKSCHNITT.md).

## Entwickeln und prüfen

Voraussetzungen: Windows x64, PowerShell 7, Python 3.11 oder neuer für den Build-Helfer und das SDK aus [global.json](global.json). Die installierte App benötigt kein Python. Alle Befehle in der Bereichswurzel `project/musikredaktion` ausführen.

```powershell
git clone https://github.com/PolaroidK/Knuddels.git
cd Knuddels/project/musikredaktion
./project/scripts/Test-Repository.ps1 -Publish -PreviewPackage
```

Ein vollständiger lokaler Installer entsteht mit `./project/scripts/Build-Release.ps1 -PreviewPackage`. Dieses ausdrücklich getrennte Prüfpaket benötigt weder Maintainer-Secrets noch persönliche Clientkonfiguration und erlaubt keine produktive Anmeldung. Für einen nutzbaren Installer dieselbe Anweisung ohne `-PreviewPackage` mit `-FirebaseConfigPath <eigene externe Clientdatei>` ausführen. Die [Entwicklungsanleitung](project/docs/ENTWICKLUNG.md#client-verbindung-für-den-installer) erklärt die vier öffentlichen Clientfelder, Rechte und den gemeinsamen Paketierungsweg. Es ist keine private Signierung eingerichtet; der Build veröffentlicht nichts.

Der gemeinsame Prüfweg führt Restore mit Lockdateien, Release-Build, synthetische Regressionstests, NuGet-Prüfung und einen selbstständigen Windows-x64-Publish samt Inhaltsprüfung aus. Fehlende Schnittmodelle werden beim Build anhand fester Revisionen und SHA-256-Werte vorbereitet. Arbeitsausgaben und Vorschaupakete liegen unter `build/musikredaktion/` im Repository-Stamm. Fertige persönliche Installer liegen unter dem über Windows aufgelösten Dokumente-Ordner in `Releases/Windows/MischWerk Musikredaktion`; `-OutputDirectory` erlaubt ein eigenes isoliertes Prüfziel. Die CI verwendet `build/musikredaktion/dist` ausschließlich als kurzlebige Übergabe.

```powershell
# Musik und Übertragungen mit simuliertem Firebase-Dienst ausprobieren
dotnet run --project project/MischWerk.Musikredaktion.Tests --configuration Release -- --vorschau

# Musikschnitt direkt mit künstlicher Randprobe öffnen
dotnet run --project project/MischWerk.Musikredaktion.Tests --configuration Release -- --schnitt-vorschau
```

Die CI verwendet denselben Prüfweg. Entwicklungsprüfungen erzeugen ausdrücklich ein Vorschaupaket ohne Produktionsverbindung; Release-Builds benötigen die extern hinterlegte Client-Verbindung und brechen ohne direkte Anmeldung ab. Der echte Installer wird auf Erststart, Aktualisierung und Deinstallation geprüft. Ein Versionstag veröffentlicht ausschließlich diesen geprüften Installer. Umfang und Grenzen der Prüfung stehen unter [Prüfungen](project/docs/ENTWICKLUNG.md#prüfungen).

## Hilfe und Mitwirken

Fehler mit Programmversion, Windows-Version, nachvollziehbaren Schritten und erwartetem Ergebnis im verlinkten Issue-Tracker melden. Persönliche Musik, Konten, Passwörter und lokale Dateipfade aus Beispielen entfernen. Änderungen mit dem Maintainer [PolaroidK](https://github.com/PolaroidK) abstimmen; für Beiträge gelten die [Repository-Regeln](../../AGENTS.md) und der gemeinsame Prüfweg.

## Lizenz und weitere Informationen

- [Aufbau, Schnittstellen und Auslieferung](project/docs/ENTWICKLUNG.md)
- [Musikordner und Synchronisierung](project/docs/GEMEINSAME-MUSIK.md)
- [Firebase-Berechtigungen und Einrichtung](project/firebase/ROLLENZUWEISUNG.md)
- [Änderungen](project/docs/CHANGELOG.md)
- [Fehler melden](https://github.com/PolaroidK/Knuddels/issues)
- [Drittkomponenten und Lizenzbeigaben](project/licenses/THIRD-PARTY-NOTICES.md)

Für den eigenen Anwendungscode ist bislang keine Repository-Lizenz festgelegt. Die Lizenzen der Drittkomponenten gelten für die jeweils genannten Bestandteile.

[Zurück zur gemeinsamen README](../../README.md)
