# Entwicklung, Prüfung und lokaler Release

Die folgenden Befehle beginnen in `project/android-radio` des gemeinsamen Repositories. Temporäre Ausgaben des Bereichs liegen im gemeinsamen Stamm unter `build/android-radio/`, geprüfte signierte APKs unter `build/android-radio/delivery/`.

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
Alle nachfolgenden Aufrufe beginnen in der Bereichswurzel `project/android-radio`.

## Einrichtung

```powershell
git clone https://github.com/PolaroidK/Knuddels.git
cd Knuddels/project/android-radio
npm ci --prefix tools --ignore-scripts --no-audit --no-fund
npm ci --prefix firebase/functions --ignore-scripts --no-audit --no-fund
npm ci --prefix firebase/functions-read --ignore-scripts --no-audit --no-fund
npm ci --prefix firebase/functions-publish --ignore-scripts --no-audit --no-fund
```

## Aufbau

Produktbestandteile, Zuständigkeiten und Modulgrenzen beschreibt die
[technische Übersicht](ARCHITEKTUR.md).

Die Gradle-Wurzel ist die Bereichswurzel. Gradle-Module: `:app` (Smartphone und Tablet, `app/`),
`:wear` (Wear OS, `wear/`) und die Bibliotheksmodule `:core-design`, `:core-model`, `:core-station`,
`:core-relay`, `:core-playback`, `:core-player-ui`, `:core-player-wear-ui` und `:core-wishbox` in
gleichnamigen Ordnern.

Abhängigkeiten stehen in `gradle/libs.versions.toml`, dort auch die bereichseigenen Plattformwerte
`wearMinSdk`, `compileSdkMinor` und `jdk`. Die gemeinsamen Plattformwerte (`minSdk`, `compileSdk`,
`targetSdk`, Java-Version) und die Grundtest-Bibliotheken kommen aus dem Stamm-Katalog
[`project/gradle/android.versions.toml`](../../gradle/android.versions.toml), den
`settings.gradle.kts` als `androidCommon` einbindet. App und Watch binden die Bausteine
`project/gradle/android-grundtest.gradle`, `android-release.gradle` und `android-store-inhalte.gradle` ein
(Store-Inhalte im Paket, siehe [Store-Inhalte](ANDROID-STORE-INHALTE.md)).

## Bauen

```powershell
.\gradlew.bat :core-model:test testDebugUnitTest lintDebug verifyModuleDependencies :app:assembleDebug :wear:assembleDebug
```

Die Ausgaben liegen unter `build/android-radio/app/` und `build/android-radio/wear/`. Die Debug-Apps
benötigen keine Signierdaten. Ohne Firebase-Clientdatei bleiben echte
Firebase-Funktionen unkonfiguriert; das ist keine vollständige Release-Ausgabe.
Synthetische Appdaten werden ausdrücklich über `-PpublicRadio.usePreviewData=true`
aktiviert. Auf einem eigenen Emulator kann die App über `adb install -r` mit der
jeweiligen `*-debug.apk` installiert werden. Kein vorhandenes Gerät ungefragt übernehmen.

### Homepage-Vorschau starten

Die sichere Homepage-Demo startet mit
`tools/Open-HomepagePreview.ps1 -Demo` unter
`http://127.0.0.1:18765/preview/`. Alternativ läuft `node tools/serve-web.cjs`
im Terminal. Das Terminal beendet mit Strg+C den Server. Die normale Vorschau
veröffentlicht nichts. Live-Redaktionsmodi können dagegen nach Anmeldung echte
Daten schreiben; sie gehören nicht zum regulären Testlauf.

## Prüfen

Struktur- und Quellprüfung (`tools/check-structure.cjs` nutzt die gemeinsame Strukturprüfung
`project/tools/check-area-structure.cjs`):

```powershell
npm --prefix tools run check
```

### Android-Teststufen

| Stufe | Aufruf |
| --- | --- |
| 1 und 2 | `.\gradlew.bat :core-model:test testDebugUnitTest lintDebug verifyModuleDependencies`; `testDebugUnitTest` enthält den gemeinsamen Grundtest (Baustein android-grundtest) für App und Watch |
| 3 | `.\gradlew.bat :core-model:test testDebugUnitTest -Pfunktionen --tests '*.funktionen.<einheit>.*'` für die von `python -B ../tools/select_tests.py` gewählten Einheiten aus [`testplan.json`](../testplan.json); ohne `-Pfunktionen` laufen die Funktionstests nicht mit |
| 4 | Gerätetests aus `app/src/androidTest` und den Modulen mit `connectedDebugAndroidTest` auf dem eigenen Emulator |

Der Grundtest startet App beziehungsweise Watch in Robolectric, führt die Kernaktion aus und prüft das
Ergebnis vor und nach dem Neustart: Die App sendet einen Musikwunsch über den Debug-Wunsch-Fake und
behält ihn als eigenen Wunsch (`app/src/test/.../WunschKernaktion.kt`); die Watch löst ohne gekoppeltes
Smartphone keine Wiedergabe aus (`wear/src/test/.../FernsteuerungKernaktion.kt`, mit einem Testersatz der
Wear-Systembibliothek unter `wear/src/test/java/com/google/android/wearable/compat/`). Beide Kernaktionen
schalten die Systemanimationen ab, damit endlose Oberflächenanimationen den Robolectric-Looper nicht blockieren.
Kernmodule enthalten nur Funktionstests; ohne `-Pfunktionen` schließt sie `project/gradle/funktionstests.gradle` (Baustein
android-grundtest) aus, ohne dass Gradle den leeren Lauf als Fehler wertet. Funktionstests liegen im Paket
`de.solvex.radiomischwerk.funktionen.<einheit>`; alle Funktionstests auf einmal laufen mit
`.\gradlew.bat :core-model:test testDebugUnitTest -Pfunktionen`.

Abhängigkeiten je Paket mit `npm audit --audit-level=high --prefix <Paketpfad>`
prüfen. Keine ungeprüften Zwangsupdates durchführen.

### Teststufen der npm-Pakete

Alle npm-Pakete des Bereichs folgen dem gemeinsamen Testmodell (Baustein npm-tests, Runner
`project/tools/test-runner.mjs`, ausschließlich `node:test`) mit Stufenordnern unter `tests/` des Pakets.
Das Werkzeugpaket `tools/`:

| Stufe | Ordner | Aufruf |
| --- | --- | --- |
| 1 | `tests/grundlagen/` | `npm --prefix tools test` (zusammen mit Stufe 2) |
| 2 | `tests/grundtest/` | Hörercharts im lokalen Vorschaudienst: zwei Browser stimmen ab, der Dienst startet neu und behält Stimmen und Einstellungen |
| 3 | `tests/funktionen/<einheit>/` | `npm --prefix tools run test:changed` wählt die geänderten Einheiten aus [`testplan.json`](../testplan.json) und startet dafür eigene Auth-, Firestore- und Storage-Emulatoren (`tools/firebase-emulators.cjs`, Projekt `demo-android-radio`, JDK 21) |
| 4 | `tests/abnahme/` | `npm --prefix tools run test:acceptance` unter eigenen Emulatoren (Projekt `demo-studio-operator-guard`): Betreiberfreigaben, Browserprüfungen der Homepage (`tests/abnahme/web/`, Profile desktop und mobile), Teamprofile mit Neustart (`team-firebase.cjs`) und Hörercharts (`test-listener-charts-firebase.cjs`) gegen jeweils eigene Emulatoren mit Functions |

Die Einheit `regeln` (Stufe 3) enthält die Firestore- und Storage-Regeltests, den Studiovertrag und die drei
Wunschaktionen gegen die echten Emulatoren. Gemeinsame Testhilfen liegen in `tests/hilfen/`: `browser.cjs`
führt die Browserprüfungen mit `node:test` und der Playwright-Bibliothek aus (Vorschauserver auf Port 18765,
den parallele Testdateien über eine Sperrdatei nacheinander nutzen), `eigene-emulatoren.cjs` startet die
Prüfwerkzeuge mit eigenen Emulatoren, dazu die Fixtures `editor.fixture.cjs` und `homepage.fixture.cjs`.

Die vier Functions-Codebases unter `firebase/` (Einheiten `backend`, `station-read`, `knuddels-relay`,
`desktop-admin`) haben nur Funktionstests unter `tests/funktionen/<einheit>/`: `npm test` besteht dort mit
Hinweis, `npm run test:changed` führt die Einheit nach Änderung aus, `npm run test:all` alle Fälle.

### Firebase und Web isoliert prüfen

Der Werkzeugbaum verwendet den vorhandenen privaten `@mischwerk/node-gyp-glob`-Adapter für die zwei festen `node-gyp`-Dateimuster `build/*.sln` und `build/*.mk`. Nur die Abhängigkeit `node-gyp → tinyglobby` wird darauf gebunden. Der tatsächliche Paketname bleibt ehrlich; es wird kein behobener `picomatch`-Release vorgetäuscht. So entfällt die indirekte, laut [GHSA-fc5q-39xc-vjpf](https://github.com/advisories/GHSA-fc5q-39xc-vjpf) verwundbare Globparserkette aus den Entwicklungswerkzeugen. Unbekannte Muster und Optionen werden vor Dateizugriff abgewiesen. `tools/tests/grundlagen/node-gyp-glob.test.cjs` prüft die wirkliche Auflösung im installierten Verbraucher, Dateisemantik und auf Windows zusätzlich den echten Solution-/Make-Verbraucherzweig. `npm --prefix tools test` führt diese Fälle aus. Der unveränderte CI-Auditgrenzwert ist `high`. Produktive Functions-Lockdateien werden durch diesen Werkzeugfix nicht verändert.

Der Studiovertrag wird als Funktionstest der Einheit `regeln` gegen echte lokale Auth-/Firestore-Emulatoren geprüft. `node tools/test-studio-v2.cjs --serve --isolated` verwendet ein getrenntes Demo-Projekt und andere Ports. Einen laufenden gemeinsamen Integrationsslot niemals mit Seed-/Resettests im selben Namensraum überschreiben. `--serve` und der kontrollierte lokale Migrationsweg stehen im [führenden Studiovertrag](STUDIO-SENDUNGSVERTRAG.md). Diese Befehle veröffentlichen nichts.

```powershell
npm --prefix tools exec -- playwright install chromium
npm --prefix tools test
npm --prefix tools run test:changed
npm --prefix tools run test:acceptance
npm --prefix firebase/functions run test:all
npm --prefix firebase/functions-read run test:all
npm --prefix firebase/functions-publish run test:all
npm --prefix firebase/functions-desktop run test:all
```

Browserprüfungen benötigen den Port 18765 exklusiv. Einen selbst gestarteten
Vorschauserver vorher beenden. `npm --prefix tools run capture:web` führt dieselben Browserprüfungen
mit Aufnahmen aus. Die Firebase-Werkzeuge starten eigene lokale
Emulatoren und verwenden synthetische Demo-Projekte. Java 21 muss auch dabei
aktiv sein. Die Inhaltsintegration mit dem nativen Client startet mit
`node tools/test-android-content.cjs`. Sie verwendet eine eigene
unsichtbare Android-Instanz und lokale Firebase-Emulatoren.

### Signierte Release-APKs im Emulator prüfen

Die tatsächlichen signierten Release-APKs lassen sich zusätzlich getrennt auf
eigenen unsichtbaren Emulatorinstanzen prüfen:

```powershell
python tools/verify_release_runtime.py --module app
python tools/verify_release_runtime.py --module wear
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

### Prüfgrenzen

Der Smartphone-Halotest misst den zusätzlichen Lichtanteil gegen dieselbe
unbeleuchtete Materialfläche; die warme Textur selbst ist keine neutrale
Farbreferenz. Die Kantenprüfung vergleicht linke und rechte Außenkante von Player
und Seitenkopf direkt in der echten Compose-Aufnahme. Reine Materialgeometrie liegt
in `RadioWorkshopGeometry.kt` beziehungsweise `workshop-geometry.js`; native und
Web-Darstellung verwenden die tatsächlich gemessenen freien Flächen.

Physische Online-Abnahme des Release-Builds mit App Check, gekoppelte Uhr,
Bluetooth/Headset und hörbare Ausgabe bleiben von isolierten lokalen Tests
getrennte Nachweise.

## Vorschau

Aufnahmewege und Voraussetzungen stehen in [VORSCHAU.md](VORSCHAU.md).

## Version und Release

App und Wear tragen die gemeinsame Version aus `gradle.properties`
(`release.versionName`/`release.versionCode`). Bestehender Release, erwartete Asset-Prüfsummen und Signieridentität werden vor
einer Ersetzung abgeglichen. Gleiche Versionsnummern allein belegen keine
Bytegleichheit und erteilen keine neue Freigabe für spätere Ersetzungen.

Der vollständige lokale Release braucht die Radio-MischWerk-Firebase-Clientdatei
unter `app/google-services.json` sowie den bestätigten Solvex-Schlüssel.
Die Datei ist Clientkonfiguration und kein privater Serverschlüssel. Berechtigte
Projektmitglieder laden sie aus den Firebase-Projekteinstellungen für die
bestehende Android-App `de.solvex.radiomischwerk`. Dazu sind eigene Firebase-
Leserechte erforderlich; ein Repo-Klon verleiht diese Rechte nicht. Der Build
prüft die genaue bestehende Projekt-/App-Kennung. Fremde Projekte oder Fakewerte
sind kein offizieller MischWerk-Release. Details: [Firebase-Einrichtung](FIREBASE-ANDROID-EINRICHTUNG.md).

Signiert gebaut wird über den Baustein android-release aus der verschlüsselten Sicherung unter
`.local/signing/`; `ANDROID_SIGNING_BACKUP_FILE` nennt dem Baustein diese Datei (Einrichtung:
[Signierung](../../docs/SIGNIERUNG.md)):

```powershell
python ../tools/android-release/build_signed_release.py --area android-radio
```

Der Aufruf führt die Gradle-Aufgaben aus `signing/release.json` aus: JVM-Tests, Debug-/Release-Lint,
Modulgrenzen und beide Release-APKs. Danach prüft er Signatur, Paketidentität, Version und die
Pflicht-Store-Inhalte. Fehlende/falsche Firebase-Konfiguration, Emulatorziele oder eine falsche
Functions-Region verhindern das Packen der App (`verifyReleaseConfiguration`). Ohne Signierdaten
entsteht nur eine unsignierte Release-APK, etwa für eine R8-Prüfung. Geprüfte Ausgaben sind
ausschließlich:

- `build/android-radio/delivery/App/Radio-MischWerk_<Version>_APP.apk`
- `build/android-radio/delivery/Watch/Radio-MischWerk_<Version>_WATCH.apk`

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

Der lokale Aufruf veröffentlicht nichts, benötigt keine GitHub-Secrets und legt
nichts unter `<Dokumente>/Releases` ab. Die Ablage der veröffentlichten APKs unter
`<Dokumente>/Releases/Android/Radio MischWerk/App` beziehungsweise `Watch`
übernimmt ausschließlich Brieftaube aus dem GitHub-Release; Nachweis einer
Auslieferung ist der veröffentlichte Release mit seinen geprüften Assets.

## CI

Android-CI prüft beide Apps ohne private Schlüssel; Firebase-/Web-CI prüft alle
vier Codebases, Regeln und Browser. Der Signierworkflow `android-radio-release.yml` startet
ausschließlich manuell per `workflow_dispatch`; ein Tag-Push startet keinen Lauf.
**Nur ein Lauf auf dem Tag `android-radio/v*` mit den Eingaben `tag` (gleich dem Tag)
und `publish`** startet seinen nachfolgenden Veröffentlichungsjob. Secrets, Namen und Fork-Einrichtung stehen in der
[Signieranleitung](../../docs/SIGNIERUNG.md). Der Release-Weg baut wie lokal mit
`build_signed_release.py` und prüft danach Mindest-SDK, Store-Inhalte und R8 beider APKs. Weder der lokale Release noch diese Anleitung
lösen einen Push, Upload oder einen Workflowlauf aus.

Actions-Artefakte sind kurzlebig: ein Tag Höchstdauer, Schutz aktiver Läufe und
Übergaben, ausschließlich vollständige erfolgreiche Builds als Nachfolger.
Release-Dateien sind davon getrennt. Die lokale Bereinigungsprüfung verwendet
synthetische API-Antworten; eine gespeicherte Workflowdatei beweist keinen echten
GitHub-Lauf. Die Ausführung geänderter Workflows muss am tatsächlich hochgeladenen
Commit separat geprüft werden.

Homepage-Vorschau und Hosting-Ausgabe bleiben getrennt. Der bewusste Weg für
Vorbereitung, Veröffentlichung und Rücknahme steht unter
[Hosting](HOSTING.md). Geteilte Callables, Auth-/App-Check-
Verträge und produktive Daten werden durch eine lokale Prüfung nicht verändert.

## Weiterführende Verträge

[Bedienung](BEDIENUNG.md) · [Technische Referenz](ARCHITEKTUR.md) ·
[Android-Inhalte](ANDROID-INHALTSABGLEICH.md) ·
[Android-Sendeplanredaktion](ANDROID-SENDEPLANREDAKTION.md) ·
[Homepage-Inhalte](HOMEPAGE-INHALTE.md) · [Layout](HOMEPAGE-LAYOUT.md) ·
[Team](HOMEPAGE-TEAM.md) · [Charts](HOMEPAGE-CHARTS.md) ·
[Ressourcen](RESSOURCEN.md)
