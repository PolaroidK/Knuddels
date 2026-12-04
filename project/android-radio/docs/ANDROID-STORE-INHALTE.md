# Store-Inhalte in der APK

Beide APKs erhalten ihre Store-Inhalte beim Build über den gemeinsamen Baustein
`android-store-inhalte` (`project/gradle/android-store-inhalte.gradle`); App und Watch binden ihn nur ein.
Der externe Store liest diese Inhalte beim APK-Upload; Android und Google Play benötigen diese
zusätzlichen Dateien nicht von sich aus.

| Inhalt | Führende Quelle | Task | APK-Eintrag |
| --- | --- | --- | --- |
| Änderungen (nur App) | Oberster Versionsabschnitt der `CHANGELOG.md`; ein darüberstehendes `## Noch nicht veröffentlicht` wird übersprungen | `generateChangelogAsset` | `assets/changelog.txt` |
| Beschreibung (nur App) | Abschnitt `## Beschreibung` in `UEBERBLICK.md` | `generateDescriptionAsset` | `assets/store-description.txt` |
| Bilder der App | `docs/screenshots/store/` | `generateScreenshotAssets` | `assets/store-screenshots/01-start.webp` … |
| Bilder der Watch | `docs/screenshots/store/wear/` | `generateScreenshotAssets` | `assets/store-screenshots/01-player.png` |
| Icon (beide) | `assets/icons/mischwerk-store.png` (Parameter `storeIcon`) | `generateStoreIconAsset` | `assets/store-icon.png` |

Der Versionsabschnitt unter einem etwaigen `## Noch nicht veröffentlicht` muss `## Version <versionName> – <Datum>`
der gebauten Version heißen, sonst bricht der Build ab. Die führende Nummer im Quellnamen eines Bildes legt die
Reihenfolge fest; der Baustein vergibt fortlaufende Zielnamen. Andere Bilder unter `docs/screenshots/` gelangen
nicht in die APK. Die Pflichteinträge je APK stehen in `signing/release.json`; der Baustein android-release prüft
sie im signierten Release.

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
.\gradlew.bat captureStoreScreenshots '-Pscreenshot.storeOnly=true' '-PpublicRadio.usePreviewData=true'
.\gradlew.bat :app:assembleDebug :wear:assembleDebug
```

Der vollständige bisherige `captureStoreScreenshots`-Aufruf ohne `storeOnly`
behält seine zusätzlichen Layout-, Dialog- und Funktionstests und aktualisiert
danach ebenfalls die Store-Reihe; nur er erneuert auch das Watch-Store-Bild
`docs/screenshots/store/wear/01_player.png` (Spieleransicht aus `StoreScreenshotTest` des Moduls
`core-player-wear-ui`). Bilder nach beiden Aufnahmewegen visuell prüfen.
Eine unsichtbare Smartphone-Aufnahme belegt keine physische Uhrenkopplung.

## Icon

`prepare-launcher-assets.py` leitet das quadratische 512er-Store-Icon aus dem
hochaufgelösten freigestellten Originalmotiv ab. Das kleine Web-Favicon wird
nicht hochskaliert. Original, Launcher und Webressourcen bleiben getrennt.
Die zentrale Store-Ableitung wird von beiden APKs unverändert übernommen.

```powershell
python tools/prepare-launcher-assets.py
.\gradlew.bat :app:assembleDebug :wear:assembleDebug
```
