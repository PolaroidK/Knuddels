# Entwicklung der Musikredaktion

Alle Befehle werden auf Windows x64 in der Bereichswurzel
`project/musikredaktion` mit PowerShell 7 ausgeführt. Das SDK steht in `global.json`; NuGet-Versionen und transitive
Abhängigkeiten sind in den projektbezogenen `packages.lock.json` festgehalten.

## Voraussetzungen

Der Build benötigt Windows x64, PowerShell 7, das SDK aus `global.json` und Python ab 3.11 für `fetch_download_tools.py`. Der Helfer verwendet [`hashlib.file_digest`](https://docs.python.org/3/library/hashlib.html#hashlib.file_digest). Endnutzer installieren kein Python: Die lokale Ramp-Analyse verwendet ihre eigene isolierte mitgelieferte CPU-Runtime. `Prepare-RampRuntime.ps1` beschafft beim Publish den fest gehashten eingebetteten Interpreter, Python-Pakete und die Modellgewichte aus `runtime-manifest.json`; Benutzerprofil, PATH und globale Python-Pakete werden nicht als Laufzeitquelle verwendet. Lange Modellarbeit läuft in einem abbrechbaren Unterprozess mit zwei CPU-Threads und niedriger Priorität.

Für die Regelprüfung wird Java 21 oder neuer benötigt, für die Prüfung der gemeinsamen Artefaktbereinigung Node.js 24.

## Einrichtung

```powershell
git clone https://github.com/PolaroidK/Knuddels.git
cd Knuddels/project/musikredaktion
./project/scripts/Test-Repository.ps1 -Publish -PreviewPackage
```

Das Skript prüft jeden nativen Exitcode. Ein fehlender Testton, fehlerhafter
Build, eine gemeldete Paket-Sicherheitslücke oder unvollständige Paketbeigaben
führen zum Fehler. Es baut keinen Installer und startet keine Live-Anmeldung.
Die NuGet-Abfrage benötigt Netzwerk und schreibt `build/musikredaktion/nuget-audit.json`.
Der erste Build lädt zusätzlich die fest versionierten Schnittmodelle und FFmpeg
nach `build/musikredaktion/musikschnitt-assets/`; folgende Builds prüfen die vorhandenen Hashes.
Diese Werkzeuge werden mitinstalliert und benötigen zur Laufzeit keinen Download.
Aufbau, Grenzen und Bedienung beschreibt [Musik schneiden](MUSIKSCHNITT.md).
Sie bewertet bekannte Meldungen des Feeds, keine vollständige Produktsicherheit.

Bei beabsichtigten Paketänderungen die Version in der zuständigen Projektdatei
anpassen, `dotnet restore project/MischWerk.Musikredaktion.slnx --force-evaluate`
ausführen und alle betroffenen Lockdateien zusammen prüfen. SDK-Änderungen
erfolgen über `global.json`. Die lokale Ansicht der App kann nach dem Build mit
`dotnet run --project project/MischWerk.Musikredaktion --configuration Release --no-build -- --vorschau`
ohne Cloud-Anmeldung geöffnet werden. Die umfassendere isolierte Funktionsvorschau
und der optionale öffentliche Metadatentest sind in [Vorschau](VORSCHAU.md) und unter [Fachlauf, Metadaten und Testton](#fachlauf-metadaten-und-testton) beschrieben.

## Aufbau

### Verzeichnisse und Zuständigkeiten

| Pfad | Inhalt und Verantwortung | Build oder Verwendung |
| --- | --- | --- |
| `project/MischWerk.Musikredaktion/` | Eigenständige WPF-App, Ansichten, Firebase-Clients, Scanner, Sitzung und Tray. WinForms wird für das Tray-Symbol eingebunden. | Start- und Publish-Projekt. |
| `project/Aufbereitung.Core/` | Projektdefinition der gemeinsamen MP3-Aufbereitung; erzeugt `Aufbereitung.dll`. | Referenziert Audio; bindet die Quellen unter `Aufbereitung/` ausdrücklich ein. |
| `project/Aufbereitung/` | Implementierung und eingebettete Dokumente der Aufbereitung: Tags, Recherche, Wiederholung, Gain-Steuerung und lokale Zustände. | Wird durch `Aufbereitung.Core.csproj` gebaut; kein zweites auszulieferndes Programm. Lokal vorhandene alte WinForms-Ansichten sind ausgeschlossen. |
| `project/Aufbereitung.Audio/` | MP3-Frameprüfung, ReplayGain-Analyse und verlustfreie Pegelanpassung; LGPL-Komponente. | Separate austauschbare Bibliothek; NLayer decodiert im Prozess. |
| `project/MusikDownload/` | Eigenständiger Download-Kern mit Warteschlange, Tags und fest versionierten Hilfsprogrammen. | WPF-Ansicht in der Haupt-App; Tonspur ist die unveränderte externe Referenz. |
| `project/MusikSchnitt/` | Lokale Randanalyse, Spracherkennung, Schnittplanung, Export und Prüflisten. | Eigene Kernbibliothek mit WPF-Ansichten in der Haupt-App; Modelle und FFmpeg werden beim Build geprüft. |
| `project/MischWerk.Musikredaktion.Tests/` | Ausführbares synthetisches Windows-Prüfprogramm, simulierter HTTP-Dienst und interaktive Vorschau. `TestPaths` ermittelt Bereichswurzel und Repository-Stamm aus dem Ort der Testausgabe; die Schalter stehen als Tabelle in `Program.cs`. | `dotnet run`, nicht `dotnet test`; unabhängig vom Aufrufverzeichnis. |
| `project/MischWerk.Musikredaktion.Betrieb/` | Betreiberwerkzeug für ausdrücklich beauftragte Diagnosen mit persönlicher Anmeldung. | Nicht im Prüfweg, nicht im Paket. |
| `project/MischWerk.Musikredaktion.Tests/Fixtures/` | In [Testdaten](TESTDATEN.md) dokumentierte synthetische Testtöne, keine persönlichen Audiodateien. | Wird nur in die Testausgabe kopiert. |
| `project/firebase/` | Sichere Konfigurationsvorlage und Beschreibung des externen Backend-Vertrags. Die geprüften Regeln stammen aus der führenden Quelle `project/android-radio/project/firebase/` im Repository-Stamm. | Kein eigener Servercode und kein lokaler Webdienst. |
| `project/installer/` | Inno-Setup-Eingabe für das bestehende Produkt und seine Installation pro Windows-Konto. | Verarbeitet den geprüften Publish-Ordner. |
| `project/licenses/` | Lizenztexte und Quellbeigaben unter `sources/` ([Herkunft](QUELLBEIGABEN.md)); Lizenzübersicht: [THIRD_PARTY_NOTICES.md](../../THIRD_PARTY_NOTICES.md). | Werden in `Lizenzen/` der App veröffentlicht. |
| `project/docs/` | Bedienung, Fach- und Entwicklerdokumentation und aktuelle Screenshots. | Der Bereichsüberblick verlinkt die passenden Einstiege. |
| `project/scripts/` | Gemeinsamer Prüfweg, Publish-Inhaltsprüfung und ausdrücklich aufzurufende Release-Kopie. | Keine automatische produktive Bereitstellung. |
| `build/musikredaktion/` im Repository-Stamm | `bin/<Projekt>`, `obj/<Projekt>`, isolierte Prüfprofile, Diagnose, temporäre Publish-Ausgaben und die kurzlebige CI-Übergabe `dist/`. | Ignoriert; kein Quellbestand und keine Auslieferungsablage. |
| `<Dokumente>/Releases/Windows/MischWerk Musikredaktion/` | Maßgebliche persönliche Installer-Ablage, über Windows aufgelöst. | `Build-Release.ps1`; keine zweite dauerhafte Repository-Kopie. |

Die gemeinsame Solution `project/MischWerk.Musikredaktion.slnx` enthält App,
Kernbibliotheken und Prüfprogramm. `project/Directory.Build.props` lenkt die
Ausgaben aller Projekte nach `build/musikredaktion/` im Repository-Stamm und
aktiviert die Lockdateien. `project/NuGet.Config` legt den öffentlichen Paketfeed fest.
README, Git-Einstellungen, `AGENTS.md`, `agent-rules.json` und `.github/workflows/`
liegen im Repository-Stamm; `global.json` bleibt als SDK-Einstieg in der Bereichswurzel.

Das Quellverzeichnis `Aufbereitung/` bleibt bewusst von seiner schlanken
Projektdefinition getrennt: Es enthält den bereits integrierten gemeinsamen
Kern, dessen Einbindung in der Projektdatei sichtbar ist. Zusätzliche leere
Plattformmodule sind nicht erforderlich. Alte lokale Prüfdateien unter
`project/Aufbereitung.Tests/` gehören nicht zum versionierten Prüfweg.

### Fachliche Komponenten im Musikabgleich

Der Musikabgleich ist in getrennte Verantwortlichkeiten gegliedert:

| Komponente | Verantwortung |
| --- | --- |
| `FirebaseMusicRepository` | Einstieg der Oberfläche; verbindet die folgenden Bausteine und den Änderungsstream, enthält selbst keine Abgleichs- oder Firestore-Logik. |
| `FirebaseMusicCloudClient` (`ISharedMusicCloud`) | Datenzugriff auf Firestore, Storage und den geschützten Musikdienst `syncSharedMusic`; deutsche Fehlermeldungen ohne Rohantworten. |
| `FirebaseFingerprintLookup` | Zentraler authentifizierter AcoustID-Zugang `lookupMusicFingerprint`. |
| `SharedMusicSyncEngine` | Fachlogik eines Abgleichslaufs gegen `ISharedMusicCloud`: lokale Veröffentlichung, maßgebliche Entfernung, Empfang, Dublettenschutz und parallele Übertragung. |
| `SharedMusicLocalState` | Lokale Zustandsablage: Manifest (`SharedMusicManifest`), Umbenennungsjournal und Bedienübersicht (`SharedMusicSyncJournal`) je Konto und Musikordner. |
| `MusicFileLock` | Gemeinsame Sperre für Manifest, Dateiaustausch und Musikbearbeitung samt Bearbeitungsversion. |
| `LocalMusicChangeDetector`, `MusicCatalogVersions` | Bestätigter lokaler Dateistand und bestätigte Cloudversionen, damit eigene Schreibereignisse keinen Folgeabgleich auslösen. |
| `MusicSyncCoordinator` | Oberflächenfreie Ablaufsteuerung: Bündelung von Datei- und Katalogmeldungen, Zeitgeber (injizierbar über `IMusicSyncTimer`), Wiederholungen, Pause, Abbruch und offene Vorgänge; meldet Status über Ereignisse. |
| `MainWindow.MusicSync` | Bindet Statusanzeige, Bedienelemente und `MusicSyncIssuesWindow` an den Koordinator (`IMusicSyncHost`). |

`FirebaseAuthenticatedTransport` besitzt HTTP und erneuerbare Sitzung;
`FirebaseAudioStorage` überträgt Audiodateien. `FirestoreMusicCodec` bildet
Dokumente und Datenverträge ab; `SharedMusicConflictPolicy` entscheidet ohne
Seiteneffekte über lokale Konflikte. `SharedMusicSyncControl` nimmt Pause und
Abbruch an sicheren Titelgrenzen an. Gezielte Wiederholungen filtern lokale
Pfade und Cloud-Kennungen; sie bestätigen ausschließlich tatsächlich erledigte
Vorgänge. Ungewählte Fehler bleiben bei gewöhnlichen Hintergrundläufen erhalten.
Der Bearbeitungsstand der Aufbereitung (`ProcessingCache`) besteht genau einmal
je Datenwurzel und wird der Sync-Engine je Lauf ausdrücklich übergeben.

`--sync-improvements` prüft reine Umbenennungen, Groß-/Kleinschreibung,
Zielkonflikte, Dateisperren, parallele Uploads/Downloads, Pause, Wiederaufnahme,
gezielte Fehler und beschädigte Bedienstände. `--sync-controls` bedient die
tatsächlichen WPF-Schaltflächen mit isolierten Profilen, gesperrten Nachbarn,
persistierten Fehlern und einer unveränderten verschlüsselten Testsitzung.

`MusicFolderChange` persistiert die Ordnerwahl im Hintergrund. Ungültige
vorhandene Einstellungen sperren die Quellen bis zur ausdrücklichen Korrektur.
Downloadmodelle, YouTube-Quelllinks und Dateiveröffentlichung haben getrennte
Dateien und Verantwortlichkeiten. Der Musikschnitt verwendet temporäre PCM-
Ablage mit begrenzten Lesefenstern. Messdiagnosen sind auf 2.048 wartende
Einträge und acht eigene Dateien zu je 1 MiB begrenzt; Musikpfade werden durch
sitzungsbezogene Kennungen ersetzt. Persönliche Altberichte werden nicht rotiert.

### Zentrale Klangsuche

Die normale angemeldete Aufbereitung erhält ihren Klangsuchadapter vom
`FirebaseMusicRepository`. `FirebaseFingerprintLookup` berechnet Chromaprint
lokal und ruft `lookupMusicFingerprint` mit dem bestehenden Firebase-Bearer auf.
Der zentrale Anwendungsschlüssel bleibt ausschließlich im führenden Radio-Backend.
Der Dienst verlangt ein aktives Arbeitskonto, unabhängig von den drei Rechten
für gemeinsame Musikänderungen. Nur Anfragenkennung, Fingerabdruck und Dauer
werden übertragen; Antwortbindung und lokale Datei-SHA werden geprüft.
Die begrenzte Dienstpause startet keine automatische Wiederholungsschleife.
Ohne diesen zentralen Zugang findet keine Audiosuche statt; ein eigener
AcoustID-Client-Schlüssel wird weder eingebettet noch gelesen. Ein früher lokal
verschlüsselt gespeicherter Schlüssel bleibt unverändert in den Einstellungen
erhalten, wird aber nicht mehr verwendet. Es gibt keinen Fingerprint-Submit.

`--fingerprint` prüft simulierte Gegenfälle im gemeinsamen Testprogramm;
`--fingerprint-emulator --connection <synthetische-Verbindung>` nutzt den vom
führenden Backend bereitgestellten gemeinsamen Teststack. Diese Anbindung
integriert weder Picard noch beets oder One Tagger; gemeinsame MusicBrainz-Daten
sind keine unabhängigen Quellen.

### Betreiberwerkzeug

`project/MischWerk.Musikredaktion.Betrieb/` ist ausdrücklich **kein** Teil des
synthetischen Prüfwegs und nicht Teil des Programmpakets. Seine Modi verwenden
die vorhandene persönliche Anmeldung und die Client-Verbindung des installierten
Programms im produktiven Projekt und laufen nur auf ausdrücklichen Auftrag:

```powershell
dotnet run --project project/MischWerk.Musikredaktion.Betrieb --configuration Release -- --fingerprint-production
dotnet run --project project/MischWerk.Musikredaktion.Betrieb --configuration Release -- --live-katalogsignal
dotnet run --project project/MischWerk.Musikredaktion.Betrieb --configuration Release -- --live-shared-status <Titelkennung>
dotnet run --project project/MischWerk.Musikredaktion.Betrieb --configuration Release -- --metadata-comparison --manifest <Liste> --output ../../build/musikredaktion/<Ziel>.json --everyday
```

`--fingerprint-production` prüft die zentrale Klangsuche schreibfrei mit einem
synthetischen Testton; `--live-katalogsignal` und `--live-shared-status` lesen
ausschließlich. Ausgaben liegen unter `build/musikredaktion/betrieb/`; Tokens,
Schlüssel und Fingerabdrücke werden nicht ausgegeben.

### Programmsymbol

Das Windows-Symbol verwendet nur das obere Plattenspieler-Emblem des vorhandenen transparenten Logos, ohne Schriftzug. Zur Ressourcenpflege erzeugt `python project/scripts/prepare-app-icon.py` mit Pillow 12.3.0 die versionierte ICO-Datei in sieben Größen (16–256 Pixel). Reguläre Builds benötigen dafür weder Python-Bildverarbeitung noch eine Neuerzeugung des Symbols. Das Publish liefert dieselbe Datei als `MischWerk-Musikredaktion.ico`; Desktop und Startmenü referenzieren sie ausdrücklich, damit Windows kein früheres EXE-Symbol aus dem Cache verwendet. Paketprüfung und der letzte Installer-Updatefall kontrollieren die Datei beziehungsweise die tatsächlichen Symbolzuordnungen.

### Recherche und Bibliotheksprüfung

`OnlineRecognition` verbindet den Audioadapter mit begrenzter MusicBrainz-Textsuche. `AudioCandidateMatching` prüft Audioscore, Namensgruppe, Fassung und Dauer; mehrere IDs desselben Kandidatenpools ersetzen keine unabhängigen Belege. `RecordingEvidence` übernimmt nur passend gebundene Aufnahmefelder. Fehlendes Genre oder Jahr verhindert keine sichere Namenskorrektur. Genre ist frei; `GenreTagCodec` erhält rohe alte Genretexte und schreibt bei ausdrücklichen Änderungen echte ID3v2.4-Mehrfachwerte. Allgemeine MusicBrainz-Tags sind keine Genres.

`LibraryReviewQueue` besitzt den konten- und ordnerbezogenen Hintergrundlauf. `LibraryReviewStore` speichert einen atomaren Snapshot und generationsgebundene Ergebniszeilen. Lange Recherche läuft außerhalb der kurzen Musikdateisperre; vor dem Schreiben wird der aktuelle Stand geprüft. `Cleaner.TryApplyMetadataSnapshotAsync` weist einen inzwischen ausgetauschten Snapshot ohne neue Schreibaktion zurück. Der Lauf bearbeitet ausdrücklich alle vier Felder auch früher akzeptierter Dateien, verwendet keinen Gain und erhält nicht bearbeitete Tags sowie Audio. Die Ergebnisanzeige trennt neu belegte Werte, erhaltene individuelle Angaben und fehlende Quellen.

### Hintergrundarbeit

`FirebaseMusicRepository` führt die gesamte Abgleichsoperation und die Prüfung
lokaler Änderungsereignisse auf einem Hintergrundarbeiter aus. Die bestehenden
Datei- und Abgleichssperren erhalten die Reihenfolge gegenüber der Aufbereitung;
übergebene Kennungsmengen werden vor dem Start kopiert. `Progress<T>` übergibt
Anzeigeänderungen an den aufrufenden Oberflächenkontext. Der `ProcessingCache`
entscheidet anhand des vollständigen gespeicherten Inhalts, ob ein Journaleintrag
notwendig ist. Erst ein erfolgreicher Journalschreibvorgang ändert seinen
bestätigten Speicherstand. Unveränderte Zustände und unveränderte Snapshots
verursachen keine Schreibzugriffe.

Die Aufbereitung hält die Listenverwaltung auf dem Oberflächenkontext, führt
Dateiarbeit im Hintergrund aus und übernimmt große Ergebnisse in Portionen.
Die WPF-Ansicht bündelt Listenaktualisierungen. Umbenennungszuordnungen werden
vor Freigabe der Dateibearbeitung asynchron gespeichert. Beim Schließen werden
zuerst die Arbeiten abgebrochen; aktive Token und Anbieter werden erst nach
deren Abschluss entsorgt. Es gibt dafür keine Datenmigration und keine zweite
fachliche Warteschlange.

### Trennung der Verwaltung

Die Musikredaktion enthält keine Kontenanlage, fremden DJ-Zugänge, privaten Namen, Nickzuordnungen oder Rechteänderungen mehr. Dafür bestehen weder WPF-Ansichten noch schreibende Repository-APIs oder lokale Namensmigrationen. `--musik-ohne-verwaltung` prüft diese Grenze für Haupt-, Zweit- und künftige Musikkonten; der vollständige Prüfweg enthält dieselben Fälle. Bestehende Sitzungen, Musik und private Altnamensdateien bleiben erhalten.

Die Clientsicht auf das gemeinsame Backend beschreibt [GEMEINSAMES-FIREBASE.md](GEMEINSAMES-FIREBASE.md); maßgeblich ist die Fassung im Bereich `project/android-radio`.

### Daten und Schnittstellen

| Daten oder Schnittstelle | Führende Quelle und Zugriff | Lokaler Zustand beziehungsweise Fehlerverhalten |
| --- | --- | --- |
| Anmeldung | Firebase Authentication; maßgebliche serverseitige Rechte aus `accountPermissions/{uid}`. | `session.bin`: Refresh-Token mit Windows-DPAPI geschützt, kein Passwort oder dauerhaftes ID-Token. Abmelden entfernt die Datei. |
| Konfiguration | Betreiberwerte für `ApiKey`, `ProjectId`, `DatabaseId`, `StorageBucket`. | `%LOCALAPPDATA%\MischWerk\Musikredaktion\firebase-config.json`; nicht versionieren oder in Pakete kopieren. |
| Titelbestand | `musikredaktion_catalog/{documentId}` mit Titel, Interpret, Audiodatei und Hinzufügedatum. Neue Dateien erhalten eine aus dem Inhalt abgeleitete Kennung; Bearbeitungen behalten die Dokumentkennung. | `music-folders.json` speichert den gewählten Musikordner; absolute Dateipfade bleiben lokal. |
| Gemeinsame Musik | `musikredaktion_catalog` und versionierte Storage-Dateien `musikredaktion_downloads/{documentId}/{sha256}`. Alle zugewiesenen Musikrollen verwenden denselben Ablauf. | `shared-music-<Ordnerkennung>.json` hält Pfade und Prüfsummen lokal; Änderungen werden mit Versionsbedingungen geschrieben. |
| Musikordner | `%USERPROFILE%\Music` oder lokale Auswahl in den Einstellungen. | Ausschließlich der gewählte Ordner und seine echten Unterordner; keine automatische Übernahme früherer Desktop-Ablagen. Ein späterer Ordnerwechsel lädt gemeinsame Musik in den neuen Ordner; bisherige lokale Dateien bleiben erhalten. |
| Berechtigungen | `accountPermissions/{uid}`, sechs getrennte Freigaben. | Die Musikredaktion liest ausschließlich das eigene Dokument über `SharedMusicAccess` und beobachtet dessen Änderungen. Rechteverwaltung, Konten und DJ-Zugänge gehören zum eigenständigen Programm MischWerk Verwaltung. |
| Allgemeine Profile | Bestehende Sendetool-Profile und Live-Studio-/Übergaberegeln. | Vom Musikabgleich unberührt; produktiver Regelstand wird vor Änderungen abgeglichen. |

Alle Musikrollen können neue Titel beitragen. Die Hauptbibliothek bestimmt gemeinsame Entfernungen und gibt ihre Dateien und Tags vor. Reine Tagänderungen verwenden eine atomar gespeicherte Tag-Hülle und einen gemeinsamen Prüfstand; unveränderte Audiodaten werden nicht erneut übertragen. Andere tatsächliche Audiospuren bleiben als getrennte Fassungen erhalten. Details und der Dateiformatvertrag stehen unter [Gemeinsame Musik](GEMEINSAME-MUSIK.md) und [Firebase-Berechtigungen](ROLLENZUWEISUNG.md).

### Musikdownload

Die Download-Logik liegt eigenständig unter `project/MusikDownload/`, die native WPF-Ansicht unter `Views/MusikDownloadView`. Der Build-Helfer `project/scripts/fetch_download_tools.py` bezieht die fest versionierten Werkzeuge aus `tools-manifest.json` und prüft alle Binärdateien. Download-Zustand und Warteschlange bleiben lokal pro Konto; es gibt keine Verbindung zum originalen Tonspur-Verzeichnis. Siehe [Musikdownload](MUSIKDOWNLOAD.md) für Bedienung, feste Ausgabevorgaben und isolierte Prüfaufrufe.

### Discogs-Auszug

Die Genrebelege liegen komprimiert unter `project/Aufbereitung/discogs-genres.pack`; `Prepare-GenreIndex.ps1` entpackt sie beim Publish ohne Netzzugriff und prüft beide SHA-256-Werte aus `discogs-manifest.json`. Einen neuen Monatsstand erzeugt `Prepare-GenreIndex.ps1 -Rebuild` nach Anpassung des Manifests lokal; Discogs sperrt automatische Abrufe von CI-Rechnern.

## Bauen

### Paket und Installer

`Test-Repository.ps1 -Publish` erzeugt einen jeweils neuen Ordner unter
`build/musikredaktion/validation-publish-<ID>`. Der erfolgreiche Pfad steht in
`build/musikredaktion/validated-publish-path.txt`. Der Publish enthält die x64-Laufzeit,
Ressourcen, Bibliotheken, Lizenztexte, Quellbeigaben, eine Konfigurationsvorlage und die gefilterte Client-Verbindung für die Anmeldung. Tests, persönliche Dateien, Dienstkonten, Passwörter und Sitzungen gehören nicht hinein. `Test-Publish.ps1` prüft die erwarteten Dateien und den Abgleich
der internen Audio-Quellbeigabe mit den tatsächlich gebauten Quellen.

Die Audio-Quellbeigabe nach einer Änderung ihrer Quellen erneuern:

```powershell
Compress-Archive -LiteralPath project/Aufbereitung.Audio/Mp3Frames.cs,project/Aufbereitung.Audio/ReplayGain.cs,project/Aufbereitung.Audio/ReplayGain.Filters.cs,project/Aufbereitung.Audio/Aufbereitung.Audio.csproj -DestinationPath project/licenses/sources/Audio-Quellcode.zip -Force
```

Den festgelegten Inno-Setup-Compiler 6.7.1 nach erfolgreicher Paketprüfung vorbereiten und bauen:

```powershell
$compiler = ./project/scripts/Prepare-InstallerCompiler.ps1
$publishDir = (Get-Content ../../build/musikredaktion/validated-publish-path.txt -Raw).Trim()
& $compiler "/DPublishDir=$publishDir" project/installer/MischWerk-Musikredaktion.iss
if ($LASTEXITCODE -ne 0) { throw 'Installer-Erstellung fehlgeschlagen.' }
```

Der vollständige lokale Build verwendet zuerst `build/musikredaktion/installer-stage-<ID>` und kopiert erst nach erfolgreichen Schutzprüfungen atomar nach `<Dokumente>/Releases/Windows/MischWerk Musikredaktion/MischWerk-Musikredaktion-Setup-1.2.exe`. `-OutputDirectory` wählt für Prüfungen ein isoliertes Ziel. Ein Vorschaupaket liegt ohne explizites Ziel unter `build/musikredaktion/preview-installer`.
AppId, Version 1.2 und Installation unter
`%LOCALAPPDATA%\Programs\MischWerk Musikredaktion` bleiben erhalten.
Lokal und in der CI wird dasselbe NuGet-Paket `Tools.InnoSetup` 6.7.1 verwendet. Der Vorbereitungsschritt prüft dessen festgelegten SHA-256-Wert und erneuert daraus die Compilerdateien unter `build/musikredaktion/tools/`. Weitere Compiler-Updates benötigen eine erneute Installer-Prüfung.

### Vollständiger lokaler Release

Aus der Bereichswurzel `project/musikredaktion` führt `./project/scripts/Build-Release.ps1 -FirebaseConfigPath <externe Clientdatei>` denselben Restore-, Release-, Regressions-, NuGet-, Publish-, Schutz- und Inno-Setup-Weg wie die CI aus. Die fertige persönliche Ausgabe liegt unter dem von Windows aufgelösten Dokumente-Ordner in `Releases/Windows/MischWerk Musikredaktion/MischWerk-Musikredaktion-Setup-1.2.exe`; Zwischenstände liegen unter `build/musikredaktion/` im Repository-Stamm. Für einen isolierten lokalen Release dient `-OutputDirectory <Prüfziel>`. Die CI übergibt ausdrücklich `-OutputDirectory build/musikredaktion/dist` für ihre kurzlebigen Artefakte. Das Produkt besitzt derzeit keinen Authenticode-Signierschritt und benötigt keinen privaten Signierschlüssel. Echte Anmeldung und Synchronisierung setzen weiterhin ein freigeschaltetes Konto im vertraglich festgelegten Firebase-Projekt voraus. Die vier öffentlichen Clientfelder sind keine Kontoberechtigung; ihre lokale Bereitstellung ersetzt das nicht mitgeklonte CI-Secret.

`-PreviewPackage` baut über denselben Weg ausdrücklich ohne Clientdatei. Die Vorschau dient lokalen Prüfungen und ist keine Nutzerauslieferung. Eine persönliche Installation wird nicht automatisch gestartet. Die vorhandene gesonderte `Test-Installer.ps1` prüft in einem begrenzten Testverzeichnis und bricht bei einer bestehenden Produktinstallation ab; eine Windows-VM- oder Zwei-PC-Abnahme folgt daraus nicht.

### Client-Verbindung für den Installer

`Test-Repository.ps1 -Publish` ruft `Prepare-FirebaseClient.ps1` auf. Ohne Vorschauoption wird standardmäßig die vorhandene lokale Firebase-Verbindung verwendet; alternativ lässt sie sich über `-FirebaseConfigPath` übergeben. Bei `-PreviewPackage` wird ohne ausdrücklich angegebene Quelldatei keine persönliche Verbindung eingelesen. Ein frischer Klon kann deshalb alle nicht privilegierten Prüfungen ohne Maintainer-Dateien ausführen. Der Helfer schreibt ausschließlich die vier öffentlichen Client-Felder für das bestehende Projekt nach `build/musikredaktion/firebase-client.json`. Diese ignorierte Datei wird als `Einrichtung/firebase-client.json` mitinstalliert und dient der App als Rückfall, wenn noch keine lokale Verbindung eingerichtet ist. Sie enthält keine Konten, Passwörter, Sitzungstoken oder Dienstkontoschlüssel. Die Paketprüfung kontrolliert die Feldliste und das Zielprojekt. Konfigurationen und Schlüsselwerte bleiben außerhalb des Git-Verlaufs.

Ohne Verbindung bricht ein normaler Publish ab. Nur `-PreviewPackage` erlaubt ein Vorschaupaket. Die Paketprüfung verlangt standardmäßig ebenfalls die Verbindung einschließlich Storage-Bucket. Fehlgeschlagene Vorbereitungen entfernen eine veraltete Build-Verbindung. Beim Installieren wird ausschließlich die bisher gebündelte Datei `{app}\Einrichtung\firebase-client.json` vor dem Kopieren des neuen Pakets entfernt. Ein Vorschau-Update übernimmt dadurch keine alte Produktionsverbindung; ein regulärer Installer liefert seine neue Clientdatei mit. Persönliche Verbindungen und Sitzungen unter `%LOCALAPPDATA%\MischWerk\Musikredaktion` bleiben erhalten. `Test-DeliveryGuards.ps1` prüft Fehlerfälle und die strenge Feldfilterung am tatsächlichen Paket; `Test-Installer.ps1` kontrolliert zusätzlich, dass bei Vorschau-Updates keine alte gebündelte Clientdatei verbleibt.

Firebase erläutert die Trennung zwischen öffentlichen Client-API-Schlüsseln und serverseitiger Autorisierung in der [offiziellen Dokumentation](https://firebase.google.com/docs/projects/api-keys). Die Projektregel bleibt strenger: Konfigurationswerte werden ausschließlich für das ignorierte Build-Paket vorbereitet und nicht versioniert.

## Prüfen

### Prüfwege

Alle Befehle laufen in der Bereichswurzel `project/musikredaktion`; Ausgaben
liegen unter `build/musikredaktion/` im Repository-Stamm.

```powershell
./project/scripts/Test-Repository.ps1                        # Restore, Build, synthetischer Fachlauf, Oberflächenabnahme, NuGet-Prüfung
./project/scripts/Test-Repository.ps1 -Publish -PreviewPackage # zusätzlich selbstständiger Publish mit Paket- und Startprüfung
./project/scripts/Build-Release.ps1 -PreviewPackage           # vollständiger Installerbau ohne Produktionsverbindung
./project/scripts/Test-SharedMetadataRules.ps1 -JavaPath <Java-21-oder-neuer/bin/java.exe>
./project/scripts/Test-FirebaseRules.ps1                      # Regelprüfdienst mit angemeldetem Google-Cloud-Zugang
./project/scripts/Test-DeliveryGuards.ps1
./project/scripts/Test-Installer.ps1 -PreviousInstaller ../../build/musikredaktion/installer-reference/MischWerk-Musikredaktion-Setup-1.0.exe
```

Der Fachlauf verwendet ausschließlich synthetische Audiodateien, isolierte
Profile unter `build/musikredaktion/musikredaktion-regression/<Laufkennung>` und
simulierte Serverantworten ohne Netzwerk-Fallback. Persönliche Musik, echte
Konto-E-Mails und produktive Musikdokumente werden nicht verarbeitet. Die
Herkunft der synthetischen Testeingaben steht unter
[Testdaten](TESTDATEN.md). Diagnosen
mit persönlicher Anmeldung gehören ausschließlich zum getrennten
[Betreiberwerkzeug](#betreiberwerkzeug).

`python project/scripts/Check-Repository.py` prüft Regeln, eindeutige Einstiege, Projektreferenzen, lokale Dokumentationslinks, Action-SHAs und Artefaktfristen ohne Zugriff auf die zentrale Standarddatei. Die gemeinsame Artefaktbereinigung prüft der Stamm-Workflow `repository-structure.yml`.

Die ergänzende Oberflächenabnahme `--abnahme` läuft als eigener Prozess auf
einem nicht eingeblendeten Windows-Desktop. Sie prüft WPF-Fokus, Tastatur-
nachrichten, Automation-Namen, vorhandene Monitore und Layoutgrößen ohne
Änderung des Nutzerdesktops. Fehlende physische Konfigurationen werden im
lokalen JSON-Bericht als nicht ausgeführt ausgewiesen. `Test-Repository.ps1`
führt diesen Prüfweg zusätzlich zum bisherigen Fachprüfprogramm aus.
`Test-Installer.ps1` schreibt seinen Ergebnisordner nach
`build/musikredaktion/validated-installer-check-path.txt`; der geprüfte Installerpfad unter
`build/musikredaktion/validated-installer-path.txt` bleibt unverändert.

### Einzelaufrufe und gezielte Prüfungen

```powershell
# Gemeinsamer Weg für lokale Entwicklung und CI
./project/scripts/Test-Repository.ps1

# Zusätzlich selbstständigen Publish erzeugen und Paketinhalt prüfen
./project/scripts/Test-Repository.ps1 -Publish

# Nur für Entwicklung ohne Verbindung: ausdrücklich ein Vorschaupaket
./project/scripts/Test-Repository.ps1 -Publish -PreviewPackage
```

Die zugrunde liegenden Aufrufe sind:

```powershell
dotnet restore project/MischWerk.Musikredaktion.slnx --locked-mode
dotnet build project/MischWerk.Musikredaktion.slnx --configuration Release --no-restore
dotnet run --project project/MischWerk.Musikredaktion.Tests --configuration Release --no-build --no-restore
dotnet list project/MischWerk.Musikredaktion.slnx package --vulnerable --include-transitive --no-restore --format json
```

Gezielte Prüfungen für die lokalen Korrekturen der Arbeitsliste und der Downloads:

```powershell
dotnet run --project project/MischWerk.Musikredaktion.Tests --configuration Release -- --aufbereitung
dotnet run --project project/MischWerk.Musikredaktion.Tests --configuration Release -- --download
dotnet run --project project/MischWerk.Musikredaktion.Tests --configuration Release -- --schnitt
dotnet run --project project/MischWerk.Musikredaktion.Tests --configuration Release -- --metadaten
```

`--aufbereitung` prüft unter anderem 1.050 geprüfte und vier neue Titel, Neustart,
gezieltes erneutes Hinzufügen sowie den Plus-Dialog mit Künstler-/Titelsuche.
Die Download-Prüfung sichert den ausdrücklichen Start und mehrere URLs ab.
Der native Schnittfall verbindet künstliche Ansagen mit einem im Test erzeugten
Musikstück und prüft dessen vollständigen Erhalt zwischen den Randansagen.
Die Metadatenprüfung simuliert Quellenausfälle, mehrdeutige Treffer, vertauschte Felder, einzelne Schreibfehler, Mitwirkende und widersprüchliche Jahre. Eine erneut geöffnete synthetische MP3 belegt tatsächlich geschriebene Tags und den korrigierten Dateinamen. Im normalen Gesamtlauf werden keine fremden Katalogdienste kontaktiert. Apple/iTunes, Deezer und Google einschließlich ihrer stillen Ausweichwege sind aus der automatischen Recherche entfernt. Alte gespeicherte `YearSource`-Werte bleiben ausschließlich zur Datenkompatibilität lesbar.

Gezielte Prüfungen: `--library-review` für sichere Korrektur, Altbestätigungen, Wiederaufnahme, Quelländerung und Speicherfehler; `--ramp-queue` für Pause, Ordnerwechsel, manuelle Marken und Tag-Rebase. Beide gehören zusätzlich zum normalen Fachlauf. Die UI-Abnahme verwendet die echten Tabellenspalten einschließlich Bibliotheksprüfung und Ramp, mit freier Genretexteingabe, Zentrierung, wechselnden Zeilen, Fokus und Tooltips.

### Fachlauf, Metadaten und Testton

```powershell
dotnet run --project project/MischWerk.Musikredaktion.Tests/MischWerk.Musikredaktion.Tests.csproj --configuration Release
```

Die Tests erzeugen eigene Audiodaten, simulieren die Serverantworten und
verwenden ein eigenes Profil unter `build/musikredaktion/musikredaktion-regression` im Repository-Stamm.
Sie benötigen keine Firebase-Zugangsdaten und ändern keine persönlichen
Musikdateien. Der tatsächliche Abgleich mit dem freigegebenen Live-Bestand
muss mit einem angemeldeten Konto separat geprüft werden.

Der gesonderte Live-Metadatentest verwendet ausschließlich öffentliche
Beispielangaben, keine persönlichen Musikdateien:

```powershell
dotnet run --project project/MischWerk.Musikredaktion.Tests/MischWerk.Musikredaktion.Tests.csproj --configuration Release -- --live-metadaten
```

Gezielte simulierte Prüfungen für Namen, Genre und Jahr laufen mit
`--metadaten`.

Die Testton-Prüfungen für Gain und unveränderte MP3-Nutzdaten verwenden eine
isolierte Kopie des versionierten synthetischen Testtons unter
`project/MischWerk.Musikredaktion.Tests/Fixtures/testton.mp3`. Eine fehlende
Fixture lässt den Lauf fehlschlagen. Persönliche lokale Prüfdateien werden
nicht benötigt. Umfang und Grenzen stehen unter [Prüfumfang](#prüfumfang) und [Grenzen der Prüfungen](#grenzen-der-prüfungen).

### Bedienbarkeit während Datei- und Hintergrundarbeit

```powershell
dotnet run --project project/MischWerk.Musikredaktion.Tests --configuration Release -- --bedienbarkeit
dotnet run --project project/MischWerk.Musikredaktion.Tests --configuration Release -- --standardabweichungen
dotnet run --project project/MischWerk.Musikredaktion.Tests --configuration Release -- --abnahme
```

Der gezielte Lauf ist auch im vollständigen Prüfweg enthalten. Er verwendet
ausschließlich synthetische MP3s, ein isoliertes Profil und simulierte Dienste.
Echte WPF-Fenster stehen außerhalb des sichtbaren Desktops. Ein Eingabetimer
mit 20 ms Intervall führt während der Arbeit Such- und Navigationsaktionen aus;
eine gemessene Oberflächenpause ab 500 ms lässt die Prüfung fehlschlagen.
Vorübergehende Sperren an Abgleichsmanifest, Laufstand und Bearbeitungsjournal
erzwingen ein tatsächliches Warten bis zur Freigabe nach 1,4 Sekunden. Weitere Fälle prüfen
1.100 eingelesene MP3s, parallele Bereinigung, Bestätigung, Abbruch während
aktiver Recherche sowie Fensterschluss während eines blockierten Abgleichs.
Einstellungen, geschützte Anmeldung und unbeteiligte Testmusik bleiben bytegleich.
Dies ist ein begrenzter Regressionstest auf dem jeweiligen Prüfrechner, keine
Garantie für sämtliche Rechner, Treiber und zukünftigen Fehlerfälle.

### Prüfumfang

| Bereich | Prüfumfang |
| --- | --- |
| Gemeinsamer Musikordner | Upload und Download für alle Rollen, wiederholter Abgleich ohne Rückupload-Schleife, geänderte Fassungen, unverändertes Hinzufügedatum, Neuaufbau unter denselben Titelkennungen. |
| Änderungsgesteuerter Abgleich | Ereignisbündelung, eigene Schreibereignisse, erhaltene Dateizeit, gesperrte unveränderte Nachbardateien, Verbindungsabbruch, begrenzte Fehlerwiederholung und 65 Sekunden Ruhe ohne Katalogabruf oder Dateiscan (`--realtime-idle`). |
| Parallele Übertragung | Genau drei überlappende Uploads und Downloads, kollidierende Empfangsnamen, Wiederaufnahme nach Neustart, Abbruch ohne späte Übernahme, Korrektur während der Serverbestätigung (`--music-transfers`). |
| Abgleich steuern | Pause, Fortsetzen und Abbrechen an Titelgrenzen, gespeicherte offene Vorgänge, gezielte Wiederholung und beschädigte Bedienstände (`--sync-improvements`, `--sync-controls`). |
| Dateierhalt und Dubletten | Versionsbedingungen, private Abweichungen, Umbenennungen ohne Audioübertragung, MPEG-Nutzdatenvergleich ohne Gainbits, geschützte gemeinsame Entfernung (`--music-duplicates`). |
| Rechte | Getrennte Freigaben für Veröffentlichen, Musikdaten und Audio, Empfang ohne Schreibrechte, Inhaberkonto als einzige Löschhoheit; keine Verwaltungs- oder Rechteverwaltungs-APIs in der Musikredaktion (`--musik-ohne-verwaltung`). |
| Ramp | Gemeinsamer Schema-1-Vertrag mit den Testvektoren unter `project/contracts/ramp-v1.examples.json` im Repository-Stamm, Kennungsmuster und Grenzen, ID3-Ablage, Ramp-Transport und Schutz manueller Korrekturen. |
| Frisch hinzugefügt | Nur Cloud-Titel der letzten 72 Stunden, genaue Fristgrenze, Zeitzonen und automatisches Ausblenden. |
| Musikdownload | 320-kbit/s-Kodierung, Tags, freie Genres, atomare Dateinamen, Warteschlange, ausdrücklicher Start, Mehrfachlinks und Wiederherstellung mit simulierten Werkzeugantworten. |
| Aufbereitung und Recherche | Genre, genaues Jahr, Schreibweisen, Fassungsabgleich, Schutz manueller Angaben, Gain, Umbenennung, Wiederholung, Sammelbestätigung und Bibliotheksprüfung; Audiosuche ausschließlich über den zentralen Zugang. |
| Musikschnitt | YAMNet-Analyse, lokale Whisper-Transkription einer synthetischen Ansage, zusammenhängende Randbereiche, Musik- und Rapschutz, Stilleprüfung, MP3-Randschnitte mit erhaltenem Prüf- und Gainstand. |
| Oberfläche | Echte WPF-Fenster außerhalb des sichtbaren Desktops, virtualisierte Listen, Bedienbarkeit während Hintergrundarbeit (Eingabepause unter 500 ms), Tastaturwege, Automation-Namen und Layoutsimulationen (`--abnahme`). |
| Anmeldung und Start | Geschützte Sitzung, Tokenerneuerung, Rolle beim Neustart, Passwort-Zurücksetzen, Tray, Autostart und Mehrfachstart. |
| Paket und Installer | Paketinhalt, Hashes der Modelle und Werkzeuge, LGPL-Quellbeigabe, isolierter Paketstart, Erstinstallation, Update, Deinstallation und Erhalt persönlicher Daten. |

### Firebase-Regeln

`Test-SharedMetadataRules.ps1` prüft die führende Firestore-Regeldatei unter
`project/android-radio/project/firebase/` mit dem festgelegten lokalen
Firestore-Emulator und synthetischen Konten, mit `-Realtime` zusätzlich echte
gRPC-Ereignisse. `Test-FirebaseRules.ps1` prüft simulierte Anfragen gegen den
Regelprüfdienst sowie die Firestore-Regeldienstrolle des Storage-Dienstkontos.
Dabei werden keine echten Benutzer oder Musikdateien angelegt.

`./project/scripts/Test-SharedMetadataRules.ps1 -JavaPath <Java-21-oder-neuer/bin/java.exe>` prüft außerdem die unveränderte vollständige Firestore-Regeldatei mit einem ausschließlich lokalen Emulator und synthetischen Rollenprofilen. Der festgelegte Firestore-Emulator 1.22.0 wird bei Bedarf aus der offiziellen Firebase-Ablage nach `build/musikredaktion/tools` geladen und per SHA-256 geprüft; ein vorhandenes Exemplar lässt sich über `-EmulatorJar` übergeben. Der Prüflauf belegt neue Beiträge, gemeinsamen Prüfstand, den nur betreiberseitig vergebbaren Vorrang, gesperrte fremde Tag-/Dateiänderungen, Größenbegrenzung und den Schutz der Hauptkonto-Zuordnung. Er beendet seinen eigenen Emulator zuverlässig. Die Windows-CI führt denselben Prüflauf mit Java 21 aus.

### Isolierte Installer- und Quellstandprüfung

Der zusätzliche Prüflauf `Test-Installer.ps1` installiert den echten Installer in einen eigenen Ordner und prüft den Start mit mitgelieferter Laufzeit, Update und Deinstallation. Bei einer vorhandenen Produktinstallation bricht er vor Änderungen ab. Die gesonderte Firebase-Regelprüfung erfolgt über `Test-FirebaseRules.ps1` ohne produktive Datenänderung. Umfang und Grenzen: [Grenzen der Prüfungen](#grenzen-der-prüfungen).

```powershell
./project/scripts/Test-DeliveryGuards.ps1
./project/scripts/Test-Installer.ps1 -PreviousInstaller ../../build/musikredaktion/installer-reference/MischWerk-Musikredaktion-Setup-1.0.exe
./project/scripts/Capture-SourceEvidence.ps1
```

Der optionale Referenz-Installer ist der bisher veröffentlichte Installer 1.0. Ohne zusätzlichen Parameter akzeptiert die lokale Prüfung den festgelegten Prüfwert des ursprünglich veröffentlichten Installers. Die CI sichert den veröffentlichten Installer vor dem Build, vergleicht ihn mit dem von GitHub bestätigten Asset-Digest und übergibt diesen über `-PreviousInstallerSHA256`; die Produktversion muss weiterhin 1.0 sein. Damit bleibt der Update-Test auch nach einer Aktualisierung desselben Releases verwendbar. Lokal lässt sich die Referenz mit `gh release download musikredaktion/v1.0 --pattern MischWerk-Musikredaktion-Setup-1.0.exe --dir ../../build/musikredaktion/installer-reference` laden; bei einer neueren Installer-Datei ist der zugehörige bestätigte GitHub-Digest mitzugeben.

Der Installer-Test verwendet einen zufälligen Unterordner von `build/musikredaktion/` und ein synthetisches Datenprofil. Der neue Installer respektiert `/NOICONS`. Weil der ursprünglich veröffentlichte Installer 1.0 diese Option ignoriert, sichert der Test vorhandene Verknüpfungen und stellt sie nach der Prüfung bytegleich wieder her; zusätzlich angelegte Testverknüpfungen bleiben nicht zurück. Er prüft alle installierten Paketdateien per Hash, Erststart, Update vom ursprünglich veröffentlichten Installer, wiederholtes Update, erhaltene DPAPI-Sitzung, Einstellungen und Testmusik sowie die anschließende Deinstallation. Persönliche Konfiguration, Sitzung und Autostarteintrag werden auf unveränderten Inhalt geprüft. Ein vorhandener Produkt-Uninstallereintrag führt vor der ersten Installation zum Abbruch. Der Uninstaller wird aus dem registrierten, auf den Testordner begrenzten Pfad ermittelt; sein Aufräumen muss vor dem nächsten Schritt abgeschlossen sein. Bei Fehlern wird ausschließlich die nachweislich selbst angelegte Testinstallation entfernt.

`--installationspruefung <Prüfordner>` startet die Diagnose aus der tatsächlichen installierten EXE. Sie lädt die gebündelte Client-Verbindung mit einem isolierten lokalen Profil, rendert die Anmeldeansicht außerhalb des Desktops, prüft die lokale Laufzeit und startet die vier Download-Hilfsprogramme. Der Netzwerktransport verweigert jeden Aufruf; echte Zugangsdaten und Musikordner werden nicht geöffnet. `--vorschaupaket` ist nur für ausdrücklich gekennzeichnete CI-Entwicklungsprüfungen zulässig. Die Diagnose ersetzt keine Anmeldung mit einem echten Konto und keinen Zwei-PC-Abgleich.

`Capture-SourceEvidence.ps1` erfasst Ausgangscommit und SHA-256-Werte aller aktuellen Git-Kandidaten einschließlich unveröffentlichter neuer Dateien in `build/musikredaktion/local-source-evidence.json`. Mit `-SnapshotDirectory <neuer Unterordner von build/musikredaktion>` erstellt es eine hashgleiche Quellkopie ohne ignorierte Dateien, Konfiguration, Abhängigkeiten und frühere Build-Ausgaben. Damit lässt sich der lokale Prüfweg aus unveröffentlichten Quellen frisch ausführen. Ohne Commit und Push entsteht kein GitHub-Lauf für diesen Kandidaten; alte grüne Läufe werden ihm nicht zugerechnet. Die Nachweise bleiben intern unter `build/musikredaktion/`.

Der isolierte Installer-Test verwendet innerhalb seines eigenen Prüfverzeichnisses
kurzzeitig eine geprüfte Laufwerkszuordnung. Dadurch überschreiten tief geschachtelte
Runtime-Dateien im langen CI-Checkout nicht die Windows-Pfadgrenze. Der eigentliche
Installationsordner enthält weiterhin Leerzeichen und Umlaute. Erst nach geordneter
Deinstallation wird die unveränderte eigene Zuordnung freigegeben. Bei einem
Installationsfehler erscheinen die letzten Zeilen des synthetischen Installer-Logs.

### Rechte und gemeinsame Dienstabnahme

Die Redaktion liest `accountPermissions/{uid}` und beobachtet dessen echte Änderungen zusätzlich zum Katalogstream. Fehlende Musikflags werden nicht aus Rollen oder anderen Fachrechten ergänzt. Das lokale Manifest hält tatsächlichen Dateihash, bestätigte gemeinsame Basis, konkrete Audioidentität, übernommene Ramp-Revision und private Abweichungen getrennt. Der einzige gemeinsame Publisher/Receiver verwendet `syncSharedMusic` mit vollständiger Firestore-Ausgangsversion; die alten unbenutzten Wunsch-/Freigabe-Schreibwege sind entfernt.

`dotnet run --project project/MischWerk.Musikredaktion.Tests -c Release -- --shared-client` prüft synthetisch die unabhängigen Freigaben, private Änderungen und gezielten Ramp-Transport. `Test-SharedMetadataRules.ps1 -JavaPath <Java21> -Realtime` prüft aktive Regeln und beide echten gRPC-Zielarten im isolierten Firestore-Emulator. Direkte Katalogwrites sind für alle normalen Clients gesperrt; nur der führende geschützte Dienst schreibt gemeinsam.

Für die gemeinsame Dienstabnahme enthält das Prüfprogramm `--shared-emulator --connection <synthetische Verbindung> --output ../../build/musikredaktion/<Prüfziel>`. Sein Testtransport akzeptiert ausschließlich die vorab bereitgestellten lokalen Auth-/Firestore-/Storage-/Functions-Dienste eines Demo-Projekts und kann nicht auf Produktion zurückfallen. Der tatsächliche C#-Abgleich erzeugt den ersten Bestand und eine Empfängerkopie ohne Ramp. Das Studio-Harness bestätigt über datei- und laufgebundene Marker die erste Marke und die spätere Korrektur. `--idle` prüft danach drei vollständige weitere Läufe je Bestand, ohne den ursprünglichen gemeinsamen Beleg zu verändern. `--rights` prüft den Audio-only-Publisher mit kleinen und großen gemeinsamen Taghüllen. Verbindung, synthetische Konten und Belege bleiben unter `build/musikredaktion/`; sie gehören nicht in das Paket.

### Grenzen der Prüfungen

- Die simulierten Musikübertragungen ersetzen keine Abnahme zwischen zwei realen PCs mit echten angemeldeten Konten.
- UI-Automation und Layoutsimulationen ersetzen weder eine hörbare Bildschirmleser-Abnahme noch eine echte gemischte Monitor-DPI-Konfiguration.
- Der Installertest läuft im isolierten Programm- und Datenordner desselben Windows-Kontos; er ist keine Abnahme auf einer frischen virtuellen Maschine. Eine vorhandene Produktinstallation bricht ihn vor jeder Änderung ab.
- Ein Windows-Neustart wird nicht ausgeführt. Die Schnitterkennung liefert Vorschläge; musikalische Fehlalarme lassen sich durch synthetische Tests nicht vollständig ausschließen.
- Ein lokaler Prüflauf belegt keinen GitHub-Lauf; GitHub-Nachweise gehören zum jeweiligen Commit. Eine eigene Projektlizenz ist nicht festgelegt.

## Vorschau

Interaktive Vorschauen und Aufnahmeweg: [VORSCHAU.md](VORSCHAU.md).

## Version und Release

Maßgeblich ist `<Version>` in `project/MischWerk.Musikredaktion/MischWerk.Musikredaktion.csproj`. Den Text des aktuellen Releases enthält [RELEASE_NOTES.md](RELEASE_NOTES.md), alle Änderungen das [Änderungsprotokoll](../../CHANGELOG.md).

Ein alter grüner Workflow belegt keinen lokal geänderten Stand.
Commits, Pushes, Tags und Veröffentlichungen sind eigenständige Schritte und
werden nur auf ausdrücklichen Auftrag ausgeführt. Der Tag lautet
`musikredaktion/v<Produktversion>`, aktuell `musikredaktion/v1.2`.

Der Release-Schritt prüft Tag gegen Installer-Version und veröffentlicht genau
dieses Asset. Bereits vorhandene Releases werden nicht überschrieben. Lokales Kopieren über `Copy-ReleaseToReleases.ps1` ist ein eigener,
ausdrücklich aufzurufender Schritt mit Hashvergleich.

In einem eigenen Fork brauchen Branch- und PR-Prüfungen keine Secrets. Tag-Prüfungen benötigen das dort selbst eingerichtete Secret `MISCHWERK_FIREBASE_CLIENT` mit `ApiKey`, `ProjectId`, `DatabaseId` und `StorageBucket`; gültige Daten für das bestehende Projekt werden extern vom Verantwortlichen bereitgestellt. Ein Tag `musikredaktion/v<Produktversion>` löst im gemeinsamen Monorepo ausschließlich Build und Veröffentlichung dieses Bereichs über `.github/workflows/musikredaktion-ci.yml` aus. Ohne bisherigen Release `musikredaktion/v1.0` wird keine fremde Update-Referenz heruntergeladen: Erstinstallation und Wiederholungsupdate werden geprüft; ein Update vom ursprünglich veröffentlichten Installer bleibt ausdrücklich separat nachzuweisen. API- oder Berechtigungsfehler beim Lesen eigener Releases bleiben Fehler.

## CI

Actions sind an
überprüfte vollständige Commit-SHAs gebunden; Prüfjobs haben Leserechte,
nur der an Versionstags gebundene Release-Job erhält Schreibrechte.
Actions-Artefakte werden ausschließlich für Versionstags mit ausdrücklich einem Tag Aufbewahrung gespeichert. Die gemeinsame Artefaktbereinigung (`project/tools/cleanup-artifacts.cjs` im Repository-Stamm) reagiert auf abgeschlossene Läufe der Workflows mit Artefakt-Uploads und läuft zusätzlich täglich. Sie behält je Produktbereich nur alle Dateien des neuesten vollständig erfolgreichen Laufs innerhalb der Tagesfrist und löscht keine Artefakte anderer Bereiche; laufende Jobs und Release-Übergaben bleiben geschützt. Ihre synthetischen Funktionsfälle prüfen auch parallele Läufe, Wiederholungsversuche, Paginierung und Metadatenfehler. Sie liest ausschließlich Metadaten und Code des Standardbranches, keine fremden Artefaktinhalte. Ein erfolgreicher GitHub-Lauf ist nach beauftragtem Push getrennt nachzuweisen.

Die CI erhält für Versionstags genau die vier öffentlichen Client-Felder über das eingerichtete Repository-Secret `MISCHWERK_FIREBASE_CLIENT`. Es enthält keine Konten, Passwörter oder Sitzungen. Pull Requests und normale Branch-Prüfungen erhalten dieses Secret nicht. Die kurzfristige Quelldatei wird auch bei Fehlern entfernt. Die Release-Stufe erhält ausschließlich den erfolgreich geprüften Installer.

Der Veröffentlichungsjob erhält `contents: write`, die isolierte Metadatenbereinigung `actions: write`. Beide verwenden keine Kontopasswörter. Fertige GitHub-Releases bleiben von der Artefaktbereinigung unberührt. Bei beauftragter persönlicher Auslieferung zusätzlich `Copy-ReleaseToReleases.ps1` für `<Dokumente>\Releases\Windows\MischWerk Musikredaktion` ausführen und den Installer gegen das passende GitHub-Asset abgleichen. Eigene lokale Release-Builds benötigen diesen persönlichen Zielpfad nicht.
