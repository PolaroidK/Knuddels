# Entwicklung des Live Studios

MischWerk Live Studio ist eine Windows-x64-Anwendung aus Electron-Oberfläche und selbstständigem .NET-Audioprozess. Arbeitsverzeichnis für alle Befehle dieser Anleitung ist die Bereichswurzel `project/live-studio` im gemeinsamen Repository; Befehle mit `project/…` beginnen dort. Quellen und Eingaben liegen unter `project/live-studio/`, vorübergehende Ausgaben im Repository-Stamm unter `build/live-studio/` (von der Bereichswurzel aus `../../build/live-studio/`). Die einzige fertige Nutzerausgabe ist der unsignierte MSI-Installer; Releases werden ausschließlich auf GitHub gebaut und veröffentlicht. Releases-Ablage: Brieftaube ruft den veröffentlichten GitHub-Release nach `<Dokumente>\Releases\Windows\MischWerk Live Studio\` ab; lokale Builds bleiben unter `build/live-studio/`. Es gibt keine zweite dauerhafte `dist/`-Kopie.

## Voraussetzungen

Windows x64 ab Build 19041, Git, PowerShell 7, Node.js 24 mit npm, .NET SDK 10 und JDK 21. Für die Firestore-Regelprüfung wird `JAVA_HOME` verwendet; ist es nicht gesetzt, sucht `tools/Test-FirestoreRules.ps1` ein JDK unter `build/live-studio/test-tools/` im Repository-Stamm. `java -version` muss Java 21 oder neuer melden. Downloads der deklarierten Entwicklungs- und Testwerkzeuge benötigen Internet. Die installierte Anwendung benötigt diese Werkzeuge nicht.

## Einrichtung

```powershell
git clone https://github.com/PolaroidK/Knuddels.git
cd Knuddels/project/live-studio
npm ci
npm test
npm run preview
```

Die Vorschau (`tools/studio-preview.cjs`) verwendet ein isoliertes Profil, synthetische Titel und simuliertes Audio. Nur das Liveinfo-Fenster verwendet öffentliche Wetter- und Nachrichtenquellen. Sie ersetzt weder die echte Audioprüfung noch eine Firebase-Anmeldung. Für die wirkliche Anwendung werden zusätzlich die Laufzeiten und die öffentliche Firebase-Clientkonfiguration vorbereitet:

```powershell
./tools/New-FirebaseConfig.ps1
npm run ffmpeg:prepare
npm run audio:publish
npm start
```

Das Werkzeug liest die eigene öffentliche Firebase-Clientkonfiguration aus der ignorierten Datei `.local/live-studio/firebase-config.json` im Repository-Stamm (Vorlage: `firebase-config.json.example` in der Bereichswurzel) oder aus `-ConfigPath "<Datei>"`. Die Konfiguration enthält ausschließlich `apiKey` und `projectId` und wird nach `build/live-studio/config/firebase-config.json` geschrieben. Das feste Projekt heißt **radio-mischwerk**; seine öffentlichen Clienteinstellungen sind beim Projektverantwortlichen erhältlich. Die Anmeldung verlangt weiterhin ein freigegebenes Konto. Ein Fork erhält durch das Klonen keine Kontorechte. `MISCHWERK_FIREBASE_CONFIG_JSON` ist der alternative Konfigurationsweg. DJ-Passwörter, Sitzungstoken und private Signierschlüssel gehören nicht zu den Build-Eingaben.

## Aufbau

### Fachliche Komponenten und Verträge

| Verantwortung | Quellen und Schnittstelle |
| --- | --- |
| Programmstart | `src/main.js` verbindet instanzbezogene Hauptprozessdienste; `src/renderer.js` verbindet Oberflächenkomponenten und reicht jeder Komponente nur ihre benannten Nachbarn weiter. Beide enthalten die Komposition und keine fachlichen Sammelimplementierungen. Komponenten tauschen keine DOM-Elemente oder schreibbaren Interna aus, sondern rufen Befehle und Abfragen auf; Meldungen der Audiokomponente verteilt `audio-events.js` als Ereignisbus an die abonnierenden Komponenten. `studio-session.js` koordiniert Profilwechsel und Abmelden. |
| Lokale Profile und Cloud | `main-profiles.js`, `main-cloud.js`, `main-settings.js`; `main-cloud.js` beschränkt sich auf IPC und Ablaufsteuerung. `cloud-profile-data.js` führt Cloud- und lokale Profile als reine Funktion zusammen; `dj-handover-transition.js` führt die Übergabeschritte des Hauptprozesses. `firebase-profile-client.js` besitzt die Sitzung und verbindet getrennte Transport-, Profil-, Übergabe- und Wunschclients. |
| Bibliothek | `main-catalog.js`, `library-worker.js`, Cache und IPC; `ui-library.js`, `ui-playlists.js`, `ui-preview.js` und `ui-jingles.js` besitzen ihre jeweiligen Bedienabläufe. |
| Musikwarteschlange | `wish-queue.js` besitzt Einträge und bestätigte Wunschzuordnungen; `ui-queue.js` besitzt Darstellung und Speicherkoordination. `renderQueue` ist lesend; `queueChanged` benennt Speichern und Vorladen ausdrücklich. |
| Wünsche | `firebase-studio-client.js` prüft Vertrag 2 und lädt revisionsgebundene Queue-Seiten; `studio-wish-ipc.js` begrenzt den Zugriff auf die eigene aktive Sendung und erlaubt die Klärung eigener offener Belege. `live-studio-wishes.js` gleicht Aufnahmen ab; `wish-schedule.js` projiziert Plätze und Decks. `wish-automation.js` leitet Vorbereitung aus angenommenen Queueeinträgen und Gespielt aus aktiver Deckwiedergabe ab. `studio-wish-actions.js` klärt die dafür verwendeten dauerhaften Firebase-Belege; `ui-wishes.js` besitzt die Bedienung. |
| Öffentliche Sendung | `broadcast-control.js` besitzt Reservierung, private Sitzung und wiederholbare Mutationen; `broadcast-progress.js` misst PCM und abgeschlossene Socket-Schreibvorgänge. `broadcast-flow-controller.js` führt im Renderer den DOM-freien Sendeablauf (Phasen, Intro, Outro, Leeren der Puffer, Übergabeschritte, Metadatenwiederholung); `broadcast-ui.js` ist Darstellung und Bedienung, `broadcast-public-ui.js` zeigt bestätigtes Thema, Wunschbox und Frist. Audio bleibt von späteren Cloudfehlern unabhängig. |
| Wiedergabe und Sendung | `ui-playback.js` besitzt ausschließlich die Decks; `ui-show-control.js` baut Sendeablauf-, Mixpilot- und Übergabe-Controller auf und verbindet sie mit den Deckbefehlen. Die Überblendungseinstellung (0–20 Sekunden, Vorgabe 3) liest, schreibt und begrenzt nur `crossfade-settings.js`, der Kopfregler liegt in `ui-crossfade.js`. Dazu kommen Mikrofon- und Jingle-Komponenten; `main-audio.js` begrenzt IPC-Befehle und `main-engine.js` besitzt den nativen Unterprozess. Die Engine liegt in `audio-engine/`. |
| Konto, Einstellungen und Hilfe | Eigene `ui-accounts.js`, `ui-settings.js`, `ui-appearance.js`, `ui-help.js` und reine Führungstexte in `help-content.js`. Komponenten erhalten explizit benannte Ports; ihr Zustand liegt in der jeweiligen Instanz. |
| Oberflächenaufbau und Gestaltung | Fachliche Vorlagen unter `ui/`; `npm run ui:build` erzeugt die bewusst versionierte `src/index.html`. `ui:check` verhindert eine veraltete Ausgabe. `src/styles/` trennt die Gestaltung nach Komponenten; `styles.css` ist deren Einstieg. |

Führendes Backend, produktive Firestore-/Storage-Regeln und Functions liegen ausschließlich unter `project/android-radio/firebase` im Repository-Stamm; nur von dort wird bereitgestellt. Live Studio enthält keine Kopie davon. Die Firestore-Regelprüfung (`tests/funktionen/firebase-regeln/`) lädt die Regeln für die lokale Emulatorprüfung direkt aus dieser Quelle. Den Zugriff des Live Studios auf das gemeinsame Backend beschreibt [FIREBASE-ZUGRIFF.md](FIREBASE-ZUGRIFF.md), das Backend selbst die [gemeinsame Übersicht](../../android-radio/docs/GEMEINSAMES-FIREBASE.md); die Wunschdaten beschreibt [WUNSCHREGIE.md](WUNSCHREGIE.md). Studio-Prüfungen verändern keine anderen Bereiche.

### Daten und Schnittstellen

Lokale Profile, Warteschlangen, Bibliothekscaches und die geschützte Firebase-Sitzung liegen unter `%APPDATA%\de.solvex.livestudio`. Ein vorhandener bisheriger Ordner `%APPDATA%\mischwerk` wird beim ersten Start in einem Schritt dorthin umbenannt, sofern der neue Ordner fehlt oder leer ist; ist er noch gesperrt, etwa durch eine laufende ältere Version, arbeitet dieser Start am bisherigen Ort weiter und der nächste versucht es erneut. Zur privaten Sicherung die App vollständig beenden und den Ordner sichern; Musik liegt getrennt in den gewählten Ordnern. Update und Deinstallation erhalten die Profile. Eine Wiederherstellung geschützter Geheimnisse auf einem fremden Windows-Konto ist damit nicht zugesagt.

Die Cloud überträgt Profile und Titelzuordnungen, keine Musikdateien. Der persönliche SPCast-Zugang im geschützten `djAccess/server`-Dokument ist für die dafür berechtigten Konten lesbar; zusätzliche manuelle Serverprofile verwenden clientseitige Passwortverschlüsselung. `preload.js` begrenzt die Oberflächenschnittstelle; Hauptprozess und Engine kommunizieren über JSON-Zeilen. Signalweg und Messgrenzen: [AUDIO-PIPELINE.md](AUDIO-PIPELINE.md).

### Oberfläche

Die Kopfzeile bündelt links Crossfade, Sprechen, Jingles und Uhr. Radio-Emblem und zentrierter Programmtitel stehen in der Mitte; rechts folgen Sendestatus, Sendungsvorbereitung, quadratische Initialen, Hilfe und Einstellungen. Die zum Theme passende Headerfläche läuft vor den Decks aus. Alle acht Farbwelten, beide Modi, mehrere Fenstergrößen und Zoom sind Teil der Oberflächenprüfung.

Deck A, Deck B und Sendethema stehen über Bibliothek, Warteschlange und Wunschbox. Das Thema wird direkt in der Card bearbeitet. Spaltenbreiten sind per Maus verstellbar und profilbezogen gespeichert. Warteschlangentitel lassen sich auf freie beziehungsweise pausierte Decks ziehen; laufende Decks bleiben nativ geschützt. Eine gemeinsame interaktive Führung erklärt die Bedienung.

„Jingles“ schaltet Intro, Outro und direkte Jingles ausschließlich lokal stumm. Der Stream bleibt unverändert; rote durchgestrichene Kopfhörer zeigen den Zustand. Die Uhr öffnet ein wiederverwendbares Liveinfo-Fenster mit DWD-ICON-Prognosen über Open-Meteo für acht Städte sowie kurzen Deutschland-/Welt-Feedmeldungen. Wetter bleibt vollständig sichtbar, nur die Nachrichtenliste scrollt intern.

Die Musikübersicht zeigt das Jahr aus den Dateimetadaten als sortierbare Spalte. Playlistnamen erscheinen in natürlicher deutscher Sortierung: Zahlen aufsteigend (1, 2, 10), Namen alphabetisch. Die gespeicherte Titelreihenfolge bleibt erhalten.

Genres werden frei eingegeben. Bibliotheksfilter und Playlistvorschläge verwenden die strukturierten Einzelwerte des Dateilesers. Ein alter Metadatencache ergänzt fehlende Genre-Arrays beim nächsten normalen Einlesen genau einmal; Fehler behalten die vorhandenen Angaben und werden erneut versucht. Der Bibliothekscache-Test (`tests/funktionen/bibliothek/bibliothekscache.test.js`) prüft echte ID3v2.4-Mehrfachwerte einschließlich Unicode, Satzzeichen, Neustart und Altcache. Der wirkliche Pakettest prüft zusätzlich Dream-Pop-Import, Genre-Filter und Erstellung über das freie Eingabefeld. [PLAYLISTS.md](PLAYLISTS.md) beschreibt den Jahrzehntvertrag und die offenen Genres.

## Bauen

Die MSI baut allein das WiX-Projekt `installer/MischWerkLiveStudio.Installer.wixproj` (WixToolset.Sdk 6.0.2 aus NuGet, keine lokal installierten Installer-Werkzeuge):

```powershell
dotnet build installer/MischWerkLiveStudio.Installer.wixproj -c Release -p:Version=1.2
```

Sein Target `BuildApplication` installiert die gesperrten npm-Abhängigkeiten samt Electron-Binary, bereitet die Firebase-Clientkonfiguration (`MISCHWERK_FIREBASE_CONFIG_JSON` oder lokale Datei) und FFmpeg aus dem festen Manifest vor, veröffentlicht die selbstständige Audioengine, prüft deren Laufzeit und packt die Electron-Anwendung mit `tools/Build-ElectronPackage.ps1` im Modus „dir“; `tools/after-pack.cjs` prüft dabei Quellstand, Sendervorgabe, FFmpeg und alle Lizenztexte. `installer/Package.wxs` verpackt das vollständige Programmverzeichnis. Ausgabe: `build/live-studio/bin/MischWerkLiveStudio.Installer/Release/MischWerk-Live-Studio-<Version>.msi` beziehungsweise der mit `-o` gewählte Ordner.

Der MSI-Bau führt weder Tests noch Audit aus: npm-Audit, Teststufen, Installer-Abnahme und Pakettest laufen in den Workflows (siehe [Prüfen](#prüfen) und [CI](#ci)); maßgeblich ist der Bau auf GitHub. Kein Build legt etwas unter `<Dokumente>\Releases` ab. Der Build verlangt keine privaten Signierschlüssel und veröffentlicht nichts. Die Produktversion steht in `<Version>` von `Directory.Build.props`, daneben `<Product>` (Programmname der Releases-Ablage) und `<ReleaseAsset>` (`MischWerk-Live-Studio-$(Version).msi`); das Feld `version` von `package.json` führt denselben Wert für die Anwendung (geprüft durch `tests/grundlagen/installer-kennung.test.cjs`), die technische Paketierung verwendet die dreistellige Form. Authenticode-Signierung ist auf ausdrückliche Projektentscheidung nicht eingerichtet.

### Isolierter Prüfbau

Für einen isolierten Prüfbau ist folgende ausdrücklich synthetische Konfiguration zulässig:

```powershell
$env:MISCHWERK_FIREBASE_CONFIG_JSON = '{"apiKey":"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA","projectId":"radio-mischwerk"}'
dotnet build installer/MischWerkLiveStudio.Installer.wixproj -c Release -p:Version=1.3
```

Dieses Prüfpaket wird nicht als nutzbare Kontoinstallation verteilt. Die Konfiguration des echten Installers muss vor dem Bau aus der vorgesehenen öffentlichen Quelle stammen. Geheimwerte werden nicht in die Konfiguration aufgenommen.

### FFmpeg, Icecast und Lizenzhinweise

FFmpeg ist Teil des fertigen Programms: EXE, alle benötigten DLLs und `LICENSE.txt` liegen unter `resources/audio-engine/ffmpeg`. Das SHA-256-Manifest prüft Archiv und Einzeldateien; `tools/after-pack.cjs` prüft erneut die wirklichen Paketdateien und alle Lizenztexte. Die installierte App lädt FFmpeg nicht nach und braucht keine separate FFmpeg-Installation. Icecast wird nur für lokale Tests entpackt; es gibt keinen Icecast-Installationsschritt für Nutzer und keinen lokalen Server im Produktpaket. Vollständige Herkunft und mitgelieferte Hinweise: [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md).

Die Lizenztexte von Electron und den npm-Laufzeitabhängigkeiten liegen unter `licenses/` und im installierten Programm unter `resources/licenses/`. Nach einer Änderung der Abhängigkeiten führt `node tools/update-licenses.mjs` (nach `npm ci` und `node node_modules/electron/install.js`) die Texte und die Tabelle in THIRD_PARTY_NOTICES.md nach; `tests/grundlagen/lizenztexte.test.cjs` meldet einen veralteten Stand, `tools/verify-runtime-resources.cjs` prüft beim Packen und im Pakettest die Gleichheit mit dem Programmpaket.

### Deklarierte Testwerkzeuge

`tools/firebase-cli/package.json` und seine Lockdatei legen Firebase CLI 15.36.0 einschließlich der geprüften transitiven Sicherheitskorrekturen fest. `tools/Install-TestTools.ps1` installiert diesen Stand reproduzierbar unter `build/live-studio/test-tools/` im Repository-Stamm; das Audit ohne Befunde verlangt der Prüfweg. Damit hängen die Teststufen nicht von einer versteckten globalen Firebase-Installation ab. Die angehobenen Auflösungen betreffen ausschließlich das Testwerkzeug; die Demo-Emulatorprüfung bestätigt den benötigten Arbeitsweg. Produktionsbereitstellungen sind kein Bestandteil dieses Werkzeugs.

### Begrenzter node-gyp-Dateileser

Die node-gyp-Werkzeugpfade verwenden einen ausdrücklich eigenen, auf die zwei festen node-gyp-Builddateimuster begrenzten Dateileser. Die vollständigen App- und Firebase-CLI-Audits melden nach frischer Installation null Befunde. Herkunft, Grenzen, echte Verbraucherprüfung und ReDoS-Gegenprobe stehen in diesem Abschnitt. Die regulären Audit- und Installergates bleiben wirksam; weder eine Audit-Ausnahme noch eine Herabstufung oder gefälschte Upstreamversion wird verwendet.

Der betroffene Globparser ist aus beiden Werkzeugständen entfernt. picomatch 4.0.7 besitzt laut [GHSA-fc5q-39xc-vjpf](https://github.com/advisories/GHSA-fc5q-39xc-vjpf) keinen bereinigten Release. Auch ein bloßer Wechsel auf node-gyp 13.1.0 entfernt dessen tinyglobby-Abhängigkeit nicht. Es gibt keine Audit-Ausnahme und keine als sicher ausgegebene fremde Versionsnummer.

Die tatsächlichen Verbraucher [node-gyp 12.4.0](https://github.com/nodejs/node-gyp/blob/v12.4.0/lib/build.js) im Electron-Werkzeugweg und [13.1.0](https://github.com/nodejs/node-gyp/blob/v13.1.0/lib/build.js) im Firebase-CLI-Werkzeugweg benötigen ausschließlich `glob('build/*.sln', {expandDirectories:false})` und dasselbe für `build/*.mk`. Die eigene private Komponente `@mischwerk/node-gyp-glob` Version 1.0.0 unter `tools/node-gyp-glob/` implementiert genau diese Dateisuche mit readdir/stat. Sie ist kein picomatch- oder tinyglobby-Fork und kein allgemeiner Globersatz.

Beide npm-Projekte deklarieren den Adapter ausdrücklich unter dem Importnamen tinyglobby als lokale Werkzeugabhängigkeit. Der ausschließlich auf node-gyp begrenzte Override verweist mit `$tinyglobby` auf diese direkte Deklaration, entsprechend dem [npm-Override-Vertrag](https://docs.npmjs.com/cli/v11/configuring-npm/package-json/#overrides). Die Lockdateien nennen die echte eigene Paketidentität und den relativen Quellpfad. node-gyp, electron-builder, Firebase CLI und sämtliche übrigen Registryversionen bleiben erhalten; picomatch und fdir entfallen vollständig aus diesen Bäumen.

Der Adapter erhält die Reihenfolge von readdir und relative build/-Pfade. Verzeichnisse und Punktdateien werden nicht zu Solution-/Make-Dateien. Dateilinks werden über stat geprüft; verschwundene oder defekte Linkziele werden ausgelassen, andere Dateifehler weitergegeben. Unbekannte Muster und zusätzliche Optionen scheitern ausdrücklich vor jedem Dateizugriff. Ein zukünftiger anderer Verbraucher muss zuerst bewusst geprüft und unterstützt werden.

`tools/Install-TestTools.ps1` kopiert die beiden Adapterdateien aus derselben Quelle in den isolierten Werkzeugbereich. Hashabweichung oder neue Lockdatei erzwingen eine frische CLI-Installation. Die Aliasverweise, vollständigen Audits und tatsächlichen Importe werden nach npm ci geprüft; ein leeres Audit allein wäre kein Kompatibilitätsnachweis.

`tests/grundlagen/build-abhaengigkeiten.test.cjs` führt beide wirklichen node-gyp-build-Verbraucher mit synthetischem config.gypi und kontrolliertem Prozessstart aus. Es prüft Solutionauswahl, Make-Ausweichweg, Unicode, Reihenfolge, Verzeichnisse und unbekannte Muster. Der Unterprozess ist dabei kontrolliert; daraus folgt kein neuer C++-Compiler-Nachweis. Dateisymlink-Metadaten und ein zwischen Lesen und stat verschwundenes Ziel werden an einer kontrollierten FS-Grenze mit echten Zieldateien geprüft, weil Windows hier die Anlage von Dateisymlinks ohne zusätzliche Systemrechte ablehnt.

Die dauerhafte Regression prüft, dass der Adapter das ReDoS-Muster `+(*a)` unmittelbar abweist. Ein zusätzlicher Vergleich mit dem verwundbaren Parser picomatch 4.0.7 in einem zeitbegrenzten Kindprozess läuft nur, wenn `MISCHWERK_REDOS_BASELINE` auf ein entpacktes Paket dieser Version zeigt; ohne die Variable wird er übersprungen.

Frische Installationen beider Werkzeugstände, vollständige Audits, der reguläre Installerbau und der Pakettest sind getrennte Nachweise. Die bisherigen Installergates bleiben aktiv. Eine lokale fertige Setup-Datei erlaubt keine persönliche Installation, Veröffentlichung oder produktive Firebase-/Knuddels-Umschaltung.

## Prüfen

Die Tests folgen den vier Stufen des gemeinsamen Testmodells. npm-Tests liegen unter `tests/grundlagen/`, `tests/grundtest/`, `tests/funktionen/<einheit>/` und `tests/abnahme/` (node:test, Baustein npm-tests); gemeinsame Helfer, Studio-Szenarien und Fixtures unter `tests/hilfen/`. Die .NET-Tests der Audioengine stehen im xUnit-Projekt `tests/Mischwerk.AudioEngine.Tests/` mit den Kategorien `Grundtest`, `Funktion:audio-engine`, `Funktion:sprechtaste` und `Abnahme` (Baustein dotnet-tests). `testplan.json` ordnet die Pfade den Einheiten `sendung`, `wunschregie`, `bibliothek`, `autodj`, `ramp`, `konto`, `firebase-regeln`, `liveinfos`, `sprechtaste`, `oberflaeche` und `audio-engine` zu.

| Aufruf | Stufe | Inhalt |
| --- | --- | --- |
| `npm test` | 1 und 2 | Grundlagen (Build-Abhängigkeiten, Lizenztexte, Installer- und Profilkennung, lokale Daten, Fehlertexte, Firebase-Konfiguration, Sendervorgabe, Geheimnis- und Tokenspeicher, Farbwelten) und der Grundtest: Studio-Start im echten Renderer mit isoliertem Profil |
| `npm run test:changed` | 3 | Funktionstests der seit `TEST_BASIS` (sonst `origin/main`) geänderten Einheiten |
| `npm run test:acceptance` | 4 | Pakettest des gebauten Programmpakets (`LIVE_STUDIO_PAKET`, sonst `build/live-studio/obj/MischWerkLiveStudio.Installer/electron/win-unpacked`) |
| `npm run test:all` | alle | alle npm-Stufen |
| `pwsh ../tools/dotnet-tests/Test-Stufen.ps1 -Bereich live-studio -Stufe <1-4>` | .NET | Grundtest Sendemix; Funktionstests Mikrofontakt, Abhörgeräte, Jingle-Abhöre, Ramp-Dateiuhr und Sprechtaste; Stufe 4 echte Desktop-Eingabe (nur GitHub-Runner) und Installer-Abnahme |

```powershell
npm test
npm run test:changed
npm run test:all
pwsh ../tools/dotnet-tests/Test-Stufen.ps1 -Bereich live-studio -Stufe 2
```

Tests verlangen ihre Voraussetzungen selbst (`tests/hilfen/voraussetzungen.cjs` beziehungsweise `StudioTestPaths`): fehlendes FFmpeg bereitet `npm run ffmpeg:prepare` vor, eine ältere Audioengine `npm run audio:publish`, fehlende Firebase-CLI und Icecast-Testwerkzeuge `tools/Install-TestTools.ps1`. Die Firestore-Regelprüfung (`tests/funktionen/firebase-regeln/`) braucht ein JDK ab 21. Der Prüfweg führt npm-Audit, die npm-Stufen 1 bis 3, die .NET-Stufen 1 und 2 und die .NET-Funktionstests der Einheiten `audio-engine` und `sprechtaste` direkt mit `dotnet test --filter` aus, weil `Test-Stufen.ps1` in Stufe 3 zu jeder gewählten Einheit einen .NET-Test verlangt (benannte Abweichung); der Release-Weg ergänzt Stufe 4 mit .NET-Abnahme, Installer-Abnahme und Pakettest.

Persönliche Musik, echte Mikrofone und produktive Sendestarts werden nicht verwendet; Netzwerkziele sind ausschließlich Loopback. Der Sprechtastentest prüft Hook-Registrierung und den echten Tastenverarbeitungspfad mit synthetischen Ereignissen, ohne Tasten auf dem aktiven Desktop zu erzeugen; die Prüfung mit echter Desktop-Eingabe (Kategorie `Abnahme`) läuft ausschließlich auf einem isolierten GitHub-Runner und wird sonst übersprungen.

Die Studio-Simulation `tests/hilfen/studio-simulation.cjs` läuft im verborgenen Offscreen-Fenster; `--surface-only` beschränkt sie auf den Grundtest. `tools/studio-preview-session.cjs` stellt Sitzung, isoliertes Profil unter `build/live-studio/test-work/` und Seitenhilfen bereit, `tools/studio-preview-ipc.cjs` die simulierte Hauptprozessschnittstelle und `tools/studio-qa-adapter.cjs` den Testadapter; die Szenarien liegen fachlich getrennt in `tests/hilfen/studio/`.

Die Installer-Abnahme `project/tools/windows-release/Test-WindowsInstaller.ps1 -Bereich live-studio` (Baustein windows-release) baut eine ältere und die aktuelle MSI und prüft Installation, Update mit genau einem Uninstall-Eintrag und Deinstallation ausschließlich auf einem frischen GitHub-gehosteten Windows-Runner. Lokal werden die Installer nur gebaut; eine bestehende persönliche Installation wird nicht verändert.

### Abnahme

- [ ] MSI auf frischem Windows installieren und auf die neue Version aktualisieren; Profile, Sendezugänge, Warteschlange und Playlists bleiben erhalten.
- [ ] Erststart über Startmenü und Desktopverknüpfung; Fenstertitel und Hilfe zeigen die neue Version.
- [ ] Hell- und Dunkelmodus in mehreren Farbwelten und Fenstergrößen ansehen.
- [ ] Ohne Netz starten: Bibliothek und Decks bleiben bedienbar; nach Wiederverbindung laden Anmeldung und Cloudprofil.
- [ ] Mikrofon und Sprechtaste am echten Gerät prüfen; Musikabsenkung beginnt mit dem Sprechen und endet nach dem Loslassen.
- [ ] Deinstallieren: Programm und Verknüpfungen sind entfernt, `%APPDATA%\de.solvex.livestudio` bleibt erhalten.

### Grenzen der Prüfungen

Die Prüfungen umfassen native Wiedergabe, Mikrofon-DSP, Intro/Outro, Crossfade, Jingle-Abhöre, Profile, Wunschregie, Spaltenbedienung, Themes und lokale Teststreams. Der Pakettest startet tatsächlich das gebaute Electron-Programm mit NAudio und FFmpeg. Tests verwenden isolierte Profile, synthetische Medien, lokale Emulatoren und Loopback-Ziele; persönliches Mikrofon und produktive Sendung werden damit nicht abgenommen. Aktuelle Ergebnisse entstehen bei jedem Lauf unter `build/live-studio/` im Repository-Stamm (`packaged-app-results.json`, `validation/`); frühere Einzelmessungen sind kein aktueller Nachweis.

Ramp-Daten sind an Aufnahme, Revision und native Dateiposition gebunden. Synthetische Vertragsprüfungen und empfangene Redaktionsdaten sind von allgemeiner Erkennungsqualität zu unterscheiden. Backend-Bereitstellung und externe Hörbarkeit bleiben eigene Nachweise. Führende Verträge stehen in diesem Dokument, [WUNSCHREGIE.md](WUNSCHREGIE.md) und [RAMP-DATENVERTRAG.md](../../docs/RAMP-DATENVERTRAG.md).

### Gemeinsamer Vertrag-2-Pakettest

`verify:studio-integration` (`tests/hilfen/studio-v2-integration.cjs`) prüft zwei wirkliche entpackte Studio-Pakete gegen die führenden Fachhandler des gemeinsamen Backends. Er gehört wegen der benötigten Gegenstellen nicht zu den Teststufen. Eingaben und Ausgaben liegen ausschließlich unter `build/` im Repository-Stamm:

| Eingabe | Vorgabe | Herkunft |
| --- | --- | --- |
| Paketordner (1. Argument) | `build/live-studio/studio-v2-package/app/win-unpacked` | isoliert entpacktes Studio-Paket, etwa eine Kopie von `build/live-studio/obj/MischWerkLiveStudio.Installer/electron/win-unpacked` nach einem Installerbau |
| Emulator-Fixture (2. Argument) | `build/android-radio/studio-v2/emulator-fixture.json` | erzeugt vom Handleradapter des Radio-Bereichs (`node tools/test-studio-v2.cjs --serve` in `project/android-radio`); enthält nur synthetische Konten und Testtokens eines `demo-`-Projekts |
| `STUDIO_V2_HARNESS_URL` | `http://127.0.0.1:15002` | Loopback-Adresse des laufenden Handleradapters (Standardport des Adapters, `STUDIO_V2_HARNESS_PORT`) |
| `FIRESTORE_EMULATOR_HOST`, `FIREBASE_AUTH_EMULATOR_HOST` | `127.0.0.1:18080`, `127.0.0.1:19099` | Auth-/Firestore-Emulatoren desselben Demo-Projekts |
| `STUDIO_V2_EXPECTED_RUNTIME_HASH` | ohne | bindet einen zugewiesenen Lauf zusätzlich an den erwarteten Backend-Codestand |

Die Backend-Module (`firebase-admin`) werden aus `project/android-radio/firebase/functions-publish` im Repository geladen. Der führende Vertrag steht in [STUDIO-SENDUNGSVERTRAG.md](../../android-radio/docs/STUDIO-SENDUNGSVERTRAG.md).

```powershell
npm run verify:studio-integration -- (Resolve-Path '../../build/live-studio/studio-v2-package/app/win-unpacked').Path (Resolve-Path '../../build/android-radio/studio-v2/emulator-fixture.json').Path
```

Den exklusiven Emulator-Slot vorher abstimmen; währenddessen keine fremden Seeds, Resets oder Handler-Neuladungen. Der Ablauf startet zwei unsichtbare wirkliche Pakete und einen Loopback-Sendegerätetest auf 19990. Er prüft den langen 83-Sekunden-Countdown, die drei regulären Wunschaktionen, verlorene Antworten, migrierte Belege, private Queueberechtigung, atomare Übergabe und Ablauf bei 46 Sekunden isoliertem Cloudverlust. `--quick-start` überspringt ausschließlich den langen Countdown und schreibt seinen Bericht getrennt. Vor und nach dem Lauf wird der tatsächliche Backend-Codehash verglichen. Uhrverschiebung ist nicht erforderlich. Eigene Prozesse und Sockets werden beendet; zum Slotende Sitzung, Queue und Testuhr gesondert abgleichen. Arbeitsdateien entstehen unter `build/live-studio/test-work/studio-v2-*`, Berichte und Aufnahmen unter `build/live-studio/validation/` (`studio-v2-packaged-integration.json` beziehungsweise `-quick.json`, `studio-v2-slot-end.json`).

`--volume-only` prüft statt des Übergabeablaufs 260 Unicodewünsche mit mehr als 100 KB: vollständiger Seitenabruf, echte Oberflächenanzeige und absolute Plätze nach Entnahme am Anfang. Ausschließlich der synthetische Hörerproduzent des Testprogramms verwendet dafür den bestehenden signierten Vier-String-Kanal; Produkt-Studio und native App bleiben getrennt. Der Test entfernt seine eigenen Wünsche über den Besitzerlöschbeleg. Bericht: `build/live-studio/validation/studio-v2-packaged-volume.json`.

`--latency-only` misst mit 260 vorhandenen Wünschen die synthetischen Web-, Android- und Knuddels-Eingänge über die führenden Handler bis zum Firestore-Commit und zur automatisch bedienbaren tatsächlichen Paketoberfläche. Der normale Fünfsekundentakt bleibt aktiv; kein manueller Refresh verkürzt die Messung. Ein stabiler Bestand muss ohne Wunschzeilen und ohne DOM-Neuaufbau geprüft werden. Ein Oberflächentimer beobachtet Reaktionspausen; verlorene Aktionsantworten werden getrennt geprüft. Physische Hörerclients und Produktion sind nicht Teil dieser lokalen Messung. Ergebnis: `build/live-studio/validation/studio-v2-packaged-latency.json`.

Die führenden Fachhandler verwenden echte Emulatorzustände. Der Adapter ersetzt ausschließlich die bereitgestellte Plattformhülle. Der Paket-Harness ersetzt Anmeldung, Mikrofon und Auswahldialoge am Prozessübergang; ID-Tokens kommen vom Auth-Emulator. Native Wiedergabe, PCM, FFmpeg und Source-Sockets bleiben tatsächlich. Das ist kein App-Check-/Middleware-, produktiver Knuddels-, Provider- oder Hörbarkeitsnachweis. Die vollständige Anwendung funktioniert im zusätzlichen gewöhnlichen Pakettest auch mit unabhängigem manuellem Streamprofil.

### Gemeinsamer Ramp-Integrationstest

`tests/hilfen/ramp-integration.cjs` (`verify:ramp-integration`) beobachtet eine synthetische Empfängerkopie, die der wirkliche C#-Redaktionsabgleich über den führenden Auth-/Firestore-/Storage-/Functions-Demo-Emulator bearbeitet. Die Redaktion liefert das Testmanifest; dieses ist ausschließlich Prüfinstrumentierung und kein zusätzliches Produktdatenformat. Die Studio-Seite schreibt weder MP3 noch Katalog noch Dateitag.

Das Manifest enthält `schema: 1`, `recipientFile`, die vollständigen Vertragsobjekte `firstRamp` und `correctedRamp`, `stage` und zuletzt `producerProof` als absoluten Pfad zum tatsächlichen C#-Sync-Nachweis. Phasen sind `initial`, `first` und `corrected`. Bereitschaftsmarker unter `build/live-studio/test-work/ramp-shared-integration/` im Repository-Stamm nennen Empfängerdatei und Testkennung; die Redaktion muss beides prüfen, bevor sie den nächsten echten Abgleich startet. Beide Decks sind vor dem Korrekturschritt entladen, damit Windows-Dateisperren keinen unsicheren Austausch erzwingen.

Aufruf aus der Bereichswurzel, nachdem ein aktuelles geprüftes Paket und das gemeinsame Manifest vorliegen:

```powershell
$packageDirectory = '../../build/live-studio/ramp-integration-package/app'
$manifestPath = '../../build/live-studio/test-work/ramp-shared-integration/manifest.json'
npm run verify:ramp-integration -- (Resolve-Path $packageDirectory).Path (Resolve-Path $manifestPath).Path
```

Geprüft werden der vorhandene taglose Bestand, der echte Ordnerwächter, erste und korrigierte Ramp, native Position, Pause und Seek in getrennten Decks sowie der lokale Ramp-Cache nach Neustart ohne entfernte Studioanfragen. Die Konto- und Mikrofonumgebung ist dabei ausdrücklich isoliert. Ein erfolgreicher Wiederanlauf des Ramp-Lesers belegt keine Offline-Firebase-Anmeldung: Die unveränderte Kontoanmeldung und das Laden des Cloudprofils können beim wirklichen Kaltstart Internet benötigen. Der Abschlussnachweis unter `build/live-studio/validation/` bindet den C#-Beleg per SHA-256. Ein Aufruf mit `--harness-smoke` prüft nur die Prüfvorrichtung und schreibt ausdrücklich einen getrennten Bericht; er ist keine Abnahme der gemeinsamen Verteilung oder Erkennungsqualität. Der Integrationslauf gehört wegen seiner tatsächlich benötigten Gegenstellen nicht zu den Teststufen.

Die erweiterte Wiedergabeprüfung verwendet bytegleiche isolierte Kopien der empfangenen Aufnahme und eine unmarkierte Gegenprobe. Sie prüft echte native Überblendungsereignisse mit Cue-In, mehrere getrennte Positionswerte beider Decks, das Löschen der Ramp beim Trackwechsel und den Positionsneustart beim erneuten Laden. Die maßgebliche Dauer stammt aus der Audio-Engine; eine nominale FFmpeg-Dauer ist kein Ersatz für die NAudio-Dateiuhr. Empfangene Musikdateien und deren Tags werden nicht geändert.

Für die zusätzliche Abnahme einer tatsächlich automatisch ermittelten Marke wird `--require-automatic-reference` angehängt. Das Manifest enthält dann außerdem `analysisProof` als absoluten Pfad zum Analyse-/Stimmeinsatzreferenzbeleg. Der Test verlangt ein automatisches `estimated`-Ergebnis, lehnt ausdrücklich benannte Vertrags-/Trockenlaufmethoden ab und bindet den Analysebeleg per SHA-256. Sein Bericht heißt getrennt `build/live-studio/validation/ramp-automatic-reference-results.json`; eine allgemeine Erkennungsgenauigkeit wird daraus nicht abgeleitet. Die kontrollierte Sicht-/Wiedergabeprüfung einer bereits empfangenen Korrektur kann separat mit `--review-received` wiederholt werden, ohne den Synchronisationslauf oder die Datei zu verändern.

Dieser Modus verwendet standardmäßig Marker unter `build/live-studio/test-work/ramp-automatic-integration/`. Ein eindeutiger Wiederholungslauf gibt mit `--control-directory=` ein eigenes Verzeichnis innerhalb von `build/live-studio/test-work/` vor. Meldet der Producer im Testmanifest `stage: failed` mit `failure`, endet der Studio-Test unmittelbar mit dieser Diagnose. Regulär werden jede Empfängerphase und die tatsächliche Dateianzeige getrennt abgewartet. Das sind Teststeuerungsfelder, kein weiterer Musikdatenvertrag.

### Tatsächlich empfangene freie Genres zusätzlich prüfen

Der Pakettest `tests/hilfen/programmpaket.cjs` (Stufe 4 über `tests/abnahme/programmpaket.test.js`; direkt `node tests/hilfen/programmpaket.cjs <Paketordner> [Optionen]`) akzeptiert eine bereichsübergreifende Eingabe aus der Musikredaktion: `--genre-reference=<absoluter Pfad>` nennt eine MP3, die der wirkliche C#-Empfänger der Musikredaktion in deren isoliertem Prüfbereich unter `build/musikredaktion/` im Repository-Stamm erzeugt hat; der zugehörige Producerbeleg liegt daneben. Andere Orte lehnt der Test ab. `--genre-reference-only` führt ausschließlich diese gezielte Prüfung aus. Der Modus übernimmt eine bytegleiche Lesekopie in den eigenen Arbeitsordner unter `build/live-studio/test-work/`, prüft die beiden echten Genrewerte über Ordnerwächter, Filter, Oberfläche, Playlist und Cache-Neuladen und bindet Quelle sowie Producerbeleg per SHA-256. Ergebnisse: `build/live-studio/validation/open-genres-received-results.json` samt Aufnahme. Er schreibt weder in den Empfängerbestand noch in persönliche Musik. Ohne diesen Parameter benötigt der Pakettest keine Eingabe aus der Musikredaktion; die generische Paketprüfung im Release-Weg bleibt eigenständig ausführbar.

## Vorschau

Interaktive Vorschau, Aufnahmeweg und Kopfbanner: [VORSCHAU.md](VORSCHAU.md).

## Version und Release

Die Produktversion steht in `<Version>` von `Directory.Build.props`; das Feld `version` von `package.json` führt denselben Wert. Der annotierte Versions-Tag lautet `live-studio/v<Produktversion>`, aktuell `live-studio/v1.1`. Den Text des aktuellen Releases enthält [RELEASE_NOTES.md](RELEASE_NOTES.md).

Ausschließlich die unsignierte MSI `<ReleaseAsset>` (`MischWerk-Live-Studio-<Version>.msi`) wird als Release-Datei bereitgestellt; bis Version 1.1 war es `MischWerk-Live-Studio-Setup.exe`. Releases-Ablage: Brieftaube ruft den veröffentlichten GitHub-Release nach `<Dokumente>\Releases\Windows\MischWerk Live Studio\` ab; lokale Builds bleiben unter `build/live-studio/`. Das Repository bleibt privat. Produktive Firebase-/Knuddels-Bereitstellungen gehören nicht zur Studio-Auslieferung.

### Installationsidentität

Die `appId` lautet `de.solvex.livestudio` und bestimmt die AppUserModelID von Programm (`app.setAppUserModelId`) sowie Start- und Desktopverknüpfungen (`ShortcutProperty System.AppUserModel.ID` in `installer/Package.wxs`). Hersteller ist Solvex (`author`, `<Company>`, MSI-Manufacturer). Die MSI installiert für alle Benutzer (Scope perMachine) fest nach `C:\Program Files\Solvex\Live-Studio`; Update und Deinstallation hängen am festen UpgradeCode `40024D2C-D01D-4753-AECC-C2C9A2DE16D9` (MajorUpgrade, genau ein Eintrag unter „Installierte Apps“).

Übergang vom früheren electron-builder/NSIS-Setup (bis Version 1.1 unter `C:\Program Files\MischWerk`, unveröffentlichte NSIS-Stände unter `C:\Program Files\Solvex\MischWerk Live Studio`): Dessen Uninstall-Eintrag trägt die feste Installations-GUID `06e1bc87-d9f8-5fb7-9d27-0682499685f5`. Die MSI sucht ihn in der 64- und 32-Bit-Ansicht von HKLM sowie in HKCU, ruft vor dem Kopieren dessen `QuietUninstallString` (`/S`) auf (HKLM ohne, HKCU mit Benutzerkontext) und wartet höchstens zwei Minuten, bis der Eintrag verschwunden ist, weil das NSIS-Deinstallationsprogramm sofort zurückkehrt und den Eintrag erst nach Dateien und Verknüpfungen löscht. Die früheren Setups löschen keine Profildaten (`deleteAppDataOnUninstall` war aus). `tests/grundlagen/installer-kennung.test.cjs` hält UpgradeCode, Installationsort, Verknüpfungen und diesen Übergang fest. Der Profilpfad `%APPDATA%\de.solvex.livestudio` und die Übernahme aus `%APPDATA%\mischwerk` sind in `src/main-shell.js` und `src/user-data-migration.js` fest vorgegeben; `tests/grundlagen/profil-uebernahme.test.cjs` prüft die Übernahme mit Temp-Verzeichnissen. `tests/grundlagen/installer-kennung.test.cjs` hält diese Werte fest.

## CI

`.github/workflows/live-studio-check.yml` prüft Hauptbranch, Pull Requests, manuelle Läufe und Aufrufe per `workflow_call` mit synthetischer Konfiguration: `npm ci` samt Electron-Binary, vollständige npm-Audits von Anwendung und Firebase-Testwerkzeug (`tools/firebase-cli/`), `npm test`, `npm run test:changed` gegen `TEST_BASIS`, die .NET-Stufen 1 und 2 über `Test-Stufen.ps1`, die .NET-Funktionstests der Audioengine direkt (benannte Abweichung) und die Installer-Abnahme `Test-WindowsInstaller.ps1 -Bereich live-studio`, die die MSI aus dem WiX-Projekt baut. `.github/workflows/live-studio-release.yml` startet manuell auf dem Tag `live-studio/v<Produktversion>` (Eingaben `tag` und `publish`), prüft Versionsstelle und Release-Notes am Tag (`project/tools/release_state.py`), ruft den Prüfweg per `workflow_call` auf, baut die MSI mit der öffentlichen Clientkonfiguration über Stufe 4 (`Test-Stufen.ps1 -Stufe 4`: .NET-Abnahme und Installer-Abnahme), führt den Pakettest `npm run test:acceptance` am gebauten Programmpaket aus und veröffentlicht nur mit `publish` über `project/tools/Publish-WindowsInstaller.ps1`. Artefakte gelten einen Tag; die gemeinsame Bereinigung `.github/workflows/repository-artifact-cleanup.yml` behält je Bereich nur den neuesten vollständigen Erfolg. Alle externen Actions sind an volle Commit-SHAs gebunden.

Das Secret `MISCHWERK_FIREBASE_CONFIG_JSON` enthält öffentliche Clientfelder, keine Passwörter. Eigene Forks verwenden ihre eigenen Eingaben und ihr eigenes `github.repository`. Private Quellzugänge werden nicht mitgeklont. Veröffentlichung, Tag-Änderungen und Änderungen der Sichtbarkeit benötigen jeweils einen eigenen Auftrag.

## Sendeablauf

### Öffentliche Freigabe und Wiederverbindung

Eine öffentliche Sendefreigabe verfällt nach 45 Sekunden ohne bestätigten Audiofortschritt, auch bei weiterlaufendem lokalem Audio. Studio verbindet Audio nach Netzausfällen automatisch erneut; die Wiederverbindung endet nicht nach einer festen Zahl von Versuchen, der Abstand steigt bis höchstens 30 Sekunden. Sobald dieselbe laufende Audiositzung wieder frische Nutzdaten liefert, erneuert Studio auch eine inzwischen abgelaufene öffentliche Freigabe automatisch. Dazu werden Sendeziel und Berechtigung erneut geprüft und eine freie Reservierung atomar erworben. Thema und gewählte Wunschboxstellung bleiben erhalten. Eine inzwischen aktive andere DJ-Sendung wird nicht übernommen. Encoder, Decks und Intro starten durch die Freigabeerneuerung nicht neu. Bewusstes Beenden, Abmelden und zusätzliche manuelle Sendeprofile aktivieren keine öffentliche Sendung.

### DJ-Übergabe finden und prüfen

Während der eigenen bestätigten MischWerk-Sendung steht „DJ übergeben“ neben der Sendesteuerung. Die Auswahl öffnet sofort und lädt die freigegebenen DJs im Hintergrund. Eigenes Konto, Abbruch, Wiederholung und verspätete Antworten werden berücksichtigt. Der Empfänger wählt Thema und Jingles und verbindet stumm. Nach altem Outro und Trennung bestätigt Firebase den atomaren Wechsel; erst danach erlaubt der Hauptprozess Entstummen und einmaliges Intro. Bei verlorener Antwort bleibt die Verbindung bis zur Klärung desselben Belegs stumm. Zusätzliche manuelle Serverprofile besitzen keine öffentliche Übergabe. Lokale Simulation und Paketprüfung ersetzen keine gemeinsame Übergabe am produktiven Sender.

### Sendestart nach dem AutoDJ-Titel

Beim eingebauten SPCast-Profil wartet der normale Sendestart auf das Ende des aktuellen AutoDJ-Titels. Die Anzeige zählt anhand der Serverzeit herunter; Intro und Musik beginnen anschließend automatisch. Der Start ist abbrechbar, persönliche DJ-Übergaben und manuelle Serverprofile behalten ihren eigenen Ablauf. Original-API und Serverzeit werden parallel, zeitlich begrenzt und ohne Cache gelesen. Veraltete Titelzeiten führen zu einem begrenzten erneuten Statusabgleich; ein verpasstes Startfenster wartet den inzwischen laufenden Titel ab. Vorbereitete TCP/TLS-Transporte senden vor der Umschaltstelle keine Anmeldung und keine Audiodaten. Die Grenzfälle werden durch `tests/funktionen/autodj/start.test.js`, den Studio-Test und den wirklichen Paketprozess mit lokalem Sendeserver geprüft.

## Ramp je Deck

Der Studio-Leser und die Deckanzeige verwenden den [gemeinsam abgestimmten Ramp-Datenvertrag](../../docs/RAMP-DATENVERTRAG.md); die Studio-Seite beschreibt [RAMP-STUDIO.md](RAMP-STUDIO.md). Die gemeinsamen Testvektoren liegen unter `project/contracts/ramp-v1.examples.json` im Repository-Stamm. Die Uhr zählt anhand der nativen Dateiposition; Pause, Seek, Cue-In und Überblendung besitzen keine zweite lokale Zeituhr. Fehlende oder unsichere Ergebnisse zeigen keine positive Sprechzeit. Der gemeinsame Aufnahmehash bindet eine Marke an die konkrete Audiospur. Die kanonische NAudio-Zeitbasis wurde mit derselben synthetischen MP3 unabhängig in Redaktion und Studio gegengeprüft; FFmpeg besitzt bei dieser Referenz einen anderen Ursprung und wird nicht pauschal umgerechnet.

Die gemeinsamen Datensätze, wirkliche ID3-Tags mit großen Coverdaten, Hashgrenzen, Offline-Cache und Aktualisierungen werden durch `tests/funktionen/ramp/ramp.test.js` geprüft, die bereichseigene Decoderreferenz `project/live-studio/contracts/ramp-clock-v1.json` durch den .NET-Funktionstest `AudioEngineTests.RampDateiuhr`. Das Vorliegen der Anzeige belegt noch keine erfolgreiche automatische Gesangserkennung oder produktive gemeinsame Verteilung; diese Komponenten bearbeitet die Musikredaktion separat. Eine manuelle Kontrolle aller Musikstücke wird durch die Studio-Anzeige nicht verlangt.

## Musikwünsche und lokale Positionen

Eine eindeutige Aufnahme wird direkt eingeplant. Bei mehreren Aufnahmen öffnet sich eine einzige Auswahl; eine laufende Auswahl bleibt bei Hintergrundänderungen erhalten. Bereits in der normalen Musikwarteschlange enthaltene Kandidaten zeigen ihre tatsächlichen Plätze; laufende Decks werden getrennt erkannt. Die Positionsaktion fokussiert die echte Warteschlangenzeile. Weicht die lokale Spielreihenfolge von der bestätigten Wunschreihenfolge ab, erhalten die betroffenen Wünsche einen konkreten Hinweis. Unbekannte Positionen werden nicht erfunden. Keine automatische Sortierung und keine unbestätigte gemeinsame Statusänderung.

`wish-recording-match.js` besitzt den Aufnahmevergleich und normalisiert ausschließlich Vergleichsschlüssel: Unicode, Groß-/Kleinschreibung, Akzente, Apostrophe, `&`/`and` und `ft`/`feat`/`featuring`. `live-studio-wishes.js` verbindet ihn mit Wunschprojektion und Abgleichsteuerung. Beide Feldreihenfolgen werden indiziert; Titelwortgrenzen und Versionszusätze bleiben erhalten. Kleine Schreibfehler einschließlich Buchstabendrehern liefern getrennte `suggestions`, keine automatisch gebundenen `candidates`. Bei einem vollständig passenden Feld sind je nach Länge ein beziehungsweise zwei Schreiboperationen im anderen Feld zulässig. Bei Fehlern in beiden Feldern begrenzt ein gemeinsames unverändertes Wort die Suche. Ohne hinreichende Ähnlichkeit wird kein Treffer erfunden. Vorschläge erscheinen direkt am Wunsch mit „Aufnahme prüfen“ und bleiben aus dem Fehlbestand heraus; auch ein einzelner Vorschlag verlangt die Aufnahmebestätigung. Erst die bestätigte Auswahl bindet ihn über die bestehende Wunschaktion. Originaltexte, Musikdateien und Tags bleiben unverändert.

Jede Wunschzeile trennt Titel, Herkunft/Wunschsteller und Status/Bedienung in drei Bereiche; lange Texte umbrechen. Die Positionsschaltfläche nennt die tatsächlichen Plätze ohne doppelte Warteschlangenbeschriftung. Decktexte verwenden größere Theme-Schriften und einen begrenzten, bei sehr langen Angaben scrollbar zugänglichen Bereich zwischen Deckkopf und Wiedergabereglern. Der Sendebutton zeigt in jedem Zustand genau ein SVG und eine Beschriftung, auch bei schmalen Fenstern mit zugänglichem Namen.

`tests/funktionen/konto/profilclient.test.js` enthält die Schreibvarianten-, Tippfehler-, Mehrdeutigkeits- und Negativfälle. Die Studio-Simulation prüft über `tests/hilfen/studio/studio-wish-readability.cjs` die wirkliche Oberfläche mit langen Namen, beiden Modi, kleinen Fenstern und 150 Prozent Zoom; `studio-header-button.cjs` prüft vier Sendebuttonzustände. Tippfehlervorschläge dürfen beim Öffnen der Auswahl weder eine Cloudaktion noch eine Queuebindung erzeugen. Die größeren Wunschzeilen dürfen bei begrenzter Höhe scrollen; der letzte Eintrag bleibt erreichbar.

`live-studio-wishes.js` hält Vergleichsergebnisse nur für aktuell projizierte Wunschtexte am jeweiligen Bibliotheksindex. Positionsmeldungen verwenden diese Ergebnisse erneut; jeder Indexaufbau verwirft sie. Entfernte Wünsche, Kontowechsel und neue Musikbestände behalten keinen alten Treffer als maßgeblich.

„Annehmen“, „Vorbereitung“ und „Gespielt“ stehen passend zum bestätigten Zustand mit Icons direkt beim Wunsch. Bestätigungen und Fehler bleiben dort. Lokale Erkennung ersetzt keinen Firebase-Beleg; historische laufende und entfernte Wünsche werden nicht automatisch als gespielt behandelt. Kontowechsel und entfernte Wünsche verwerfen den vorherigen Anzeigestand. [WUNSCHREGIE.md](WUNSCHREGIE.md) beschreibt den gemeinsamen Regievertrag.

Zusätzliche gezielte Prüfungen decken kurze Tippfehlertitel, die bestätigte Aufnahmeauswahl und die weiterhin sichtbaren Interpreten bei langen Decktiteln ab.

Lokale Altbestände aus `.build/` und `build-local/` werden beim ersten Quellstart nach `.local/live-studio/` im Repository-Stamm verschoben. Besteht das jeweilige Ziel bereits, wird nichts überschrieben; die alte Serverkonfiguration ist keine Profilquelle.
