# Store-Inhalte in der APK

Die beiden APKs verwenden denselben eingebetteten Importvertrag wie die übrigen
Android-Projekte. Der externe Store liest diese Inhalte beim APK-Upload;
Android und Google Play benötigen diese zusätzlichen Dateien nicht von sich aus.

| Inhalt | Führende Quelle | Task | APK-Eintrag |
| --- | --- | --- | --- |
| Änderungen | Oberster Versionsabschnitt der `CHANGELOG.md` | `generateChangelogAsset` | `assets/changelog.txt` |
| Beschreibung | Erster Abschnitt `## Beschreibung` in `UEBERBLICK.md` | `generateDescriptionAsset` | `assets/store-description.txt` |
| Bilder | `docs/screenshots/store/` | `generateScreenshotAssets` | `assets/store-screenshots/` |
| Icon | `assets/icons/mischwerk-store.png` | `generateStoreIconAsset` | `assets/store-icon.png` |

Die vier Tasks gehören zur Smartphone-App `:android`. Wear erhält Changelog und
dasselbe gemeinsame Eintragsicon; Beschreibung und Smartphone-Bilder entfallen.
Die gemeinsame fachlich getrennte Implementierung liegt unter
`build-logic/` und verwendet die AGP-Version des vorhandenen Katalogs.
Jeder Task hat seine eigene deklarierte Ausgabe unter `build/android-radio/<Modul>/generated/store/`.
Die öffentliche Variant-API bindet sie vor Paketierung und Signierung ein.
Fehlende optionale Quellen entfernen alte generierte Assets; der normale Build
bleibt möglich. Eine fertige Store-Auslieferung benötigt alle vereinbarten Inhalte.

## Frische Aufnahmen

Pillow aus `tools/requirements.txt` wird für die WEBP-Ausgabe benötigt.
Die vorhandene Aufnahme startet eine eigene unsichtbare, schreibgeschützte
Emulatorinstanz auf Port 5582. Das persönliche Telefon wird nicht verwendet.
`NavigationScreenshotTest` rendert die echten sechs App-Seiten über die vorhandene
Test-Application mit synthetischen Daten. Die Bilder werden zunächst getrennt
geprüft und dann gemeinsam nach `docs/screenshots/store/` übernommen.
WEBP-Qualität ist 90; die führende Nummer bestimmt die Reihenfolge.

Aus der Bereichswurzel `project/android-radio`, in zwei getrennten Aufrufen:

```powershell
.\gradlew.bat :android:captureStoreScreenshots '-Pscreenshot.storeOnly=true' '-PpublicRadio.usePreviewData=true'
.\gradlew.bat :android:assembleDebug :wear:assembleDebug
```

Der vollständige bisherige `captureStoreScreenshots`-Aufruf ohne `storeOnly`
behält seine zusätzlichen Layout-, Dialog- und Funktionstests und aktualisiert
danach ebenfalls die Store-Reihe. Bilder nach beiden Aufnahmewegen visuell prüfen.
Eine unsichtbare Smartphone-Aufnahme belegt keine physische Uhrenkopplung.

## Icon und Paketprüfung

`prepare-launcher-assets.py` leitet das quadratische 512er-Store-Icon aus dem
hochaufgelösten freigestellten Originalmotiv ab. Das kleine Web-Favicon wird
nicht hochskaliert. Original, Launcher und Webressourcen bleiben getrennt.
Die zentrale Store-Ableitung wird von beiden APKs unverändert übernommen.

```powershell
python tools/prepare-launcher-assets.py
.\gradlew.bat :build-logic:test
python -m unittest discover -s tools -p test_store_apk.py
python tools/verify_store_apk.py --module android "../../build/android-radio/dist/android/Radio MischWerk_1.1_APP.apk"
python tools/verify_store_apk.py --module wear "../../build/android-radio/dist/wear/Radio MischWerk_1.1_WATCH.apk"
```

Die letzte Prüfung öffnet die tatsächliche APK und vergleicht alle Store-Einträge
byteweise mit den deklarierten Build-Eingaben. Sie erkennt fehlende und veraltete
Bilder, doppelte Pfade, falsche Texte und versehentliche Watch-Beschreibungen.
Lokaler Release und signierte CI führen dieselbe Prüfung vor Auslieferung aus.
Signaturen, Version und Paketrolle werden daneben unabhängig geprüft.
