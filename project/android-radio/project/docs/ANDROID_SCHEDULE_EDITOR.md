# Sendeplanpflege in der Android-App

Stand: 11. November 2026. Die Erweiterung liegt im gemeinsamen Produktcode und
gilt für Debug und Release. Die veröffentlichte Starter-APK enthält sie noch nicht.

## Bedienung

Fünfmal „MischWerk“, danach fünfmal „Radio“ im App-Kopf antippen. Das Konto-Symbol
erscheint rechts oben und öffnet die Anmeldung mit einem vorhandenen Redaktionskonto.
Es gibt keine Registrierung. Nur die zwei serverseitig freigegebenen Konten mit
bestätigter E-Mail erhalten Zugang. Auch das Admin-Konto sieht in Android nur die
Sendeplanpflege; seine bestehenden Webrechte bleiben erhalten.

Die Anmeldung bleibt bis zum Abmelden erhalten. Das Konto-Menü bietet „Sendeplan
bearbeiten“ und „Abmelden“. Im Bearbeitungsmodus wird daraus „Bearbeitungsmodus
beenden“: Der normale Plan kehrt zurück, die Anmeldung bleibt erhalten. Abmelden
versteckt das Symbol wieder. Ohne Anmeldung wird eine Freischaltung nur bis zum
Prozessende gehalten; eine unvollständige Tippfolge verfällt im Hintergrund.

Neue und vorhandene Sendungen öffnen eine eigene Formularansicht unter dem Player.
Datum, volle Stunden, Moderation und Thema folgen dem bestehenden Homepage-Vertrag.
Ein Ende vor dem Beginn bedeutet den Folgetag. Der Datumsbereich umfasst vorherige,
aktuelle und nächste Berliner Montagwoche. Das Thema ist erforderlich und auf
80 Zeichen begrenzt; die Moderationsauswahl verwendet die `moderatorOptions` aus
`getScheduleEditorAccess`.
Bereits vorhandene Sonderzeitarten werden nicht automatisch in feste Zeiten
umgewandelt. Automatische AutoDJ-Lücken sind keine bearbeitbaren Sendungen.

Löschen erfordert eine eigene Bestätigung und funktioniert auch bei alten Einträgen
ohne Thema. Vor dem Verlassen eines geänderten Formulars wird nachgefragt.
Offene Formulare überstehen Bildschirmdrehung und einen vorübergehenden Wechsel
in den Hintergrund. Ungespeicherte Entwürfe werden nicht dauerhaft auf dem Gerät
abgelegt; die App zeigt sie nicht als gespeicherte Sendungen an.

## Daten und Berechtigungen

Die benannte Firebase-App `schedule-editor` verwendet dieselbe Firebase-Konfiguration
wie die Standardinstanz. Nur Auth und redaktionelle Callable-Aufrufe sind getrennt.
Öffentliche Inhalte, Wunschbox und Stimmen behalten ihre bisherige anonyme Sitzung.
`firebaseAppOrNull` wählt ausdrücklich die Standardinstanz, damit eine zweite
Firebase-App diese Zuordnung nicht versehentlich verändert.

Beide Instanzen verwenden die Geräteattestierung der Standardinstanz. Es werden
keine zusätzlichen Debug-Secrets benötigt. Produktiver App Check wird nicht
umgangen; der Debug- und der Release-Provider bleiben getrennt.

Der Client verwendet ausschließlich die bestehenden Functions in `europe-west3`:
`getScheduleEditorAccess`, `getPublicSchedule`,
`submitScheduleChange` und `getScheduleChangeStatus`. Die UID-Allowlist bleibt
allein im Backend. Direkte Firestore-Schreibrechte bleiben gesperrt. Die bestehenden
Rules und Functions benötigen für diesen Android-Zugang keine Änderung und wurden
hier nicht erneut bereitgestellt. Der lesende Konfigurationsabgleich bestätigt
die Redaktions-Functions als `ACTIVE`.

Ein Erfolg gilt erst nach einem bestätigten Firebase-Speicherbeleg. Unklare
Übertragungen behalten ihre Kennung und ihren Inhalt in einem privaten lokalen
Belegspeicher, getrennt nach Projekt, Auth-Emulatorziel und angemeldetem Konto.
Er enthält keine Passwörter oder Sitzungstoken. „Speicherung erneut prüfen“ liest
den Status und wiederholt bei Bedarf ausschließlich denselben Auftrag. Abmelden
löscht keine unklaren Belege; das zugehörige Konto kann sie nach erneutem Anmelden
prüfen. Es gibt keine automatische Offline-Schreibwarteschlange.

Konflikte erhalten den Entwurf. Der aktuelle Eintrag kann zum Vergleich geladen
werden; die erneute Anwendung auf diese Revision erfordert eine bewusste Aktion.
Gelöschte Einträge werden nicht wieder angelegt. Bestätigte Änderungen lösen einen
frischen Abruf der betroffenen Wochen aus. Ältere Antworten dürfen keinen neueren
Plan verdrängen. Der vorhandene öffentliche JSON-Endpunkt liefert denselben Stand
einschließlich AutoDJ-Lücken, ohne zusätzliche Knuddels-Quittung.

## Zuständigkeit

- `core:model`: Redaktionsverträge, Tippfolge und Eingabeprüfung.
- `data:station`: Firebase-Zugriff, private Speicherbelege und öffentlicher Cache.
- `feature:player-ui`: Konto-Menü, Dialoge, Formular und zustandsführendes ViewModel.
- `android`: Verdrahtung und gemeinsame App-Check-Attestierung.

## Wiederholbare Prüfungen

Die UI-Prüfung verwendet synthetische Daten und läuft im unsichtbaren
`Pixel_9_Pro_XL`-Emulator. Die Klasse `ScheduleEditorUiTest` prüft Freischalten,
Anmelden, Anlegen, Verwerfen-Rückfrage, Speichern, Löschen, Modusende und Abmelden.
Aufnahmen entstehen bei `-e captureScreenshots true` im Test-App-Verzeichnis unter
`files/screenshots/android-editor-*.png`. `captureVariant` ergänzt den Dateinamen
für große Schrift, schmale Ansicht und Querformat. Die Aufnahmen sind
Prüfnachweise und werden nicht versioniert.

Die native Firebase-Prüfung verwendet ausschließlich das Demo-Projekt
`demo-radio-mischwerk-team` und die Auth-/Firestore-/Functions-Emulatoren des
vorhandenen Werkzeugs `project/tools/team-firebase.cjs prepare|seed`. Functions:
15101, Auth: 19109, Firestore: 18109; Android erreicht den Host über `10.0.2.2`.
Die Emulatoren mit dem erzeugten `build/android-radio/team-firebase/firebase.json` starten und
anschließend die Testkonten mit `seed` vorbereiten. Emulatorprozesse mit
Arbeitsverzeichnis unter `build/android-radio/` starten, damit Debug-Protokolle dort bleiben.

Aus `project/` mit dem vorhandenen JDK/SDK bauen:

```powershell
.\gradlew.bat :android:assembleDebug :android:assembleDebugAndroidTest :feature:player-ui:assembleDebugAndroidTest '-Pfirebase.emulatorNetwork=true' '-PwishRelay.useFirebaseInDebug=true'
```

Die Prüf-APKs liegen unter `build/android-radio/android/outputs/apk/{debug,androidTest/debug}`
und `build/android-radio/player-ui/outputs/apk/androidTest/debug`. Auf dem isolierten Emulator
installieren und gezielt ausführen:

```powershell
adb -s emulator-5554 shell am instrument -w -e class de.solvex.radiomischwerk.feature.playerui.ScheduleEditorUiTest -e captureScreenshots true de.solvex.radiomischwerk.feature.playerui.test/androidx.test.runner.AndroidJUnitRunner
adb -s emulator-5554 shell am instrument -w -e class 'de.solvex.radiomischwerk.FirebaseScheduleEditorTest#bothEditorsUseTheCommonJsonAndKeepTheAnonymousVisitorIdentity' -e scheduleEditorEmulator true de.solvex.radiomischwerk.test/de.solvex.radiomischwerk.PlaybackTestRunner
adb -s emulator-5554 shell am instrument -w -e class 'de.solvex.radiomischwerk.FirebaseScheduleEditorTest#editorLoginPersistsAcrossProcessRestart' -e editorRestartPhase prepare de.solvex.radiomischwerk.test/de.solvex.radiomischwerk.PlaybackTestRunner
adb -s emulator-5554 shell am instrument -w -e class 'de.solvex.radiomischwerk.FirebaseScheduleEditorTest#editorLoginPersistsAcrossProcessRestart' -e editorRestartPhase restore de.solvex.radiomischwerk.test/de.solvex.radiomischwerk.PlaybackTestRunner
```

Die beiden letzten Aufrufe müssen getrennte Instrumentation-Prozesse sein.
Die Firebase-Prüfung bestätigt beide Rollen, fremdes Konto, gemeinsame
HTTP-/Callable-Daten, idempotente Wiederholung, Revisionskonflikt, Löschung,
gesperrten direkten Firestore-Zugriff und unveränderte Besucherkennung. Ein
lokaler Fehlerproxy simuliert eine bereits erfolgte Speicherung mit verlorener
Antwort und ausgefallener Statusabfrage; ein neu aufgebautes Repository prüft
den Beleg und erzeugt keine zweite Sendung.

Zusätzlich laufen Modell-, Daten- und ViewModel-Tests, Lint, Modulprüfung,
Functions-Tests, Regeltests und Strukturprüfung. Die echte Kontenanmeldung auf dem
Samsung wird damit nicht behauptet; reale Zugangsdaten wurden nicht verwendet.
