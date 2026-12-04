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
./scripts/Test-Repository.ps1 -Publish -PreviewPackage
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
anpassen, `dotnet restore MischWerk.Musikredaktion.slnx --force-evaluate`
ausführen und alle betroffenen Lockdateien zusammen prüfen. SDK-Änderungen
erfolgen über `global.json`. Die lokale Ansicht der App kann nach dem Build mit
`dotnet run --project MischWerk.Musikredaktion --configuration Release --no-build -- --vorschau`
ohne Cloud-Anmeldung geöffnet werden. Die umfassendere isolierte Funktionsvorschau
und der optionale öffentliche Metadatentest sind in [Vorschau](VORSCHAU.md) und unter [Fachlauf, Metadaten und Testton](#fachlauf-metadaten-und-testton) beschrieben.

## Aufbau

### Verzeichnisse und Zuständigkeiten

| Pfad | Inhalt und Verantwortung | Build oder Verwendung |
| --- | --- | --- |
| `MischWerk.Musikredaktion/` | Eigenständige WPF-App, Ansichten, Firebase-Clients, Scanner, Sitzung und Tray. WinForms wird für das Tray-Symbol eingebunden. | Start- und Publish-Projekt. |
| `Aufbereitung.Core/` | Projektdefinition der gemeinsamen MP3-Aufbereitung; erzeugt `Aufbereitung.dll`. | Referenziert Audio; bindet die Quellen unter `Aufbereitung/` ausdrücklich ein. |
| `Aufbereitung/` | Implementierung und eingebettete Dokumente der Aufbereitung: Tags, Recherche, Wiederholung, Gain-Steuerung und lokale Zustände. | Wird durch `Aufbereitung.Core.csproj` gebaut; kein zweites auszulieferndes Programm. Lokal vorhandene alte WinForms-Ansichten sind ausgeschlossen. |
| `Aufbereitung.Audio/` | MP3-Frameprüfung, ReplayGain-Analyse und verlustfreie Pegelanpassung; LGPL-Komponente. | Separate austauschbare Bibliothek; NLayer decodiert im Prozess. |
| `MusikDownload/` | Eigenständiger Download-Kern mit Warteschlange, Tags und fest versionierten Hilfsprogrammen. | WPF-Ansicht in der Haupt-App; Tonspur ist die unveränderte externe Referenz. |
| `MusikSchnitt/` | Lokale Randanalyse, Spracherkennung, Schnittplanung, Export und Prüflisten. | Eigene Kernbibliothek mit WPF-Ansichten in der Haupt-App; Modelle und FFmpeg werden beim Build geprüft. |
| `MischWerk.Musikredaktion.Tests/` | Ausführbares synthetisches Windows-Prüfprogramm, simulierter HTTP-Dienst und interaktive Vorschau. `TestPaths` ermittelt Bereichswurzel und Repository-Stamm aus dem Ort der Testausgabe; die Schalter stehen als Tabelle in `Program.cs`. | `dotnet run`, nicht `dotnet test`; unabhängig vom Aufrufverzeichnis. |
| `MischWerk.Musikredaktion.Betrieb/` | Betreiberwerkzeug für ausdrücklich beauftragte Diagnosen mit persönlicher Anmeldung. | Nicht im Prüfweg, nicht im Paket. |
| `MischWerk.Musikredaktion.Tests/Fixtures/` | In [Testdaten](TESTDATEN.md) dokumentierte synthetische Testtöne, keine persönlichen Audiodateien. | Wird nur in die Testausgabe kopiert. |
| `firebase/` | Sichere Konfigurationsvorlage und Beschreibung des externen Backend-Vertrags. Die geprüften Regeln stammen aus der führenden Quelle `project/android-radio/firebase/` im Repository-Stamm. | Kein eigener Servercode und kein lokaler Webdienst. |
| `installer/` | WiX-Projekt `MischWerk.Musikredaktion.Installer.wixproj` mit `Package.wxs`: MSI für alle Benutzer unter Programme\Solvex\Musikredaktion. | Veröffentlicht die App selbst und verpackt den Publish-Ordner. |
| `licenses/` | Lizenztexte und Quellbeigaben unter `sources/` ([Herkunft](QUELLBEIGABEN.md)); Lizenzübersicht: [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md). | Werden in `Lizenzen/` der App veröffentlicht. |
| `docs/` | Bedienung, Fach- und Entwicklerdokumentation und aktuelle Screenshots. | Der Bereichsüberblick verlinkt die passenden Einstiege. |
| `scripts/` | Gemeinsamer Prüfweg, Publish-Inhaltsprüfung und ausdrücklich aufzurufende Release-Kopie. | Keine automatische produktive Bereitstellung. |
| `build/musikredaktion/` im Repository-Stamm | `bin/<Projekt>`, `obj/<Projekt>`, isolierte Prüfprofile, Diagnose, temporäre Publish-Ausgaben und die kurzlebige CI-Übergabe `dist/`. | Ignoriert; kein Quellbestand und keine Auslieferungsablage. |
| `<Dokumente>/Releases/Windows/MischWerk Musikredaktion/` | Releases-Ablage: Brieftaube ruft den veröffentlichten GitHub-Release dorthin ab. | Kein Skript dieses Bereichs legt dort ab; lokale Builds bleiben unter `build/musikredaktion/`. |

Die gemeinsame Solution `MischWerk.Musikredaktion.slnx` enthält App,
Kernbibliotheken und Prüfprogramm. `Directory.Build.props` lenkt die
Ausgaben aller Projekte nach `build/musikredaktion/` im Repository-Stamm und
aktiviert die Lockdateien. `NuGet.Config` legt den öffentlichen Paketfeed fest.
README, Git-Einstellungen, `AGENTS.md`, `agent-rules.json` und `.github/workflows/`
liegen im Repository-Stamm; `global.json` bleibt als SDK-Einstieg in der Bereichswurzel.

Das Quellverzeichnis `Aufbereitung/` bleibt bewusst von seiner schlanken
Projektdefinition getrennt: Es enthält den bereits integrierten gemeinsamen
Kern, dessen Einbindung in der Projektdatei sichtbar ist. Zusätzliche leere
Plattformmodule sind nicht erforderlich. Alte lokale Prüfdateien unter
`Aufbereitung.Tests/` gehören nicht zum versionierten Prüfweg.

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

`MischWerk.Musikredaktion.Betrieb/` ist ausdrücklich **kein** Teil des
synthetischen Prüfwegs und nicht Teil des Programmpakets. Seine Modi verwenden
die vorhandene persönliche Anmeldung und die Client-Verbindung des installierten
Programms im produktiven Projekt und laufen nur auf ausdrücklichen Auftrag:

```powershell
dotnet run --project MischWerk.Musikredaktion.Betrieb --configuration Release -- --fingerprint-production
dotnet run --project MischWerk.Musikredaktion.Betrieb --configuration Release -- --live-katalogsignal
dotnet run --project MischWerk.Musikredaktion.Betrieb --configuration Release -- --live-shared-status <Titelkennung>
dotnet run --project MischWerk.Musikredaktion.Betrieb --configuration Release -- --metadata-comparison --manifest <Liste> --output ../../build/musikredaktion/<Ziel>.json --everyday
```

`--fingerprint-production` prüft die zentrale Klangsuche schreibfrei mit einem
synthetischen Testton; `--live-katalogsignal` und `--live-shared-status` lesen
ausschließlich. Ausgaben liegen unter `build/musikredaktion/betrieb/`; Tokens,
Schlüssel und Fingerabdrücke werden nicht ausgegeben.

### Programmsymbol

Das Windows-Symbol verwendet nur das obere Plattenspieler-Emblem des vorhandenen transparenten Logos, ohne Schriftzug. Zur Ressourcenpflege erzeugt `python scripts/prepare-app-icon.py` mit Pillow 12.3.0 die versionierte ICO-Datei in sieben Größen (16–256 Pixel). Reguläre Builds benötigen dafür weder Python-Bildverarbeitung noch eine Neuerzeugung des Symbols. Das Publish liefert dieselbe Datei als `MischWerk-Musikredaktion.ico`; Desktop und Startmenü referenzieren sie ausdrücklich, damit Windows kein früheres EXE-Symbol aus dem Cache verwendet. Paketprüfung und der letzte Installer-Updatefall kontrollieren die Datei beziehungsweise die tatsächlichen Symbolzuordnungen.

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

Den Zugriff der Musikredaktion auf das gemeinsame Backend beschreibt [FIREBASE-ZUGRIFF.md](FIREBASE-ZUGRIFF.md); das Backend selbst beschreibt die [gemeinsame Übersicht](../../android-radio/docs/GEMEINSAMES-FIREBASE.md).

### Daten und Schnittstellen

Kennung des Programms ist `de.solvex.musikredaktion` (Hersteller Solvex, festgelegt in `AppPaths.ProductId`). Sie benennt den lokalen Datenordner `%LOCALAPPDATA%\de.solvex.musikredaktion`, den Einstellungsschlüssel `HKCU\Software\de.solvex.musikredaktion`, den Autostart-Wert unter `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` und die Prozesssperre. `LegacyIdentityMigration` übernimmt beim ersten Start nach erhaltener Prozesssperre die Orte bis Version 1.2: Der Ordner `%LOCALAPPDATA%\MischWerk\Musikredaktion` wird in einem Schritt umbenannt, wenn der neue Ordner fehlt oder leer ist, und ein danach leerer Ordner `%LOCALAPPDATA%\MischWerk` entfällt; ist der bisherige Ordner noch gesperrt, arbeitet dieser Start dort weiter und der nächste versucht es erneut. Werte aus `HKCU\Software\MischWerk\Musikredaktion` werden übernommen und der alte Schlüssel entfernt, der Autostart-Wert „MischWerk Musikredaktion“ wird unter der neuen Kennung fortgeführt. Eine noch laufende ältere Version wird über ihre bisherige Prozesssperre erkannt und nach vorn geholt. Die MSI entfernt eine frühere Inno-Setup-Installation still und führt deren Autostart unter der neuen Kennung fort; ihre Deinstallation entfernt beide Autostart-Werte. `--kennung` im Prüfprogramm prüft die Übernahme mit Temp-Verzeichnissen und einem eigenen Test-Registry-Schlüssel.

| Daten oder Schnittstelle | Führende Quelle und Zugriff | Lokaler Zustand beziehungsweise Fehlerverhalten |
| --- | --- | --- |
| Anmeldung | Firebase Authentication; maßgebliche serverseitige Rechte aus `accountPermissions/{uid}`. | `session.bin`: Refresh-Token mit Windows-DPAPI geschützt, kein Passwort oder dauerhaftes ID-Token. Abmelden entfernt die Datei. |
| Konfiguration | Betreiberwerte für `ApiKey`, `ProjectId`, `DatabaseId`, `StorageBucket`. | `%LOCALAPPDATA%\de.solvex.musikredaktion\firebase-config.json`; nicht versionieren oder in Pakete kopieren. |
| Titelbestand | `musikredaktion_catalog/{documentId}` mit Titel, Interpret, Audiodatei und Hinzufügedatum. Neue Dateien erhalten eine aus dem Inhalt abgeleitete Kennung; Bearbeitungen behalten die Dokumentkennung. | `music-folders.json` speichert den gewählten Musikordner; absolute Dateipfade bleiben lokal. |
| Gemeinsame Musik | `musikredaktion_catalog` und versionierte Storage-Dateien `musikredaktion_downloads/{documentId}/{sha256}`. Alle zugewiesenen Musikrollen verwenden denselben Ablauf. | `shared-music-<Ordnerkennung>.json` hält Pfade und Prüfsummen lokal; Änderungen werden mit Versionsbedingungen geschrieben. |
| Musikordner | `%USERPROFILE%\Music` oder lokale Auswahl in den Einstellungen. | Ausschließlich der gewählte Ordner und seine echten Unterordner; keine automatische Übernahme früherer Desktop-Ablagen. Ein späterer Ordnerwechsel lädt gemeinsame Musik in den neuen Ordner; bisherige lokale Dateien bleiben erhalten. |
| Berechtigungen | `accountPermissions/{uid}`, sechs getrennte Freigaben. | Die Musikredaktion liest ausschließlich das eigene Dokument über `SharedMusicAccess` und beobachtet dessen Änderungen. Rechteverwaltung, Konten und DJ-Zugänge gehören zum eigenständigen Programm MischWerk Verwaltung. |
| Allgemeine Profile | Bestehende Sendetool-Profile und Live-Studio-/Übergaberegeln. | Vom Musikabgleich unberührt; produktiver Regelstand wird vor Änderungen abgeglichen. |

Alle Musikrollen können neue Titel beitragen. Die Hauptbibliothek bestimmt gemeinsame Entfernungen und gibt ihre Dateien und Tags vor. Reine Tagänderungen verwenden eine atomar gespeicherte Tag-Hülle und einen gemeinsamen Prüfstand; unveränderte Audiodaten werden nicht erneut übertragen. Andere tatsächliche Audiospuren bleiben als getrennte Fassungen erhalten. Details und der Dateiformatvertrag stehen unter [Gemeinsame Musik](GEMEINSAME-MUSIK.md) und [Firebase-Berechtigungen](ROLLENZUWEISUNG.md).

### Musikdownload

Die Download-Logik liegt eigenständig unter `MusikDownload/`, die native WPF-Ansicht unter `Views/MusikDownloadView`. Der Build-Helfer `scripts/fetch_download_tools.py` bezieht die fest versionierten Werkzeuge aus `tools-manifest.json` und prüft alle Binärdateien. Download-Zustand und Warteschlange bleiben lokal pro Konto; es gibt keine Verbindung zum originalen Tonspur-Verzeichnis. Siehe [Musikdownload](MUSIKDOWNLOAD.md) für Bedienung, feste Ausgabevorgaben und isolierte Prüfaufrufe.

### Discogs-Auszug

Die Genrebelege liegen komprimiert unter `Aufbereitung/discogs-genres.pack`; `Prepare-GenreIndex.ps1` entpackt sie beim Publish ohne Netzzugriff und prüft beide SHA-256-Werte aus `discogs-manifest.json`. Einen neuen Monatsstand erzeugt `Prepare-GenreIndex.ps1 -Rebuild` nach Anpassung des Manifests lokal; Discogs sperrt automatische Abrufe von CI-Rechnern.

## Bauen

### Paket und Installer

`Test-Repository.ps1 -Publish` erzeugt einen jeweils neuen Ordner unter
`build/musikredaktion/validation-publish-<ID>`. Der erfolgreiche Pfad steht in
`build/musikredaktion/validated-publish-path.txt`. Der Publish enthält die x64-Laufzeit,
Ressourcen, Bibliotheken, Lizenztexte, Quellbeigaben, eine Konfigurationsvorlage und die gefilterte Client-Verbindung für die Anmeldung. Tests, persönliche Dateien, Dienstkonten, Passwörter und Sitzungen gehören nicht hinein. `Test-Publish.ps1` prüft die erwarteten Dateien und den Abgleich
der internen Audio-Quellbeigabe mit den tatsächlich gebauten Quellen.

Die Audio-Quellbeigabe nach einer Änderung ihrer Quellen erneuern:

```powershell
Compress-Archive -LiteralPath Aufbereitung.Audio/Mp3Frames.cs,Aufbereitung.Audio/ReplayGain.cs,Aufbereitung.Audio/ReplayGain.Filters.cs,Aufbereitung.Audio/Aufbereitung.Audio.csproj -DestinationPath licenses/sources/Audio-Quellcode.zip -Force
```

Den Installer baut allein das WiX-Projekt (Baustein `windows-release`, `WixToolset.Sdk` 6.0.2 aus NuGet, keine lokal installierten Werkzeuge):

```powershell
dotnet build installer/MischWerk.Musikredaktion.Installer.wixproj -c Release -p:Version=1.3 -o ../../build/musikredaktion/msi
```

Das Ziel `PublishApplication` baut das Prüfprogramm, stellt mit `Prepare-GenreIndex.ps1` den Discogs-Auszug bereit und veröffentlicht die App self-contained für `win-x64` nach `build/musikredaktion/msi-paket`. Dabei holen und prüfen die Projektziele Download-Werkzeuge, Schnittmodelle und die Ramp-Runtime; eine zuvor mit `Prepare-FirebaseClient.ps1` vorbereitete Client-Verbindung geht als `Einrichtung/firebase-client.json` mit ein, sonst entsteht ein Vorschaupaket. Die MSI `MischWerk-Musikredaktion-<Version>.msi` enthält diesen Ordner ohne Symboldateien (`*.pdb`) sowie die leere Lesesperre `Ramp.lock` der Ramp-Analyse, die gewöhnliche Benutzer unter Programme nicht selbst anlegen dürfen. Sie ist unsigniert, installiert für alle Benutzer (`perMachine`, Hersteller Solvex) nach `%ProgramFiles%\Solvex\Musikredaktion` und legt eine Startmenüverknüpfung an. Ein Update ersetzt als MajorUpgrade die vorige Installation samt ihrer gebündelten Client-Verbindung; persönliche Daten bleiben unberührt.

Der vollständige lokale Build legt die MSI zuerst unter `build/musikredaktion/installer-stage-<ID>` ab und kopiert sie erst nach erfolgreicher Paket- und Schutzprüfung nach `build/musikredaktion/installer/` (Vorschaupaket: `build/musikredaktion/preview-installer/`); `-OutputDirectory` wählt einen anderen Ordner unterhalb von `build/musikredaktion/`. Releases-Ablage: Brieftaube ruft den veröffentlichten GitHub-Release nach `<Dokumente>\Releases\Windows\MischWerk Musikredaktion\` ab; lokale Builds bleiben unter `build/musikredaktion/`.

Übergang vom früheren Inno-Setup (AppId `{9E87C1D6-EEB0-4CC5-BB93-56AC18A4B293}`): Die veröffentlichten Fassungen bis 1.2 installierten benutzerbezogen unter `%LOCALAPPDATA%\Programs\MischWerk Musikredaktion` (Eintrag `<AppId>_is1` in HKCU). Die MSI sucht diesen Eintrag in HKCU sowie in HKLM (64 und 32 Bit) und ruft das jeweilige Deinstallationsprogramm still auf (`RemoveOldUserSetup` im Kontext des installierenden Kontos, `RemoveOldSetup` mit Systemrechten); gewartet wird, bis der Eintrag verschwunden ist. War ein Autostart eingerichtet, zeigt er danach als `de.solvex.musikredaktion` auf die neue Installation. Daten unter `%LOCALAPPDATA%\MischWerk\Musikredaktion` übernimmt das Programm beim ersten Start (`LegacyIdentityMigration`).

### Vollständiger lokaler Release

Aus der Bereichswurzel `project/musikredaktion` führt `./scripts/Build-Release.ps1 -FirebaseConfigPath <externe Clientdatei>` den Restore-, Release-, Regressions- und NuGet-Prüfweg, den MSI-Bau über das WiX-Projekt sowie Paket- und Schutzprüfung des darin verpackten Programmordners aus. Die fertige MSI liegt unter `build/musikredaktion/installer/MischWerk-Musikredaktion-1.3.msi` im Repository-Stamm; Releases werden nur auf GitHub gebaut und veröffentlicht. Das Produkt besitzt derzeit keinen Authenticode-Signierschritt und benötigt keinen privaten Signierschlüssel. Echte Anmeldung und Synchronisierung setzen weiterhin ein freigeschaltetes Konto im vertraglich festgelegten Firebase-Projekt voraus. Die vier öffentlichen Clientfelder sind keine Kontoberechtigung; ihre lokale Bereitstellung ersetzt das nicht mitgeklonte CI-Secret.

`-PreviewPackage` baut über denselben Weg ausdrücklich ohne Clientdatei. Die Vorschau dient lokalen Prüfungen und ist keine Nutzerauslieferung. Eine persönliche Installation wird nicht automatisch gestartet; lokal wird nichts installiert. Installation, Update und Deinstallation prüft die CI auf einem isolierten GitHub-Runner ([Installer-Abnahme](#installer-abnahme-und-quellstandprüfung)).

### Client-Verbindung für den Installer

`Build-Release.ps1` und `Test-Repository.ps1 -Publish` rufen `Prepare-FirebaseClient.ps1` auf. Ohne Vorschauoption wird standardmäßig die vorhandene lokale Firebase-Verbindung verwendet; alternativ lässt sie sich über `-FirebaseConfigPath` übergeben. Bei `-PreviewPackage` wird ohne ausdrücklich angegebene Quelldatei keine persönliche Verbindung eingelesen. Ein frischer Klon kann deshalb alle nicht privilegierten Prüfungen ohne Maintainer-Dateien ausführen. Der Helfer schreibt ausschließlich die vier öffentlichen Client-Felder für das bestehende Projekt nach `build/musikredaktion/firebase-client.json`. Diese ignorierte Datei wird als `Einrichtung/firebase-client.json` mitinstalliert und dient der App als Rückfall, wenn noch keine lokale Verbindung eingerichtet ist. Sie enthält keine Konten, Passwörter, Sitzungstoken oder Dienstkontoschlüssel. Die Paketprüfung kontrolliert die Feldliste und das Zielprojekt. Konfigurationen und Schlüsselwerte bleiben außerhalb des Git-Verlaufs.

Ohne Verbindung bricht ein normaler Publish ab. Nur `-PreviewPackage` erlaubt ein Vorschaupaket. Die Paketprüfung verlangt standardmäßig ebenfalls die Verbindung einschließlich Storage-Bucket. Fehlgeschlagene Vorbereitungen entfernen eine veraltete Build-Verbindung. Ein Update ersetzt als MajorUpgrade die vorige Installation einschließlich ihrer gebündelten Datei `Einrichtung\firebase-client.json`. Ein Vorschau-Update übernimmt dadurch keine alte Produktionsverbindung; ein regulärer Installer liefert seine neue Clientdatei mit. Persönliche Verbindungen und Sitzungen unter `%LOCALAPPDATA%\de.solvex.musikredaktion` bleiben erhalten. `Test-DeliveryGuards.ps1` prüft Fehlerfälle und die strenge Feldfilterung am tatsächlichen Paket.

Firebase erläutert die Trennung zwischen öffentlichen Client-API-Schlüsseln und serverseitiger Autorisierung in der [offiziellen Dokumentation](https://firebase.google.com/docs/projects/api-keys). Die Projektregel bleibt strenger: Konfigurationswerte werden ausschließlich für das ignorierte Build-Paket vorbereitet und nicht versioniert.

## Prüfen

### Prüfwege

Alle Befehle laufen in der Bereichswurzel `project/musikredaktion`; Ausgaben
liegen unter `build/musikredaktion/` im Repository-Stamm.

```powershell
./scripts/Test-Repository.ps1                        # Restore, Build, synthetischer Fachlauf, Oberflächenabnahme, NuGet-Prüfung
./scripts/Test-Repository.ps1 -Publish -PreviewPackage # zusätzlich selbstständiger Publish mit Paket- und Startprüfung
./scripts/Build-Release.ps1 -PreviewPackage           # vollständiger MSI-Bau ohne Produktionsverbindung
./scripts/Test-SharedMetadataRules.ps1 -JavaPath <Java-21-oder-neuer/bin/java.exe>
./scripts/Test-FirebaseRules.ps1                      # Regelprüfdienst mit angemeldetem Google-Cloud-Zugang
./scripts/Test-DeliveryGuards.ps1
pwsh ../tools/windows-release/Test-WindowsInstaller.ps1 -Bereich musikredaktion # baut lokal nur die MSI 0.0.1 und die aktuelle Version
```

Der Fachlauf verwendet ausschließlich synthetische Audiodateien, isolierte
Profile unter `build/musikredaktion/musikredaktion-regression/<Laufkennung>` und
simulierte Serverantworten ohne Netzwerk-Fallback. Persönliche Musik, echte
Konto-E-Mails und produktive Musikdokumente werden nicht verarbeitet. Die
Herkunft der synthetischen Testeingaben steht unter
[Testdaten](TESTDATEN.md). Diagnosen
mit persönlicher Anmeldung gehören ausschließlich zum getrennten
[Betreiberwerkzeug](#betreiberwerkzeug).

`python scripts/Check-Repository.py` prüft Regeln, eindeutige Einstiege, Projektreferenzen, lokale Dokumentationslinks, Action-SHAs und Artefaktfristen ohne Zugriff auf die zentrale Standarddatei. Die gemeinsame Artefaktbereinigung prüft der Stamm-Workflow `repository-structure.yml`.

Die ergänzende Oberflächenabnahme `--abnahme` läuft als eigener Prozess auf
einem nicht eingeblendeten Windows-Desktop. Sie prüft WPF-Fokus, Tastatur-
nachrichten, Automation-Namen, vorhandene Monitore und Layoutgrößen ohne
Änderung des Nutzerdesktops. Fehlende physische Konfigurationen werden im
lokalen JSON-Bericht als nicht ausgeführt ausgewiesen. `Test-Repository.ps1`
führt diesen Prüfweg zusätzlich zum bisherigen Fachprüfprogramm aus.

### Einzelaufrufe und gezielte Prüfungen

```powershell
# Gemeinsamer Weg für lokale Entwicklung und CI
./scripts/Test-Repository.ps1

# Zusätzlich selbstständigen Publish erzeugen und Paketinhalt prüfen
./scripts/Test-Repository.ps1 -Publish

# Nur für Entwicklung ohne Verbindung: ausdrücklich ein Vorschaupaket
./scripts/Test-Repository.ps1 -Publish -PreviewPackage
```

Die zugrunde liegenden Aufrufe sind:

```powershell
dotnet restore MischWerk.Musikredaktion.slnx --locked-mode
dotnet build MischWerk.Musikredaktion.slnx --configuration Release --no-restore
dotnet run --project MischWerk.Musikredaktion.Tests --configuration Release --no-build --no-restore
dotnet list MischWerk.Musikredaktion.slnx package --vulnerable --include-transitive --no-restore --format json
```

Gezielte Prüfungen für die lokalen Korrekturen der Arbeitsliste und der Downloads:

```powershell
dotnet run --project MischWerk.Musikredaktion.Tests --configuration Release -- --aufbereitung
dotnet run --project MischWerk.Musikredaktion.Tests --configuration Release -- --download
dotnet run --project MischWerk.Musikredaktion.Tests --configuration Release -- --schnitt
dotnet run --project MischWerk.Musikredaktion.Tests --configuration Release -- --metadaten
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
dotnet run --project MischWerk.Musikredaktion.Tests/MischWerk.Musikredaktion.Tests.csproj --configuration Release
```

Die Tests erzeugen eigene Audiodaten, simulieren die Serverantworten und
verwenden ein eigenes Profil unter `build/musikredaktion/musikredaktion-regression` im Repository-Stamm.
Sie benötigen keine Firebase-Zugangsdaten und ändern keine persönlichen
Musikdateien. Der tatsächliche Abgleich mit dem freigegebenen Live-Bestand
muss mit einem angemeldeten Konto separat geprüft werden.

Der gesonderte Live-Metadatentest verwendet ausschließlich öffentliche
Beispielangaben, keine persönlichen Musikdateien:

```powershell
dotnet run --project MischWerk.Musikredaktion.Tests/MischWerk.Musikredaktion.Tests.csproj --configuration Release -- --live-metadaten
```

Gezielte simulierte Prüfungen für Namen, Genre und Jahr laufen mit
`--metadaten`.

Die Testton-Prüfungen für Gain und unveränderte MP3-Nutzdaten verwenden eine
isolierte Kopie des versionierten synthetischen Testtons unter
`MischWerk.Musikredaktion.Tests/Fixtures/testton.mp3`. Eine fehlende
Fixture lässt den Lauf fehlschlagen. Persönliche lokale Prüfdateien werden
nicht benötigt. Umfang und Grenzen stehen unter [Prüfumfang](#prüfumfang) und [Grenzen der Prüfungen](#grenzen-der-prüfungen).

### Bedienbarkeit während Datei- und Hintergrundarbeit

```powershell
dotnet run --project MischWerk.Musikredaktion.Tests --configuration Release -- --bedienbarkeit
dotnet run --project MischWerk.Musikredaktion.Tests --configuration Release -- --standardabweichungen
dotnet run --project MischWerk.Musikredaktion.Tests --configuration Release -- --abnahme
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
| Paket und Installer | Paketinhalt des verpackten Programmordners, Hashes der Modelle und Werkzeuge, LGPL-Quellbeigabe, isolierter Paketstart; auf dem GitHub-Runner MSI-Installation, Update, Deinstallation und Übergang vom früheren Inno-Setup samt Autostart. |

### Firebase-Regeln

`Test-SharedMetadataRules.ps1` prüft die führende Firestore-Regeldatei unter
`project/android-radio/firebase/` mit dem festgelegten lokalen
Firestore-Emulator und synthetischen Konten, mit `-Realtime` zusätzlich echte
gRPC-Ereignisse. `Test-FirebaseRules.ps1` prüft simulierte Anfragen gegen den
Regelprüfdienst sowie die Firestore-Regeldienstrolle des Storage-Dienstkontos.
Dabei werden keine echten Benutzer oder Musikdateien angelegt.

`./scripts/Test-SharedMetadataRules.ps1 -JavaPath <Java-21-oder-neuer/bin/java.exe>` prüft außerdem die unveränderte vollständige Firestore-Regeldatei mit einem ausschließlich lokalen Emulator und synthetischen Rollenprofilen. Der festgelegte Firestore-Emulator 1.22.0 wird bei Bedarf aus der offiziellen Firebase-Ablage nach `build/musikredaktion/tools` geladen und per SHA-256 geprüft; ein vorhandenes Exemplar lässt sich über `-EmulatorJar` übergeben. Der Prüflauf belegt neue Beiträge, gemeinsamen Prüfstand, den nur betreiberseitig vergebbaren Vorrang, gesperrte fremde Tag-/Dateiänderungen, Größenbegrenzung und den Schutz der Hauptkonto-Zuordnung. Er beendet seinen eigenen Emulator zuverlässig. Die Windows-CI führt denselben Prüflauf mit Java 21 aus.

### Installer-Abnahme und Quellstandprüfung

Die Installer-Abnahme übernimmt der Baustein `project/tools/windows-release/Test-WindowsInstaller.ps1 -Bereich musikredaktion`: Er baut die MSI für Version 0.0.1 und für die aktuelle Version aus `Directory.Build.props`, installiert nur auf einem isolierten GitHub-Runner die ältere, aktualisiert auf die aktuelle (genau ein Eintrag „MischWerk Musikredaktion“) und deinstalliert vollständig. Lokal baut er nur. `Test-SetupTransition.ps1 -PreviousInstaller <Inno-Starter 1.2> -Msi <MSI>` prüft danach ebenfalls nur auf dem Runner den Übergang: Der veröffentlichte Inno-Starter 1.2 wird benutzerbezogen mit Autostart installiert, die MSI entfernt ihn still, übernimmt den Autostart unter `de.solvex.musikredaktion` und hinterlässt nach ihrer Deinstallation weder Programm noch Eintrag noch Autostart. Die CI lädt den Starter vom Release `musikredaktion/v1.2` und prüft ihn gegen den GitHub-Digest. Die gesonderte Firebase-Regelprüfung erfolgt über `Test-FirebaseRules.ps1` ohne produktive Datenänderung. Umfang und Grenzen: [Grenzen der Prüfungen](#grenzen-der-prüfungen).

```powershell
./scripts/Test-DeliveryGuards.ps1
./scripts/Capture-SourceEvidence.ps1
```

`--installationspruefung <Prüfordner>` startet die Diagnose aus der tatsächlichen EXE des verpackten Programmordners (`Test-Publish.ps1`). Sie lädt die gebündelte Client-Verbindung mit einem isolierten lokalen Profil, rendert die Anmeldeansicht außerhalb des Desktops, prüft die lokale Laufzeit und startet die vier Download-Hilfsprogramme. Der Netzwerktransport verweigert jeden Aufruf; echte Zugangsdaten und Musikordner werden nicht geöffnet. `--vorschaupaket` ist nur für ausdrücklich gekennzeichnete CI-Entwicklungsprüfungen zulässig. Die Diagnose ersetzt keine Anmeldung mit einem echten Konto und keinen Zwei-PC-Abgleich.

`Capture-SourceEvidence.ps1` erfasst Ausgangscommit und SHA-256-Werte aller aktuellen Git-Kandidaten einschließlich unveröffentlichter neuer Dateien in `build/musikredaktion/local-source-evidence.json`. Mit `-SnapshotDirectory <neuer Unterordner von build/musikredaktion>` erstellt es eine hashgleiche Quellkopie ohne ignorierte Dateien, Konfiguration, Abhängigkeiten und frühere Build-Ausgaben. Damit lässt sich der lokale Prüfweg aus unveröffentlichten Quellen frisch ausführen. Ohne Commit und Push entsteht kein GitHub-Lauf für diesen Kandidaten; alte grüne Läufe werden ihm nicht zugerechnet. Die Nachweise bleiben intern unter `build/musikredaktion/`.

### Rechte und gemeinsame Dienstabnahme

Die Redaktion liest `accountPermissions/{uid}` und beobachtet dessen echte Änderungen zusätzlich zum Katalogstream. Fehlende Musikflags werden nicht aus Rollen oder anderen Fachrechten ergänzt. Das lokale Manifest hält tatsächlichen Dateihash, bestätigte gemeinsame Basis, konkrete Audioidentität, übernommene Ramp-Revision und private Abweichungen getrennt. Der einzige gemeinsame Publisher/Receiver verwendet `syncSharedMusic` mit vollständiger Firestore-Ausgangsversion; die alten unbenutzten Wunsch-/Freigabe-Schreibwege sind entfernt.

`dotnet run --project MischWerk.Musikredaktion.Tests -c Release -- --shared-client` prüft synthetisch die unabhängigen Freigaben, private Änderungen und gezielten Ramp-Transport. `Test-SharedMetadataRules.ps1 -JavaPath <Java21> -Realtime` prüft aktive Regeln und beide echten gRPC-Zielarten im isolierten Firestore-Emulator. Direkte Katalogwrites sind für alle normalen Clients gesperrt; nur der führende geschützte Dienst schreibt gemeinsam.

Für die gemeinsame Dienstabnahme enthält das Prüfprogramm `--shared-emulator --connection <synthetische Verbindung> --output ../../build/musikredaktion/<Prüfziel>`. Sein Testtransport akzeptiert ausschließlich die vorab bereitgestellten lokalen Auth-/Firestore-/Storage-/Functions-Dienste eines Demo-Projekts und kann nicht auf Produktion zurückfallen. Der tatsächliche C#-Abgleich erzeugt den ersten Bestand und eine Empfängerkopie ohne Ramp. Das Studio-Harness bestätigt über datei- und laufgebundene Marker die erste Marke und die spätere Korrektur. `--idle` prüft danach drei vollständige weitere Läufe je Bestand, ohne den ursprünglichen gemeinsamen Beleg zu verändern. `--rights` prüft den Audio-only-Publisher mit kleinen und großen gemeinsamen Taghüllen. Verbindung, synthetische Konten und Belege bleiben unter `build/musikredaktion/`; sie gehören nicht in das Paket.

### Grenzen der Prüfungen

- Die simulierten Musikübertragungen ersetzen keine Abnahme zwischen zwei realen PCs mit echten angemeldeten Konten.
- UI-Automation und Layoutsimulationen ersetzen weder eine hörbare Bildschirmleser-Abnahme noch eine echte gemischte Monitor-DPI-Konfiguration.
- Die Installer-Abnahme installiert nur auf einem frischen GitHub-Runner; ein Start der installierten EXE mit echter Anmeldung gehört nicht dazu. Lokal wird nur gebaut.
- Ein Windows-Neustart wird nicht ausgeführt. Die Schnitterkennung liefert Vorschläge; musikalische Fehlalarme lassen sich durch synthetische Tests nicht vollständig ausschließen.
- Ein lokaler Prüflauf belegt keinen GitHub-Lauf; GitHub-Nachweise gehören zum jeweiligen Commit. Eine eigene Projektlizenz ist nicht festgelegt.

## Vorschau

Interaktive Vorschauen und Aufnahmeweg: [VORSCHAU.md](VORSCHAU.md).

## Version und Release

Maßgeblich ist `<Version>` in `Directory.Build.props` der Bereichswurzel; dort stehen auch `<Product>` und `<ReleaseAsset>` (`MischWerk-Musikredaktion-$(Version).msi`). Den Text des aktuellen Releases enthält [RELEASE_NOTES.md](RELEASE_NOTES.md), alle Änderungen das [Änderungsprotokoll](../CHANGELOG.md).

Ein alter grüner Workflow belegt keinen lokal geänderten Stand.
Commits, Pushes, Tags und Veröffentlichungen sind eigenständige Schritte und
werden nur auf ausdrücklichen Auftrag ausgeführt. Der Tag lautet
`musikredaktion/v<Produktversion>`, aktuell `musikredaktion/v1.2`.

Der Release-Schritt prüft den Tag gegen die Version aus `Directory.Build.props` und veröffentlicht genau
die geprüfte MSI. Bereits vorhandene Releases werden nicht überschrieben. Releases-Ablage: Brieftaube ruft den veröffentlichten GitHub-Release nach `<Dokumente>\Releases\Windows\MischWerk Musikredaktion\` ab; lokale Builds bleiben unter `build/musikredaktion/`.

In einem eigenen Fork brauchen Branch- und PR-Prüfungen keine Secrets. Tag-Prüfungen benötigen das dort selbst eingerichtete Secret `MISCHWERK_FIREBASE_CLIENT` mit `ApiKey`, `ProjectId`, `DatabaseId` und `StorageBucket`; gültige Daten für das bestehende Projekt werden extern vom Verantwortlichen bereitgestellt. Veröffentlicht wird, indem `.github/workflows/musikredaktion-ci.yml` manuell auf dem Tag `musikredaktion/v<Produktversion>` gestartet (Use workflow from: Tag) und `publish` gewählt wird; ein Tag-Push allein veröffentlicht nichts. Die Übergangsprüfung braucht den Release `musikredaktion/v1.2` mit seinem Inno-Starter; API- oder Berechtigungsfehler beim Lesen eigener Releases bleiben Fehler.

## CI

`.github/workflows/musikredaktion-ci.yml` führt für Branches und Pull Requests den gemeinsamen Prüfweg, den MSI-Bau mit Installer-Abnahme (`Test-WindowsInstaller.ps1`), die Paketprüfung des verpackten Programmordners und die Übergangsprüfung aus; manuell auf einem Tag `musikredaktion/v<Produktversion>` mit demselben Tag als Eingabe `tag` gestartet und mit `publish` veröffentlicht er zusätzlich genau die geprüfte MSI, sofern alle Prüfungen grün sind.

Actions sind an
überprüfte vollständige Commit-SHAs gebunden; Prüfjobs haben Leserechte,
nur der an Versionstags gebundene Release-Job erhält Schreibrechte.
Actions-Artefakte werden ausschließlich für Versionstags mit ausdrücklich einem Tag Aufbewahrung gespeichert. Die gemeinsame Artefaktbereinigung (`project/tools/cleanup-artifacts.cjs` im Repository-Stamm) reagiert auf abgeschlossene Läufe der Workflows mit Artefakt-Uploads und läuft zusätzlich täglich. Sie behält je Produktbereich nur alle Dateien des neuesten vollständig erfolgreichen Laufs innerhalb der Tagesfrist und löscht keine Artefakte anderer Bereiche; laufende Jobs und Release-Übergaben bleiben geschützt. Ihre synthetischen Funktionsfälle prüfen auch parallele Läufe, Wiederholungsversuche, Paginierung und Metadatenfehler. Sie liest ausschließlich Metadaten und Code des Standardbranches, keine fremden Artefaktinhalte. Ein erfolgreicher GitHub-Lauf ist nach beauftragtem Push getrennt nachzuweisen.

Die CI erhält für Versionstags genau die vier öffentlichen Client-Felder über das eingerichtete Repository-Secret `MISCHWERK_FIREBASE_CLIENT`. Es enthält keine Konten, Passwörter oder Sitzungen. Pull Requests und normale Branch-Prüfungen erhalten dieses Secret nicht. Die kurzfristige Quelldatei wird auch bei Fehlern entfernt. Die Release-Stufe erhält ausschließlich die erfolgreich geprüfte MSI.

Der Veröffentlichungsjob erhält `contents: write`, die isolierte Metadatenbereinigung `actions: write`. Beide verwenden keine Kontopasswörter. Fertige GitHub-Releases bleiben von der Artefaktbereinigung unberührt. Releases-Ablage: Brieftaube ruft den veröffentlichten GitHub-Release nach `<Dokumente>\Releases\Windows\MischWerk Musikredaktion\` ab; lokale Builds bleiben unter `build/musikredaktion/`.
