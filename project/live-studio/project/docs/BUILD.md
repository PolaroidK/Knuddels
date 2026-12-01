# Entwicklung, Prüfung und lokale Auslieferung

MischWerk Live Studio ist eine Windows-x64-Anwendung aus Electron-Oberfläche und selbstständigem .NET-Audioprozess. Arbeitsverzeichnis für alle Befehle dieser Anleitung ist die Bereichswurzel `project/live-studio` im gemeinsamen Repository; Befehle mit `project/…` beginnen dort. Quellen und Eingaben liegen unter `project/live-studio/project/`, vorübergehende Ausgaben im Repository-Stamm unter `build/live-studio/` (von der Bereichswurzel aus `../../build/live-studio/`). Die einzige fertige Nutzerausgabe ist der Installer. Seine maßgebliche Ablage ist `<Dokumente>\Releases\Windows\MischWerk Live Studio\MischWerk-Live-Studio-Setup.exe`; Windows Known Folders bestimmt den tatsächlichen Dokumente-Ordner. Es gibt keine zweite dauerhafte `dist/`-Kopie.

## Voraussetzungen und frischer Klon

Windows x64 ab Build 19041, Git, PowerShell 7, Node.js 24 mit npm, .NET SDK 10 und JDK 21. Für die Firestore-Regelprüfung wird `JAVA_HOME` verwendet; ist es nicht gesetzt, sucht `test-firestore-rules.ps1` ein JDK unter `build/live-studio/test-tools/` im Repository-Stamm. `java -version` muss Java 21 oder neuer melden. Downloads der deklarierten Entwicklungs- und Testwerkzeuge benötigen Internet. Die installierte Anwendung benötigt diese Werkzeuge nicht.

```powershell
git clone https://github.com/PolaroidK/Knuddels.git
cd Knuddels/project/live-studio
npm --prefix project ci
npm --prefix project run check:repository
npm --prefix project run preview
```

Die Vorschau (`scripts/studio-preview.cjs`) verwendet ein isoliertes Profil, synthetische Titel und simuliertes Audio. Nur das Liveinfo-Fenster verwendet öffentliche Wetter- und Nachrichtenquellen. Sie ersetzt weder die echte Audioprüfung noch eine Firebase-Anmeldung. Für die wirkliche Anwendung werden zusätzlich die Laufzeiten und die öffentliche Firebase-Clientkonfiguration vorbereitet:

```powershell
./project/scripts/prepare-firebase-config.ps1 -ConfigPath "<eigene öffentliche Firebase-Clientkonfiguration.json>"
npm --prefix project run ffmpeg:prepare
npm --prefix project run audio:publish
./Start-Mischwerk.cmd
```

Die Konfiguration enthält ausschließlich `apiKey` und `projectId` und wird nach `build/live-studio/config/firebase-config.json` geschrieben. Das feste Projekt heißt **radio-mischwerk**; seine öffentlichen Clienteinstellungen sind beim Projektverantwortlichen erhältlich. Die Anmeldung verlangt weiterhin ein freigegebenes Konto. Ein Fork erhält durch das Klonen keine Kontorechte. `MISCHWERK_FIREBASE_CONFIG_JSON` ist der alternative Konfigurationsweg. DJ-Passwörter, Sitzungstoken und private Signierschlüssel gehören nicht zu den Build-Eingaben.

Für einen isolierten Prüfbau ist folgende ausdrücklich synthetische Konfiguration zulässig:

```powershell
$env:MISCHWERK_FIREBASE_CONFIG_JSON = '{"apiKey":"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA","projectId":"radio-mischwerk"}'
./project/build.ps1 -OutputDirectory "$PWD/../../build/live-studio/isolated-release"
```

Dieses Prüfpaket wird nicht als nutzbare Kontoinstallation verteilt. Die Konfiguration des echten Installers muss vor dem Bau aus der vorgesehenen öffentlichen Quelle stammen. Geheimwerte werden nicht in die Konfiguration aufgenommen.

## Fachliche Komponenten und Verträge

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
| Oberflächenaufbau und Gestaltung | Fachliche Vorlagen unter `ui/`; `npm --prefix project run ui:build` erzeugt die bewusst versionierte `src/index.html`. `ui:check` verhindert eine veraltete Ausgabe. `src/styles/` trennt die Gestaltung nach Komponenten; `styles.css` ist deren Einstieg. |

Führendes Backend, produktive Firestore-/Storage-Regeln und Functions liegen ausschließlich unter `project/android-radio/project/firebase` im Repository-Stamm; nur von dort wird bereitgestellt. Live Studio enthält keine Kopie davon. `test:firestore-rules` lädt die Regeln für die lokale Emulatorprüfung direkt aus dieser Quelle. Zuständigkeit und gemeinsame Daten stehen in [FIREBASE_SHARED_PROJECT.md](FIREBASE_SHARED_PROJECT.md) und [WISH_SYNC.md](WISH_SYNC.md). Studio-Prüfungen verändern keine anderen Bereiche.

Eine öffentliche Sendefreigabe verfällt nach 45 Sekunden ohne bestätigten Audiofortschritt, auch bei weiterlaufendem lokalem Audio. Studio verbindet Audio nach Netzausfällen automatisch erneut; die Wiederverbindung endet nicht nach einer festen Zahl von Versuchen, der Abstand steigt bis höchstens 30 Sekunden. Sobald dieselbe laufende Audiositzung wieder frische Nutzdaten liefert, erneuert Studio auch eine inzwischen abgelaufene öffentliche Freigabe automatisch. Dazu werden Sendeziel und Berechtigung erneut geprüft und eine freie Reservierung atomar erworben. Thema und gewählte Wunschboxstellung bleiben erhalten. Eine inzwischen aktive andere DJ-Sendung wird nicht übernommen. Encoder, Decks und Intro starten durch die Freigabeerneuerung nicht neu. Bewusstes Beenden, Abmelden und zusätzliche manuelle Sendeprofile aktivieren keine öffentliche Sendung.

`test:studio-contract` prüft kurze und längere Internetausfälle, automatische Erholung, fehlende Nutzdaten, fremde Sendungen und Folgeheartbeats mit virtueller Zeit. `test:broadcast-flow` prüft den Sendeablauf des Renderers mit simulierter Schnittstelle und virtuellen Timern. `test:crossfade-settings` prüft Begrenzung, Vorgabe und Altdatenübernahme der Überblendungseinstellung, `test:audio-events` die Zustellung der Audioereignisse.

Die Musikübersicht zeigt das Jahr aus den Dateimetadaten als sortierbare Spalte. Playlistnamen erscheinen in natürlicher deutscher Sortierung: Zahlen aufsteigend (1, 2, 10), Namen alphabetisch. Die gespeicherte Titelreihenfolge bleibt erhalten.

## DJ-Übergabe finden und prüfen

Während der eigenen bestätigten MischWerk-Sendung steht „DJ übergeben“ neben der Sendesteuerung. Die Auswahl öffnet sofort und lädt die freigegebenen DJs im Hintergrund. Eigenes Konto, Abbruch, Wiederholung und verspätete Antworten werden berücksichtigt. Der Empfänger wählt Thema und Jingles und verbindet stumm. Nach altem Outro und Trennung bestätigt Firebase den atomaren Wechsel; erst danach erlaubt der Hauptprozess Entstummen und einmaliges Intro. Bei verlorener Antwort bleibt die Verbindung bis zur Klärung desselben Belegs stumm. Zusätzliche manuelle Serverprofile besitzen keine öffentliche Übergabe. Lokale Simulation und Paketprüfung ersetzen keine gemeinsame Übergabe am produktiven Sender.

## Sendestart nach dem AutoDJ-Titel

Beim eingebauten SPCast-Profil wartet der normale Sendestart auf das Ende des aktuellen AutoDJ-Titels. Die Anzeige zählt anhand der Serverzeit herunter; Intro und Musik beginnen anschließend automatisch. Der Start ist abbrechbar, persönliche DJ-Übergaben und manuelle Serverprofile behalten ihren eigenen Ablauf. Original-API und Serverzeit werden parallel, zeitlich begrenzt und ohne Cache gelesen. Veraltete Titelzeiten führen zu einem begrenzten erneuten Statusabgleich; ein verpasstes Startfenster wartet den inzwischen laufenden Titel ab. Vorbereitete TCP/TLS-Transporte senden vor der Umschaltstelle keine Anmeldung und keine Audiodaten. Die Grenzfälle werden durch `test:auto-dj-start`, den Studio-Test und den wirklichen Paketprozess mit lokalem Sendeserver geprüft.

## Vollständige lokale Prüfung und Installerbau

Die node-gyp-Werkzeugpfade verwenden einen ausdrücklich eigenen, auf die zwei festen node-gyp-Builddateimuster begrenzten Dateileser. Die vollständigen App- und Firebase-CLI-Audits melden nach frischer Installation null Befunde. Herkunft, Grenzen, echte Verbraucherprüfung und ReDoS-Gegenprobe stehen in [BUILD_DEPENDENCIES.md](BUILD_DEPENDENCIES.md). Die regulären Audit- und Installergates bleiben wirksam; weder eine Audit-Ausnahme noch eine Herabstufung oder gefälschte Upstreamversion wird verwendet.

Genres werden frei eingegeben. Bibliotheksfilter und Playlistvorschläge verwenden die strukturierten Einzelwerte des Dateilesers. Ein alter Metadatencache ergänzt fehlende Genre-Arrays beim nächsten normalen Einlesen genau einmal; Fehler behalten die vorhandenen Angaben und werden erneut versucht. `test:library-cache` prüft echte ID3v2.4-Mehrfachwerte einschließlich Unicode, Satzzeichen, Neustart und Altcache. Der wirkliche Pakettest prüft zusätzlich Dream-Pop-Import, Genre-Filter und Erstellung über das freie Eingabefeld. [PLAYLISTS.md](PLAYLISTS.md) beschreibt den Jahrzehntvertrag und die offenen Genres.

```powershell
npm --prefix project run test:all
./project/build.ps1
```

`test:all` führt alle `test:*`-Skripte aus `project/package.json` aus und schreibt Protokolle nach `build/live-studio/test-runs/` sowie die Zusammenfassung nach `build/live-studio/test-results.json`. Der Installerbau führt selbst den vollständigen Prüfweg aus; ein unmittelbar vorgeschalteter identischer Testlauf ist dafür nicht nötig. Er installiert die gesperrten npm-Abhängigkeiten, verlangt `npm audit` ohne Befunde, prüft Regeln, Vorlagenausgabe und öffentliche SPCast-Vorgabe, lädt FFmpeg aus dem festen Manifest, veröffentlicht die selbstständige Audioengine, bereitet Firebase CLI 15.36.0 und das ausschließlich entpackte Icecast 2.5.0 als Testwerkzeuge unter `build/live-studio/test-tools/` vor und führt alle eingerichteten Fachsuiten aus. Das tatsächlich gepackte Programm (`build/live-studio/electron/package-<Kennung>/`) wird danach mit synthetischer Musik, lokalem Sendeserver und isoliertem Profil geprüft; das Ergebnis steht in `build/live-studio/packaged-app-results.json`. Erst nach erfolgreicher Abnahme wird die bisherige fertige Ausgabe atomar ersetzt und per SHA-256 verglichen.

`-OutputDirectory` erlaubt einen eigenen, isolierten Bauort, etwa unter `build/live-studio/`. Ohne diesen Parameter ist der eigene Windows-Dokumente-Ordner maßgeblich; ein Maintainer-Pfad wird nicht vorausgesetzt. Der Build verlangt keine privaten Signierschlüssel und veröffentlicht nichts. Die Produktversion steht ausschließlich im Feld `version` von `project/package.json`; die technische Paketierung verwendet die dreistellige Form. Authenticode-Signierung ist auf ausdrückliche Projektentscheidung nicht eingerichtet.

Die Tests umfassen Profile, Rechte, Warteschlange, Bibliothek, Kontowechsel, Oberflächen in beiden Darstellungsmodi und mehreren Größen, Intro/Outro, AutoDJ-Übernahme, native Überblendung, Mikrofon-DSP, Abhörausfall sowie den wirklichen NAudio–FFmpeg–Icecast-Weg ausschließlich über Loopback. Persönliche Musik, echte Mikrofone und produktive Sendestarts werden dafür nicht verwendet. Der lokale Hotkeytest prüft Hook-Registrierung und den echten Tastenverarbeitungspfad mit synthetischen Ereignissen, ohne Tasten auf dem aktiven Desktop zu erzeugen. Die zusätzliche `--desktop-input`-Prüfung wird ausschließlich auf dem isolierten gehosteten CI-Runner ausgeführt.

Die Sprechtastenprüfung umfasst `npm --prefix project run test:hotkey-ui`, `test:hotkey` und `test:profile-latency`. Die ersten beiden prüfen die gemeinsame Belegung einschließlich deutscher OEM-Tasten sowie Drücken, Halten, Loslassen und Umbelegen. Der Oberflächenlauf `test:studio` führt zusätzlich Chromium-Tastaturereignisse im unsichtbaren Fenster aus; der Pakettest prüft Erfassung und Speicherung über die tatsächlichen IPC-Handler. Die Latenzprüfung hält Cloudantworten gezielt zurück und prüft Vorladen, sofortige Cacheanzeige, Kontowechsel und gemeinsame Tokenerneuerung. Sie behauptet keine gemessene produktive Firebase-Antwortzeit.

`test:studio` (`scripts/test-studio-runtime.js`) ist der Einstieg der isolierten Oberflächenprüfung im verborgenen Offscreen-Fenster. `scripts/studio-preview-session.cjs` stellt Sitzung, isoliertes Profil unter `build/live-studio/test-work/` und Seitenhilfen bereit, `scripts/studio-preview-ipc.cjs` die simulierte Hauptprozessschnittstelle und `scripts/studio-qa-adapter.cjs` den Testadapter; die Szenarien liegen fachlich getrennt in `scripts/studio-*-checks.cjs`.

`Test-Installer.ps1` prüft feste Systeminstallation, App-Start, Wiederholungsupdate und Profilerhalt bei Deinstallation ausschließlich auf einem frischen GitHub-gehosteten Windows-Runner. Er verändert keine bestehende persönliche Installation. Eine neue Paketprüfung ist keine neue Systeminstallations- oder externe Senderabnahme. Fehlende Windows-Sandbox-/VM-Verfügbarkeit und produktive Gegenstellenprüfungen bleiben getrennte Nachweisgrenzen.

## Gemeinsamer Vertrag-2-Pakettest

`verify:studio-integration` (`scripts/test-studio-v2-integration.cjs`) prüft zwei wirkliche entpackte Studio-Pakete gegen die führenden Fachhandler des gemeinsamen Backends. Er gehört wegen der benötigten Gegenstellen nicht zu `test:all`. Eingaben und Ausgaben liegen ausschließlich unter `build/` im Repository-Stamm:

| Eingabe | Vorgabe | Herkunft |
| --- | --- | --- |
| Paketordner (1. Argument) | `build/live-studio/studio-v2-package/app/win-unpacked` | isoliert entpacktes Studio-Paket, etwa aus `./project/build.ps1 -OutputDirectory …` unter `build/live-studio/` |
| Emulator-Fixture (2. Argument) | `build/android-radio/studio-v2/emulator-fixture.json` | erzeugt vom Handleradapter des Radio-Bereichs (`node project/tools/test-studio-v2.cjs --serve` in `project/android-radio`); enthält nur synthetische Konten und Testtokens eines `demo-`-Projekts |
| `STUDIO_V2_HARNESS_URL` | `http://127.0.0.1:15002` | Loopback-Adresse des laufenden Handleradapters (Standardport des Adapters, `STUDIO_V2_HARNESS_PORT`) |
| `FIRESTORE_EMULATOR_HOST`, `FIREBASE_AUTH_EMULATOR_HOST` | `127.0.0.1:18080`, `127.0.0.1:19099` | Auth-/Firestore-Emulatoren desselben Demo-Projekts |
| `STUDIO_V2_EXPECTED_RUNTIME_HASH` | ohne | bindet einen zugewiesenen Lauf zusätzlich an den erwarteten Backend-Codestand |

Die Backend-Module (`firebase-admin`) werden aus `project/android-radio/project/firebase/functions-publish` im Repository geladen. Der führende Vertrag steht in [STUDIO_BROADCAST_CONTRACT.md](../../../android-radio/project/docs/STUDIO_BROADCAST_CONTRACT.md).

```powershell
npm --prefix project run verify:studio-integration -- (Resolve-Path '../../build/live-studio/studio-v2-package/app/win-unpacked').Path (Resolve-Path '../../build/android-radio/studio-v2/emulator-fixture.json').Path
```

Den exklusiven Emulator-Slot vorher abstimmen; währenddessen keine fremden Seeds, Resets oder Handler-Neuladungen. Der Ablauf startet zwei unsichtbare wirkliche Pakete und einen Loopback-Sendegerätetest auf 19990. Er prüft den langen 83-Sekunden-Countdown, die drei regulären Wunschaktionen, verlorene Antworten, migrierte Belege, private Queueberechtigung, atomare Übergabe und Ablauf bei 46 Sekunden isoliertem Cloudverlust. `--quick-start` überspringt ausschließlich den langen Countdown und schreibt seinen Bericht getrennt. Vor und nach dem Lauf wird der tatsächliche Backend-Codehash verglichen. Uhrverschiebung ist nicht erforderlich. Eigene Prozesse und Sockets werden beendet; zum Slotende Sitzung, Queue und Testuhr gesondert abgleichen. Arbeitsdateien entstehen unter `build/live-studio/test-work/studio-v2-*`, Berichte und Aufnahmen unter `build/live-studio/validation/` (`studio-v2-packaged-integration.json` beziehungsweise `-quick.json`, `studio-v2-slot-end.json`).

`--volume-only` prüft statt des Übergabeablaufs 260 Unicodewünsche mit mehr als 100 KB: vollständiger Seitenabruf, echte Oberflächenanzeige und absolute Plätze nach Entnahme am Anfang. Ausschließlich der synthetische Hörerproduzent des Testprogramms verwendet dafür den bestehenden signierten Vier-String-Kanal; Produkt-Studio und native App bleiben getrennt. Der Test entfernt seine eigenen Wünsche über den Besitzerlöschbeleg. Bericht: `build/live-studio/validation/studio-v2-packaged-volume.json`.

`--latency-only` misst mit 260 vorhandenen Wünschen die synthetischen Web-, Android- und Knuddels-Eingänge über die führenden Handler bis zum Firestore-Commit und zur automatisch bedienbaren tatsächlichen Paketoberfläche. Der normale Fünfsekundentakt bleibt aktiv; kein manueller Refresh verkürzt die Messung. Ein stabiler Bestand muss ohne Wunschzeilen und ohne DOM-Neuaufbau geprüft werden. Ein Oberflächentimer beobachtet Reaktionspausen; verlorene Aktionsantworten werden getrennt geprüft. Physische Hörerclients und Produktion sind nicht Teil dieser lokalen Messung. Ergebnis: `build/live-studio/validation/studio-v2-packaged-latency.json`.

Die führenden Fachhandler verwenden echte Emulatorzustände. Der Adapter ersetzt ausschließlich die bereitgestellte Plattformhülle. Der Paket-Harness ersetzt Anmeldung, Mikrofon und Auswahldialoge am Prozessübergang; ID-Tokens kommen vom Auth-Emulator. Native Wiedergabe, PCM, FFmpeg und Source-Sockets bleiben tatsächlich. Das ist kein App-Check-/Middleware-, produktiver Knuddels-, Provider- oder Hörbarkeitsnachweis. Die vollständige Anwendung funktioniert im zusätzlichen gewöhnlichen Pakettest auch mit unabhängigem manuellem Streamprofil.

## FFmpeg, Icecast und Lizenzhinweise

FFmpeg ist Teil des fertigen Programms: EXE, alle benötigten DLLs und `LICENSE.txt` liegen unter `resources/audio-engine/ffmpeg`. Das SHA-256-Manifest prüft Archiv und Einzeldateien; `after-pack.cjs` prüft erneut die wirklichen Paketdateien und die nativen Lizenzhinweise. Die installierte App lädt FFmpeg nicht nach und braucht keine separate FFmpeg-Installation. Icecast wird nur für lokale Tests entpackt; es gibt keinen Icecast-Installationsschritt für Nutzer und keinen lokalen Server im Produktpaket. Vollständige Herkunft und mitgelieferte Hinweise: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Ramp je Deck

Der Studio-Leser und die Deckanzeige verwenden den [gemeinsam abgestimmten Ramp-Datenvertrag](../../../docs/RAMP-DATENVERTRAG.md); die Studio-Seite beschreibt [RAMP-STUDIO.md](RAMP-STUDIO.md). Die gemeinsamen Testvektoren liegen unter `project/contracts/ramp-v1.examples.json` im Repository-Stamm. Die Uhr zählt anhand der nativen Dateiposition; Pause, Seek, Cue-In und Überblendung besitzen keine zweite lokale Zeituhr. Fehlende oder unsichere Ergebnisse zeigen keine positive Sprechzeit. Der gemeinsame Aufnahmehash bindet eine Marke an die konkrete Audiospur. Die kanonische NAudio-Zeitbasis wurde mit derselben synthetischen MP3 unabhängig in Redaktion und Studio gegengeprüft; FFmpeg besitzt bei dieser Referenz einen anderen Ursprung und wird nicht pauschal umgerechnet.

Die gemeinsamen Datensätze, wirkliche ID3-Tags mit großen Coverdaten, Hashgrenzen, Offline-Cache und Aktualisierungen werden durch `test:ramp` geprüft, die bereichseigene Decoderreferenz `project/live-studio/project/contracts/ramp-clock-v1.json` durch `test:ramp-timing`. Das Vorliegen der Anzeige belegt noch keine erfolgreiche automatische Gesangserkennung oder produktive gemeinsame Verteilung; diese Komponenten bearbeitet die Musikredaktion separat. Eine manuelle Kontrolle aller Musikstücke wird durch die Studio-Anzeige nicht verlangt.

### Gemeinsamer Ramp-Integrationstest

`scripts/test-ramp-integration.cjs` beobachtet eine synthetische Empfängerkopie, die der wirkliche C#-Redaktionsabgleich über den führenden Auth-/Firestore-/Storage-/Functions-Demo-Emulator bearbeitet. Die Redaktion liefert das Testmanifest; dieses ist ausschließlich Prüfinstrumentierung und kein zusätzliches Produktdatenformat. Die Studio-Seite schreibt weder MP3 noch Katalog noch Dateitag.

Das Manifest enthält `schema: 1`, `recipientFile`, die vollständigen Vertragsobjekte `firstRamp` und `correctedRamp`, `stage` und zuletzt `producerProof` als absoluten Pfad zum tatsächlichen C#-Sync-Nachweis. Phasen sind `initial`, `first` und `corrected`. Bereitschaftsmarker unter `build/live-studio/test-work/ramp-shared-integration/` im Repository-Stamm nennen Empfängerdatei und Testkennung; die Redaktion muss beides prüfen, bevor sie den nächsten echten Abgleich startet. Beide Decks sind vor dem Korrekturschritt entladen, damit Windows-Dateisperren keinen unsicheren Austausch erzwingen.

Aufruf aus der Bereichswurzel, nachdem ein aktuelles geprüftes Paket und das gemeinsame Manifest vorliegen:

```powershell
$packageDirectory = '../../build/live-studio/ramp-integration-package/app'
$manifestPath = '../../build/live-studio/test-work/ramp-shared-integration/manifest.json'
npm --prefix project run verify:ramp-integration -- (Resolve-Path $packageDirectory).Path (Resolve-Path $manifestPath).Path
```

Geprüft werden der vorhandene taglose Bestand, der echte Ordnerwächter, erste und korrigierte Ramp, native Position, Pause und Seek in getrennten Decks sowie der lokale Ramp-Cache nach Neustart ohne entfernte Studioanfragen. Die Konto- und Mikrofonumgebung ist dabei ausdrücklich isoliert. Ein erfolgreicher Wiederanlauf des Ramp-Lesers belegt keine Offline-Firebase-Anmeldung: Die unveränderte Kontoanmeldung und das Laden des Cloudprofils können beim wirklichen Kaltstart Internet benötigen. Der Abschlussnachweis unter `build/live-studio/validation/` bindet den C#-Beleg per SHA-256. Ein Aufruf mit `--harness-smoke` prüft nur die Prüfvorrichtung und schreibt ausdrücklich einen getrennten Bericht; er ist keine Abnahme der gemeinsamen Verteilung oder Erkennungsqualität. Der Integrationslauf gehört wegen seiner tatsächlich benötigten Gegenstellen nicht zu `test:all`.

Die erweiterte Wiedergabeprüfung verwendet bytegleiche isolierte Kopien der empfangenen Aufnahme und eine unmarkierte Gegenprobe. Sie prüft echte native Überblendungsereignisse mit Cue-In, mehrere getrennte Positionswerte beider Decks, das Löschen der Ramp beim Trackwechsel und den Positionsneustart beim erneuten Laden. Die maßgebliche Dauer stammt aus der Audio-Engine; eine nominale FFmpeg-Dauer ist kein Ersatz für die NAudio-Dateiuhr. Empfangene Musikdateien und deren Tags werden nicht geändert.

Für die zusätzliche Abnahme einer tatsächlich automatisch ermittelten Marke wird `--require-automatic-reference` angehängt. Das Manifest enthält dann außerdem `analysisProof` als absoluten Pfad zum Analyse-/Stimmeinsatzreferenzbeleg. Der Test verlangt ein automatisches `estimated`-Ergebnis, lehnt ausdrücklich benannte Vertrags-/Trockenlaufmethoden ab und bindet den Analysebeleg per SHA-256. Sein Bericht heißt getrennt `build/live-studio/validation/ramp-automatic-reference-results.json`; eine allgemeine Erkennungsgenauigkeit wird daraus nicht abgeleitet. Die kontrollierte Sicht-/Wiedergabeprüfung einer bereits empfangenen Korrektur kann separat mit `--review-received` wiederholt werden, ohne den Synchronisationslauf oder die Datei zu verändern.

Dieser Modus verwendet standardmäßig Marker unter `build/live-studio/test-work/ramp-automatic-integration/`. Ein eindeutiger Wiederholungslauf gibt mit `--control-directory=` ein eigenes Verzeichnis innerhalb von `build/live-studio/test-work/` vor. Meldet der Producer im Testmanifest `stage: failed` mit `failure`, endet der Studio-Test unmittelbar mit dieser Diagnose. Regulär werden jede Empfängerphase und die tatsächliche Dateianzeige getrennt abgewartet. Das sind Teststeuerungsfelder, kein weiterer Musikdatenvertrag.

## Musikwünsche und lokale Positionen

Eine eindeutige Aufnahme wird direkt eingeplant. Bei mehreren Aufnahmen öffnet sich eine einzige Auswahl; eine laufende Auswahl bleibt bei Hintergrundänderungen erhalten. Bereits in der normalen Musikwarteschlange enthaltene Kandidaten zeigen ihre tatsächlichen Plätze; laufende Decks werden getrennt erkannt. Die Positionsaktion fokussiert die echte Warteschlangenzeile. Weicht die lokale Spielreihenfolge von der bestätigten Wunschreihenfolge ab, erhalten die betroffenen Wünsche einen konkreten Hinweis. Unbekannte Positionen werden nicht erfunden. Keine automatische Sortierung und keine unbestätigte gemeinsame Statusänderung.

`wish-recording-match.js` besitzt den Aufnahmevergleich und normalisiert ausschließlich Vergleichsschlüssel: Unicode, Groß-/Kleinschreibung, Akzente, Apostrophe, `&`/`and` und `ft`/`feat`/`featuring`. `live-studio-wishes.js` verbindet ihn mit Wunschprojektion und Abgleichsteuerung. Beide Feldreihenfolgen werden indiziert; Titelwortgrenzen und Versionszusätze bleiben erhalten. Kleine Schreibfehler einschließlich Buchstabendrehern liefern getrennte `suggestions`, keine automatisch gebundenen `candidates`. Bei einem vollständig passenden Feld sind je nach Länge ein beziehungsweise zwei Schreiboperationen im anderen Feld zulässig. Bei Fehlern in beiden Feldern begrenzt ein gemeinsames unverändertes Wort die Suche. Ohne hinreichende Ähnlichkeit wird kein Treffer erfunden. Vorschläge erscheinen direkt am Wunsch mit „Aufnahme prüfen“ und bleiben aus dem Fehlbestand heraus; auch ein einzelner Vorschlag verlangt die Aufnahmebestätigung. Erst die bestätigte Auswahl bindet ihn über die bestehende Wunschaktion. Originaltexte, Musikdateien und Tags bleiben unverändert.

Jede Wunschzeile trennt Titel, Herkunft/Wunschsteller und Status/Bedienung in drei Bereiche; lange Texte umbrechen. Die Positionsschaltfläche nennt die tatsächlichen Plätze ohne doppelte Warteschlangenbeschriftung. Decktexte verwenden größere Theme-Schriften und einen begrenzten, bei sehr langen Angaben scrollbar zugänglichen Bereich zwischen Deckkopf und Wiedergabereglern. Der Sendebutton zeigt in jedem Zustand genau ein SVG und eine Beschriftung, auch bei schmalen Fenstern mit zugänglichem Namen.

`test:firebase-profile` enthält die Schreibvarianten-, Tippfehler-, Mehrdeutigkeits- und Negativfälle. `test:studio` prüft über `studio-wish-readability-checks.cjs` die wirkliche Oberfläche mit langen Namen, beiden Modi, kleinen Fenstern und 150 Prozent Zoom; `studio-header-button-checks.cjs` prüft vier Sendebuttonzustände. Tippfehlervorschläge dürfen beim Öffnen der Auswahl weder eine Cloudaktion noch eine Queuebindung erzeugen. Die größeren Wunschzeilen dürfen bei begrenzter Höhe scrollen; der letzte Eintrag bleibt erreichbar.

`live-studio-wishes.js` hält Vergleichsergebnisse nur für aktuell projizierte Wunschtexte am jeweiligen Bibliotheksindex. Positionsmeldungen verwenden diese Ergebnisse erneut; jeder Indexaufbau verwirft sie. Entfernte Wünsche, Kontowechsel und neue Musikbestände behalten keinen alten Treffer als maßgeblich.

„Annehmen“, „Vorbereitung“ und „Gespielt“ stehen passend zum bestätigten Zustand mit Icons direkt beim Wunsch. Bestätigungen und Fehler bleiben dort. Lokale Erkennung ersetzt keinen Firebase-Beleg; historische laufende und entfernte Wünsche werden nicht automatisch als gespielt behandelt. Kontowechsel und entfernte Wünsche verwerfen den vorherigen Anzeigestand. [WISH_SYNC.md](WISH_SYNC.md) beschreibt den gemeinsamen Regievertrag.

## README-Vorschau erneuern

```powershell
npm --prefix project run screenshots
```

`scripts/studio-preview.cjs --screenshots` rendert die echte Oberfläche verborgen im Offscreen-Fenster mit synthetischem Musikbestand ohne öffentliche Sendung und schreibt die README-Aufnahme nach `build/live-studio/test-work/readme-candidate.png` im Repository-Stamm. Die Positionsansicht entsteht im Studio-Test als `studio-wish-positions-dark.png` beziehungsweise `-light.png` unter `build/live-studio/test-work/`. Geeignete Aufnahmen visuell prüfen und anschließend nach `project/docs/screenshots/` übernehmen; die bestehende Aufnahme vorher über den Papierkorb ersetzen. Keine Aufnahme des aktiven Nutzerdesktops und keine realen Konten oder Musikdateien verwenden.

## Daten und Schnittstellen

Lokale Profile, Warteschlangen, Bibliothekscaches und die geschützte Firebase-Sitzung liegen unter `%APPDATA%\mischwerk`. Zur privaten Sicherung die App vollständig beenden und den Ordner sichern; Musik liegt getrennt in den gewählten Ordnern. Update und Deinstallation erhalten die Profile. Eine Wiederherstellung geschützter Geheimnisse auf einem fremden Windows-Konto ist damit nicht zugesagt.

Die Cloud überträgt Profile und Titelzuordnungen, keine Musikdateien. Der persönliche SPCast-Zugang im geschützten `djAccess/server`-Dokument ist für die dafür berechtigten Konten lesbar; zusätzliche manuelle Serverprofile verwenden clientseitige Passwortverschlüsselung. `preload.js` begrenzt die Oberflächenschnittstelle; Hauptprozess und Engine kommunizieren über JSON-Zeilen. Signalweg und Messgrenzen: [AUDIO_PIPELINE.md](AUDIO_PIPELINE.md).

## Deklarierte Testwerkzeuge

`project/tooling/firebase/package.json` und seine Lockdatei legen Firebase CLI 15.36.0 einschließlich der geprüften transitiven Sicherheitskorrekturen fest. `prepare-test-tools.ps1` installiert diesen Stand reproduzierbar unter `build/live-studio/test-tools/` im Repository-Stamm und verlangt auch dort einen Audit ohne Befunde. Damit hängt der lokale Build nicht von einer versteckten globalen Firebase-Installation ab. Die angehobenen Auflösungen betreffen ausschließlich das Testwerkzeug; die Demo-Emulatorprüfung bestätigt den benötigten Arbeitsweg. Produktionsbereitstellungen sind kein Bestandteil dieses Werkzeugs.

## GitHub-Prüfung und Veröffentlichung

`.github/workflows/live-studio-windows.yml` prüft Hauptbranch, Pull Requests und manuelle Läufe mit synthetischer Konfiguration. `.github/workflows/live-studio-release.yml` baut mit der öffentlichen Clientkonfiguration und veröffentlicht ausschließlich bei einem Tag `live-studio/v<Produktversion>`; ein manueller Lauf veröffentlicht nichts. Beide rufen `./project/live-studio/project/build.ps1` vom Repository-Stamm mit der Ausgabe `build/live-studio/ci-release` auf. Artefakte gelten einen Tag; die gemeinsame Bereinigung `.github/workflows/repository-artifact-cleanup.yml` behält je Bereich nur den neuesten vollständigen Erfolg. Alle externen Actions sind an volle Commit-SHAs gebunden.

Das Secret `MISCHWERK_FIREBASE_CONFIG_JSON` enthält öffentliche Clientfelder, keine Passwörter. Eigene Forks verwenden ihre eigenen Eingaben und ihr eigenes `github.repository`. Private Quellzugänge werden nicht mitgeklont. Veröffentlichung, Tag-Änderungen und Änderungen der Sichtbarkeit benötigen jeweils einen eigenen Auftrag.

## Tatsächlich empfangene freie Genres zusätzlich prüfen

Der Pakettest `scripts/test-packaged-app.js` akzeptiert eine bereichsübergreifende Eingabe aus der Musikredaktion: `--genre-reference=<absoluter Pfad>` nennt eine MP3, die der wirkliche C#-Empfänger der Musikredaktion in deren isoliertem Prüfbereich unter `build/musikredaktion/` im Repository-Stamm erzeugt hat; der zugehörige Producerbeleg liegt daneben. Andere Orte lehnt der Test ab. `--genre-reference-only` führt ausschließlich diese gezielte Prüfung aus. Der Modus übernimmt eine bytegleiche Lesekopie in den eigenen Arbeitsordner unter `build/live-studio/test-work/`, prüft die beiden echten Genrewerte über Ordnerwächter, Filter, Oberfläche, Playlist und Cache-Neuladen und bindet Quelle sowie Producerbeleg per SHA-256. Ergebnisse: `build/live-studio/validation/open-genres-received-results.json` samt Aufnahme. Er schreibt weder in den Empfängerbestand noch in persönliche Musik. Ohne diesen Parameter benötigt der Pakettest keine Eingabe aus der Musikredaktion; die generische Paketprüfung im Installerbau bleibt eigenständig ausführbar.

### Interaktive Designvorschau und Liveinfos

`npm --prefix project run preview` öffnet das bestehende Studio mit einem isolierten Profil, synthetischer Bibliothek und simuliertem Audio. Es startet keine Sendung und verändert keine persönlichen Daten. Der Uhrklick öffnet das echte separate Liveinfo-Fenster; ausschließlich dafür werden DWD-ICON-Prognosen über Open-Meteo und die thematisch passenden RSS-Feeds von Tagesschau beziehungsweise Deutschlandfunk abgerufen. Ein Installer ist hierfür nicht erforderlich.

`npm --prefix project run test:live-info` prüft Größenbegrenzung, Quellenausfälle, Temperaturwerte und Vorhersagetage der DWD-Deutschlandübersicht und den Abrufcache. `node project/scripts/test-studio-runtime.js --surface-only` prüft zusätzlich das wirkliche Liveinfo-Fenster mit isolierten Feedantworten, sichere Feedlinks, Nachrichtenfilter, acht Wetterstädte ohne äußeren Rollbalken und Themewechsel. Die Oberflächenprüfung umfasst außerdem Mausziehen an Spaltengrenzen, Speicherung, Profiltrennung und Zurücksetzen. Die Feedquellen sind in `src/live-info-service.js` festgelegt, Fenster und IPC in `src/main-live-info.js`; `live-info.js` rendert ausschließlich Texte und Links. Die Farbwerte kommen aus dem vorhandenen Theme-System.
