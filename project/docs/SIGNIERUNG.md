# Signierung der Android-Apps

Radio MischWerk (App und Watch, Bereich `project/android-radio`) verwendet die gemeinsame
Solvex-Signieridentität aller Android-Apps. Eine andere Identität ist kein Update der offiziellen
APKs; neue Schlüssel werden nicht erzeugt. Erwarteter Zertifikat-Fingerabdruck (SHA-256), versioniert
in `project/tools/android-release/certificate.sha256`:

`3b4a029b8aec50d3a35e12c80a85f7672d14c82edda374f4f72a7af9d53b2907`

Die Werkzeuge stammen aus dem Baustein android-release (`project/tools/android-release/` und
`project/gradle/android-release.gradle`, führend in Apps-Normal). Der Bereich liefert nur seine
Angaben in `project/android-radio/signing/release.json`:

| Feld | Bedeutung |
| --- | --- |
| `produkt` | Produktname, Release-Titel und Ordner der Releases-Ablage unter `<Dokumente>/Releases/Android/` |
| `paket` | erwartete Paketkennung beider APKs (`de.solvex.radiomischwerk`) |
| `gradleTasks` | Gradle-Aufgaben des signierten Builds: Unit-Tests, Lint, Modulgrenzen, `:app:assembleRelease` und `:wear:assembleRelease` |
| `apks` | je APK `art` (`App` oder `Watch`), Gradle-`modul`, Release-Dateiname `datei` und Pflicht-`assets` |

## Verschlüsselte Sicherung

Dauerhaft benötigt werden die verschlüsselte Sicherung `solvex-release-backup.tar.gpg` und ihr
Archivpasswort. Das AES-256/GnuPG-Archiv enthält `solvex-release`, `signing.json` mit Alias und
Signierpasswörtern sowie `WIEDERHERSTELLUNG.txt`. Es gehört in keine APK und kein Release-Asset.

- **Lokal:** ignoriert unter `.local/signing/solvex-release-backup.tar.gpg` im Repository-Stamm.
  `.local/` ist von Git ausgenommen; ein frischer Klon enthält die Sicherung nicht.
- **Geschützte Ablage:** im privaten Datenarchiv unter `Zugänge/Android-Signierung/`. Dieser Ordner wird
  nur verschlüsselt als `Zugänge/Zugangsdaten.tar.gpg` versioniert; AblageLotse nimmt die Sicherung beim
  nächsten Abgleichen in dieses Archiv auf und entpackt sie auf weiteren Geräten.
- **Einrichtung eines Klons:** die Datei aus `Zugänge/Android-Signierung/` des Datenarchivs unverändert nach
  `.local/signing/` kopieren.
- **Passwort:** nie im Repository; Passwortmanager, die kontogebundene DPAPI-Ablage
  `%LOCALAPPDATA%\Solvex\android-signing-password.dpapi` oder das GitHub-Secret.

Bis zur Version 1.1 lag die Sicherung versioniert unter `project/android-radio/signing/`. Sie ist aus dem
Bestand entfernt; ältere Commits enthalten sie weiterhin. Das Repository ist privat; eine Bereinigung der
Git-Historie und ein Passwortwechsel sind eigene Entscheidungen.

## Lokal signiert bauen

Benötigt werden Python 3.11 oder neuer, GnuPG (Git für Windows enthält es; das Skript findet diese
Installation), JDK 21, das Android SDK und die Radio-Firebase-Clientdatei `app/google-services.json`
gemäß [Entwicklung](../android-radio/docs/ENTWICKLUNG.md). Aus dem Repository-Stamm:

```powershell
$env:ANDROID_SIGNING_BACKUP_FILE = (Resolve-Path .local/signing/solvex-release-backup.tar.gpg).Path
python project/tools/android-release/build_signed_release.py --area android-radio
```

`ANDROID_SIGNING_BACKUP_FILE` nennt dem Baustein die lokale Sicherung. Das Passwort wird verdeckt
abgefragt; mit `--password-env NAME` liest das Skript es aus einer prozesslokalen Umgebungsvariablen,
nie als Argument. Es entschlüsselt in ein privates temporäres Verzeichnis, prüft Schlüsselbytes,
Zertifikat und eine echte Signierprobe und startet dann die Gradle-Aufgaben aus `release.json`. Die
ignorierte `.local/android-radio/keystore.properties` existiert nur während des Aufrufs; eine bereits
vorhandene wird nicht überschrieben. Schlüssel und Konfiguration werden auch nach Fehlern entfernt und
kommen nicht in den Papierkorb.

Danach prüft das Skript beide APKs unter `build/android-radio/<modul>/outputs/apk/release/`: Signatur
gegen den Fingerabdruck, Paketkennung, Version und Build aus `gradle.properties`, Pflicht-Assets und das
Fehlen von Signiermaterial. Die geprüften APKs liegen unter
`build/android-radio/delivery/App/Radio-MischWerk_<Version>_APP.apk` und
`build/android-radio/delivery/Watch/Radio-MischWerk_<Version>_WATCH.apk`.

| Option | Wirkung |
| --- | --- |
| `--verify-only` | nur Sicherung, Zertifikat und Signierprobe prüfen, ohne App-Build |
| `--password-env NAME` | Passwort aus einer geschützten Umgebungsvariablen lesen |
| `--tasks …` | andere Gradle-Aufgaben statt der Standardauswahl |

Debug-Builds laufen direkt über den Gradle-Wrapper und brauchen weder Sicherung noch Passwort. Ohne
`.local/android-radio/keystore.properties` entsteht eine unsignierte Release-APK; Ersatzschlüssel gibt
es nicht.

## Releases-Ablage

Die Releases-Ablage füllt Brieftaube aus dem veröffentlichten GitHub-Release: die APKs liegen unter
`<Dokumente>/Releases/Android/Radio MischWerk/App/` beziehungsweise `Watch/`. Brieftaube liest dafür
`signing/release.json`. Werkzeuge und Workflows dieses Repositorys legen dort nichts ab.

## GitHub

| Secret | Inhalt |
| --- | --- |
| `ANDROID_SIGNING_BACKUP_BASE64` | Base64 der verschlüsselten Sicherung; Quelle der Signierung im Release-Weg |
| `ANDROID_SIGNING_BACKUP_PASSWORD` | Archivpasswort der Sicherung |
| `ANDROID_GOOGLE_SERVICES_JSON_BASE64` | Radio-Firebase-Clientkonfiguration für den vollständigen Release |

Base64 schützt keine Geheimnisse; diese Werte gehören ausschließlich in geschützte Secrets. Eigene Forks
benötigen eigene Secrets und Veröffentlichungsrechte. Die früheren Secrets `ANDROID_KEYSTORE_BASE64` und
`ANDROID_SIGNING_PROPERTIES_BASE64` werden nicht mehr verwendet.

`android-radio-release.yml` startet nur per `workflow_dispatch`, baut und signiert App und Watch mit
`build_signed_release.py` aus der Sicherung, genau wie lokal, und veröffentlicht nur auf dem Tag
`android-radio/v<Version>` mit `publish=true`. Die Sicherung liegt dabei nur kurzlebig in einer geschützten
temporären Datei. Ein Lauf ohne `publish` ist zugleich die CI-Prüfung der Sicherung: Er entschlüsselt sie,
signiert und gleicht das Zertifikat ab, ohne Werte auszugeben. Reine Prüfwege benötigen keine Signierdaten.

## Grenzen

Das Archivpasswort verschafft keine Firebase-Projektrechte, Repositoryrechte oder
App-Check-Geräteattestierung. Veröffentlichung und Geräteabnahme sind vom lokalen Signiernachweis getrennt.
