# Entwicklung, Prüfung und lokaler Release

Die folgenden Befehle beginnen in `project/android-radio` des gemeinsamen Repositories. Temporäre Ausgaben des Bereichs liegen im gemeinsamen Stamm unter `build/android-radio/`, APK-Pakete unter `build/android-radio/dist/`.

## Voraussetzungen

Der dokumentierte lokale Weg verwendet Windows, PowerShell, Git, JDK 21,
Node.js 22 mit npm, Python 3.11 oder neuer und das Android SDK mit
`platforms;android-36.1`, `build-tools;36.0.0`, Platform Tools und Emulator.
`JAVA_HOME` verweist auf JDK 21, `ANDROID_HOME` auf das eigene Android SDK.
`java`, `node`, `npm` und `python` müssen über `PATH` verfügbar sein. Der
prüfsummengesicherte Gradle-Wrapper lädt Gradle 9.4.1 selbst. Für die normale
Entwicklung werden weder Release-Schlüssel noch GitHub-Secrets benötigt.

Das private Repository setzt für den Klon eigenen Repository-Zugriff voraus.
Ein Fork übernimmt keine Secrets. Produktive Firebase-Rechte sind davon getrennt.
Alle nachfolgenden Aufrufe beginnen im Repository-Stamm.

## Frischer Arbeitsstand

```powershell
git clone https://github.com/PolaroidK/Knuddels.git
cd Android-Radio-MischWerk
npm ci --prefix project/tools --ignore-scripts --no-audit --no-fund
npm ci --prefix project/firebase/functions --ignore-scripts --no-audit --no-fund
npm ci --prefix project/firebase/functions-read --ignore-scripts --no-audit --no-fund
npm ci --prefix project/firebase/functions-publish --ignore-scripts --no-audit --no-fund
npm --prefix project/tools run check
.\project\gradlew.bat -p project :core:model:test testDebugUnitTest lintDebug verifyModuleDependencies :android:assembleDebug :wear:assembleDebug
```

Die Ausgaben liegen unter `build/android-radio/android/` und `build/android-radio/wear/`. Die Debug-Apps
benötigen keine `keystore.properties`. Ohne Firebase-Clientdatei bleiben echte
Firebase-Funktionen unkonfiguriert; das ist keine vollständige Release-Ausgabe.
Synthetische Appdaten werden ausdrücklich über `-PpublicRadio.usePreviewData=true`
aktiviert. Auf einem eigenen Emulator kann die App über `adb install -r` mit der
jeweiligen `*-debug.apk` installiert werden. Kein vorhandenes Gerät ungefragt übernehmen.

Die sichere Homepage-Demo startet mit
`project/tools/Open-HomepagePreview.ps1 -Demo` unter
`http://127.0.0.1:18765/preview/`. Alternativ läuft `node project/tools/serve-web.cjs`
im Terminal. Das Terminal beendet mit Strg+C den Server. Die normale Vorschau
veröffentlicht nichts. Live-Redaktionsmodi können dagegen nach Anmeldung echte
Daten schreiben; sie gehören nicht zum regulären Testlauf.

## Firebase und Web isoliert prüfen

Der Werkzeugbaum verwendet den vorhandenen privaten `@mischwerk/node-gyp-glob`-Adapter für die zwei festen `node-gyp`-Dateimuster `build/*.sln` und `build/*.mk`. Nur die Abhängigkeit `node-gyp → tinyglobby` wird darauf gebunden. Der tatsächliche Paketname bleibt ehrlich; es wird kein behobener `picomatch`-Release vorgetäuscht. So entfällt die indirekte, laut [GHSA-fc5q-39xc-vjpf](https://github.com/advisories/GHSA-fc5q-39xc-vjpf) verwundbare Globparserkette aus den Entwicklungswerkzeugen. Unbekannte Muster und Optionen werden vor Dateizugriff abgewiesen. `node --test project/tools/node-gyp-glob.test.cjs` prüft die wirkliche Auflösung im installierten Verbraucher, Dateisemantik und auf Windows zusätzlich den echten Solution-/Make-Verbraucherzweig. Der normale Check führt diese Fälle ebenfalls aus. Der unveränderte CI-Auditgrenzwert ist `high`; verbleibende moderate Hinweise sind weiterhin sichtbar. Produktive Functions-Lockdateien werden durch diesen Werkzeugfix nicht verändert.

Der neue Studiovertrag wird zusätzlich mit `npm --prefix project/tools run test:studio-v2` gegen echte lokale Auth-/Firestore-Emulatoren geprüft. `node project/tools/test-studio-v2.cjs --isolated` verwendet ein getrenntes Demo-Projekt und andere Ports. Einen laufenden gemeinsamen Integrationsslot niemals mit Seed-/Resettests im selben Namensraum überschreiben. `--serve` und der kontrollierte lokale Migrationsweg stehen im [führenden Studiovertrag](STUDIO_BROADCAST_CONTRACT.md). Diese Befehle veröffentlichen nichts.

```powershell
npm --prefix project/tools exec -- playwright install chromium
npm --prefix project/tools run test:release
npm --prefix project/tools run test:signing
npm --prefix project/tools run test:maintenance
npm --prefix project/tools run test:local-firebase
npm --prefix project/tools run test:preview-data
npm --prefix project/tools run test:content
npm --prefix project/tools run test:charts
npm --prefix project/tools run test:rules
npm --prefix project/tools run test:team-firebase
npm --prefix project/tools run test:charts-firebase
npm --prefix project/firebase/functions test
npm --prefix project/firebase/functions-read test
npm --prefix project/firebase/functions-publish test
npm --prefix project/tools run test:web
```

Browserprüfungen benötigen den Port 18765 exklusiv. Einen selbst gestarteten
Vorschauserver vorher beenden. Die Firebase-Werkzeuge starten eigene lokale
Emulatoren und verwenden synthetische Demo-Projekte. Java 21 muss auch dabei
aktiv sein. Die Inhaltsintegration mit dem nativen Client startet mit
`node project/tools/test-android-content.cjs`. Sie verwendet eine eigene
unsichtbare Android-Instanz und lokale Firebase-Emulatoren.

Abhängigkeiten je Paket mit `npm audit --audit-level=high --prefix <Paketpfad>`
prüfen. Die vorhandenen mittelschweren Befunde und ihre tatsächlichen Aufrufwege
stehen in [REFERENCE.md](REFERENCE.md). Keine ungeprüften Zwangsupdates durchführen.

## Vorschauaufnahmen

Für den eingebetteten APK-Store-Vertrag gelten die ergänzenden
[Quellen, sechs frischen Emulatoraufnahmen und Paketprüfungen](ANDROID_STORE_ASSETS.md).
`-Pscreenshot.storeOnly=true` wählt die kurze frische Store-Aufnahme; ohne diese
Eigenschaft bleibt der vollständige bisherige Aufnahme- und Funktionsweg erhalten.

Für Smartphone-Aufnahmen ein eigenes Android-AVD einrichten, zum Beispiel über
Android Studio Device Manager mit API 36 und Google APIs. Der vorhandene Task
verwendet standardmäßig `Pixel_9_Pro_XL`; andere Namen werden mit
`-Pscreenshot.avd=EIGENER_AVD_NAME` angegeben. Er braucht 6 GB Emulator-RAM.
Wear benötigt eine eigene runde Wear-OS-AVD mit Google APIs, API 33 oder neuer,
standardmäßig `Codex_RadioWear_Verification`; abweichende Namen mit
`-Pwear.avd=EIGENER_WEAR_AVD_NAME` übergeben. SDK-Systembilder und diese AVDs sind
rechnerabhängige Voraussetzungen und werden nicht mitgeklont.

```powershell
.\project\gradlew.bat -p project captureStoreScreenshots '-PpublicRadio.usePreviewData=true'
.\project\gradlew.bat -p project verifyWearEmulator
npm --prefix project/tools run capture:web
```

Die Aufgaben nutzen ausschließlich eigene unsichtbare, schreibgeschützte
Emulatorinstanzen und künstliche Daten. Sie greifen nicht auf das Samsung zu.
Android-Aufnahmen umfassen Audio-/Navigation, Bedienung, kleine und große
Ansichten sowie echte Dialogfenster bei sechs Größen-/Schriftkonfigurationen.
Wear wird zusätzlich auf dem eigenen Wear-OS-System mit zehn Fällen geprüft.
Aktuelle Aufnahmen stehen unter `project/docs/screenshots/`; ersetzte gewöhnliche
lokale Aufnahmen werden erst nach erfolgreicher Neuerzeugung in den Papierkorb
verschoben. Gehostete CI-Runner bereinigen eigene temporäre Jobdateien nach dem
Runner-Vertrag. Eine Emulatoraufnahme belegt keine physische Kopplung oder
hörbare Bluetooth-Ausgabe.

## Lokaler Release

App und Wear tragen die gemeinsame Version aus `gradle.properties`
(`release.versionName`/`release.versionCode`). Bestehender Release, erwartete Asset-Prüfsummen und Signieridentität werden vor
einer Ersetzung abgeglichen. Gleiche Versionsnummern allein belegen keine
Bytegleichheit und erteilen keine neue Freigabe für spätere Ersetzungen.

Der vollständige lokale Release braucht die Radio-MischWerk-Firebase-Clientdatei
unter `project/android/google-services.json` sowie den bestätigten Solvex-Schlüssel.
Die Datei ist Clientkonfiguration und kein privater Serverschlüssel. Berechtigte
Projektmitglieder laden sie aus den Firebase-Projekteinstellungen für die
bestehende Android-App `de.solvex.radiomischwerk`. Dazu sind eigene Firebase-
Leserechte erforderlich; ein Repo-Klon verleiht diese Rechte nicht. Der Build
prüft die genaue bestehende Projekt-/App-Kennung. Fremde Projekte oder Fakewerte
sind kein offizieller MischWerk-Release. Details: [Firebase-Einrichtung](../FIREBASE_ANDROID_SETUP.md).

Mit vorhandener lokaler Konfiguration:

```powershell
project/tools/Build-Release.ps1 -SkipReleaseExport
```

Ohne vorhandene Schlüsseldatei, mit dem Passwort der mitgelieferten GPG-Sicherung:

```powershell
python project/signing/build-signed-release.py
```

Dieser zweite Aufruf fragt nur das Sicherungspasswort ab. Schlüssel, Alias und
Keystore-/Schlüsselpasswörter werden aus der Sicherung in einem geschützten
temporären Bereich bereitgestellt. Danach läuft derselbe `Build-Release.ps1`-
und Gradle-Weg. Auch bei Fehlern werden entschlüsselte Geheimniskopien ohne
Papierkorb entfernt. GnuPG muss bereitstehen; vollständiger Weg und CI-Ersatzwerte:
[Signierung](../signing/SIGNING.md).

Beide Wege prüfen JVM-Tests, Debug-/Release-Lint, Modulgrenzen, Signatur,
Paketidentität, Version und Mindest-SDK. Fehlende/falsche Firebase-Konfiguration,
Emulatorziele, eine falsche Functions-Region oder fehlende Release-Signierung
verhindern das Packen. Auch direkte Gradle-Paketierungsaufgaben prüfen vorab
die tatsächliche Zertifikatidentität und den Zugriff auf den privaten Schlüssel.
Ausgaben sind ausschließlich:

- `build/android-radio/dist/android/Radio MischWerk_<Version>_APP.apk`
- `build/android-radio/dist/wear/Radio MischWerk_<Version>_WATCH.apk`

`packageAndroidRelease` und `packageWearRelease` gleichen ihr Zielverzeichnis ab;
dort liegt danach nur das APK der aktuellen Version aus `gradle.properties`.

Beide Release-Module aktivieren `isMinifyEnabled` und `isShrinkResources` mit
`proguard-android-optimize.txt`. AGP 9.2.1 verwendet damit R8 im Full Mode und
integrierte Ressourcenoptimierung. Es werden keine pauschalen Keep-Regeln ergänzt.
Die neuere gemeinsame `optimization.enable`-DSL benötigt hier noch eine
experimentelle Freischaltung und wird deshalb nicht verwendet.
`verify_r8_apk.py` gleicht den R8-Marker jeder Release-DEX mit dem Mapping genau
dieses Builds ab und prüft die effektiven Regeln sowie den Ressourcenbericht.
Build-Protokolle müssen die ausgeführten `minifyReleaseWithR8`- und
Ressourcenoptimierungsaufgaben beider Module belegen. Die Mapping-Dateien unter
`build/android-radio/<Modul>/outputs/mapping/release/` gehören zur internen Fehlerdiagnose und
werden nicht als Nutzerdownloads veröffentlicht.

Die tatsächlichen signierten Release-APKs lassen sich zusätzlich getrennt auf
eigenen unsichtbaren Emulatorinstanzen prüfen:

```powershell
python project/tools/verify_release_runtime.py --module android
python project/tools/verify_release_runtime.py --module wear
```

Der Smartphone-Prüfweg öffnet Start, Team, Sendeplan und Historie, bestätigt den
PLAYING-Zustand der Live-Mediensitzung, Hintergrunddienst und anschließendes Stoppen.
Wear prüft den ungekoppelten Player und die Statusseite. Beide Wege prüfen den
Prozess und Absturzpuffer. `--apk PFAD` wählt eine konkrete APK, etwa den späteren
GitHub-Download. Die vorhandenen AVDs und SDK-Werkzeuge sind Voraussetzung;
`--avd NAME` wählt eine eigene passende AVD, `ANDROID_AVD_HOME` bei Bedarf deren Ablage.
Für Wear wird standardmäßig die Host-Grafik, für Smartphone SwiftShader verwendet;
Vulkan bleibt in diesen Prüfinstanzen deaktiviert. `--gpu swangle` beziehungsweise
`--gpu swiftshader` wählt bei Bedarf einen anderen vorhandenen Grafikweg.
Persönliche Geräte bleiben unberührt. Laufprotokolle, Hierarchien und Aufnahmen
liegen unter `build/android-radio/r8-release-check/`. Das belegt weder physische Kopplung noch
hörbare Bluetooth-Ausgabe; kontogebundene Schreibaktionen werden nicht ausgelöst.

Der lokale Aufruf veröffentlicht nichts und benötigt keine GitHub-Secrets.
Bei einer ausdrücklich beauftragten persönlichen Auslieferung exportiert
`Build-Release.ps1` ohne `-SkipReleaseExport` zusätzlich nach
`<Dokumente>/Releases/Android/Radio MischWerk/App` beziehungsweise `Watch`.
`<Dokumente>` ist der über Windows ermittelte Dokumente-Ordner (Known Folder,
auch bei Umleitung); dasselbe gilt für `publishAndroidRelease` und
`publishWearRelease`. `-ExportDirectory` beziehungsweise `release.exportDir`
wählt einen eigenen Ablageort. Die Dateien unter `build/android-radio/dist/`
und die Exportdateien müssen bytegleich sein. Ein später beauftragter GitHub-
Release benötigt zusätzlich den Abgleich mit den tatsächlich veröffentlichten APKs.

## CI und Veröffentlichungsgrenzen

Android-CI prüft beide Apps ohne private Schlüssel; Firebase-/Web-CI prüft alle
drei Codebases, Regeln und Browser. Der Signierworkflow wird manuell zum Prüfen
oder bei `v*`-Tags gestartet. **Nur ein Tag-Push** kann seinen nachfolgenden
Veröffentlichungsjob starten. Secrets, Namen und Fork-Einrichtung stehen in der
[Signieranleitung](../signing/SIGNING.md). Die Linux-CI verwendet dieselben
Gradle-Prüf- und Paketierungstasks; Windows ergänzt über PowerShell die lokale
Ablage und deren Bytevergleich. Weder der lokale Release noch diese Anleitung
lösen einen Push, Upload oder einen Workflowlauf aus.

Actions-Artefakte sind kurzlebig: ein Tag Höchstdauer, Schutz aktiver Läufe und
Übergaben, ausschließlich vollständige erfolgreiche Builds als Nachfolger.
Release-Dateien sind davon getrennt. Die lokale Bereinigungsprüfung verwendet
synthetische API-Antworten; eine gespeicherte Workflowdatei beweist keinen echten
GitHub-Lauf. Die Ausführung der geänderten Workflows muss am tatsächlich hochgeladenen
Commit separat geprüft werden.

Homepage-Vorschau und Hosting-Ausgabe bleiben getrennt. Der bewusste Weg für
Vorbereitung, Veröffentlichung und Rücknahme steht unter
[Hosting](../firebase/hosting/HOSTING.md). Geteilte Callables, Auth-/App-Check-
Verträge und produktive Daten werden durch eine lokale Prüfung nicht verändert.


## Hinweise zu den Aufnahme- und Prüfwegen

Der unsichtbare Smartphone-Aufnahmeweg prüft die tatsächlich vorhandene Anzahl
der `ContentLayoutTest`-Fälle. Die Wear-Hierarchieaufnahme hält Systemanimationen
ausschließlich auf ihrer kurzlebigen Prüfinstanz an; die vorherigen synthetischen
Funktionstests prüfen die normale Darstellung. Der Wear-Prüfweg verwendet den vom
installierten Emulator unterstützten `swiftshader`-Renderer und 2 GB RAM. Die
synthetischen Wear-Tests steuern die Animationsuhr auch bei gestopptem Audio, da
die Goldreflexe unabhängig von der Wiedergabe laufen.

Der Smartphone-Halotest misst den zusätzlichen Lichtanteil gegen dieselbe
unbeleuchtete Materialfläche; die warme Textur selbst ist keine neutrale
Farbreferenz. Die Kantenprüfung vergleicht linke und rechte Außenkante von Player
und Seitenkopf direkt in der echten Compose-Aufnahme. Reine Materialgeometrie liegt
in `RadioWorkshopGeometry.kt` beziehungsweise `workshop-geometry.js`; native und
Web-Darstellung verwenden die tatsächlich gemessenen freien Flächen.

Physische Online-Abnahme des Release-Builds mit App Check, gekoppelte Uhr,
Bluetooth/Headset und hörbare Ausgabe bleiben von isolierten lokalen Tests
getrennte Nachweise.

## Weiterführende Verträge

[Bedienung](USAGE.md) · [Technische Referenz](REFERENCE.md) ·
[Android-Inhalte](ANDROID_CONTENT_SYNC.md) ·
[Android-Sendeplanredaktion](ANDROID_SCHEDULE_EDITOR.md) ·
[Homepage-Inhalte](HOMEPAGE_CONTENT.md) · [Layout](HOMEPAGE_LAYOUT.md) ·
[Team](HOMEPAGE_TEAM.md) · [Charts](HOMEPAGE_CHARTS.md) ·
[Ressourcen](../assets/ASSETS.md)
