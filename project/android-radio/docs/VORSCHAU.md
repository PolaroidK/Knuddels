# Vorschauaufnahmen

Alle Aufrufe beginnen in der Bereichswurzel `project/android-radio`;
Voraussetzungen und Einrichtung stehen in [ENTWICKLUNG.md](ENTWICKLUNG.md).

## Aufnahmewege

Für den eingebetteten APK-Store-Vertrag gelten die ergänzenden
[Quellen, sechs frischen Emulatoraufnahmen und Paketprüfungen](ANDROID-STORE-INHALTE.md).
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
.\gradlew.bat captureStoreScreenshots '-PpublicRadio.usePreviewData=true'
.\gradlew.bat verifyWearEmulator
npm --prefix tools run capture:web
```

Die Aufgaben nutzen ausschließlich eigene unsichtbare, schreibgeschützte
Emulatorinstanzen und künstliche Daten. Sie greifen nicht auf das Samsung zu.
Android-Aufnahmen umfassen Audio-/Navigation, Bedienung, kleine und große
Ansichten sowie echte Dialogfenster bei sechs Größen-/Schriftkonfigurationen.
Wear wird zusätzlich auf dem eigenen Wear-OS-System mit zehn Fällen geprüft.
Aktuelle Aufnahmen stehen unter `docs/screenshots/`; ersetzte Aufnahmen
und eigene Arbeitsdateien werden erst nach erfolgreicher Neuerzeugung über
`tools/remove_path.py` direkt gelöscht, nur innerhalb des eigenen Bereichs
und ohne Verknüpfungen zu folgen. Eine Emulatoraufnahme belegt keine physische Kopplung oder
hörbare Bluetooth-Ausgabe.

## Hinweise zu den Aufnahmewegen

Der unsichtbare Smartphone-Aufnahmeweg prüft die tatsächlich vorhandene Anzahl
der `ContentLayoutTest`-Fälle. Die Wear-Hierarchieaufnahme hält Systemanimationen
ausschließlich auf ihrer kurzlebigen Prüfinstanz an; die vorherigen synthetischen
Funktionstests prüfen die normale Darstellung. Der Wear-Prüfweg verwendet den vom
installierten Emulator unterstützten `swiftshader`-Renderer und 2 GB RAM. Die
synthetischen Wear-Tests steuern die Animationsuhr auch bei gestopptem Audio, da
die Goldreflexe unabhängig von der Wiedergabe laufen.

Die Vorschaukachel der Stamm-README wird aus den Bereichsaufnahmen mit `node project/tools/render-previews.mjs android-radio` im Repository-Stamm erzeugt und unter `docs/screenshots/readme-vorschau.jpg` abgelegt.
